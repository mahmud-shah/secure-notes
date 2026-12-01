import { showError } from "./dom.js";

const TOKEN_KEY = "notes.token";

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export async function api(path, { method = "GET", body, query } = {}) {
  const url = new URL(`/api${path}`, location.origin);
  for (const [key, value] of Object.entries(query || {})) {
    if (value !== undefined && value !== "") url.searchParams.set(key, value);
  }

  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    const error = new ApiError(
      0,
      "Can't reach the server. Check your connection.",
    );
    showError(error);
    throw error;
  }

  if (response.status === 204) return null;
  const payload = await response.json().catch(() => ({}));

  // A stored token that stops working means the session expired or the account
  // was removed; main.js listens for this and sends the user back to sign in.
  if (response.status === 401 && token) {
    clearToken();
    window.dispatchEvent(new Event("session-expired"));
  }

  if (!response.ok) {
    const { message = "Request failed", details } = payload.error || {};
    const error = new ApiError(response.status, message, details);
    showError(error);
    throw error;
  }

  return payload;
}
