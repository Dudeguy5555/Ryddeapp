PRAGMA foreign_keys = ON;

-- Familier
CREATE TABLE families (
    family_id INTEGER PRIMARY KEY AUTOINCREMENT,
    family_name TEXT NOT NULL
);

-- Brukere
CREATE TABLE users (
    user_id INTEGER PRIMARY KEY AUTOINCREMENT,
    family_id INTEGER NOT NULL,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    first_name TEXT NOT NULL,
    role TEXT DEFAULT 'member',

    FOREIGN KEY (family_id)
        REFERENCES families(family_id)
);

-- Husarbeidsoppgaver
CREATE TABLE chores (
    chore_id INTEGER PRIMARY KEY AUTOINCREMENT,
    family_id INTEGER NOT NULL,
    chore_name TEXT NOT NULL,
    description TEXT,
    points INTEGER DEFAULT 1,
    is_active INTEGER DEFAULT 1,

    FOREIGN KEY (family_id)
        REFERENCES families(family_id),

    UNIQUE (family_id, chore_name)
);

-- Registreringer av utført husarbeid
CREATE TABLE completions (
    completion_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    chore_id INTEGER NOT NULL,
    completed_at TEXT DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id)
        REFERENCES users(user_id),

    FOREIGN KEY (chore_id)
        REFERENCES chores(chore_id)
);