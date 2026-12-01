import { api } from "../api.js";
import { safely, showMessage } from "../dom.js";
import { signIn } from "../session.js";

function selectTab(tab) {
  for (const other of document.querySelectorAll('.tabs [role="tab"]')) {
    const selected = other === tab;
    other.setAttribute("aria-selected", String(selected));
    other.tabIndex = selected ? 0 : -1;
    document.getElementById(other.getAttribute("aria-controls")).hidden =
      !selected;
  }
}

export function initAuth(onSignedIn) {
  const loginForm = document.getElementById("login-form");
  const registerForm = document.getElementById("register-form");
  const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];

  for (const tab of tabs) {
    tab.addEventListener("click", () => selectTab(tab));
    tab.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      const next = tabs[(tabs.indexOf(tab) + 1) % tabs.length];
      selectTab(next);
      next.focus();
    });
  }

  loginForm.addEventListener(
    "submit",
    safely(async (event) => {
      event.preventDefault();
      const { email, password } = Object.fromEntries(new FormData(loginForm));
      const { data } = await api("/auth/login", {
        method: "POST",
        body: { email, password },
      });
      loginForm.reset();
      signIn(data);
      onSignedIn();
    }),
  );

  registerForm.addEventListener(
    "submit",
    safely(async (event) => {
      event.preventDefault();
      const body = Object.fromEntries(new FormData(registerForm));
      const { data } = await api("/auth/register", { method: "POST", body });
      registerForm.reset();
      selectTab(tabs[0]);
      signIn(data);
      onSignedIn();
      showMessage(`Welcome, ${data.user.name}.`);
    }),
  );
}
