import { Redirect, Route, useHistory } from 'react-router-dom';
import React, { useEffect } from 'react';
import { Preferences } from '@capacitor/preferences';
import { IonApp, IonRouterOutlet, setupIonicReact } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import LoginScreen from './pages/LoginScreen';
import HomeScreen from './pages/HomeScreen';
import CreateNewsScreen from './pages/CreateNewsScreen';
import NewsDetailScreen from './pages/NewsDetailScreen';
import RegisterUserScreen from './pages/RegisterUserScreen';
import SupportChatScreen from './pages/SupportChatScreen';
import SupportListScreen from './pages/SupportListScreen';
import ManageNewsScreen from './pages/ManageNewsScreen';

/* Core CSS required for Ionic components to work properly */
import '@ionic/react/css/core.css';

/* Basic CSS for apps built with Ionic */
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';

/* Optional CSS utils that can be commented out */
import '@ionic/react/css/padding.css';
import '@ionic/react/css/float-elements.css';
import '@ionic/react/css/text-alignment.css';
import '@ionic/react/css/text-transformation.css';
import '@ionic/react/css/flex-utils.css';
import '@ionic/react/css/display.css';

/**
 * Ionic Dark Mode
 * -----------------------------------------------------
 * For more info, please see:
 * https://ionicframework.com/docs/theming/dark-mode
 */

/* import '@ionic/react/css/palettes/dark.always.css'; */
/* import '@ionic/react/css/palettes/dark.class.css'; */
// import '@ionic/react/css/palettes/dark.system.css';

/* Theme variables */
import './theme/variables.css';

setupIonicReact();

const WidgetDeepLinkHandler: React.FC = () => {
  const history = useHistory();

  useEffect(() => {
    const abrirNoticiaDesdeWidget = async (idDirecto?: string) => {
      let noticiaId = idDirecto;

      if (!noticiaId) {
        const { value } = await Preferences.get({ key: 'widget_noticia_id' });
        if (value) noticiaId = value;
      }

      if (noticiaId) {
        await Preferences.remove({ key: 'widget_noticia_id' });
        const { value: token } = await Preferences.get({ key: 'token' });
        if (token) {
          history.push(`/noticia/${noticiaId}`);
        } else {
          history.replace('/login');
        }
      }
    };

    // Caso 1: La app estaba cerrada (cold start)
    abrirNoticiaDesdeWidget();

    // Caso 2: La app ya estaba abierta en segundo plano
    const listener = (event: any) => {
      abrirNoticiaDesdeWidget(event.detail);
    };

    window.addEventListener('widgetOpenNoticia', listener);
    return () => window.removeEventListener('widgetOpenNoticia', listener);
  }, [history]);

  return null;
};

const App: React.FC = () => (
  <IonApp>
    <IonReactRouter>
      <WidgetDeepLinkHandler />
      <IonRouterOutlet>
        <Route exact path="/login" component={LoginScreen} />
        <Route exact path="/">
          <Redirect to="/login" />
        </Route>
        <Route exact path="/home" component={HomeScreen} />
        <Route exact path="/crear-noticia" component={CreateNewsScreen} />
        <Route exact path="/noticia/:id" component={NewsDetailScreen} />
        <Route exact path="/registrar-usuario" component={RegisterUserScreen} />
        <Route exact path="/soporte" component={SupportListScreen} />
        <Route exact path="/soporte/chat/:id" component={SupportChatScreen} />
        <Route exact path="/gestionar-noticias" component={ManageNewsScreen} />
      </IonRouterOutlet>
    </IonReactRouter>
  </IonApp>
);

export default App;
