import React, { useState, useEffect, useRef } from "react";
import {
  IonPage,
  IonHeader,
  IonToolbar,
  IonContent,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardContent,
  IonSpinner,
  IonFab,
  IonFabButton,
  IonIcon,
  IonButtons,
  IonButton,
  IonChip,
  IonLabel,
  IonSearchbar,
  IonPopover,
  IonList,
  IonItem,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonRefresher,
  IonRefresherContent,
  RefresherEventDetail,
} from "@ionic/react";
import {
  add,
  personAddOutline,
  logOutOutline,
  chatbubblesOutline,
  menuOutline,
  newspaperOutline,
  star,
} from "ionicons/icons";
import { useHistory, useLocation } from "react-router-dom";
import axios from "axios";
import { Preferences } from "@capacitor/preferences";
import "./HomeScreen.css";

const API_URL = "https://api-doriga.onrender.com/api";
const PAGE_LIMIT = 10;

const HomeScreen: React.FC = () => {
  const history = useHistory();
  const location = useLocation();

  const [noticias, setNoticias] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(true);

  const [userRole, setUserRole] = useState<string>("");
  const [userInitials, setUserInitials] = useState<string>("U");
  const [categoriaActiva, setCategoriaActiva] = useState<string>("Todas");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const isFirstRender = useRef(true);

  const categorias = ["Todas", "Destacadas", "Política", "Tecnología", "Economía"];

  const getImageUrl = (ruta: string) => {
    if (!ruta) return undefined;
    if (ruta.startsWith("http") || ruta.startsWith("data:image")) return ruta;
    return `https://api-doriga.onrender.com${ruta.startsWith("/") ? "" : "/"}${ruta}`;
  };

  useEffect(() => {
    cargarDatosIniciales();
  }, [location.key]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const timer = setTimeout(() => {
      const termino = searchQuery.trim();
      if (!termino) {
        cargarNoticiasPaginadas(1, true);
      } else {
        buscarNoticiasElasticsearch(termino);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const cargarDatosIniciales = async () => {
    try {
      const { value: userStr } = await Preferences.get({ key: "user" });
      if (userStr) {
        const user = JSON.parse(userStr);
        setUserRole(user.tipo ? user.tipo.substring(0, 6) : "Lector");

        if (user.nombre) {
          const names = user.nombre.trim().split(" ");
          const initials = names.length > 1 ? names[0][0] + names[1][0] : names[0][0];
          setUserInitials(initials.toUpperCase());
        }
      }
    } catch (error) {
      console.error("Error leyendo perfil:", error);
    }

    if (searchQuery.trim()) {
      await buscarNoticiasElasticsearch(searchQuery.trim());
    } else {
      await cargarNoticiasPaginadas(1, true);
    }
  };

  const cargarNoticiasPaginadas = async (paginaDestino: number, reiniciar = false) => {
    if (reiniciar) {
      setLoading(true);
    } else {
      setLoadingMore(true);
    }

    try {
      const { value: token } = await Preferences.get({ key: "token" });

      const response = await axios.get(`${API_URL}/noticias`, {
        params: { page: paginaDestino, limit: PAGE_LIMIT },
        headers: { Authorization: `Bearer ${token}` },
      });

      const listaNueva = Array.isArray(response.data)
        ? response.data
        : response.data?.noticias || [];

      if (reiniciar) {
        setNoticias(listaNueva);
      } else {
        setNoticias((prev) => {
          const idsExistentes = new Set(prev.map((item) => item.id));
          const sinDuplicados = listaNueva.filter((item: any) => !idsExistentes.has(item.id));
          return [...prev, ...sinDuplicados];
        });
      }

      setPage(paginaDestino);
      setHasMore(listaNueva.length === PAGE_LIMIT);
    } catch (error) {
      console.error("Error cargando noticias:", error);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const buscarNoticiasElasticsearch = async (query: string) => {
    setLoading(true);
    setHasMore(false);
    try {
      const { value: token } = await Preferences.get({ key: "token" });

      const response = await axios.get(`${API_URL}/noticias/buscar/search`, {
        params: { q: query },
        headers: { Authorization: `Bearer ${token}` },
      });

      const resultados = Array.isArray(response.data) ? response.data : [];
      setNoticias(resultados);
    } catch (error) {
      console.error("Error buscando en Elasticsearch:", error);
      setNoticias([]);
    } finally {
      setLoading(false);
    }
  };

  const handleInfiniteScroll = async (ev: CustomEvent<void>) => {
    const target = ev.target as HTMLIonInfiniteScrollElement;
    if (!hasMore || searchQuery.trim() !== "" || loadingMore) {
      target.complete();
      return;
    }

    await cargarNoticiasPaginadas(page + 1, false);
    target.complete();
  };

  const handleRefresh = async (ev: CustomEvent<RefresherEventDetail>) => {
    if (searchQuery.trim()) {
      await buscarNoticiasElasticsearch(searchQuery.trim());
    } else {
      await cargarNoticiasPaginadas(1, true);
    }
    (ev.target as HTMLIonRefresherElement).complete();
  };

  const handleLogout = async () => {
    await Preferences.remove({ key: "token" });
    await Preferences.remove({ key: "user" });
    history.replace("/login");
  };

  const noticiasFiltradas =
    categoriaActiva === "Todas"
      ? noticias
      : categoriaActiva === "Destacadas"
      ? noticias.filter((n) => n.destacada === 1 || n.destacada === true)
      : noticias.filter(
          (n) => n.categoria?.toLowerCase() === categoriaActiva.toLowerCase()
        );

  useEffect(() => {
    if (
      !loading &&
      !loadingMore &&
      hasMore &&
      searchQuery.trim() === "" &&
      categoriaActiva !== "Todas" &&
      noticiasFiltradas.length < 4
    ) {
      cargarNoticiasPaginadas(page + 1, false);
    }
  }, [categoriaActiva, noticias, loading, loadingMore, hasMore, searchQuery]);

  return (
    <IonPage style={{ backgroundColor: "#F8FAFC", color: "#1E293B" }}>
      <IonHeader className="ion-no-border">
        <IonToolbar className="home-toolbar">
          <div slot="start" className="profile-container">
            <div className="avatar-circle">{userInitials}</div>
            <div className="role-badge">{userRole}</div>
          </div>

          <IonSearchbar
            className="home-searchbar"
            placeholder="Buscar noticias..."
            value={searchQuery}
            debounce={0}
            onIonInput={(e) => setSearchQuery(e.detail.value ?? "")}
            onIonClear={() => setSearchQuery("")}
          />

          <IonButtons slot="end">
            <IonButton id="home-menu-trigger" className="header-menu-btn">
              <IonIcon icon={menuOutline} style={{ fontSize: "26px", color: "#1E293B" }} />
            </IonButton>
          </IonButtons>
        </IonToolbar>

        <IonPopover
          trigger="home-menu-trigger"
          triggerAction="click"
          dismissOnSelect={true}
          side="bottom"
          alignment="end"
          className="home-menu-popover"
        >
          <IonContent className="menu-popover-content">
            <IonList lines="none" className="menu-popover-list">
              <IonItem
                button
                detail={false}
                className="menu-popover-item"
                onClick={() => history.push("/soporte")}
              >
                <IonIcon
                  icon={chatbubblesOutline}
                  slot="start"
                  style={{ color: "#2563EB", fontSize: "20px", marginRight: "12px" }}
                />
                <IonLabel>Soporte Técnico</IonLabel>
              </IonItem>

              {userRole.toLowerCase() === "admin" && (
                <>
                  <IonItem
                    button
                    detail={false}
                    className="menu-popover-item"
                    onClick={() => history.push("/registrar-usuario")}
                  >
                    <IonIcon
                      icon={personAddOutline}
                      slot="start"
                      style={{ color: "#1E293B", fontSize: "20px", marginRight: "12px" }}
                    />
                    <IonLabel>Gestionar Usuarios</IonLabel>
                  </IonItem>

                  <IonItem
                    button
                    detail={false}
                    className="menu-popover-item"
                    onClick={() => history.push("/gestionar-noticias")}
                  >
                    <IonIcon
                      icon={newspaperOutline}
                      slot="start"
                      style={{ color: "#2563EB", fontSize: "20px", marginRight: "12px" }}
                    />
                    <IonLabel>Gestionar Noticias</IonLabel>
                  </IonItem>
                </>
              )}

              <IonItem
                button
                detail={false}
                className="menu-popover-item menu-item-logout"
                onClick={handleLogout}
              >
                <IonIcon
                  icon={logOutOutline}
                  slot="start"
                  style={{ color: "#EF4444", fontSize: "20px", marginRight: "12px" }}
                />
                <IonLabel style={{ color: "#EF4444", fontWeight: 600 }}>
                  Cerrar Sesión
                </IonLabel>
              </IonItem>
            </IonList>
          </IonContent>
        </IonPopover>
      </IonHeader>

      <IonContent className="home-content">
        <IonRefresher slot="fixed" onIonRefresh={handleRefresh}>
          <IonRefresherContent pullingText="Desliza para actualizar..." refreshingSpinner="crescent" />
        </IonRefresher>

        <div className="categories-scroll">
          {categorias.map((cat) => (
            <IonChip
              key={cat}
              className={categoriaActiva === cat ? "chip-active" : "chip-inactive"}
              onClick={() => setCategoriaActiva(cat)}
            >
              <IonLabel>{cat}</IonLabel>
            </IonChip>
          ))}
        </div>

        {loading ? (
          <div className="loading-container">
            <IonSpinner name="crescent" color="primary" />
          </div>
        ) : noticiasFiltradas.length === 0 ? (
          <div className="empty-feed-message">
            {searchQuery.trim()
              ? `No se encontraron noticias para "${searchQuery}".`
              : "No hay noticias disponibles en esta categoría."}
          </div>
        ) : (
          <div className="feed-container">
            {noticiasFiltradas.map((noticia) => {
              const esDestacada = noticia.destacada === 1 || noticia.destacada === true;

              return (
                <IonCard
                  key={noticia.id}
                  className="news-card"
                  onClick={() => history.push(`/noticia/${noticia.id}`)}
                >
                  <div className="news-image-container">
                    {noticia.imagen ? (
                      <img src={getImageUrl(noticia.imagen)} alt="Portada" className="news-image" />
                    ) : (
                      <div className="news-image-placeholder">Imagen de portada</div>
                    )}
                  </div>

                  <IonCardHeader className="news-header">
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                        marginBottom: "8px",
                      }}
                    >
                      <div className="news-category-badge" style={{ marginBottom: 0 }}>
                        {noticia.categoria || "General"}
                      </div>

                      {esDestacada && (
                        <span
                          style={{
                            backgroundColor: "#FEF3C7",
                            color: "#B45309",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            padding: "4px 10px",
                            borderRadius: "12px",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                          }}
                        >
                          <IonIcon icon={star} style={{ fontSize: "12px", color: "#D97706" }} />
                          Destacada
                        </span>
                      )}
                    </div>

                    <IonCardTitle className="news-title">{noticia.titulo}</IonCardTitle>
                  </IonCardHeader>

                  <IonCardContent className="news-footer">
                    <div className="news-meta">
                      {noticia.fecha_publicacion
                        ? new Date(noticia.fecha_publicacion).toLocaleDateString("es-ES", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })
                        : new Date().toLocaleDateString("es-ES", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}{" "}
                      - {noticia.nombre_autor || "DorigaNews"}
                    </div>
                  </IonCardContent>
                </IonCard>
              );
            })}
          </div>
        )}

        <IonInfiniteScroll
          onIonInfinite={handleInfiniteScroll}
          threshold="100px"
          disabled={!hasMore || searchQuery.trim() !== ""}
        >
          <IonInfiniteScrollContent
            loadingSpinner="crescent"
          />
        </IonInfiniteScroll>

        {(userRole.toLowerCase() === "admin" || userRole.toLowerCase() === "reportero") && (
          <IonFab vertical="bottom" horizontal="end" slot="fixed">
            <IonFabButton
              onClick={() => history.push("/crear-noticia")}
              className="fab-button"
            >
              <IonIcon icon={add} />
            </IonFabButton>
          </IonFab>
        )}
      </IonContent>
    </IonPage>
  );
};

export default HomeScreen;