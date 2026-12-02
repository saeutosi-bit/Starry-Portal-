(() => {
  "use strict";

  const root = document.documentElement;
  const preferences = {
    theme: {
      storageKey: "starry-horizons-theme",
      fallback: "violet",
      choices: ["violet", "gold", "frost"],
    },
    effects: {
      storageKey: "starry-horizons-effects",
      fallback: "full",
      choices: ["full", "reduced"],
    },
  };

  function readPreference({ storageKey, fallback, choices }) {
    try {
      const saved = window.localStorage.getItem(storageKey);
      return choices.includes(saved) ? saved : fallback;
    } catch {
      return fallback;
    }
  }

  for (const [name, preference] of Object.entries(preferences)) {
    root.dataset[name] = readPreference(preference);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const opener = document.getElementById("open-settings");
    const dialog = document.getElementById("settings-dialog");
    const closeButton = document.getElementById("close-settings");

    if (!opener || !dialog || !closeButton) return;

    for (const [name, preference] of Object.entries(preferences)) {
      for (const radio of dialog.querySelectorAll(`input[type="radio"][name="${name}"]`)) {
        radio.checked = radio.value === root.dataset[name];
        radio.addEventListener("change", () => {
          if (!radio.checked || !preference.choices.includes(radio.value)) return;

          root.dataset[name] = radio.value;
          try {
            window.localStorage.setItem(preference.storageKey, radio.value);
          } catch {
            // The chosen setting remains active for the current page.
          }
        });
      }
    }

    opener.addEventListener("click", () => {
      if (!dialog.open) dialog.showModal();
    });
    closeButton.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => opener.focus({ preventScroll: true }));
  }, { once: true });
})();
