const db = require('../db/database');

function requireAuth(req, res, next) {
  if (req.session && req.session.adminId) {
    return next();
  }
  if (req.xhr || req.path.startsWith('/api/')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  return res.redirect('/admin/login');
}

function requireUserAuth(req, res, next) {
  if (req.session && req.session.userId) {
    return next();
  }
  if (req.xhr || req.headers['content-type']?.includes('json')) {
    return res.status(401).json({ error: 'Please sign in to continue' });
  }
  return res.redirect('/user/login');
}

function setLocals(req, res, next) {
  res.locals.admin = req.session?.adminId ? { id: req.session.adminId, username: req.session.adminUsername } : null;
  res.locals.user = req.session?.userId ? { id: req.session.userId, username: req.session.username, email: req.session.userEmail } : null;
  res.locals.flash = req.session?.flash || null;
  delete req.session?.flash;
  next();
}

function flash(req, message, type = 'success') {
  req.session.flash = { message, type };
}

module.exports = { requireAuth, requireUserAuth, setLocals, flash };
