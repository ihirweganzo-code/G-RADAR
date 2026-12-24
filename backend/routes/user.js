const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { findOne, insert, update } = require('../db/database');
const { requireUserAuth, flash } = require('../middleware/auth');

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-zA-Z0-9_]+$/;

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  message: { error: 'Too many registration attempts, please try again later' },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many login attempts, please try again later' },
});

function wantsJson(req) {
  return req.xhr
    || req.headers.accept?.includes('application/json')
    || req.headers['content-type']?.includes('json')
    || req.query.format === 'json';
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    is_active: user.is_active !== false,
    watchlist: Array.isArray(user.watchlist) ? user.watchlist : [],
    created_at: user.created_at,
  };
}

function sendError(req, res, status, message, view, extra = {}) {
  if (wantsJson(req)) return res.status(status).json({ error: message, ...extra });
  return res.status(status).render(view, { error: message, ...extra });
}

function startUserSession(req, user, done) {
  const assign = () => {
    req.session.userId = user.id;
    req.session.username = user.username;
    req.session.userEmail = user.email;
    done();
  };
  if (typeof req.session.regenerate === 'function') {
    req.session.regenerate(err => {
      if (err) return done(err);
      assign();
    });
  } else {
    assign();
  }
}

// --- Register ---
router.get('/register', (req, res) => {
  if (req.session?.userId) {
    if (wantsJson(req)) return res.json({ user: publicUser(findOne('users', u => u.id === req.session.userId)) });
    return res.redirect('/user/profile');
  }
  res.render('register', { error: null });
});

router.post('/register', registerLimiter, (req, res) => {
  const username = String(req.body.username || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const confirmPassword = req.body.confirm_password === undefined ? password : String(req.body.confirm_password);

  const fail = (status, message) => sendError(req, res, status, message, 'register');
  if (!username || !email || !password) return fail(400, 'All fields are required');
  if (username.length < 3 || username.length > 30) return fail(400, 'Username must be 3-30 characters');
  if (!USERNAME_RE.test(username)) return fail(400, 'Username can only contain letters, numbers, and underscores');
  if (!EMAIL_RE.test(email)) return fail(400, 'Please enter a valid email address');
  if (password.length < 8) return fail(400, 'Password must be at least 8 characters');
  if (password.length > 128) return fail(400, 'Password is too long');
  if (password !== confirmPassword) return fail(400, 'Passwords do not match');

  if (findOne('users', u => u.username.toLowerCase() === username.toLowerCase())) {
    return fail(409, 'Username is already taken');
  }
  if (findOne('users', u => u.email.toLowerCase() === email)) {
    return fail(409, 'An account with this email already exists');
  }

  const hash = bcrypt.hashSync(password, 10);
  const user = insert('users', { username, email, password: hash, is_active: true, watchlist: [] });

  startUserSession(req, user, err => {
    if (err) return fail(500, 'Could not start session');
    if (wantsJson(req)) return res.status(201).json({ ok: true, user: publicUser(user) });
    flash(req, 'Welcome to GRADAR! Your account has been created.');
    res.redirect('/user/profile');
  });
});

// --- Login ---
router.get('/login', (req, res) => {
  if (req.session?.userId) {
    if (wantsJson(req)) return res.json({ user: publicUser(findOne('users', u => u.id === req.session.userId)) });
    return res.redirect('/user/profile');
  }
  res.render('user-login', { error: null });
});

router.post('/login', loginLimiter, (req, res) => {
  const login = String(req.body.login || req.body.username || req.body.email || '').trim();
  const password = String(req.body.password || '');

  if (!login || !password) return sendError(req, res, 400, 'Please enter your username/email and password', 'user-login');

  const needle = login.toLowerCase();
  const user = findOne('users', u => u.username.toLowerCase() === needle || u.email.toLowerCase() === needle);

  if (!user || !bcrypt.compareSync(password, user.password)) {
    return sendError(req, res, 401, 'Invalid credentials', 'user-login');
  }
  if (user.is_active === false) {
    return sendError(req, res, 403, 'This account has been deactivated', 'user-login');
  }

  startUserSession(req, user, err => {
    if (err) return sendError(req, res, 500, 'Could not start session', 'user-login');
    if (wantsJson(req)) return res.json({ ok: true, user: publicUser(user) });
    flash(req, `Welcome back, ${user.username}!`);
    res.redirect('/user/profile');
  });
});

// --- Session info ---
router.get('/me', (req, res) => {
  if (!req.session?.userId) return res.status(401).json({ error: 'Not signed in', user: null });
  const user = findOne('users', u => u.id === req.session.userId);
  if (!user) return res.status(401).json({ error: 'Session expired', user: null });
  res.json({ user: publicUser(user) });
});

// --- Logout ---
function logout(req, res, jsonStatus = 200) {
  if (typeof req.session.destroy !== 'function') {
    if (wantsJson(req)) return res.status(jsonStatus).json({ ok: true });
    return res.redirect('/');
  }
  req.session.destroy(() => {
    if (wantsJson(req)) return res.status(jsonStatus).json({ ok: true });
    res.redirect('/');
  });
}

router.get('/logout', (req, res) => logout(req, res));
router.post('/logout', (req, res) => logout(req, res));

// --- Profile ---
router.get('/profile', requireUserAuth, (req, res) => {
  const user = findOne('users', u => u.id === req.session.userId);
  if (wantsJson(req)) return res.json({ user: publicUser(user) });
  res.render('profile', { user });
});

router.post('/profile', requireUserAuth, (req, res) => {
  const user = findOne('users', u => u.id === req.session.userId);
  if (!user) {
    if (wantsJson(req)) return res.status(401).json({ error: 'Session expired' });
    return res.redirect('/user/login');
  }

  const email = req.body.email === undefined ? user.email : String(req.body.email || '').trim().toLowerCase();
  const currentPassword = String(req.body.current_password || '');
  const newPassword = String(req.body.new_password || '');
  const confirmPassword = String(req.body.confirm_password || '');

  const fail = (status, message) => {
    if (wantsJson(req)) return res.status(status).json({ error: message });
    return res.status(status).render('profile', { user, error: message });
  };

  if (email !== user.email) {
    if (!EMAIL_RE.test(email)) return fail(400, 'Please enter a valid email address');
    const emailTaken = findOne('users', u => u.email.toLowerCase() === email && u.id !== user.id);
    if (emailTaken) return fail(409, 'Email is already in use');
  }

  if (newPassword) {
    if (currentPassword && !bcrypt.compareSync(currentPassword, user.password)) {
      return fail(400, 'Current password is incorrect');
    }
    if (!currentPassword && user.password) {
      return fail(400, 'Current password is required');
    }
    if (newPassword.length < 8) return fail(400, 'New password must be at least 8 characters');
    if (newPassword !== confirmPassword) return fail(400, 'New passwords do not match');
  }

  const changes = {};
  if (email !== user.email) {
    changes.email = email;
  }
  if (newPassword) {
    changes.password = bcrypt.hashSync(newPassword, 10);
  }

  const updated = Object.keys(changes).length ? update('users', user.id, changes) : user;
  if (changes.email) req.session.userEmail = changes.email;

  if (wantsJson(req)) return res.json({ ok: true, user: publicUser(updated) });
  flash(req, 'Profile updated successfully');
  res.redirect('/user/profile');
});

module.exports = router;
