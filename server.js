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

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));
app.use(cors({
  origin: true,
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: config.sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: config.nodeEnv === 'production',
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000,
  },
}));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: 'Too many requests, please try again later' },
});

const subscribeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: { error: 'Too many subscription attempts, please try again later' },
});

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'backend/views'));

app.use(setLocals);

app.use('/api', apiLimiter, apiRoutes);

app.use((req, res, next) => {
  const blocked = ['/.env', '/backend/db/gradar.json', '/package.json', '/package-lock.json'];
  if (blocked.some(p => req.path === p || req.path.endsWith(p))) {
    return res.status(404).send('Not found');
  }
  next();
});

app.use('/public', express.static(path.join(__dirname, 'public')));
app.use(express.static(path.join(__dirname), {
  index: 'index.html',
  extensions: ['html'],
}));

app.use('/admin', adminRoutes);
app.use('/admin', requireAuth, adminContentRoutes);

app.use('/user', userRoutes);

app.get('/newsletter', (req, res) => {
  res.sendFile(path.join(__dirname, 'GRADAR.HTML'));
});

app.post('/subscribe', subscribeLimiter, (req, res) => {
  const { email } = req.body;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    if (req.xhr || req.headers['content-type']?.includes('json')) {
      return res.status(400).json({ error: 'Valid email required' });
    }
    return res.status(400).send('Invalid email');
  }

  const existing = findOne('subscribers', s => s.email === email);
  if (existing && existing.is_active) {
    if (req.xhr || req.headers['content-type']?.includes('json')) {
      return res.status(409).json({ error: 'Already subscribed' });
    }
    return res.status(409).send('Already subscribed');
  }

  if (existing && !existing.is_active) {
    update('subscribers', existing.id, { is_active: true, unsubscribed_at: null });
  } else {
    insert('subscribers', { email, is_active: true });
  }

  if (req.xhr || req.headers['content-type']?.includes('json')) {
    return res.json({ message: 'Subscribed! See you Friday.' });
  }
  res.send('Subscribed!');
});

app.post('/unsubscribe', (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).send('Email required');

  const existing = findOne('subscribers', s => s.email === email);
  if (existing) {
    update('subscribers', existing.id, { is_active: false, unsubscribed_at: new Date().toISOString() });
  }
  res.send('You have been unsubscribed.');
});

app.use((req, res) => {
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

app.listen(config.port, config.host, () => {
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
  if (isWildcard && networkIPs.length) {
    console.log(`  Other devices:   http://${networkIPs[0]?.address || 'YOUR_IP'}:${config.port}/newsletter`);
  }
  console.log('');
});
