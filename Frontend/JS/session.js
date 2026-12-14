async function loadSession() {
  const response = await fetch("/api/session");
  if (!response.ok) {
    throw new Error("Kunne ikke hente innloggingsstatus.");
  }

  const session = await response.json();
  if (!session.authenticated) {
    window.location.replace("/HTML/inlogging.html");
    return;
  }

  document.querySelector("#welcome-message").textContent =
    `Hei, ${session.user.firstName}!`;
  if (document.querySelector("#profile-button")) {
    document.querySelector("#profile-button").textContent = session.user.firstName;
  }

  const dashboardResponse = await fetch("/api/dashboard");
  if (!dashboardResponse.ok) throw new Error("Kunne ikke hente familieoversikten.");
  const dashboard = await dashboardResponse.json();
  document.querySelector("#family-name").textContent = dashboard.family.familyName;
  document.querySelector("#family-points").textContent =
    dashboard.members.reduce((sum, member) => sum + member.points, 0);
  document.querySelector("#completion-count").textContent = dashboard.completionCount;

  const leaderboard = document.querySelector("#leaderboard");
  leaderboard.replaceChildren();
  dashboard.members.forEach((member, index) => {
    const row = document.createElement("div");
    row.className = "leaderboard-row";
    row.innerHTML = `<span><b>${index + 1}</b> ${escapeHtml(member.firstName)}</span><strong>${member.points} poeng</strong>`;
    leaderboard.append(row);
  });

  const activity = document.querySelector("#recent-completions");
  activity.replaceChildren();
  if (dashboard.recent.length === 0) {
    activity.innerHTML = "<p>Ingen registreringer ennå.</p>";
  } else {
    dashboard.recent.forEach((item) => {
      const row = document.createElement("div");
      row.className = "activity-row";
      row.innerHTML = `
        <span><strong>${escapeHtml(item.firstName)}</strong> utførte ${escapeHtml(item.choreName)}</span>
        <small>${item.points} poeng · ${formatDate(item.completedAt)}</small>
      `;
      activity.append(row);
    });
  }
}

function escapeHtml(value) {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function formatDate(value) {
  return new Intl.DateTimeFormat("nb-NO", {
    day: "numeric",
    month: "short",
  }).format(new Date(value));
}

document.querySelector("#logout-button").addEventListener("click", async () => {
  const response = await fetch("/api/logout", { method: "POST" });
  if (!response.ok) {
    throw new Error("Kunne ikke logge ut.");
  }
  window.location.replace("/HTML/inlogging.html");
});

loadSession().catch((error) => {
  console.error(error);
  window.location.replace("/HTML/inlogging.html");
});
