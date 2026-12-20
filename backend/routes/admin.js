const express = require('express');
const bcrypt = require('bcryptjs');
const { findOne, getById, update } = require('../db/database');
const { requireAuth, flash } = require('../middleware/auth');

const router = express.Router();

router.get('/login', (req, res) => {
  if (req.session?.adminId) return res.redirect('/admin');
  res.render('login', { error: null });
});

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  const admin = findOne('admins', a => a.username === username);

  if (!admin || !bcrypt.compareSync(password, admin.password)) {
    return res.render('login', { error: 'Invalid credentials' });
  }

  req.session.adminId = admin.id;
  req.session.adminUsername = admin.username;
  res.redirect('/admin');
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
