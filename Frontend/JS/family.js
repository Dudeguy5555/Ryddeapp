async function loadFamily() {
  const sessionResponse = await fetch("/api/session");
  const session = await sessionResponse.json();
  if (!session.authenticated) {
    window.location.replace("/HTML/inlogging.html");
    return;
  }

  const response = await fetch("/api/family");
  if (!response.ok) throw new Error("Kunne ikke hente familien.");
  const data = await response.json();
  document.querySelector("#family-name").textContent = data.family.familyName;

  const members = document.querySelector("#family-members");
  members.replaceChildren();
  data.members.forEach((member) => {
    const row = document.createElement("div");
    row.className = "leaderboard-row";
    row.innerHTML =
      `<span><strong>${escapeHtml(member.firstName)}</strong><br><small>@${escapeHtml(member.username)} · ${member.role === "admin" ? "Administrator" : "Medlem"}</small></span>` +
      `<strong>${member.points} poeng · ${member.completedCount} oppgaver</strong>`;
    members.append(row);
  });
}

function escapeHtml(value) {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

document.querySelector("#logout-button").addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" });
  window.location.replace("/HTML/inlogging.html");
});

loadFamily().catch((error) => {
  console.error(error);
  window.location.replace("/HTML/inlogging.html");
});
