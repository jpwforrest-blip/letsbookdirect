const path = require('path');
const fs = require('fs');

const DB_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DB_DIR, 'analytics.db');

let db;
let dbAvailable = false;

function initDb() {
  try {
    const Database = require('better-sqlite3');

    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }

    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');

    db.exec(`
      CREATE TABLE IF NOT EXISTS searches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        property_name TEXT,
        location TEXT,
        source_platform TEXT,
        source_url TEXT,
        results_count INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS link_clicks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        search_id INTEGER,
        clicked_url TEXT,
        domain TEXT,
        confidence TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (search_id) REFERENCES searches(id)
      );

      CREATE TABLE IF NOT EXISTS email_captures (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL,
        context TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    dbAvailable = true;
    return db;
  } catch (err) {
    console.warn('SQLite not available, analytics will be disabled:', err.message);
    dbAvailable = false;
    // Return a no-op proxy so callers don't crash
    db = createNoOpDb();
    return db;
  }
}

function createNoOpDb() {
  const noOpStmt = {
    run: () => ({ lastInsertRowid: null, changes: 0 }),
    get: () => null,
    all: () => [],
  };
  return {
    prepare: () => noOpStmt,
    exec: () => {},
  };
}

function getDb() {
  if (!db) initDb();
  return db;
}

function isDbAvailable() {
  return dbAvailable;
}

module.exports = { initDb, getDb, isDbAvailable };
