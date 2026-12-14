import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import Database from "better-sqlite3";
import express from "express";
import session from "express-session";
import createUserController from "./UserController.js";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function createApp({
  db,
  sessionSecret = process.env.SESSION_SECRET || randomBytes(32).toString("hex"),
} = {}) {
  const database =
    db ?? new Database(path.join(projectRoot, "Database", "Ryddeapp.db"));
  const completionColumns = database
    .prepare("PRAGMA table_info(completions)")
    .all();
  if (completionColumns.some((column) => column.name === "duration_minutes")) {
    database.exec("ALTER TABLE completions DROP COLUMN duration_minutes");
  }
  const app = express();

  app.use(express.json({ limit: "10kb" }));
  app.use(
    session({
      name: "ryddeapp.sid",
      secret: sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: "strict",
        secure: process.env.NODE_ENV === "production",
        maxAge: 8 * 60 * 60 * 1000,
      },
    }),
  );
  app.use("/api", createUserController(database));
  app.use("/HTML", (req, res, next) => {
    if (req.path === "/inlogging.html") return next();
    if (req.session.user) return next();
    return res.redirect("/");
  });
  app.use(express.static(path.join(projectRoot, "Frontend")));
  app.get("/", (_req, res) => {
    res.sendFile(path.join(projectRoot, "Frontend", "HTML", "inlogging.html"));
  });

  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = createApp();
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => {
    console.log(`Ryddeapp kjører på http://localhost:${port}`);
  });
}
