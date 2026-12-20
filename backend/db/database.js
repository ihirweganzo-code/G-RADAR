const fs = require('fs');
const path = require('path');
const { v4: uuid } = require('uuid');
const config = require('../config');

const DB_DIR = path.join(__dirname);
const DB_FILE = path.join(DB_DIR, 'gradar.json');

function readDB() {
  try {
    if (fs.existsSync(DB_FILE)) {
      return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    }
  } catch (e) {
    console.error('Error reading database:', e.message);
  }
  return getDefaultDB();
}

function writeDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function getDefaultDB() {
  return {
    admins: [],
    users: [],
    games: [],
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
}

function initDB() {
  const db = readDB();
  let changed = false;
  const collections = Object.keys(getDefaultDB());
  for (const col of collections) {
    if (!db[col]) {
      db[col] = [];
      changed = true;
    }
  }
  if (changed) writeDB(db);
}

initDB();

// Generic collection helpers
function getAll(collection) {
  return readDB()[collection] || [];
}

function getById(collection, id) {
  const items = getAll(collection);
  return items.find(item => item.id === id) || null;
}

function insert(collection, record) {
  const db = readDB();
  if (!db[collection]) db[collection] = [];
  const newRecord = { id: uuid(), created_at: new Date().toISOString(), ...record };
  db[collection].push(newRecord);
  writeDB(db);
  return newRecord;
}

function update(collection, id, updates) {
  const db = readDB();
  if (!db[collection]) return null;
  const idx = db[collection].findIndex(item => item.id === id);
  if (idx === -1) return null;
  db[collection][idx] = { ...db[collection][idx], ...updates, updated_at: new Date().toISOString() };
  writeDB(db);
  return db[collection][idx];
}

function remove(collection, id) {
  const db = readDB();
  if (!db[collection]) return false;
  const len = db[collection].length;
  db[collection] = db[collection].filter(item => item.id !== id);
  writeDB(db);
  return db[collection].length < len;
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

module.exports = { readDB, writeDB, getAll, getById, insert, update, remove, findBy, findOne, countAll };
