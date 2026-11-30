import React, { useState, useEffect } from 'react';
import {
  IonPage, IonHeader, IonToolbar, IonTitle, IonContent,
  IonButtons, IonBackButton, IonList, IonItem, IonLabel,
  IonBadge, IonFab, IonFabButton, IonIcon, IonModal,
  IonButton, IonInput, IonTextarea, IonSpinner
} from '@ionic/react';
import { addOutline, chatbubbleEllipsesOutline, closeOutline } from 'ionicons/icons';
import { useHistory, useLocation } from 'react-router-dom';
import axios from 'axios';
import { Preferences } from '@capacitor/preferences';

const API_URL = 'https://api-doriga.onrender.com/api';

interface Reporte {
  id: number;
  asunto: string;
  estado: 'Pendiente' | 'En proceso' | 'Resuelto';
  fecha_creacion: string;
  fecha_actualizacion: string;
}

const SupportListScreen: React.FC = () => {
  const [reportes, setReportes] = useState<Reporte[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [asunto, setAsunto] = useState('');
  const [mensajeInicial, setMensajeInicial] = useState('');
  const [creating, setCreating] = useState(false);

  const history = useHistory();
  const location = useLocation();

  useEffect(() => {
    cargarReportes();
  }, [location.key]);

  const cargarReportes = async () => {
    setLoading(true);
    try {
      const { value: userStr } = await Preferences.get({ key: 'user' });
      const { value: token } = await Preferences.get({ key: 'token' });

      if (userStr && token) {
        const user = JSON.parse(userStr);
        const res = await axios.get(`${API_URL}/soporte/mis-reportes/${user.id}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setReportes(Array.isArray(res.data) ? res.data : []);
      }
    } catch (error) {
      console.error('Error al cargar reportes:', error);
    } finally {
      setLoading(false);
    }
  };

  const crearNuevoReporte = async () => {
    if (!asunto.trim() || !mensajeInicial.trim()) return;
    setCreating(true);

    try {
      const { value: userStr } = await Preferences.get({ key: 'user' });
      const { value: token } = await Preferences.get({ key: 'token' });

      if (userStr && token) {
        const user = JSON.parse(userStr);
        const res = await axios.post(
          `${API_URL}/soporte`,
          {
            usuario_id: user.id,
            asunto: asunto.trim(),
            mensaje: mensajeInicial.trim()
          },
          { headers: { Authorization: `Bearer ${token}` } }
        );

        setAsunto('');
        setMensajeInicial('');
        setShowModal(false);

        history.push(`/soporte/chat/${res.data.reporte_id}`);
      }
    } catch (error) {
      console.error('Error al crear reporte:', error);
    } finally {
      setCreating(false);
    }
  };

  const getBadgeColor = (estado: string) => {
    switch (estado) {
      case 'Pendiente':
        return 'warning';
      case 'En proceso':
        return 'primary';
      case 'Resuelto':
        return 'success';
      default:
        return 'medium';
    }
  };

  return (
    <IonPage style={{ backgroundColor: '#f8fafc', color: '#1e293b' }}>
      <IonHeader className="ion-no-border">
        <IonToolbar style={{ '--background': '#ffffff', '--color': '#1e293b', borderBottom: '1px solid #e2e8f0' } as React.CSSProperties}>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/home" style={{ color: '#1e293b' }} />
          </IonButtons>
          <IonTitle style={{ fontWeight: 'bold', color: '#1e293b' }}>Mis Reportes y Soporte</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="ion-padding" style={{ '--background': '#f8fafc', '--color': '#1e293b' } as React.CSSProperties}>
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '40px' }}>
            <IonSpinner name="dots" color="primary" />
          </div>
        ) : reportes.length === 0 ? (
          <div style={{ textAlign: 'center', marginTop: '60px', color: '#64748b' }}>
            <IonIcon icon={chatbubbleEllipsesOutline} style={{ fontSize: '48px', marginBottom: '12px', color: '#2563eb' }} />
            <h3 style={{ color: '#1e293b', fontWeight: 'bold' }}>No tienes reportes activos</h3>
            <p>Presiona el botón "+" para iniciar una consulta o reportar un problema.</p>
          </div>
        ) : (
          <IonList lines="none" style={{ background: 'transparent', padding: 0 }}>
            {reportes.map((rep) => (
              <IonItem
                key={rep.id}
                button
                detail
                onClick={() => history.push(`/soporte/chat/${rep.id}`)}
                style={{
                  '--background': '#ffffff',
                  '--color': '#1e293b',
                  '--detail-icon-color': '#64748b',
                  borderRadius: '12px',
                  marginBottom: '10px',
                  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)'
                } as React.CSSProperties}
              >
                <IonLabel>
                  <p style={{ fontSize: '12px', color: '#64748b' }}>Ticket #{rep.id}</p>
                  <h2 style={{ fontWeight: 'bold', color: '#1e293b' }}>{rep.asunto}</h2>
                  <p style={{ fontSize: '12px', color: '#64748b' }}>
                    Actualizado: {new Date(rep.fecha_actualizacion).toLocaleDateString('es-MX', {
                      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
                    })}
                  </p>
                </IonLabel>
                <IonBadge slot="end" color={getBadgeColor(rep.estado)}>
                  {rep.estado}
                </IonBadge>
              </IonItem>
            ))}
          </IonList>
        )}

        {/* Botón flotante para crear nuevo reporte */}
        <IonFab vertical="bottom" horizontal="end" slot="fixed">
          <IonFabButton
            onClick={() => setShowModal(true)}
            style={{ '--background': '#2563eb', '--color': '#ffffff' } as React.CSSProperties}
          >
            <IonIcon icon={addOutline} />
          </IonFabButton>
        </IonFab>

        {/* Modal para Nuevo Reporte */}
        <IonModal
          isOpen={showModal}
          onDidDismiss={() => setShowModal(false)}
          style={{ '--background': '#ffffff', '--color': '#1e293b' } as React.CSSProperties}
        >
          <IonHeader className="ion-no-border">
            <IonToolbar style={{ '--background': '#ffffff', '--color': '#1e293b', borderBottom: '1px solid #e2e8f0' } as React.CSSProperties}>
              <IonTitle style={{ fontWeight: 'bold', color: '#1e293b' }}>Nuevo Reporte</IonTitle>
              <IonButtons slot="end">
                <IonButton onClick={() => setShowModal(false)} style={{ '--color': '#1e293b' } as React.CSSProperties}>
                  <IonIcon icon={closeOutline} />
                </IonButton>
              </IonButtons>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding" style={{ '--background': '#ffffff', '--color': '#1e293b' } as React.CSSProperties}>
            <IonItem
              lines="none"
              style={{
                '--background': '#f1f5f9',
                '--color': '#1e293b',
                borderRadius: '10px',
                padding: '4px 8px'
              } as React.CSSProperties}
            >
              <IonInput
                label="Asunto del reporte"
                labelPlacement="stacked"
                placeholder="Ej. Error al publicar una noticia"
                value={asunto}
                style={{ '--color': '#1e293b', '--placeholder-color': '#94a3b8' } as React.CSSProperties}
                onIonInput={(e) => setAsunto(e.detail.value ?? '')}
              />
            </IonItem>

            <IonItem
              lines="none"
              style={{
                marginTop: '16px',
                '--background': '#f1f5f9',
                '--color': '#1e293b',
                borderRadius: '10px',
                padding: '4px 8px'
              } as React.CSSProperties}
            >
              <IonTextarea
                label="Describe tu queja o problema"
                labelPlacement="stacked"
                rows={5}
                placeholder="Detalla qué sucedió para que un administrador pueda ayudarte..."
                value={mensajeInicial}
                style={{ '--color': '#1e293b', '--placeholder-color': '#94a3b8' } as React.CSSProperties}
                onIonInput={(e) => setMensajeInicial(e.detail.value ?? '')}
              />
            </IonItem>

            <IonButton
              expand="block"
              style={{
                marginTop: '24px',
                '--background': '#2563eb',
                '--color': '#ffffff',
                '--border-radius': '10px',
                fontWeight: 'bold'
              } as React.CSSProperties}
              onClick={crearNuevoReporte}
              disabled={!asunto.trim() || !mensajeInicial.trim() || creating}
            >
              {creating ? <IonSpinner name="crescent" /> : 'Iniciar Chat de Soporte'}
            </IonButton>
          </IonContent>
        </IonModal>
      </IonContent>
    </IonPage>
  );
};

export default SupportListScreen;