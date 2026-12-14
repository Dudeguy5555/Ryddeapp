import { Router } from "express";
import bcrypt from "bcrypt";

const usernamePattern = /^[a-zA-Z0-9._-]{3,32}$/;

function regenerateSession(session) {
  return new Promise((resolve, reject) => {
    session.regenerate((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function destroySession(session) {
  return new Promise((resolve, reject) => {
    session.destroy((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

export default function createUserController(db) {
  const router = Router();

  function requireAuthenticated(req, res) {
    if (!req.session.user) {
      res.status(401).json({ error: "Du må være logget inn." });
      return false;
    }
    return true;
  }

  function getUserFamilyId(userId) {
    return db
      .prepare("SELECT family_id AS familyId FROM users WHERE user_id = ?")
      .get(userId)?.familyId;
  }

  function requireAdmin(req, res) {
    if (!requireAuthenticated(req, res)) return false;
    const user = db
      .prepare("SELECT role FROM users WHERE user_id = ?")
      .get(req.session.user.userId);
    if (!user || user.role !== "admin") {
      res.status(403).json({ error: "Bare administratorer kan legge til oppgaver." });
      return false;
    }
    return true;
  }

  router.get("/session", (req, res) => {
    if (!req.session.user) {
      return res.json({ authenticated: false });
    }

    return res.json({ authenticated: true, user: req.session.user });
  });

  router.post("/register", async (req, res, next) => {
    const { username, password, firstName, familyName } = req.body ?? {};
    const normalizedUsername =
      typeof username === "string" ? username.trim().toLowerCase() : "";
    const normalizedFirstName =
      typeof firstName === "string" ? firstName.trim() : "";
    const normalizedFamilyName =
      typeof familyName === "string" ? familyName.trim() : "";
    const passwordBytes =
      typeof password === "string" ? Buffer.byteLength(password, "utf8") : 0;

    if (
      !usernamePattern.test(normalizedUsername) ||
      !normalizedFirstName ||
      normalizedFirstName.length > 60 ||
      !normalizedFamilyName ||
      normalizedFamilyName.length > 60 ||
      passwordBytes < 8 ||
      passwordBytes > 72
    ) {
      return res.status(400).json({
        error:
          "Fyll inn alle feltene. Brukernavn må være 3–32 tegn, og passord 8–72 byte.",
      });
    }

    try {
      const passwordHash = await bcrypt.hash(password, 12);
      const createAccount = db.transaction(() => {
        const family = db
          .prepare("INSERT INTO families (family_name) VALUES (?)")
          .run(normalizedFamilyName);
        const user = db
          .prepare(
            `INSERT INTO users (family_id, username, password_hash, first_name, role)
             VALUES (?, ?, ?, ?, 'admin')`,
          )
          .run(
            family.lastInsertRowid,
            normalizedUsername,
            passwordHash,
            normalizedFirstName,
          );
        return {
          userId: Number(user.lastInsertRowid),
          username: normalizedUsername,
          firstName: normalizedFirstName,
          role: "admin",
        };
      });
      const user = createAccount();

      await regenerateSession(req.session);
      req.session.user = user;
      return req.session.save((error) => {
        if (error) return next(error);
        return res.status(201).json({ user });
      });
    } catch (error) {
      if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
        return res.status(409).json({ error: "Brukernavnet er allerede i bruk." });
      }
      return next(error);
    }
  });

  router.post("/login", async (req, res, next) => {
    const { username, password } = req.body ?? {};
    const normalizedUsername =
      typeof username === "string" ? username.trim().toLowerCase() : "";

    if (!normalizedUsername || typeof password !== "string") {
      return res.status(400).json({ error: "Skriv inn brukernavn og passord." });
    }

    try {
      const user = db
        .prepare(
          `SELECT user_id AS userId, username, password_hash AS passwordHash,
                      first_name AS firstName, role
           FROM users
           WHERE username = ?`,
        )
        .get(normalizedUsername);

      if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        return res.status(401).json({ error: "Ugyldig brukernavn eller passord." });
      }

      await regenerateSession(req.session);
      req.session.user = {
        userId: user.userId,
        username: user.username,
        firstName: user.firstName,
        role: user.role,
      };
      return req.session.save((error) => {
        if (error) return next(error);
        return res.json({ user: req.session.user });
      });
    } catch (error) {
      return next(error);
    }
  });

  router.post("/logout", async (req, res, next) => {
    try {
      await destroySession(req.session);
      res.clearCookie("ryddeapp.sid");
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  router.get("/dashboard", (req, res) => {
    if (!requireAuthenticated(req, res)) return;

    const familyId = getUserFamilyId(req.session.user.userId);
    if (!familyId) return res.status(404).json({ error: "Familien ble ikke funnet." });

    const family = db
      .prepare("SELECT family_id AS familyId, family_name AS familyName FROM families WHERE family_id = ?")
      .get(familyId);
    const members = db.prepare(`
      SELECT u.user_id AS userId, u.first_name AS firstName, u.role,
             COALESCE(SUM(c.points), 0) AS points
      FROM users u
      LEFT JOIN completions co ON co.user_id = u.user_id
      LEFT JOIN chores c ON c.chore_id = co.chore_id
      WHERE u.family_id = ?
      GROUP BY u.user_id, u.first_name, u.role
      ORDER BY points DESC, u.first_name
    `).all(familyId);
    const chores = db.prepare(`
      SELECT chore_id AS choreId, chore_name AS name, description, points
      FROM chores
      WHERE family_id = ? AND is_active = 1
      ORDER BY chore_name
    `).all(familyId);
    const recent = db.prepare(`
      SELECT co.completion_id AS completionId, co.completed_at AS completedAt,
             u.first_name AS firstName,
             ch.chore_name AS choreName, ch.points
      FROM completions co
      JOIN users u ON u.user_id = co.user_id
      JOIN chores ch ON ch.chore_id = co.chore_id
      WHERE u.family_id = ?
      ORDER BY co.completed_at DESC, co.completion_id DESC
      LIMIT 10
    `).all(familyId);
    const completionCount = db.prepare(`
      SELECT COUNT(*) AS count
      FROM completions co
      JOIN users u ON u.user_id = co.user_id
      WHERE u.family_id = ?
    `).get(familyId).count;

    return res.json({ family, members, chores, recent, completionCount });
  });

  router.get("/family", (req, res) => {
    if (!requireAuthenticated(req, res)) return;

    const familyId = getUserFamilyId(req.session.user.userId);
    if (!familyId) return res.status(404).json({ error: "Familien ble ikke funnet." });

    const family = db
      .prepare("SELECT family_id AS familyId, family_name AS familyName FROM families WHERE family_id = ?")
      .get(familyId);
    const members = db.prepare(`
      SELECT u.user_id AS userId, u.username, u.first_name AS firstName, u.role,
             COUNT(co.completion_id) AS completedCount,
             COALESCE(SUM(ch.points), 0) AS points
      FROM users u
      LEFT JOIN completions co ON co.user_id = u.user_id
      LEFT JOIN chores ch ON ch.chore_id = co.chore_id
      WHERE u.family_id = ?
      GROUP BY u.user_id, u.username, u.first_name, u.role
      ORDER BY points DESC, u.first_name
    `).all(familyId);
    return res.json({ family, members });
  });

  router.post("/completions", (req, res, next) => {
    if (!requireAuthenticated(req, res)) return;

    const { choreId } = req.body ?? {};
    const parsedChoreId = Number(choreId);

    if (!Number.isInteger(parsedChoreId) || parsedChoreId < 1) {
      return res.status(400).json({ error: "Velg et husarbeid." });
    }

    try {
      const familyId = getUserFamilyId(req.session.user.userId);
      const chore = db.prepare(`
        SELECT chore_id AS choreId, chore_name AS name, points
        FROM chores
        WHERE chore_id = ? AND family_id = ? AND is_active = 1
      `).get(parsedChoreId, familyId);
      if (!chore) return res.status(404).json({ error: "Oppgaven ble ikke funnet i din familie." });

      const registerCompletion = db.transaction(() => {
        const result = db.prepare(`
          INSERT INTO completions (user_id, chore_id)
          VALUES (?, ?)
        `).run(req.session.user.userId, chore.choreId);
        db.prepare("UPDATE chores SET is_active = 0 WHERE chore_id = ?")
          .run(chore.choreId);
        return result;
      });
      const result = registerCompletion();

      return res.status(201).json({
        completion: {
          completionId: Number(result.lastInsertRowid),
          choreName: chore.name,
          points: chore.points,
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  router.post("/chores", (req, res, next) => {
    if (!requireAdmin(req, res)) return;

    const { name, description, points } = req.body ?? {};
    const normalizedName = typeof name === "string" ? name.trim() : "";
    const normalizedDescription =
      typeof description === "string" ? description.trim() : "";
    const parsedPoints = Number(points);

    if (!normalizedName || normalizedName.length > 100) {
      return res.status(400).json({ error: "Oppgaven må ha navn på 1–100 tegn." });
    }
    if (normalizedDescription.length > 500) {
      return res.status(400).json({ error: "Beskrivelsen kan maks være 500 tegn." });
    }
    if (!Number.isInteger(parsedPoints) || parsedPoints < 1 || parsedPoints > 100) {
      return res.status(400).json({ error: "Poeng må være et helt tall mellom 1 og 100." });
    }

    try {
      const familyId = getUserFamilyId(req.session.user.userId);
      const existing = db.prepare(`
        SELECT chore_id AS choreId
        FROM chores
        WHERE family_id = ? AND lower(chore_name) = lower(?) AND is_active = 1
      `).get(familyId, normalizedName);
      if (existing) {
        return res.status(409).json({ error: "Denne oppgaven finnes allerede i familien." });
      }

      const result = db.prepare(`
        INSERT INTO chores (family_id, chore_name, description, points, is_active)
        VALUES (?, ?, ?, ?, 1)
      `).run(
        familyId,
        normalizedName,
        normalizedDescription || null,
        parsedPoints,
      );

      return res.status(201).json({
        chore: {
          choreId: Number(result.lastInsertRowid),
          name: normalizedName,
          description: normalizedDescription,
          points: parsedPoints,
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
