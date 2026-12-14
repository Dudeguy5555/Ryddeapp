import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcrypt";
import Database from "better-sqlite3";
import { createApp } from "./server.js";

test("registrering, innlogging og utlogging bruker passordhash og session", async (t) => {
  const db = new Database(":memory:");
  db.exec(`
    CREATE TABLE families (
      family_id INTEGER PRIMARY KEY AUTOINCREMENT,
      family_name TEXT NOT NULL
    );
    CREATE TABLE users (
      user_id INTEGER PRIMARY KEY AUTOINCREMENT,
      family_id INTEGER NOT NULL,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      first_name TEXT NOT NULL,
      role TEXT NOT NULL,
      FOREIGN KEY (family_id) REFERENCES families(family_id)
    );
    CREATE TABLE chores (
      chore_id INTEGER PRIMARY KEY AUTOINCREMENT,
      family_id INTEGER NOT NULL,
      chore_name TEXT NOT NULL,
      description TEXT,
      points INTEGER DEFAULT 1,
      is_active INTEGER DEFAULT 1
    );
    CREATE TABLE completions (
      completion_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      chore_id INTEGER NOT NULL,
      completed_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const server = createApp({ db, sessionSecret: "test-session-secret" }).listen(0);
  t.after(async () => {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    db.close();
  });
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const post = (route, body, cookie) =>
    fetch(`${baseUrl}/api/${route}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: JSON.stringify(body),
    });

  const registration = await post("register", {
    firstName: "Ada",
    familyName: "Eksempel",
    username: "Ada_1",
    password: "passord-123",
  });
  assert.equal(registration.status, 201);
  const cookie = registration.headers.get("set-cookie").split(";")[0];
  const storedUser = db
    .prepare("SELECT username, password_hash, role FROM users")
    .get();
  assert.equal(storedUser.username, "ada_1");
  assert.equal(storedUser.role, "admin");
  assert.notEqual(storedUser.password_hash, "passord-123");
  assert.equal(await bcrypt.compare("passord-123", storedUser.password_hash), true);

  const sessionResponse = await fetch(`${baseUrl}/api/session`, {
    headers: { Cookie: cookie },
  });
  assert.deepEqual(await sessionResponse.json(), {
    authenticated: true,
    user: { userId: 1, username: "ada_1", firstName: "Ada", role: "admin" },
  });

  const duplicate = await post("register", {
    firstName: "En",
    familyName: "Til",
    username: "ADA_1",
    password: "passord-123",
  });
  assert.equal(duplicate.status, 409);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM families").get().count, 1);

  const badLogin = await post("login", {
    username: "ada_1",
    password: "feil-passord",
  });
  assert.equal(badLogin.status, 401);

  db.prepare(
    "INSERT INTO chores (family_id, chore_name, description, points) VALUES (?, ?, ?, ?)",
  ).run(1, "Støvsuge", "Støvsuge stua", 2);

  const anonymousCompletion = await fetch(`${baseUrl}/api/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ choreId: 1 }),
  });
  assert.equal(anonymousCompletion.status, 401);

  const anonymousDashboard = await fetch(`${baseUrl}/api/dashboard`);
  assert.equal(anonymousDashboard.status, 401);

  const protectedPage = await fetch(`${baseUrl}/HTML/index.html`, {
    redirect: "manual",
  });
  assert.equal(protectedPage.status, 302);
  assert.equal(protectedPage.headers.get("location"), "/");

  const login = await post("login", {
    username: "ada_1",
    password: "passord-123",
  });
  assert.equal(login.status, 200);
  const loginCookie = login.headers.get("set-cookie").split(";")[0];

  const createChore = await fetch(`${baseUrl}/api/chores`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: loginCookie,
    },
    body: JSON.stringify({
      name: "Vanne blomster",
      description: "Vann alle blomster i stua",
      points: 2,
    }),
  });
  assert.equal(createChore.status, 201);
  assert.equal(
    db.prepare("SELECT chore_name, points FROM chores WHERE chore_name = 'Vanne blomster'").get().points,
    2,
  );

  db.prepare(
    "INSERT INTO users (family_id, username, password_hash, first_name, role) VALUES (?, ?, ?, ?, ?)",
  ).run(1, "medlem", await bcrypt.hash("passord-456", 12), "En", "member");
  const memberLogin = await post("login", {
    username: "medlem",
    password: "passord-456",
  });
  assert.equal(memberLogin.status, 200);
  const memberCookie = memberLogin.headers.get("set-cookie").split(";")[0];
  const memberCreateChore = await fetch(`${baseUrl}/api/chores`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: memberCookie,
    },
    body: JSON.stringify({ name: "Ulovlig oppgave", points: 1 }),
  });
  assert.equal(memberCreateChore.status, 403);

  const completion = await fetch(`${baseUrl}/api/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: loginCookie,
    },
    body: JSON.stringify({ choreId: 1 }),
  });
  assert.equal(completion.status, 201);
  assert.equal(
    db.prepare("SELECT is_active FROM chores WHERE chore_id = 1").get().is_active,
    0,
  );

  const repeatCompletion = await fetch(`${baseUrl}/api/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: loginCookie,
    },
    body: JSON.stringify({ choreId: 1 }),
  });
  assert.equal(repeatCompletion.status, 404);

  const dashboard = await fetch(`${baseUrl}/api/dashboard`, {
    headers: { Cookie: loginCookie },
  });
  assert.equal(dashboard.status, 200);
  const dashboardData = await dashboard.json();
  assert.equal(dashboardData.completionCount, 1);
  assert.equal(dashboardData.recent[0].choreName, "Støvsuge");

  const logout = await post("logout", {}, loginCookie);
  assert.equal(logout.status, 204);
  const sessionAfterLogout = await fetch(`${baseUrl}/api/session`, {
    headers: { Cookie: loginCookie },
  });
  assert.deepEqual(await sessionAfterLogout.json(), { authenticated: false });
});
