const form = document.querySelector("#completion-form");
const choreSelect = document.querySelector("#chore");
const description = document.querySelector("#chore-description");
const message = document.querySelector("#work-message");
const adminButton = document.querySelector("#show-admin-chore");
const adminForm = document.querySelector("#admin-chore-form");
const adminMessage = document.querySelector("#admin-chore-message");
let chores = [];

async function loadPage() {
  const sessionResponse = await fetch("/api/session");
  const session = await sessionResponse.json();
  if (!session.authenticated) {
    window.location.replace("/HTML/inlogging.html");
    return;
  }

  if (session.user.role === "admin") {
    adminButton.hidden = false;
  }

  const dashboardResponse = await fetch("/api/dashboard");
  if (!dashboardResponse.ok) throw new Error("Kunne ikke hente oppgavene.");
  const dashboard = await dashboardResponse.json();
  chores = dashboard.chores;
  choreSelect.replaceChildren();
  choreSelect.add(new Option("Velg en oppgave", ""));
  chores.forEach((chore) => {
    choreSelect.add(new Option(`${chore.name} (${chore.points} poeng)`, chore.choreId));
  });
}

choreSelect.addEventListener("change", () => {
  const chore = chores.find((item) => String(item.choreId) === choreSelect.value);
  description.textContent = chore?.description || "";
});

adminButton.addEventListener("click", () => {
  adminForm.hidden = false;
  adminButton.hidden = true;
  document.querySelector("#chore-name").focus();
});

document.querySelector("#cancel-admin-chore").addEventListener("click", () => {
  adminForm.hidden = true;
  adminButton.hidden = false;
  adminForm.reset();
  adminMessage.textContent = "";
  delete adminMessage.dataset.error;
});

adminForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  adminMessage.textContent = "";
  delete adminMessage.dataset.error;

  try {
    const response = await fetch("/api/chores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(adminForm))),
    });
    const result = await response.json();
    if (!response.ok) {
      adminMessage.textContent = result.error || "Kunne ikke legge til oppgaven.";
      adminMessage.dataset.error = "true";
      return;
    }

    chores.push(result.chore);
    chores.sort((a, b) => a.name.localeCompare(b.name, "nb"));
    choreSelect.replaceChildren();
    choreSelect.add(new Option("Velg en oppgave", ""));
    chores.forEach((chore) => {
      choreSelect.add(new Option(`${chore.name} (${chore.points} poeng)`, chore.choreId));
    });

    adminMessage.textContent = `Oppgaven "${result.chore.name}" er lagt til.`;
    adminForm.reset();
  } catch {
    adminMessage.textContent = "Fikk ikke kontakt med serveren. Prøv igjen.";
    adminMessage.dataset.error = "true";
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  message.textContent = "";
  delete message.dataset.error;
  const completedChoreId = choreSelect.value;

  try {
    const response = await fetch("/api/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    const result = await response.json();
    if (!response.ok) {
      message.textContent = result.error || "Kunne ikke registrere arbeidet.";
      message.dataset.error = "true";
      return;
    }

    message.textContent =
      `Arbeidet er registrert! Du fikk ${result.completion.points} poeng.`;
    chores = chores.filter(
      (chore) => String(chore.choreId) !== String(completedChoreId),
    );
    choreSelect.replaceChildren();
    choreSelect.add(new Option("Velg en oppgave", ""));
    chores.forEach((chore) => {
      choreSelect.add(new Option(`${chore.name} (${chore.points} poeng)`, chore.choreId));
    });
    form.reset();
    description.textContent = "";
  } catch {
    message.textContent = "Fikk ikke kontakt med serveren. Prøv igjen.";
    message.dataset.error = "true";
  }
});

document.querySelector("#logout-button").addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" });
  window.location.replace("/HTML/inlogging.html");
});

loadPage().catch((error) => {
  console.error(error);
  message.textContent = "Kunne ikke laste siden.";
  message.dataset.error = "true";
});
