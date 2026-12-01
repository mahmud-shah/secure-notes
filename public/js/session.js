import { api, clearToken, getToken, setToken } from "./api.js";

let currentUser = null;

export const getUser = () => currentUser;
export const isAdmin = () => currentUser?.role === "admin";

export async function loadUser() {
  if (!getToken()) return null;
  try {
    currentUser = (await api("/users/me")).data;
  } catch {
    currentUser = null;
  }
  return currentUser;
}

export function signIn({ token, user }) {
  setToken(token);
  currentUser = user;
}

export function signOut() {
  clearToken();
  currentUser = null;
}

export function setUser(user) {
  currentUser = user;
}
