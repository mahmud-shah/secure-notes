import { api } from "../api.js";
import { safely, showMessage } from "../dom.js";
import { interestInput } from "../interestInput.js";
import { getUser, setUser } from "../session.js";

let interests;

export function initProfile({ onSaved, onDeleted }) {
  const form = document.getElementById("profile-form");
  interests = interestInput(form.querySelector("[data-interests]"));

  form.addEventListener(
    "submit",
    safely(async (event) => {
      event.preventDefault();
      const body = {
        name: form.elements.name.value,
        interests: interests.get(),
      };
      const { data } = await api("/users/me", { method: "PATCH", body });
      setUser(data);
      showProfile();
      onSaved();
      showMessage("Profile saved");
    }),
  );

  const dialog = document.getElementById("delete-dialog");
  const deleteForm = document.getElementById("delete-form");

  document.getElementById("delete-account").addEventListener("click", () => {
    deleteForm.reset();
    dialog.showModal();
  });
  deleteForm
    .querySelector("[data-close]")
    .addEventListener("click", () => dialog.close());

  deleteForm.addEventListener(
    "submit",
    safely(async (event) => {
      event.preventDefault();
      const { password } = Object.fromEntries(new FormData(deleteForm));
      await api("/users/me", { method: "DELETE", body: { password } });
      dialog.close();
      onDeleted();
      showMessage("Your account and everything in it has been deleted");
    }),
  );
}

export function showProfile() {
  const user = getUser();
  const form = document.getElementById("profile-form");
  document.getElementById("profile-email").textContent = user.email;
  form.elements.name.value = user.name;
  interests.set(user.interests);

  // Admins can't remove themselves, so they get the reason instead of a button.
  const isAdmin = user.role === "admin";
  document.getElementById("delete-account").hidden = isAdmin;
  document.getElementById("delete-text").textContent = isAdmin
    ? "Admins can't delete their own account. Another admin can remove it from the Users page."
    : "This removes your account and every note and post you have written. It can't be undone.";
}
