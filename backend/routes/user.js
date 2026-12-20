const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { findOne, insert, update } = require('../db/database');
const { requireUserAuth, flash } = require('../middleware/auth');

const router = express.Router();

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: { error: 'Too many registration attempts, please try again later' },
});

router.get('/register', (req, res) => {
  if (req.session?.userId) return res.redirect('/user/profile');
  res.render('register', { error: null });
});

router.post('/register', registerLimiter, (req, res) => {
  const { username, email, password, confirm_password } = req.body;

  if (!username || !email || !password) {
    return res.render('register', { error: 'All fields are required' });
  }

  if (username.length < 3 || username.length > 30) {
    return res.render('register', { error: 'Username must be 3-30 characters' });
  }

  if (!/^[a-zA-Z0-9_]+$/.test(username)) {
    return res.render('register', { error: 'Username can only contain letters, numbers, and underscores' });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.render('register', { error: 'Please enter a valid email address' });
  }

  if (password.length < 6) {
    return res.render('register', { error: 'Password must be at least 6 characters' });
  }

  if (password !== confirm_password) {
    return res.render('register', { error: 'Passwords do not match' });
  }

  const existingUser = findOne('users', u => u.username === username);
  if (existingUser) {
    return res.render('register', { error: 'Username is already taken' });
  }

  const existingEmail = findOne('users', u => u.email === email);
  if (existingEmail) {
    return res.render('register', { error: 'An account with this email already exists' });
  }

  const hash = bcrypt.hashSync(password, 10);
  const user = insert('users', {
    username,
    email,
    password: hash,
    is_active: true,
  });

  req.session.userId = user.id;
  req.session.username = user.username;
  req.session.userEmail = user.email;

  flash(req, 'Welcome to GRADAR! Your account has been created.');
  res.redirect('/user/profile');
});

router.get('/login', (req, res) => {
  if (req.session?.userId) return res.redirect('/user/profile');
  res.render('user-login', { error: null });
});

router.post('/login', (req, res) => {
  const { login, password } = req.body;

  if (!login || !password) {
    return res.render('user-login', { error: 'Please enter your username/email and password' });
  }

  const user = findOne('users', u => u.username === login || u.email === login);

  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.render('user-login', { error: 'Invalid credentials' });
  }

  if (!user.is_active) {
    return res.render('user-login', { error: 'This account has been deactivated' });
  }

  req.session.userId = user.id;
  req.session.username = user.username;
  req.session.userEmail = user.email;

  flash(req, `Welcome back, ${user.username}!`);
  res.redirect('/user/profile');
});

router.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

router.get('/profile', requireUserAuth, (req, res) => {
  res.render('profile', { user: findOne('users', u => u.id === req.session.userId) });
});

router.post('/profile', requireUserAuth, (req, res) => {
  const { email, current_password, new_password, confirm_password } = req.body;
  const user = findOne('users', u => u.id === req.session.userId);
  if (!user) return res.redirect('/user/login');

  if (email && email.trim() && email !== user.email) {
    const emailTaken = findOne('users', u => u.email === email && u.id !== user.id);
    if (emailTaken) {
      return res.render('profile', { user, error: 'Email is already in use' });
    }
    update('users', user.id, { email });
    req.session.userEmail = email;
  }

  if (current_password && new_password) {
    if (!bcrypt.compareSync(current_password, user.password)) {
      return res.render('profile', { user, error: 'Current password is incorrect' });
    }
    if (new_password.length < 6) {
      return res.render('profile', { user, error: 'New password must be at least 6 characters' });
    }
    if (new_password !== confirm_password) {
      return res.render('profile', { user, error: 'New passwords do not match' });
    }
    const hash = bcrypt.hashSync(new_password, 10);
    update('users', user.id, { password: hash });
  }

  flash(req, 'Profile updated successfully');
  res.redirect('/user/profile');
});

module.exports = router;
