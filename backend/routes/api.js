const express = require('express');
const { getAll, getById, countAll } = require('../db/database');

const router = express.Router();

// --- Public API ---

router.get('/games', (req, res) => {
  const games = getAll('games').sort((a, b) => (a.release_date || '').localeCompare(b.release_date || ''));
  res.json(games);
});

router.get('/games/:id', (req, res) => {
  const game = getById('games', req.params.id);
  if (!game) return res.status(404).json({ error: 'Game not found' });
  res.json(game);
});

router.get('/news', (req, res) => {
  const articles = getAll('news').sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.json(articles);
});

router.get('/news/:id', (req, res) => {
  const article = getById('news', req.params.id);
  if (!article) return res.status(404).json({ error: 'Article not found' });
  res.json(article);
});

router.get('/ticker', (req, res) => {
  const items = getAll('ticker_items')
    .filter(i => i.is_active)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  res.json(items);
});

router.get('/tips', (req, res) => {
  const tips = getAll('pro_tips').sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  res.json(tips);
});

router.get('/newsletters', (req, res) => {
  const newsletters = getAll('newsletters').sort((a, b) => (b.issue_number || 0) - (a.issue_number || 0));
  res.json(newsletters);
});

router.get('/newsletters/latest', (req, res) => {
  const newsletters = getAll('newsletters').sort((a, b) => (b.issue_number || 0) - (a.issue_number || 0));
  const newsletter = newsletters[0];
  if (!newsletter) return res.status(404).json({ error: 'No newsletters found' });

  const news = getAll('newsletter_news')
    .filter(n => n.newsletter_id === newsletter.id)
    .sort((a, b) => (b.is_feature ? 1 : 0) - (a.is_feature ? 1 : 0) || (a.sort_order || 0) - (b.sort_order || 0));
  const games = getAll('newsletter_games')
    .filter(g => g.newsletter_id === newsletter.id)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const tips = getAll('newsletter_tips')
    .filter(t => t.newsletter_id === newsletter.id)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const updates = getAll('newsletter_updates')
    .filter(u => u.newsletter_id === newsletter.id)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

  res.json({ ...newsletter, news, games, tips, updates });
});

router.get('/newsletters/:id', (req, res) => {
  const newsletter = getById('newsletters', req.params.id);
  if (!newsletter) return res.status(404).json({ error: 'Newsletter not found' });

  const news = getAll('newsletter_news').filter(n => n.newsletter_id === newsletter.id);
  const games = getAll('newsletter_games').filter(g => g.newsletter_id === newsletter.id);
  const tips = getAll('newsletter_tips').filter(t => t.newsletter_id === newsletter.id);
  const updates = getAll('newsletter_updates').filter(u => u.newsletter_id === newsletter.id);

  res.json({ ...newsletter, news, games, tips, updates });
});

// --- Stats ---
router.get('/stats', (req, res) => {
  const games = countAll('games');
  const platformSet = new Set();
  getAll('games').forEach(g => {
    if (g.platforms) g.platforms.split(/\s*·\s*/).forEach(p => platformSet.add(p.trim()));
  });
  const news = countAll('news');
  const subscribers = getAll('subscribers').filter(s => s.is_active).length;
  res.json({ games, platforms: platformSet.size, news, subscribers });
});

module.exports = router;
