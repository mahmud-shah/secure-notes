import { el } from "./dom.js";

const MAX_INTERESTS = 20;

// Turns a .chip-input wrapper into a small tag editor. Enter or a comma adds
// the typed interest; Backspace in an empty box removes the last one.
export function interestInput(wrapper) {
  const input = wrapper.querySelector("input");
  let values = [];

  function render() {
    wrapper.querySelectorAll(".chip").forEach((chip) => chip.remove());
    for (const value of values) {
      const chip = el(
        "span",
        { className: "chip" },
        value,
        el(
          "button",
          {
            type: "button",
            "aria-label": `Remove ${value}`,
            onclick: () => {
              values = values.filter((v) => v !== value);
              render();
              input.focus();
            },
          },
          "×",
        ),
      );
      wrapper.insertBefore(chip, input);
    }
    input.disabled = values.length >= MAX_INTERESTS;
  }

  function addTyped() {
    const value = input.value.trim().toLowerCase().replace(/,$/, "").trim();
    input.value = "";
    if (value && !values.includes(value) && values.length < MAX_INTERESTS) {
      values = [...values, value];
      render();
    }
  }

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addTyped();
    } else if (event.key === "Backspace" && !input.value && values.length) {
      values = values.slice(0, -1);
      render();
    }
  });
  input.addEventListener("blur", addTyped);
  wrapper.addEventListener("click", (event) => {
    if (event.target === wrapper) input.focus();
  });

  return {
    get: () => {
      addTyped();
      return values;
    },
    set: (list) => {
      values = [...list];
      input.value = "";
      render();
    },
  };
}
