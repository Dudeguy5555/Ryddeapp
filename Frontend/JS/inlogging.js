const loginPanel = document.querySelector("#login-panel");
const registerPanel = document.querySelector("#register-panel");
const message = document.querySelector("#form-message");

function showPanel(panel) {
  loginPanel.hidden = panel !== loginPanel;
  registerPanel.hidden = panel !== registerPanel;
  message.textContent = "";
  delete message.dataset.error;
}

async function submitForm(form, endpoint) {
  message.textContent = "";
  delete message.dataset.error;

  try {
    const response = await fetch(`/api/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    const result = await response.json();

    if (!response.ok) {
      message.textContent = result.error || "Noe gikk galt. Prøv igjen.";
      message.dataset.error = "true";
      return;
    }

    window.location.assign("/HTML/index.html");
  } catch {
    message.textContent = "Fikk ikke kontakt med serveren. Prøv igjen.";
    message.dataset.error = "true";
  }
}

document.querySelector("[data-show-register]").addEventListener("click", () => {
  showPanel(registerPanel);
});
document.querySelector("[data-show-login]").addEventListener("click", () => {
  showPanel(loginPanel);
});
document.querySelector("#login-form").addEventListener("submit", (event) => {
  event.preventDefault();
  submitForm(event.currentTarget, "login");
});
document.querySelector("#register-form").addEventListener("submit", (event) => {
  event.preventDefault();
  submitForm(event.currentTarget, "register");
});
