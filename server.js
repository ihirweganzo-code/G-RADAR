const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const path = require('path');
const os = require('os');
const config = require('./backend/config');
const { findOne, insert, update } = require('./backend/db/database');

const apiRoutes = require('./backend/routes/api');
const adminRoutes = require('./backend/routes/admin');
const adminContentRoutes = require('./backend/routes/admin-content');
const userRoutes = require('./backend/routes/user');
const { setLocals, requireAuth } = require('./backend/middleware/auth');

const app = express();

app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));
app.use(cors({
  origin: true,
  credentials: true,
}));
app.use(express.json({ limit: '200kb' }));
app.use(express.urlencoded({ extended: true, limit: '200kb' }));

app.use(session({
  name: 'gradar.sid',
  secret: config.sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: config.nodeEnv === 'production',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000,
  },
}));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later' },
});

const subscribeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many subscription attempts, please try again later' },
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function wantsJson(req) {
  return req.xhr
    || req.headers.accept?.includes('application/json')
    || req.headers['content-type']?.includes('json');
}

function subscribeHandler(req, res) {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!email || !EMAIL_RE.test(email)) {
    const payload = { error: 'Valid email required' };
    if (wantsJson(req)) return res.status(400).json(payload);
    return res.status(400).send('Invalid email');
  }

  const existing = findOne('subscribers', s => String(s.email || '').toLowerCase() === email);
  if (existing && existing.is_active) {
    const payload = { error: 'Already subscribed' };
    if (wantsJson(req)) return res.status(409).json(payload);
    return res.status(409).send('Already subscribed');
  }

  if (existing && !existing.is_active) {
    update('subscribers', existing.id, { is_active: true, unsubscribed_at: null });
  } else {
    insert('subscribers', { email, is_active: true });
  }

  if (wantsJson(req)) {
    return res.status(201).json({ ok: true, message: 'Subscribed! See you Friday.' });
  }
  res.send('Subscribed!');
}

function unsubscribeHandler(req, res) {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!email) {
    if (wantsJson(req)) return res.status(400).json({ error: 'Email required' });
    return res.status(400).send('Email required');
  }

  const existing = findOne('subscribers', s => String(s.email || '').toLowerCase() === email);
  if (existing) {
    update('subscribers', existing.id, { is_active: false, unsubscribed_at: new Date().toISOString() });
  }
  if (wantsJson(req)) return res.json({ ok: true, message: 'You have been unsubscribed.' });
  res.send('You have been unsubscribed.');
}

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'backend/views'));

app.use(setLocals);

// --- JSON API ---
app.post('/api/subscribe', subscribeLimiter, subscribeHandler);
app.post('/api/unsubscribe', subscribeLimiter, unsubscribeHandler);
app.use('/api/auth', apiLimiter, userRoutes);
app.use('/api', apiLimiter, apiRoutes);

// --- Block access to server source, database and dependencies ---
app.use((req, res, next) => {
  let decodedPath = req.path;
  try {
    decodedPath = decodeURIComponent(req.path);
  } catch (e) { /* keep raw path */ }
  const normalized = decodedPath.replace(/\\/g, '/').toLowerCase();
  const segments = normalized.split('/').filter(Boolean);
  const blockedSegments = new Set(['backend', 'node_modules', '.git', '.vscode', '.env']);
  const blockedFiles = new Set(['server.js', 'package.json', 'package-lock.json', 'gradar.json', '.env']);
  const lastSegment = segments[segments.length - 1] || '';
  const isBlocked = segments.some(s => blockedSegments.has(s) || s.startsWith('.'))
    || blockedFiles.has(lastSegment)
    || lastSegment.endsWith('.json');
  if (isBlocked) {
    if (normalized.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
    return res.status(404).send('Not found');
  }
  next();
});

// --- Static frontend assets (root files only) ---
app.use('/public', express.static(path.join(__dirname, 'public')));
app.use(express.static(path.join(__dirname), {
  index: 'index.html',
  extensions: ['html'],
  dotfiles: 'deny',
}));

// --- Admin panel ---
app.use('/admin', adminRoutes);
app.use('/admin', requireAuth, adminContentRoutes);

// --- User pages / HTML forms ---
app.use('/user', userRoutes);

app.get('/newsletter', (req, res) => {
  res.sendFile(path.join(__dirname, 'GRADAR.HTML'));
});
console.log(`  User panel:      http://localhost:${config.port}/user`);
console.log(`  Newsletter:      http://localhost:${config.port}/newsletter`); 

// Legacy form endpoints
app.post('/subscribe', subscribeLimiter, subscribeHandler);
app.post('/unsubscribe', subscribeLimiter, unsubscribeHandler);

// --- 404 ---
app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
  res.status(404).send(`
    <!DOCTYPE html>
    <html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>404 — GRADAR</title>
    <style>
      body{margin:0;background:#0b0714;color:#f3effa;font-family:'Space Grotesk',sans-serif;display:flex;justify-content:center;align-items:center;min-height:100vh;text-align:center;}
      h1{font-size:6rem;color:#4defff;margin:0;}
      p{color:#9c8fb8;margin:12px 0 30px;}
      a{color:#4defff;text-decoration:none;font-family:monospace;}
      a:hover{text-decoration:underline;}
    </style></head>
    <body><div><h1>404</h1><p>Signal lost. Page not found.</p><a href="/">Return to base</a></div></body></html>
  `);
});

// --- Error handler ---
app.use((err, req, res, next) => {
  console.error('Request error:', err.message);
  if (res.headersSent) return next(err);
  const status = err.status || err.statusCode || 500;
  const message = status >= 500 ? 'Internal server error' : (err.type === 'entity.parse.failed' ? 'Invalid JSON body' : err.message);
  if (wantsJson(req) || req.path.startsWith('/api/')) {
    return res.status(status).json({ error: message });
  }
  res.status(status).send('Something went wrong. Please try again.');
});

function getNetworkIPs() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push({ name, address: iface.address });
      }
    }
  }
  return ips;
}

function start() {
  return app.listen(config.port, config.host, () => {
    const isWildcard = config.host === '0.0.0.0' || config.host === '::';
    const networkIPs = getNetworkIPs();

    console.log(`\n  GRADAR server running at http://localhost:${config.port}`);
    if (isWildcard && networkIPs.length) {
      networkIPs.forEach(({ name, address }) => {
        console.log(`  Network access:  http://${address}:${config.port}  (${name})`);
      });
    }
    console.log(`  Admin panel:     http://localhost:${config.port}/admin`);
    console.log(`  API base:        http://localhost:${config.port}/api`);
    console.log('');
  });
}

if (require.main === module) {
  start();
}

module.exports = { app, start };
