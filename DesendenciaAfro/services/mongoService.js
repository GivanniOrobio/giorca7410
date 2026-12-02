const API = "/.netlify/functions/service";
const LOCAL_SECRET_KEY = "mongoAdminLocalSecret";

async function getAccessToken() {
  const token =
    window.sessionStorage.getItem(LOCAL_SECRET_KEY) ||
    window.localStorage.getItem("token") ||
    window.sessionStorage.getItem("mongoDemoToken");

  if (!token) {
    throw new Error("Introduce la clave de acceso administrativo.");
  }

  return token;
}

async function request(action, {
  method = "GET",
  collection,
  id,
  body,
  params = {}
} = {}) {
  const token = await getAccessToken();
  const query = new URLSearchParams({
    action,
    ...(collection ? { collection } : {}),
    ...(id ? { id } : {}),
    ...params
  });

  const response = await fetch(`${API}?${query}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });

  const result = await response.json();

  if (!response.ok) {
    const error = new Error(result.error || "Error de comunicación");
    error.status = response.status;
    throw error;
  }

  return result;
}

export const mongoService = {
  hasAccessToken: () =>
    Boolean(
      window.sessionStorage.getItem(LOCAL_SECRET_KEY) ||
      window.localStorage.getItem("token") ||
      window.sessionStorage.getItem("mongoDemoToken")
    ),

  authenticateWithSecret: async secret => {
    if (!secret) {
      throw new Error("La clave no puede estar vacía.");
    }

    window.sessionStorage.setItem(LOCAL_SECRET_KEY, secret);

    try {
      await request("auth-check");
    } catch (error) {
      window.sessionStorage.removeItem(LOCAL_SECRET_KEY);
      throw error;
    }
  },

  clearLocalSecret: () =>
    window.sessionStorage.removeItem(LOCAL_SECRET_KEY),

  getCollections: () =>
    request("collections"),

  collectionExists: collection =>
    request("collection-exists", { collection }),

  createCollection: name =>
    request("create-collection", {
      method: "POST",
      body: { name }
    }),

  getDocuments: (collection, limit = 50, skip = 0) =>
    request("documents", {
      collection,
      params: { limit, skip }
    }),

  getDocument: (collection, id) =>
    request("document", { collection, id }),

  createDocument: (collection, document) =>
    request("document", {
      method: "POST",
      collection,
      body: document
    }),

  updateDocument: (collection, id, set, unset = []) =>
    request("document", {
      method: "PATCH",
      collection,
      id,
      body: { set, unset }
    }),

  deleteDocument: (collection, id) =>
    request("document", {
      method: "DELETE",
      collection,
      id
    })
};
