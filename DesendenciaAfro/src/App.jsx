import React, { useEffect, useMemo, useState } from "react";
import { mongoService } from "./services/mongoService";
import "./dashboard.css";

const AUTH_API = "/.netlify/functions/login";
const ADMIN_SECRET_KEY = "mongoAdminLocalSecret";
const EMPTY_AUTH = {
  nombre: "",
  email: "",
  password: "",
  telefono: "",
  direccion: "",
};
const DEFAULT_DOCUMENT = '{\n  "nombre": "Ejemplo",\n  "activo": true\n}';

function App() {
  const [mode, setMode] = useState("login");
  const [authForm, setAuthForm] = useState(EMPTY_AUTH);
  const [adminSecret, setAdminSecret] = useState(
    () => window.sessionStorage.getItem(ADMIN_SECRET_KEY) || "",
  );
  const [user, setUser] = useState(() => {
    const saved = window.localStorage.getItem("mongoDemoUser");
    try {
      return saved ? JSON.parse(saved) : null;
    } catch {
      window.localStorage.removeItem("mongoDemoUser");
      return null;
    }
  });
  const [token, setToken] = useState(
    () => window.localStorage.getItem("token") || "",
  );
  const [collections, setCollections] = useState([]);
  const [selectedCollection, setSelectedCollection] = useState("");
  const [newCollection, setNewCollection] = useState("");
  const [documents, setDocuments] = useState([]);
  const [documentJson, setDocumentJson] = useState(DEFAULT_DOCUMENT);
  const [editingId, setEditingId] = useState("");
  const [status, setStatus] = useState({
    kind: "info",
    text: "Conecta una cuenta o una clave administrativa para empezar.",
  });

  const hasAccess = Boolean(adminSecret || token);

  async function loadCollections() {
    try {
      const result = await mongoService.getCollections();
      const nextCollections = result.collections || [];
      setCollections(nextCollections);
      setSelectedCollection((current) =>
        current && nextCollections.includes(current)
          ? current
          : nextCollections[0] || "",
      );
    } catch (error) {
      setStatus({
        kind: "error",
        text: error.message || "No se pudieron cargar las colecciones.",
      });
    }
  }

  async function loadDocuments(collectionName) {
    if (!collectionName) {
      setDocuments([]);
      return;
    }

    try {
      const result = await mongoService.getDocuments(collectionName, 25, 0);
      setDocuments(result.documents || []);
    } catch (error) {
      setStatus({
        kind: "error",
        text: error.message || "No se pudieron cargar los documentos.",
      });
    }
  }

  useEffect(() => {
    if (hasAccess) loadCollections();
  }, [hasAccess]);

  useEffect(() => {
    loadDocuments(selectedCollection);
  }, [selectedCollection]);

  function handleAdminSecretSave() {
    if (!adminSecret.trim()) {
      window.sessionStorage.removeItem(ADMIN_SECRET_KEY);
      setStatus({ kind: "warning", text: "Se limpió la clave local." });
      return;
    }

    const value = adminSecret.trim();
    window.sessionStorage.setItem(ADMIN_SECRET_KEY, value);
    setAdminSecret(value);
    setStatus({
      kind: "success",
      text: "Clave guardada para esta sesión del navegador.",
    });
  }

  async function handleAuthSubmit(event) {
    event.preventDefault();

    try {
      const payload = {
        action: mode,
        email: authForm.email,
        password: authForm.password,
        ...(mode === "register"
          ? {
              nombre: authForm.nombre,
              telefono: authForm.telefono,
              direccion: authForm.direccion,
            }
          : {}),
      };
      const response = await fetch(AUTH_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Error de autenticación");
      }

      const nextUser = result.user || result.usuario || null;
      const nextToken = result.token || "";
      setToken(nextToken);
      setUser(nextUser);
      if (nextToken) window.localStorage.setItem("token", nextToken);
      if (nextUser) {
        window.localStorage.setItem("mongoDemoUser", JSON.stringify(nextUser));
      }
      setStatus({
        kind: "success",
        text:
          mode === "register"
            ? "Registro completado correctamente."
            : "Inicio de sesión correcto.",
      });
      setAuthForm(EMPTY_AUTH);
    } catch (error) {
      setStatus({ kind: "error", text: error.message || "Error al autenticar." });
    }
  }

  async function handleCreateCollection(event) {
    event.preventDefault();
    const name = newCollection.trim();

    if (!name) {
      setStatus({ kind: "error", text: "Escribe un nombre para la colección." });
      return;
    }

    try {
      await mongoService.createCollection(name);
      setNewCollection("");
      setSelectedCollection(name);
      await loadCollections();
      setStatus({ kind: "success", text: `Colección "${name}" creada.` });
    } catch (error) {
      setStatus({
        kind: "error",
        text: error.message || "No se pudo crear la colección.",
      });
    }
  }

  async function handleDocumentSubmit(event) {
    event.preventDefault();

    if (!selectedCollection) {
      setStatus({ kind: "warning", text: "Selecciona una colección primero." });
      return;
    }

    try {
      const parsed = JSON.parse(documentJson);
      if (
        !parsed ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      ) {
        throw new Error("El JSON debe ser un objeto.");
      }

      if (editingId) {
        await mongoService.updateDocument(selectedCollection, editingId, parsed);
        setStatus({ kind: "success", text: "Documento actualizado." });
      } else {
        await mongoService.createDocument(selectedCollection, parsed);
        setStatus({ kind: "success", text: "Documento creado." });
      }

      setEditingId("");
      setDocumentJson(DEFAULT_DOCUMENT);
      await loadDocuments(selectedCollection);
    } catch (error) {
      setStatus({
        kind: "error",
        text: error.message || "No se pudo guardar el documento.",
      });
    }
  }

  async function handleDeleteDocument(documentId) {
    if (!window.confirm("¿Eliminar este documento? Esta acción no se puede deshacer.")) {
      return;
    }

    try {
      await mongoService.deleteDocument(selectedCollection, documentId);
      await loadDocuments(selectedCollection);
      setStatus({ kind: "success", text: "Documento eliminado." });
    } catch (error) {
      setStatus({ kind: "error", text: error.message || "No se pudo eliminar." });
    }
  }

  function handleEditDocument(document) {
    const normalized = { ...document };
    delete normalized._id;
    setEditingId(document._id);
    setDocumentJson(JSON.stringify(normalized, null, 2));
    setStatus({ kind: "info", text: `Editando documento ${document._id}` });
  }

  function clearSession() {
    setUser(null);
    setToken("");
    window.localStorage.removeItem("token");
    window.localStorage.removeItem("mongoDemoUser");
    setStatus({ kind: "info", text: "Sesión cerrada." });
  }

  const visibleUser = user?.nombre || user?.email || "Invitado";
  const currentStatusClass = `notice notice--${status.kind}`;

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <a className="brand" href="#inicio" aria-label="MongoLab, inicio">
          <span className="brand__mark">M</span>
          <span>
            <strong>MongoLab</strong>
            <small>API playground</small>
          </span>
        </a>

        <div className="sidebar__label"><a href="./site.html">PAGINA PUBLICA</a></div>
        <nav className="sidebar__nav" aria-label="Navegación principal">
          <a className="nav-link nav-link--active" href="#inicio">
            <span className="nav-link__icon">◫</span> Resumen
          </a>
          <a className="nav-link" href="#acceso">
            <span className="nav-link__icon">◎</span> Autenticación
          </a>
          <a className="nav-link" href="#colecciones">
            <span className="nav-link__icon">▤</span> Colecciones
          </a>
          <a className="nav-link" href="#documentos">
            <span className="nav-link__icon">⌘</span> Documentos
          </a>
          <a className="nav-link" href="./test.html">
            <span className="nav-link__icon">↗</span> API tester
          </a>
        </nav>

        <div className="sidebar__bottom">
          <span className={`connection-dot ${hasAccess ? "connection-dot--on" : ""}`} />
          <div>
            <strong>{hasAccess ? "Conectado" : "Sin conexión"}</strong>
            <small>Entorno de prueba</small>
          </div>
        </div>
      </aside>

      <main className="main-content" id="inicio">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> Overview</div>
          <div className="topbar__actions">
            <a className="button button--quiet" href="./test.html">Abrir API tester ↗</a>
            <div className="avatar" aria-hidden="true">{visibleUser.slice(0, 1).toUpperCase()}</div>
            <div className="topbar__user">
              <strong>{visibleUser}</strong>
              <small>{user?.email || "Modo de prueba"}</small>
            </div>
            {user && (
              <button className="button button--quiet" onClick={clearSession} type="button">
                Salir
              </button>
            )}
          </div>
        </header>

        <div className="content">
          <section className="welcome">
            <div>
              <div className="eyebrow">PANEL DE CONTROL · MONGODB</div>
              <h1>Tu espacio de pruebas</h1>
              <p>Prueba autenticación, explora colecciones y administra documentos desde un solo lugar.</p>
            </div>
            <div className="welcome__badge"><span /> API disponible para pruebas</div>
          </section>

          <div className={currentStatusClass} role="status">
            <span className="notice__icon">{status.kind === "error" ? "!" : status.kind === "success" ? "✓" : "i"}</span>
            {status.text}
          </div>

          <section className="stats-grid" aria-label="Resumen">
            <article className="stat-card">
              <div className="stat-card__top"><span className="stat-icon stat-icon--blue">▤</span><span className="stat-label">Colecciones</span></div>
              <strong className="stat-value">{collections.length}</strong>
              <span className="stat-caption">en la base conectada</span>
            </article>
            <article className="stat-card">
              <div className="stat-card__top"><span className="stat-icon stat-icon--violet">⌘</span><span className="stat-label">Documentos visibles</span></div>
              <strong className="stat-value">{documents.length}</strong>
              <span className="stat-caption">máximo 25 por colección</span>
            </article>
            <article className="stat-card">
              <div className="stat-card__top"><span className="stat-icon stat-icon--green">●</span><span className="stat-label">Conexión</span></div>
              <strong className="stat-value stat-value--small">{hasAccess ? "Activa" : "Pendiente"}</strong>
              <span className="stat-caption">{hasAccess ? "credencial disponible" : "configura tu acceso abajo"}</span>
            </article>
          </section>

          <section className="section-block" id="acceso">
            <div className="section-heading">
              <div><div className="eyebrow">PASO 01</div><h2>Autenticación y acceso</h2></div>
              <span className="section-heading__hint">Inicia sesión o usa una clave local de desarrollo.</span>
            </div>
            <div className="auth-grid">
              <article className="panel">
                <div className="panel__heading">
                  <div><h3>Cuenta de usuario</h3><p>Prueba el registro y el inicio de sesión.</p></div>
                  <span className="panel__icon">◎</span>
                </div>
                <div className="segmented-control">
                  <button className={mode === "login" ? "is-selected" : ""} type="button" onClick={() => setMode("login")}>Iniciar sesión</button>
                  <button className={mode === "register" ? "is-selected" : ""} type="button" onClick={() => setMode("register")}>Crear cuenta</button>
                </div>
                <form className="form-grid" onSubmit={handleAuthSubmit}>
                  {mode === "register" && (
                    <>
                      <label className="field"><span>Nombre</span><input autoComplete="name" required value={authForm.nombre} onChange={(event) => setAuthForm((prev) => ({ ...prev, nombre: event.target.value }))} placeholder="Tu nombre" /></label>
                      <label className="field"><span>Teléfono</span><input autoComplete="tel" required value={authForm.telefono} onChange={(event) => setAuthForm((prev) => ({ ...prev, telefono: event.target.value }))} placeholder="+52 55 0000 0000" /></label>
                    </>
                  )}
                  <label className="field"><span>Correo electrónico</span><input autoComplete="email" type="email" required value={authForm.email} onChange={(event) => setAuthForm((prev) => ({ ...prev, email: event.target.value }))} placeholder="nombre@correo.com" /></label>
                  <label className="field"><span>Contraseña</span><input autoComplete={mode === "register" ? "new-password" : "current-password"} type="password" required minLength={mode === "register" ? 8 : undefined} value={authForm.password} onChange={(event) => setAuthForm((prev) => ({ ...prev, password: event.target.value }))} placeholder={mode === "register" ? "Mínimo 8 caracteres" : "Tu contraseña"} /></label>
                  <button className="button button--primary button--full" type="submit">{mode === "register" ? "Crear cuenta" : "Iniciar sesión"} <span>→</span></button>
                </form>
              </article>

              <article className="panel panel--access">
                <div className="panel__heading">
                  <div><h3>Acceso administrativo</h3><p>Clave local de Netlify Dev para operar colecciones.</p></div>
                  <span className="panel__icon panel__icon--dark">⌘</span>
                </div>
                <div className="access-callout"><span>!</span><p>La clave se guarda solo en la sesión actual del navegador y no se envía hasta que hagas una petición.</p></div>
                <form className="form-grid" onSubmit={(event) => { event.preventDefault(); handleAdminSecretSave(); }}>
                  <label className="field"><span>SECRET_KEY local</span><input type="password" autoComplete="off" value={adminSecret} onChange={(event) => setAdminSecret(event.target.value)} placeholder="Introduce la clave configurada en .env" /></label>
                  <button className="button button--dark button--full" type="submit">Guardar clave de acceso <span>→</span></button>
                </form>
                <div className="access-footnote"><span className="connection-dot connection-dot--on" /> Solo para desarrollo local</div>
              </article>
            </div>
          </section>

          {hasAccess ? (
            <>
              <section className="section-block" id="colecciones">
                <div className="section-heading">
                  <div><div className="eyebrow">PASO 02</div><h2>Colecciones</h2></div>
                  <button className="button button--quiet" onClick={loadCollections} type="button">↻ Actualizar lista</button>
                </div>
                <article className="panel">
                  <form className="create-collection" onSubmit={handleCreateCollection}>
                    <div><strong>Crear una colección</strong><small>Usa letras, números, guiones o guiones bajos.</small></div>
                    <input value={newCollection} onChange={(event) => setNewCollection(event.target.value)} placeholder="p. ej. productos" aria-label="Nombre de la nueva colección" />
                    <button className="button button--primary" type="submit">＋ Crear colección</button>
                  </form>
                  <div className="collection-list">
                    {collections.length === 0 ? (
                      <div className="empty-state"><span>▤</span><strong>No hay colecciones para mostrar</strong><small>Crea una colección para comenzar a guardar documentos.</small></div>
                    ) : collections.map((collection) => (
                      <button className={`collection-item ${selectedCollection === collection ? "collection-item--active" : ""}`} key={collection} onClick={() => setSelectedCollection(collection)} type="button">
                        <span className="collection-item__icon">▤</span>
                        <span className="collection-item__name">{collection}</span>
                        <span className="collection-item__arrow">›</span>
                      </button>
                    ))}
                  </div>
                </article>
              </section>

              {selectedCollection && (
                <section className="section-block" id="documentos">
                  <div className="section-heading">
                    <div><div className="eyebrow">PASO 03</div><h2>Documentos <span className="heading-chip">{selectedCollection}</span></h2></div>
                    <span className="section-heading__hint">{documents.length} documento{documents.length === 1 ? "" : "s"} cargado{documents.length === 1 ? "" : "s"}</span>
                  </div>
                  <div className="documents-grid">
                    <article className="panel document-editor">
                      <div className="panel__heading"><div><h3>{editingId ? "Editar documento" : "Nuevo documento"}</h3><p>Escribe un objeto JSON válido.</p></div><span className="panel__icon">{"{ }"}</span></div>
                      <form className="form-grid" onSubmit={handleDocumentSubmit}>
                        <label className="field"><span>Contenido JSON</span><textarea className="code-editor" spellCheck="false" rows={12} value={documentJson} onChange={(event) => setDocumentJson(event.target.value)} /></label>
                        <div className="editor-actions">
                          <button className="button button--primary" type="submit">{editingId ? "Guardar cambios" : "Guardar documento"} <span>→</span></button>
                          {editingId && <button className="button button--quiet" type="button" onClick={() => { setEditingId(""); setDocumentJson(DEFAULT_DOCUMENT); }}>Cancelar</button>}
                        </div>
                      </form>
                    </article>
                    <article className="panel document-list-panel">
                      <div className="panel__heading"><div><h3>Documentos recientes</h3><p>Mostrando hasta 25 registros.</p></div><span className="count-pill">{documents.length}</span></div>
                      {documents.length === 0 ? (
                        <div className="empty-state empty-state--compact"><span>⌘</span><strong>Esta colección está vacía</strong><small>Agrega un documento usando el editor.</small></div>
                      ) : (
                        <div className="document-list">
                          {documents.map((doc) => (
                            <article className="document-card" key={doc._id}>
                              <div className="document-card__top"><code>{doc._id}</code><div className="document-card__actions"><button className="icon-button" title="Editar documento" aria-label="Editar documento" type="button" onClick={() => handleEditDocument(doc)}>✎</button><button className="icon-button icon-button--danger" title="Eliminar documento" aria-label="Eliminar documento" type="button" onClick={() => handleDeleteDocument(doc._id)}>×</button></div></div>
                              <pre>{JSON.stringify(doc, null, 2)}</pre>
                            </article>
                          ))}
                        </div>
                      )}
                    </article>
                  </div>
                </section>
              )}
            </>
          ) : (
            <section className="connect-prompt">
              <div className="connect-prompt__icon">↗</div>
              <div><strong>Conecta el panel para administrar MongoDB</strong><p>Inicia sesión o introduce tu clave local para cargar las colecciones.</p></div>
              <a className="button button--quiet" href="./test.html">Probar API →</a>
            </section>
          )}

          <footer className="footer"><span>MongoLab · Entorno de pruebas</span><span>Frontend conectado a Netlify Functions</span></footer>
        </div>
      </main>
    </div>
  );
}

export default App;
