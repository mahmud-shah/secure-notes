import { clearStatus, initials, safely } from "./dom.js";
import { getUser, isAdmin, loadUser, signOut } from "./session.js";
import { initAuth } from "./views/authView.js";
import { initNotes, showNotes } from "./views/notesView.js";
import { initPosts, showPosts } from "./views/postsView.js";
import { initProfile, showProfile } from "./views/profileView.js";
import { initUsers, showUsers } from "./views/usersView.js";
import { initAllNotes, showAllNotes } from "./views/allNotesView.js";
import { initInterests, showInterests } from "./views/interestsView.js";
import { initThemeToggle } from "./themeToggle.js";

const routes = {
  "/login": { view: "view-login", public: true },
  "/notes": { view: "view-notes", show: () => showNotes() },
  "/posts": { view: "view-posts", show: showPosts },
  "/profile": { view: "view-profile", show: () => showProfile() },
  "/admin/users": {
    view: "view-admin-users",
    show: () => showUsers(),
    admin: true,
  },
  "/admin/notes": { view: "view-admin-notes", show: showAllNotes, admin: true },
  "/admin/interests": {
    view: "view-admin-interests",
    show: showInterests,
    admin: true,
  },
};

function parseHash() {
  const [path, search = ""] = location.hash.slice(1).split("?");
  return {
    path: path || "/notes",
    params: Object.fromEntries(new URLSearchParams(search)),
  };
}

// Hiding admin links is only cosmetic; the API enforces roles on every request.
function updateNav() {
  const user = getUser();
  document.getElementById("sidebar").hidden = !user;
  document.querySelector(".shell").classList.toggle("signed-out", !user);
  for (const link of document.querySelectorAll("[data-admin]")) {
    link.hidden = !isAdmin();
  }
  if (!user) return;
  document.getElementById("account-avatar").textContent = initials(user.name);
  document.getElementById("account-name").textContent = user.name;
  document.getElementById("account-role").textContent =
    user.role === "admin" ? "Admin" : "Member";
}

async function route() {
  const { path, params } = parseHash();
  let target = routes[path] ? path : "/notes";

  if (!getUser() && !routes[target].public) target = "/login";
  else if (getUser() && routes[target].public) target = "/notes";
  else if (routes[target].admin && !isAdmin()) target = "/notes";

  if (target !== path) {
    location.hash = `#${target}`;
    return;
  }

  updateNav();
  for (const view of document.querySelectorAll(".view")) {
    view.hidden = view.id !== routes[target].view;
  }
  for (const link of document.querySelectorAll(".nav a")) {
    if (link.getAttribute("href") === `#${target}`)
      link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }

  await routes[target].show?.(params);
}

const safeRoute = safely(route);

function go(path) {
  if (location.hash === `#${path}`) safeRoute();
  else location.hash = `#${path}`;
}

async function start() {
  initThemeToggle();
  initAuth(() => go("/notes"));
  initNotes();
  initPosts();
  initProfile({
    onSaved: updateNav,
    onDeleted: () => {
      signOut();
      go("/login");
    },
  });
  initUsers();
  initAllNotes();
  initInterests();

  document.getElementById("sign-out").addEventListener("click", () => {
    signOut();
    clearStatus();
    go("/login");
  });

  window.addEventListener("session-expired", () => {
    signOut();
    go("/login");
  });

  window.addEventListener("hashchange", () => {
    clearStatus({ keepMessages: true });
    safeRoute();
  });

  await loadUser();
  await safeRoute();
}

start();
