const express = require('express');
const { getAll, getById, insert, update, remove, countAll } = require('../db/database');
const { flash } = require('../middleware/auth');

const router = express.Router();

// Dashboard
router.get('/', (req, res) => {
  res.render('dashboard', {
    active: 'dashboard',
    stats: {
      games: countAll('games'),
      news: countAll('news'),
      subscribers: getAll('subscribers').filter(s => s.is_active).length,
      newsletters: countAll('newsletters'),
    },
  });
});

// Games
router.get('/games', (req, res) => {
  const games = getAll('games').sort((a, b) => (a.release_date || '').localeCompare(b.release_date || ''));
  res.render('games/index', { active: 'games', games });
});

router.get('/games/new', (req, res) => {
  res.render('games/form', { active: 'games', game: null });
});

router.post('/games', (req, res) => {
  const { title, description, genre, platforms, release_date, icon_svg, featured } = req.body;
  insert('games', { title, description, genre, platforms, release_date, icon_svg: icon_svg || '', featured: featured === '1' });
  flash(req, 'Game created');
  res.redirect('/admin/games');
});

router.get('/games/:id/edit', (req, res) => {
  const game = getById('games', req.params.id);
  if (!game) return res.redirect('/admin/games');
  res.render('games/form', { active: 'games', game });
});

router.post('/games/:id', (req, res) => {
  const { title, description, genre, platforms, release_date, icon_svg, featured } = req.body;
  update('games', req.params.id, { title, description, genre, platforms, release_date, icon_svg: icon_svg || '', featured: featured === '1' });
  flash(req, 'Game updated');
  res.redirect('/admin/games');
});

router.post('/games/:id/delete', (req, res) => {
  remove('games', req.params.id);
  flash(req, 'Game deleted');
  res.redirect('/admin/games');
});

// News
router.get('/news', (req, res) => {
  const articles = getAll('news').sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.render('news/index', { active: 'news', articles });
});

router.get('/news/new', (req, res) => {
  res.render('news/form', { active: 'news', article: null });
});

router.post('/news', (req, res) => {
  const { title, description, category, source, source_date, is_feature } = req.body;
  insert('news', { title, description, category, source, source_date, is_feature: is_feature === '1' });
  flash(req, 'Article created');
  res.redirect('/admin/news');
});

router.get('/news/:id/edit', (req, res) => {
  const article = getById('news', req.params.id);
  if (!article) return res.redirect('/admin/news');
  res.render('news/form', { active: 'news', article });
});

router.post('/news/:id', (req, res) => {
  const { title, description, category, source, source_date, is_feature } = req.body;
  update('news', req.params.id, { title, description, category, source, source_date, is_feature: is_feature === '1' });
  flash(req, 'Article updated');
  res.redirect('/admin/news');
});

router.post('/news/:id/delete', (req, res) => {
  remove('news', req.params.id);
  flash(req, 'Article deleted');
  res.redirect('/admin/news');
});

// Subscribers
router.get('/subscribers', (req, res) => {
  const subscribers = getAll('subscribers').sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.render('subscribers', { active: 'subscribers', subscribers });
});

router.post('/subscribers/:id/delete', (req, res) => {
  remove('subscribers', req.params.id);
  flash(req, 'Subscriber removed');
  res.redirect('/admin/subscribers');
});

// Newsletters
router.get('/newsletters', (req, res) => {
  const newsletters = getAll('newsletters').sort((a, b) => (b.issue_number || 0) - (a.issue_number || 0));
  res.render('newsletters/index', { active: 'newsletters', newsletters });
});

// Ticker
router.get('/ticker', (req, res) => {
  const items = getAll('ticker_items').sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  res.render('ticker', { active: 'ticker', items });
});

router.post('/ticker', (req, res) => {
  const { text } = req.body;
  if (text && text.trim()) {
    const items = getAll('ticker_items');
    const maxOrder = items.reduce((max, i) => Math.max(max, i.sort_order || 0), 0);
    insert('ticker_items', { text: text.trim(), is_active: true, sort_order: maxOrder + 1 });
  }
  flash(req, 'Ticker item added');
  res.redirect('/admin/ticker');
});

router.post('/ticker/:id/delete', (req, res) => {
  remove('ticker_items', req.params.id);
  flash(req, 'Ticker item removed');
  res.redirect('/admin/ticker');
});

// Pro Tips
router.get('/tips', (req, res) => {
  const tips = getAll('pro_tips').sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  res.render('tips', { active: 'tips', tips });
});

router.post('/tips', (req, res) => {
  const { game_name, title, description } = req.body;
  const items = getAll('pro_tips');
  const maxOrder = items.reduce((max, t) => Math.max(max, t.sort_order || 0), 0);
  insert('pro_tips', { game_name, title, description, sort_order: maxOrder + 1 });
  flash(req, 'Tip added');
  res.redirect('/admin/tips');
});

router.post('/tips/:id/delete', (req, res) => {
  remove('pro_tips', req.params.id);
  flash(req, 'Tip removed');
  res.redirect('/admin/tips');
});

module.exports = router;
