import React, { useState, useEffect } from 'react';
import {
  IonPage,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButtons,
  IonBackButton,
  IonItem,
  IonLabel,
  IonInput,
  IonTextarea,
  IonSelect,
  IonSelectOption,
  IonButton,
  IonIcon,
  IonSpinner,
  IonAlert,
  IonActionSheet,
  IonProgressBar
} from '@ionic/react';
import {
  cameraOutline,
  folderOpenOutline,
  fingerPrintOutline,
  keypadOutline,
  closeOutline
} from 'ionicons/icons';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { useHistory } from 'react-router-dom';
import { authenticateBiometric } from '../services/biometric.service';
import { uploadImageChunked } from '../services/chunkUpload.service';
import { Preferences } from '@capacitor/preferences';
import axios from 'axios';
import './CreateNewsScreen.css';

const API_URL = 'https://api-doriga.onrender.com/api';

const CreateNewsScreen: React.FC = () => {
  const history = useHistory();
  const [titulo, setTitulo] = useState('');
  const [categoria, setCategoria] = useState('');
  const [contenido, setContenido] = useState('');
  const [imagenUrl, setImagenUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Progreso de subida fragmentada
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadStatus, setUploadStatus] = useState<string>('');

  // Selector de firma (Huella vs PIN)
  const [showAuthChoice, setShowAuthChoice] = useState(false);
  const [showPinAlert, setShowPinAlert] = useState(false);

  // Estado unificado para permisos obligatorios (Cámara y Fotos/Archivos)
  const [permissionAlert, setPermissionAlert] = useState<{
    isOpen: boolean;
    tipo: 'camera' | 'photos';
    bloqueadoPorSistema: boolean;
    message: string;
  }>({ isOpen: false, tipo: 'camera', bloqueadoPorSistema: false, message: '' });

  const [userData, setUserData] = useState<any>(null);

  useEffect(() => {
    const loadUser = async () => {
      const { value } = await Preferences.get({ key: 'user' });
      if (value) {
        setUserData(JSON.parse(value));
      }
    };
    loadUser();
  }, []);

  /**
   * Fuerza el cuadro nativo de permisos tanto para Cámara como para Fotos/Archivos
   */
  const asegurarPermiso = async (
    tipo: 'camera' | 'photos',
    esReintento = false
  ): Promise<boolean> => {
    try {
      const current = await Camera.checkPermissions();
      const estadoActual = tipo === 'camera' ? current.camera : current.photos;

      if (estadoActual === 'granted' || estadoActual === 'limited') {
        return true;
      }

      // Dispara el diálogo nativo del sistema operativo
      const requested = await Camera.requestPermissions({ permissions: [tipo] });
      const nuevoEstado = tipo === 'camera' ? requested.camera : requested.photos;

      if (nuevoEstado === 'granted' || nuevoEstado === 'limited') {
        return true;
      }

      const bloqueado = esReintento || estadoActual === 'denied';
      const nombrePermiso = tipo === 'camera' ? 'Cámara' : 'Fotos y Archivos';

      setPermissionAlert({
        isOpen: true,
        tipo,
        bloqueadoPorSistema: bloqueado,
        message: bloqueado
          ? `Android bloqueó la solicitud automática porque el permiso fue rechazado antes. Activa "${nombrePermiso}" manualmente en Ajustes > Aplicaciones > DorigaNews > Permisos.`
          : `Debes conceder el permiso de ${nombrePermiso} para poder seleccionar o subir contenido.`
      });
      return false;
    } catch (err) {
      console.error(`Error verificando permiso de ${tipo}:`, err);
      return true;
    }
  };

  const tomarFoto = async () => {
    setError('');
    const permitido = await asegurarPermiso('camera', false);
    if (!permitido) return;

    try {
      const image = await Camera.getPhoto({
        quality: 80,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Camera
      });
      if (image.dataUrl) {
        setImagenUrl(image.dataUrl);
        setUploadProgress(0);
        setUploadStatus('');
      }
    } catch (e) {
      console.log('Cámara cancelada', e);
    }
  };

  const seleccionarArchivo = async () => {
    setError('');
    const permitido = await asegurarPermiso('photos', false);
    if (!permitido) return;

    try {
      const image = await Camera.getPhoto({
        quality: 80,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Photos
      });

      if (image.dataUrl) {
        const esValida =
          image.dataUrl.startsWith('data:image/jpeg') ||
          image.dataUrl.startsWith('data:image/jpg') ||
          image.dataUrl.startsWith('data:image/png');

        if (!esValida) {
          setError('Formato no válido. Selecciona únicamente una imagen .jpg o .png');
          return;
        }

        setImagenUrl(image.dataUrl);
        setUploadProgress(0);
        setUploadStatus('');
      }
    } catch (e) {
      console.log('Galería cancelada', e);
    }
  };

  // 1. Valida campos y abre selector de método de firma (Huella vs PIN)
  const iniciarPublicacion = () => {
    setError('');
    if (!titulo.trim() || !categoria || !contenido.trim()) {
      setError('Por favor, llena todos los campos de texto obligatorios.');
      return;
    }
    setShowAuthChoice(true);
  };

  // 2A. Usuario eligió Huella Digital
  const autenticarConHuella = async () => {
    const success = await authenticateBiometric(
      'Firma de Autoría',
      'Verifica tu huella para autorizar la transferencia y publicación'
    );

    if (success) {
      publicarNoticia();
    } else {
      setError('Firma biométrica rechazada o cancelada. Transferencia no iniciada.');
    }
  };

  // 2B. Usuario eligió PIN
  const verificarPinSeleccionado = async (pinIngresado: string) => {
    if (!pinIngresado) {
      setError('Debes ingresar tu PIN para autorizar la publicación.');
      return;
    }

    setLoading(true);
    try {
      await axios.post(`${API_URL}/usuarios/login`, {
        email: userData?.email,
        pin: pinIngresado
      });

      publicarNoticia();
    } catch (err) {
      setError('Firma rechazada: El PIN ingresado es incorrecto.');
      setLoading(false);
    }
  };

  // 3. Ejecuta subida fragmentada multipart con checkpoints y registra la noticia
  const publicarNoticia = async () => {
    setLoading(true);
    setError('');
    try {
      const { value: token } = await Preferences.get({ key: 'token' });
      if (!token || !userData?.id) {
        throw new Error('Sesión expirada. Vuelve a iniciar sesión.');
      }

      let rutaImagenFinal: string | null = null;

      if (imagenUrl) {
        rutaImagenFinal = await uploadImageChunked(
          imagenUrl,
          userData.id,
          token,
          (percent, statusText) => {
            setUploadProgress(percent / 100);
            setUploadStatus(statusText);
          }
        );
      }

      setUploadStatus('Guardando publicación en base de datos...');

      await axios.post(
        `${API_URL}/noticias/crear`,
        {
          titulo: titulo.trim(),
          contenido: contenido.trim(),
          categoria,
          imagen: rutaImagenFinal,
          autor_id: userData.id
        },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      history.replace('/home');
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Ocurrió un error al subir la noticia al servidor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <IonPage style={{ backgroundColor: '#f8fafc', color: '#1e293b' }}>
      <IonHeader className="ion-no-border">
        <IonToolbar
          className="create-toolbar"
          style={{ '--background': '#ffffff', '--color': '#1e293b', borderBottom: '1px solid #e2e8f0' } as React.CSSProperties}
        >
          <IonButtons slot="start">
            <IonBackButton defaultHref="/home" className="back-btn" style={{ color: '#1e293b' }} />
          </IonButtons>
          <IonTitle className="create-title" style={{ color: '#1e293b', fontWeight: 'bold' }}>
            Nueva Noticia
          </IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="create-content" style={{ '--background': '#f8fafc', '--color': '#1e293b' } as React.CSSProperties}>
        <div className="form-container">
          <IonLabel className="form-label">Título de la Noticia</IonLabel>
          <IonItem className="custom-input" lines="none">
            <IonInput
              placeholder="Escribe un título claro y verificable"
              value={titulo}
              onIonInput={(e) => setTitulo(e.detail.value!)}
            />
          </IonItem>

          <IonLabel className="form-label">Categoría</IonLabel>
          <IonItem className="custom-input" lines="none">
            <IonSelect
              placeholder="Selecciona una categoría"
              value={categoria}
              onIonChange={(e) => setCategoria(e.detail.value)}
              interface="popover"
            >
              <IonSelectOption value="Política">Política</IonSelectOption>
              <IonSelectOption value="Tecnología">Tecnología</IonSelectOption>
              <IonSelectOption value="Economía">Economía</IonSelectOption>
            </IonSelect>
          </IonItem>

          <IonLabel className="form-label">Contenido</IonLabel>
          <IonItem className="custom-textarea" lines="none">
            <IonTextarea
              placeholder="Escribe el cuerpo de la noticia..."
              value={contenido}
              onIonInput={(e) => setContenido(e.detail.value!)}
              rows={6}
            />
          </IonItem>

          <div className="multimedia-header">
            <IonLabel className="form-label" style={{ marginBottom: 0 }}>Multimedia</IonLabel>
            <span className="file-formats">.jpg .png</span>
          </div>

          <div className="multimedia-buttons">
            <div className="media-btn" onClick={tomarFoto}>
              <IonIcon icon={cameraOutline} className="media-icon text-primary" />
              <span>Tomar Foto</span>
            </div>
            <div className="media-btn" onClick={seleccionarArchivo}>
              <IonIcon icon={folderOpenOutline} className="media-icon text-primary" />
              <span>Galería / Archivos</span>
            </div>
          </div>

          <div className="preview-container">
            {imagenUrl ? (
              <img
                src={imagenUrl}
                alt="Previa"
                style={{ width: '100%', borderRadius: '8px', objectFit: 'cover', height: '140px' }}
              />
            ) : (
              <span className="preview-text">Vista previa<br />Imagen .jpg o .png</span>
            )}
          </div>

          {uploadStatus && (
            <div style={{ marginTop: '12px', padding: '10px', backgroundColor: '#eff6ff', borderRadius: '8px' }}>
              <div style={{ fontSize: '12px', color: '#1d4ed8', fontWeight: 600, marginBottom: '6px' }}>
                {uploadStatus}
              </div>
              <IonProgressBar value={uploadProgress} color="primary" />
            </div>
          )}

          {error && <p className="error-msg">{error}</p>}

          <IonButton expand="block" className="publish-btn" onClick={iniciarPublicacion} disabled={loading}>
            {loading ? <IonSpinner name="dots" /> : 'Publicar Noticia'}
          </IonButton>
        </div>

        {/* SELECTOR PREVIO: HUELLA O PIN */}
        <IonActionSheet
          isOpen={showAuthChoice}
          onDidDismiss={() => setShowAuthChoice(false)}
          header="Selecciona método de firma para autorizar"
          buttons={[
            {
              text: 'Firmar con Huella Digital',
              icon: fingerPrintOutline,
              handler: () => {
                autenticarConHuella();
              }
            },
            {
              text: 'Firmar con PIN de Seguridad',
              icon: keypadOutline,
              handler: () => {
                setShowPinAlert(true);
              }
            },
            {
              text: 'Cancelar',
              icon: closeOutline,
              role: 'cancel'
            }
          ]}
        />

        {/* ALERTA PARA INGRESAR PIN */}
        <IonAlert
          isOpen={showPinAlert}
          onDidDismiss={() => setShowPinAlert(false)}
          header="Firma con PIN"
          message="Ingresa tu PIN de DorigaNews para autorizar la publicación."
          inputs={[
            {
              name: 'pin',
              type: 'password',
              placeholder: 'Ingresa tu PIN'
            }
          ]}
          buttons={[
            {
              text: 'Cancelar',
              role: 'cancel',
              handler: () => {
                setError('Publicación cancelada. No se ingresó el PIN.');
              }
            },
            {
              text: 'Autorizar',
              handler: (alertData) => {
                verificarPinSeleccionado(alertData.pin);
              }
            }
          ]}
        />

        {/* ALERTA DE PERMISOS OBLIGATORIOS (CÁMARA Y ARCHIVOS) */}
        <IonAlert
          isOpen={permissionAlert.isOpen}
          onDidDismiss={() => setPermissionAlert({ ...permissionAlert, isOpen: false })}
          header={
            permissionAlert.tipo === 'camera'
              ? 'Permiso de Cámara Requerido'
              : 'Permiso de Archivos Requerido'
          }
          message={permissionAlert.message}
          buttons={
            permissionAlert.bloqueadoPorSistema
              ? [{ text: 'Entendido', role: 'cancel' }]
              : [
                  { text: 'Cancelar', role: 'cancel' },
                  {
                    text: 'Solicitar Permiso',
                    handler: async () => {
                      const ok = await asegurarPermiso(permissionAlert.tipo, true);
                      if (ok) {
                        if (permissionAlert.tipo === 'camera') tomarFoto();
                        else seleccionarArchivo();
                      }
                    }
                  }
                ]
          }
        />
      </IonContent>
    </IonPage>
  );
};

export default CreateNewsScreen;