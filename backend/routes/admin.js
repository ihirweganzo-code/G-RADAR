const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { findOne, getById, update } = require('../db/database');
const { requireAuth, flash } = require('../middleware/auth');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many login attempts, please try again later' },
});

router.get('/login', (req, res) => {
  if (req.session?.adminId) return res.redirect('/admin');
  res.render('login', { error: null });
});

router.post('/login', loginLimiter, (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  const admin = username ? findOne('admins', a => a.username === username) : null;

  if (!admin || !password || !bcrypt.compareSync(password, admin.password)) {
    return res.status(401).render('login', { error: 'Invalid credentials' });
  }

  const finish = () => {
    req.session.adminId = admin.id;
    req.session.adminUsername = admin.username;
    res.redirect('/admin');
  };
  if (typeof req.session.regenerate === 'function') {
    req.session.regenerate(err => {
      if (err) return res.status(500).render('login', { error: 'Could not start session' });
      finish();
    });
  } else {
    finish();
  }
});

router.get('/logout', requireAuth, (req, res) => {
  req.session.destroy(() => {
    res.redirect('/admin/login');
  });
});

router.get('/password', requireAuth, (req, res) => {
  res.render('password', { error: null });
});

router.post('/password', requireAuth, (req, res) => {
  const { current_password, new_password, confirm_password } = req.body;

  if (!new_password || new_password.length < 8) {
    return res.render('password', { error: 'New password must be at least 8 characters' });
  }

  if (new_password !== confirm_password) {
    return res.render('password', { error: 'Passwords do not match' });
  }

  const admin = getById('admins', req.session.adminId);
  if (!admin || !bcrypt.compareSync(current_password, admin.password)) {
    return res.render('password', { error: 'Current password is incorrect' });
  }

  const hash = bcrypt.hashSync(new_password, 10);
  update('admins', admin.id, { password: hash });
  flash(req, 'Password updated successfully');
  res.redirect('/admin');
});

module.exports = router;
