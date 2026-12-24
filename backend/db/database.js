const fs = require('fs');
const path = require('path');
const { v4: uuid } = require('uuid');

const DB_DIR = __dirname;
const DB_FILE = path.join(DB_DIR, 'gradar.json');

const DEFAULT_COLLECTIONS = {
  admins: [],
  users: [],
  games: [],
  library_games: [],
  news: [],
  subscribers: [],
  newsletters: [],
  newsletter_news: [],
  newsletter_games: [],
  newsletter_tips: [],
  newsletter_updates: [],
  ticker_items: [],
  pro_tips: [],
};

function getDefaultDB() {
  return JSON.parse(JSON.stringify(DEFAULT_COLLECTIONS));
}

function readDB() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      return parsed && typeof parsed === 'object' ? parsed : getDefaultDB();
    }
  } catch (e) {
    console.error('Error reading database:', e.message);
  }
  return getDefaultDB();
}

function writeDB(data) {
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

function initDB() {
  const db = readDB();
  let changed = false;
  for (const [col, fallback] of Object.entries(DEFAULT_COLLECTIONS)) {
    if (!Array.isArray(db[col])) {
      db[col] = fallback;
      changed = true;
    }
  }
  if (changed) writeDB(db);
}

initDB();

function getAll(collection) {
  return readDB()[collection] || [];
}

function getById(collection, id) {
  return getAll(collection).find(item => item.id === id) || null;
}

function insert(collection, record) {
  const db = readDB();
  if (!Array.isArray(db[collection])) db[collection] = [];
  const newRecord = { id: uuid(), created_at: new Date().toISOString(), ...record };
  db[collection].push(newRecord);
  writeDB(db);
  return newRecord;
}

function update(collection, id, updates) {
  const db = readDB();
  if (!Array.isArray(db[collection])) return null;
  const idx = db[collection].findIndex(item => item.id === id);
  if (idx === -1) return null;
  db[collection][idx] = { ...db[collection][idx], ...updates, updated_at: new Date().toISOString() };
  writeDB(db);
  return db[collection][idx];
}

function remove(collection, id) {
  const db = readDB();
  if (!Array.isArray(db[collection])) return false;
  const len = db[collection].length;
  db[collection] = db[collection].filter(item => item.id !== id);
  if (db[collection].length === len) return false;
  writeDB(db);
  return true;
}

function removeWhere(collection, predicate) {
  const db = readDB();
  if (!Array.isArray(db[collection])) return 0;
  const before = db[collection].length;
  db[collection] = db[collection].filter(item => !predicate(item));
  const removed = before - db[collection].length;
  if (removed) writeDB(db);
  return removed;
}

function findBy(collection, predicate) {
  return getAll(collection).filter(predicate);
}

function findOne(collection, predicate) {
  return getAll(collection).find(predicate) || null;
}

function countAll(collection) {
  return getAll(collection).length;
}

function groupBy(items, keySelector) {
  const groups = new Map();
  for (const item of items) {
    const rawKey = keySelector(item);
    const keys = Array.isArray(rawKey) ? rawKey : [rawKey];
    for (const key of keys) {
      const k = String(key || 'Uncategorized');
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(item);
    }
  }
  return Array.from(groups.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, entries]) => ({ name, count: entries.length, items: entries }));
}

module.exports = {
  DEFAULT_COLLECTIONS,
  readDB,
  writeDB,
  getAll,
  getById,
  insert,
  update,
  remove,
  removeWhere,
  findBy,
  findOne,
  countAll,
  groupBy,
};
