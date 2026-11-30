import React, { useState, useEffect } from 'react';
import {
  IonPage,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButtons,
  IonBackButton,
  IonButton,
  IonIcon,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardSubtitle,
  IonCardContent,
  IonModal,
  IonItem,
  IonLabel,
  IonInput,
  IonTextarea,
  IonSelect,
  IonSelectOption,
  IonToggle,
  IonBadge,
  IonSpinner,
  IonAlert,
  IonActionSheet
} from '@ionic/react';
import {
  addOutline,
  createOutline,
  trashOutline,
  cameraOutline,
  folderOpenOutline,
  star,
  fingerPrintOutline,
  keypadOutline,
  closeOutline
} from 'ionicons/icons';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { useHistory, useLocation } from 'react-router-dom';
import axios from 'axios';
import { Preferences } from '@capacitor/preferences';
import { authenticateBiometric } from '../services/biometric.service';
import { uploadImageChunked } from '../services/chunkUpload.service';
import './CreateNewsScreen.css';

const API_URL = 'https://api-doriga.onrender.com/api';
const BACKEND_URL = 'https://api-doriga.onrender.com';

type PendingAction =
  | { type: 'create' }
  | { type: 'edit' }
  | { type: 'delete'; noticiaId: number };

const ManageNewsScreen: React.FC = () => {
  const history = useHistory();
  const location = useLocation();

  const [noticias, setNoticias] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userData, setUserData] = useState<any>(null);

  // Estados del Modal (Crear / Editar)
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState({
    titulo: '',
    contenido: '',
    categoria: 'Tecnología',
    destacada: false,
    imagen: ''
  });

  // Estados de firma (Huella vs PIN) para Crear, Editar y Eliminar
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [showAuthChoice, setShowAuthChoice] = useState(false);
  const [showPinAlert, setShowPinAlert] = useState(false);

  // Alertas
  const [alertInfo, setAlertInfo] = useState({ isOpen: false, header: '', message: '' });
  const [deleteAlert, setDeleteAlert] = useState({
    isOpen: false,
    noticiaId: null as number | null,
    noticiaTitulo: ''
  });

  const getImageUrl = (ruta: string) => {
    if (!ruta) return undefined;
    if (ruta.startsWith('http') || ruta.startsWith('data:image')) return ruta;
    return `${BACKEND_URL}${ruta.startsWith('/') ? '' : '/'}${ruta}`;
  };

  useEffect(() => {
    verificarAccesoYCargar();
  }, [location.key]);

  const verificarAccesoYCargar = async () => {
    const { value: userStr } = await Preferences.get({ key: 'user' });
    if (!userStr) {
      history.replace('/login');
      return;
    }

    const user = JSON.parse(userStr);
    if ((user.tipo || '').toLowerCase() !== 'admin') {
      history.replace('/home');
      return;
    }

    setUserData(user);
    cargarNoticias();
  };

  const getHeaders = async () => {
    const { value: token } = await Preferences.get({ key: 'token' });
    return { headers: { Authorization: `Bearer ${token}` } };
  };

  const cargarNoticias = async () => {
    setLoading(true);
    try {
      const config = await getHeaders();
      const response = await axios.get(`${API_URL}/noticias`, config);
      const lista = Array.isArray(response.data)
        ? response.data
        : response.data?.noticias || [];
      setNoticias(lista);
    } catch (error: any) {
      setAlertInfo({
        isOpen: true,
        header: 'Error',
        message: error.response?.data?.message || 'No se pudieron cargar las noticias.'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCreateModal = () => {
    setEditingId(null);
    setFormData({
      titulo: '',
      contenido: '',
      categoria: 'Tecnología',
      destacada: false,
      imagen: ''
    });
    setShowModal(true);
  };

  const handleOpenEditModal = (noticia: any) => {
    setEditingId(noticia.id);
    setFormData({
      titulo: noticia.titulo || '',
      contenido: noticia.contenido || '',
      categoria: noticia.categoria || 'Tecnología',
      destacada: Boolean(noticia.destacada),
      imagen: noticia.imagen || ''
    });
    setShowModal(true);
  };

  const seleccionarImagen = async (source: CameraSource) => {
    try {
      const image = await Camera.getPhoto({
        quality: 80,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source
      });
      if (image.dataUrl) {
        setFormData((prev) => ({ ...prev, imagen: image.dataUrl! }));
      }
    } catch (e) {
      console.log('Selección de imagen cancelada', e);
    }
  };

  // Paso 1 (Crear / Editar): Valida campos y abre selector de firma
  const iniciarGuardado = () => {
    if (!formData.titulo.trim() || !formData.contenido.trim() || !formData.categoria) {
      setAlertInfo({
        isOpen: true,
        header: 'Campos vacíos',
        message: 'Completa el título, categoría y contenido de la noticia.'
      });
      return;
    }

    setPendingAction({ type: editingId ? 'edit' : 'create' });
    setShowAuthChoice(true);
  };

  // Paso 1 (Eliminar): Tras confirmar en la alerta, abre selector de firma
  const iniciarEliminacion = () => {
    if (!deleteAlert.noticiaId) return;
    const idEliminar = deleteAlert.noticiaId;
    setDeleteAlert({ isOpen: false, noticiaId: null, noticiaTitulo: '' });
    setPendingAction({ type: 'delete', noticiaId: idEliminar });
    setShowAuthChoice(true);
  };

  // Paso 2A: Autenticación con Huella Digital
  const autenticarConHuella = async () => {
    const descripcion =
      pendingAction?.type === 'delete'
        ? 'Verifica tu huella para autorizar la eliminación de la noticia'
        : pendingAction?.type === 'edit'
        ? 'Verifica tu huella para autorizar la modificación de la noticia'
        : 'Verifica tu huella para autorizar la publicación de la noticia';

    const success = await authenticateBiometric('Firma de Autoría', descripcion);

    if (success) {
      await ejecutarAccionPendiente();
    } else {
      setPendingAction(null);
      setAlertInfo({
        isOpen: true,
        header: 'Firma Rechazada',
        message: 'Autenticación biométrica cancelada o fallida. No se realizaron cambios.'
      });
    }
  };

  // Paso 2B: Autenticación con PIN
  const verificarPinYEjecutar = async (pinIngresado: string) => {
    if (!pinIngresado) {
      setPendingAction(null);
      setAlertInfo({
        isOpen: true,
        header: 'PIN Requerido',
        message: 'Debes ingresar tu PIN para autorizar esta acción.'
      });
      return;
    }

    setSaving(true);
    try {
      await axios.post(`${API_URL}/usuarios/login`, {
        email: userData?.email,
        pin: pinIngresado
      });

      await ejecutarAccionPendiente();
    } catch (error) {
      setSaving(false);
      setPendingAction(null);
      setAlertInfo({
        isOpen: true,
        header: 'Firma Rechazada',
        message: 'El PIN ingresado es incorrecto. No se realizaron cambios.'
      });
    }
  };

  // Paso 3: Ejecuta Crear, Editar o Eliminar una vez firmada la acción
  const ejecutarAccionPendiente = async () => {
    if (!pendingAction) return;

    setSaving(true);
    try {
      const { value: token } = await Preferences.get({ key: 'token' });
      const config = { headers: { Authorization: `Bearer ${token}` } };

      if (pendingAction.type === 'delete') {
        await axios.delete(`${API_URL}/noticias/delete/${pendingAction.noticiaId}`, config);
        setAlertInfo({
          isOpen: true,
          header: '¡Eliminada!',
          message: 'La noticia ha sido eliminada correctamente.'
        });
      } else {
        let imagenFinal = formData.imagen.trim();

        if (imagenFinal.startsWith('data:image') && token && userData?.id) {
          imagenFinal = await uploadImageChunked(
            imagenFinal,
            userData.id,
            token,
            () => {}
          );
        }

        const payload = {
          titulo: formData.titulo.trim(),
          contenido: formData.contenido.trim(),
          categoria: formData.categoria,
          destacada: formData.destacada,
          imagen: imagenFinal || null,
          autor_id: userData?.id
        };

        if (pendingAction.type === 'edit' && editingId) {
          await axios.put(`${API_URL}/noticias/update/${editingId}`, payload, config);
          setAlertInfo({
            isOpen: true,
            header: '¡Actualizada!',
            message: 'La noticia se modificó correctamente.'
          });
        } else {
          await axios.post(`${API_URL}/noticias/crear`, payload, config);
          setAlertInfo({
            isOpen: true,
            header: '¡Creada!',
            message: 'La noticia se publicó con éxito.'
          });
        }

        setShowModal(false);
      }

      setPendingAction(null);
      await cargarNoticias();
    } catch (error: any) {
      setAlertInfo({
        isOpen: true,
        header: 'Error',
        message: error.response?.data?.message || error.message || 'Error al procesar la operación.'
      });
    } finally {
      setSaving(false);
      setPendingAction(null);
    }
  };

  const getBadgeColor = (categoria: string) => {
    switch (categoria) {
      case 'Tecnología':
        return 'primary';
      case 'Economía':
        return 'success';
      case 'Política':
        return 'danger';
      default:
        return 'medium';
    }
  };

  const lightItemStyle: React.CSSProperties = {
    '--background': '#f1f5f9',
    '--color': '#1e293b',
    borderRadius: '10px',
    marginBottom: '12px'
  } as React.CSSProperties;

  const lightInputStyle: React.CSSProperties = {
    '--color': '#1e293b',
    '--placeholder-color': '#94a3b8'
  } as React.CSSProperties;

  return (
    <IonPage style={{ backgroundColor: '#f8fafc', color: '#1e293b' }}>
      <IonHeader className="ion-no-border">
        <IonToolbar
          className="create-toolbar"
          style={{
            '--background': '#ffffff',
            '--color': '#1e293b',
            borderBottom: '1px solid #e2e8f0'
          } as React.CSSProperties}
        >
          <IonButtons slot="start">
            <IonBackButton defaultHref="/home" className="back-btn" style={{ color: '#1e293b' }} />
          </IonButtons>
          <IonTitle className="create-title" style={{ color: '#1e293b', fontWeight: 'bold' }}>
            Gestión de Noticias
          </IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={handleOpenCreateModal}>
              <IonIcon icon={addOutline} style={{ fontSize: '26px', color: '#2563EB' }} />
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>

      <IonContent
        className="create-content"
        style={{ padding: '10px', '--background': '#f8fafc', '--color': '#1e293b' } as React.CSSProperties}
      >
        {loading ? (
          <div style={{ textAlign: 'center', marginTop: '50px' }}>
            <IonSpinner name="crescent" color="primary" />
          </div>
        ) : noticias.length === 0 ? (
          <div style={{ textAlign: 'center', marginTop: '50px', color: '#64748b' }}>
            No hay noticias registradas.
          </div>
        ) : (
          noticias.map((n) => (
            <IonCard
              key={n.id}
              style={{
                margin: '10px',
                borderRadius: '12px',
                backgroundColor: '#ffffff',
                color: '#1e293b',
                boxShadow: '0 2px 10px rgba(0,0,0,0.06)'
              }}
            >
              {n.imagen && (
                <img
                  src={getImageUrl(n.imagen)}
                  alt={n.titulo}
                  style={{ width: '100%', height: '130px', objectFit: 'cover' }}
                />
              )}
              <IonCardHeader style={{ paddingBottom: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <IonBadge color={getBadgeColor(n.categoria)}>{n.categoria || 'General'}</IonBadge>
                  {(n.destacada === 1 || n.destacada === true) && (
                    <IonBadge color="warning" style={{ color: '#1e293b' }}>
                      <IonIcon icon={star} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                      Destacada
                    </IonBadge>
                  )}
                </div>
                <IonCardTitle style={{ fontSize: '1.05rem', fontWeight: 'bold', color: '#1e293b' }}>
                  {n.titulo}
                </IonCardTitle>
                <IonCardSubtitle style={{ color: '#64748b', fontSize: '0.8rem', marginTop: '4px' }}>
                  ID #{n.id} •{' '}
                  {n.fecha_publicacion
                    ? new Date(n.fecha_publicacion).toLocaleDateString('es-MX')
                    : 'Sin fecha'}
                </IonCardSubtitle>
              </IonCardHeader>

              <IonCardContent style={{ paddingTop: '4px' }}>
                <p style={{ color: '#475569', fontSize: '0.85rem', marginBottom: '10px' }}>
                  {n.contenido?.length > 90 ? `${n.contenido.substring(0, 90)}...` : n.contenido}
                </p>

                <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #f1f5f9', paddingTop: '6px' }}>
                  <IonButton fill="clear" color="warning" onClick={() => handleOpenEditModal(n)}>
                    <IonIcon icon={createOutline} slot="start" />
                    Editar
                  </IonButton>
                  <IonButton
                    fill="clear"
                    color="danger"
                    onClick={() =>
                      setDeleteAlert({ isOpen: true, noticiaId: n.id, noticiaTitulo: n.titulo })
                    }
                  >
                    <IonIcon icon={trashOutline} slot="start" />
                    Eliminar
                  </IonButton>
                </div>
              </IonCardContent>
            </IonCard>
          ))
        )}

        {/* MODAL CREAR / EDITAR NOTICIA */}
        <IonModal
          isOpen={showModal}
          onDidDismiss={() => setShowModal(false)}
          initialBreakpoint={0.9}
          breakpoints={[0, 0.9, 1]}
          style={{ '--background': '#ffffff', '--color': '#1e293b' } as React.CSSProperties}
        >
          <IonHeader className="ion-no-border">
            <IonToolbar
              style={{
                '--background': '#ffffff',
                '--color': '#1e293b',
                borderBottom: '1px solid #e2e8f0'
              } as React.CSSProperties}
            >
              <IonTitle style={{ color: '#1e293b', fontWeight: 'bold' }}>
                {editingId ? 'Editar Noticia' : 'Nueva Noticia'}
              </IonTitle>
              <IonButtons slot="end">
                <IonButton onClick={() => setShowModal(false)} style={{ '--color': '#2563EB' } as React.CSSProperties}>
                  Cerrar
                </IonButton>
              </IonButtons>
            </IonToolbar>
          </IonHeader>

          <IonContent
            className="ion-padding"
            style={{ '--background': '#ffffff', '--color': '#1e293b' } as React.CSSProperties}
          >
            <div className="form-container">
              <IonLabel className="form-label" style={{ color: '#334155', fontWeight: 600 }}>
                Título
              </IonLabel>
              <IonItem className="custom-input" lines="none" style={lightItemStyle}>
                <IonInput
                  placeholder="Título de la noticia"
                    maxlength={50}
                  value={formData.titulo}
                  style={lightInputStyle}
                  onIonInput={(e) => setFormData({ ...formData, titulo: e.detail.value! })}
                />
              </IonItem>

              <IonLabel className="form-label" style={{ color: '#334155', fontWeight: 600 }}>
                Categoría
              </IonLabel>
              <IonItem className="custom-input" lines="none" style={lightItemStyle}>
                <IonSelect
                  value={formData.categoria}
                  style={{ color: '#1e293b', width: '100%' }}
                  onIonChange={(e) => setFormData({ ...formData, categoria: e.detail.value })}
                  interface="popover"
                >
                  <IonSelectOption value="Tecnología">Tecnología</IonSelectOption>
                  <IonSelectOption value="Economía">Economía</IonSelectOption>
                  <IonSelectOption value="Política">Política</IonSelectOption>
                </IonSelect>
              </IonItem>

              <IonLabel className="form-label" style={{ color: '#334155', fontWeight: 600 }}>
                URL de Imagen
              </IonLabel>
              <IonItem className="custom-input" lines="none" style={lightItemStyle}>
                <IonInput
                  type="text"
                  placeholder="https://... o selecciona desde galería"
                  value={formData.imagen.startsWith('data:image') ? 'Imagen local seleccionada' : formData.imagen}
                  style={lightInputStyle}
                  onIonInput={(e) => setFormData({ ...formData, imagen: e.detail.value! })}
                />
              </IonItem>

              <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                <IonButton
                  size="small"
                  fill="outline"
                  onClick={() => seleccionarImagen(CameraSource.Camera)}
                >
                  <IonIcon icon={cameraOutline} slot="start" />
                  Cámara
                </IonButton>
                <IonButton
                  size="small"
                  fill="outline"
                  onClick={() => seleccionarImagen(CameraSource.Photos)}
                >
                  <IonIcon icon={folderOpenOutline} slot="start" />
                  Galería
                </IonButton>
              </div>

              {formData.imagen && (
                <div style={{ marginBottom: '12px' }}>
                  <img
                    src={getImageUrl(formData.imagen)}
                    alt="Vista previa"
                    style={{ width: '100%', height: '120px', objectFit: 'cover', borderRadius: '8px' }}
                  />
                </div>
              )}

              <IonLabel className="form-label" style={{ color: '#334155', fontWeight: 600 }}>
                Contenido
              </IonLabel>
              <IonItem className="custom-textarea" lines="none" style={lightItemStyle}>
                <IonTextarea
                  rows={5}
                  placeholder="Escribe el contenido completo..."
                  value={formData.contenido}
                  style={lightInputStyle}
                  onIonInput={(e) => setFormData({ ...formData, contenido: e.detail.value! })}
                />
              </IonItem>

              <IonItem lines="none" style={lightItemStyle}>
                <IonToggle
                  checked={formData.destacada}
                  onIonChange={(e) => setFormData({ ...formData, destacada: e.detail.checked })}
                >
                  <span style={{ color: '#1e293b', fontWeight: 500 }}>Marcar como destacada</span>
                </IonToggle>
              </IonItem>

              <IonButton
                expand="block"
                className="publish-btn"
                disabled={saving}
                style={{ '--background': '#2563EB', '--color': '#ffffff', marginTop: '16px' } as React.CSSProperties}
                onClick={iniciarGuardado}
              >
                {saving ? <IonSpinner name="dots" /> : editingId ? 'Guardar Cambios' : 'Crear Noticia'}
              </IonButton>
            </div>
          </IonContent>
        </IonModal>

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
              role: 'cancel',
              handler: () => {
                setPendingAction(null);
              }
            }
          ]}
        />

        {/* ALERTA PARA INGRESAR PIN */}
        <IonAlert
          isOpen={showPinAlert}
          onDidDismiss={() => setShowPinAlert(false)}
          header="Firma con PIN"
          message="Ingresa tu PIN de DorigaNews para autorizar esta operación."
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
                setPendingAction(null);
              }
            },
            {
              text: 'Autorizar',
              handler: (alertData) => {
                verificarPinYEjecutar(alertData.pin);
              }
            }
          ]}
        />

        {/* ALERTA CONFIRMAR ELIMINACIÓN */}
        <IonAlert
          isOpen={deleteAlert.isOpen}
          onDidDismiss={() => setDeleteAlert({ isOpen: false, noticiaId: null, noticiaTitulo: '' })}
          header="Confirmar Eliminación"
          message={`¿Estás seguro de eliminar la noticia "${deleteAlert.noticiaTitulo}"?`}
          buttons={[
            { text: 'Cancelar', role: 'cancel' },
            { text: 'Continuar y Firmar', role: 'destructive', handler: iniciarEliminacion }
          ]}
        />

        {/* ALERTA MENSAJES GENÉRICOS */}
        <IonAlert
          isOpen={alertInfo.isOpen}
          onDidDismiss={() => setAlertInfo({ ...alertInfo, isOpen: false })}
          header={alertInfo.header}
          message={alertInfo.message}
          buttons={['OK']}
        />
      </IonContent>
    </IonPage>
  );
};

export default ManageNewsScreen;