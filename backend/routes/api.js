const express = require('express');
const { getAll, getById, insert, update, countAll, groupBy } = require('../db/database');

const router = express.Router();

const DAY_MS = 86400000;

function splitPlatforms(value) {
  if (Array.isArray(value)) return value.map(v => String(v).trim()).filter(Boolean);
  return String(value || '')
    .split(/\s*[,·/|]\s*/)
    .map(v => v.trim())
    .filter(Boolean);
}

function newsCategory(article) {
  return String(article.category || 'General').split(/\s*·\s*/)[0].trim() || 'General';
}

function releaseStatus(game) {
  if (!game.release_date) return 'tba';
  const target = new Date(`${game.release_date}T00:00:00`);
  if (Number.isNaN(target.getTime())) return 'tba';
  return target.getTime() > Date.now() ? 'upcoming' : 'released';
}

function decorateGame(game) {
  const status = releaseStatus(game);
  let days_until = null;
  if (game.release_date) {
    const target = new Date(`${game.release_date}T00:00:00`);
    if (!Number.isNaN(target.getTime())) {
      days_until = Math.ceil((target.getTime() - Date.now()) / DAY_MS);
    }
  }
  return { ...game, status, days_until, platform_list: splitPlatforms(game.platforms) };
}

function decorateLibraryGame(game) {
  return { ...game, platform_list: splitPlatforms(game.platforms) };
}

function matchesQuery(fields, q) {
  if (!q) return true;
  const needle = q.toLowerCase();
  return fields.some(field => String(field || '').toLowerCase().includes(needle));
}

function parseLimit(value, fallback = 100) {
  const n = parseInt(value, 10);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(n, 200);
}

// --- Health / meta ---
router.get('/health', (req, res) => {
  res.json({ ok: true, service: 'gradar-api', time: new Date().toISOString() });
});

// --- Games (upcoming releases) ---
router.get('/games', (req, res) => {
  const { q, genre, platform, status, featured } = req.query;
  let games = getAll('games').map(decorateGame);

  if (q) games = games.filter(g => matchesQuery([g.title, g.description, g.genre, g.platforms], q));
  if (genre && genre !== 'all') {
    games = games.filter(g => String(g.genre || '').toLowerCase().split(/\s*·\s*/).includes(genre.toLowerCase()));
  }
  if (platform && platform !== 'all') {
    games = games.filter(g => g.platform_list.some(p => p.toLowerCase() === platform.toLowerCase()));
  }
  if (status && status !== 'all') games = games.filter(g => g.status === status);
  if (featured === '1' || featured === 'true') games = games.filter(g => !!g.featured);

  games.sort((a, b) => (a.release_date || '9999-12-31').localeCompare(b.release_date || '9999-12-31'));
  const limit = parseLimit(req.query.limit, 200);
  res.json(games.slice(0, limit));
});

router.get('/games/grouped', (req, res) => {
  const by = req.query.by || 'status';
  const games = getAll('games').map(decorateGame);
  let groups;
  if (by === 'genre') {
    groups = groupBy(games, g => String(g.genre || 'Uncategorized').split(/\s*·\s*/).map(s => s.trim()).filter(Boolean));
  } else if (by === 'platform') {
    groups = groupBy(games, g => g.platform_list.length ? g.platform_list : ['Unknown']);
  } else {
    groups = groupBy(games, g => g.status);
  }
  res.json({ by, total: games.length, groups });
});

router.get('/games/:id', (req, res) => {
  const game = getById('games', req.params.id);
  if (!game) return res.status(404).json({ error: 'Game not found' });
  res.json(decorateGame(game));
});

// --- Library (catalogue) ---
router.get('/library', (req, res) => {
  const { q, genre, platform, sort } = req.query;
  let games = getAll('library_games').map(decorateLibraryGame);

  if (q) games = games.filter(g => matchesQuery([g.title, g.description, g.genre, g.platforms], q));
  if (genre && genre !== 'all') games = games.filter(g => String(g.genre || '').toLowerCase() === genre.toLowerCase());
  if (platform && platform !== 'all') {
    games = games.filter(g => g.platform_list.some(p => p.toLowerCase() === platform.toLowerCase()));
  }

  if (sort === 'year') games.sort((a, b) => (b.year || 0) - (a.year || 0));
  else if (sort === 'newest') games.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  else games.sort((a, b) => (a.sort_order ?? 9999) - (b.sort_order ?? 9999) || String(a.title).localeCompare(String(b.title)));

  const limit = parseLimit(req.query.limit, 200);
  res.json(games.slice(0, limit));
});

router.get('/library/grouped', (req, res) => {
  const by = req.query.by || 'genre';
  const games = getAll('library_games').map(decorateLibraryGame);
  let groups;
  if (by === 'platform') groups = groupBy(games, g => g.platform_list.length ? g.platform_list : ['Unknown']);
  else if (by === 'decade') groups = groupBy(games, g => `${Math.floor((Number(g.year) || 0) / 10) * 10}s`);
  else groups = groupBy(games, g => g.genre || 'Uncategorized');
  res.json({ by, total: games.length, groups });
});

router.get('/library/:id', (req, res) => {
  const key = req.params.id;
  const game = getById('library_games', key) || getAll('library_games').find(g => g.slug === key);
  if (!game) return res.status(404).json({ error: 'Library game not found' });
  res.json(decorateLibraryGame(game));
});

// --- News ---
router.get('/news', (req, res) => {
  const { q, category, limit } = req.query;
  let articles = getAll('news').sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  if (q) articles = articles.filter(a => matchesQuery([a.title, a.description, a.category, a.source], q));
  if (category && category !== 'all') {
    articles = articles.filter(a => newsCategory(a).toLowerCase() === category.toLowerCase());
  }
  res.json(articles.slice(0, parseLimit(limit, 200)));
});

router.get('/news/grouped', (req, res) => {
  const articles = getAll('news').sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.json({ total: articles.length, groups: groupBy(articles, newsCategory) });
});

router.get('/news/:id', (req, res) => {
  const article = getById('news', req.params.id);
  if (!article) return res.status(404).json({ error: 'Article not found' });
  res.json(article);
});

// --- Ticker ---
router.get('/ticker', (req, res) => {
  const items = getAll('ticker_items')
    .filter(i => i.is_active)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  res.json(items);
});

// --- Pro tips ---
router.get('/tips', (req, res) => {
  const { q, game } = req.query;
  let tips = getAll('pro_tips').sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  if (game) tips = tips.filter(t => String(t.game_name || '').toLowerCase() === game.toLowerCase());
  if (q) tips = tips.filter(t => matchesQuery([t.game_name, t.title, t.description], q));
  res.json(tips);
});

router.get('/tips/grouped', (req, res) => {
  const tips = getAll('pro_tips').sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  res.json({ total: tips.length, groups: groupBy(tips, t => t.game_name || 'General') });
});

// --- Newsletters ---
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

// --- Watchlist (per-user, session authenticated) ---
function currentUser(req) {
  if (!req.session || !req.session.userId) return null;
  const user = getById('users', req.session.userId);
  return user && user.is_active !== false ? user : null;
}

function watchlistIds(user) {
  return Array.isArray(user.watchlist) ? user.watchlist.filter(id => typeof id === 'string') : [];
}

function resolveWatchlist(ids) {
  const items = [];
  for (const id of ids) {
    const release = getById('games', id);
    if (release) {
      items.push({ kind: 'release', game: decorateGame(release) });
      continue;
    }
    const libraryGame = getById('library_games', id);
    if (libraryGame) items.push({ kind: 'library', game: decorateLibraryGame(libraryGame) });
  }
  return items;
}

router.get('/watchlist', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Sign in to use your synced watchlist', ids: [], items: [] });
  const ids = watchlistIds(user);
  res.json({ ids, items: resolveWatchlist(ids) });
});

router.post('/watchlist/toggle', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Sign in to save a watchlist' });
  const id = String(req.body.id || '').trim();
  if (!id || !(getById('games', id) || getById('library_games', id))) {
    return res.status(404).json({ error: 'Game not found' });
  }
  const ids = watchlistIds(user);
  const watching = !ids.includes(id);
  const nextIds = watching ? [...ids, id] : ids.filter(x => x !== id);
  update('users', user.id, { watchlist: nextIds });
  res.json({ watching, ids: nextIds, items: resolveWatchlist(nextIds) });
});

router.post('/watchlist/sync', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Sign in to sync your watchlist' });
  const incoming = Array.isArray(req.body.ids) ? req.body.ids.slice(0, 100) : [];
  const merged = [...watchlistIds(user)];
  for (const raw of incoming) {
    const id = String(raw || '');
    if (!merged.includes(id) && (getById('games', id) || getById('library_games', id))) {
      merged.push(id);
    }
  }
  update('users', user.id, { watchlist: merged });
  res.json({ ids: merged, items: resolveWatchlist(merged) });
});

router.delete('/watchlist/:id', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Sign in to manage your watchlist' });
  const nextIds = watchlistIds(user).filter(id => id !== req.params.id);
  update('users', user.id, { watchlist: nextIds });
  res.json({ ids: nextIds, items: resolveWatchlist(nextIds) });
});

// --- Search across everything ---
router.get('/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ q, games: [], library: [], news: [], tips: [] });
  const limit = parseLimit(req.query.limit, 6);

  const games = getAll('games').map(decorateGame)
    .filter(g => matchesQuery([g.title, g.description, g.genre, g.platforms], q)).slice(0, limit);
  const library = getAll('library_games').map(decorateLibraryGame)
    .filter(g => matchesQuery([g.title, g.description, g.genre, g.platforms], q)).slice(0, limit);
  const news = getAll('news')
    .filter(a => matchesQuery([a.title, a.description, a.category, a.source], q)).slice(0, limit);
  const tips = getAll('pro_tips')
    .filter(t => matchesQuery([t.game_name, t.title, t.description], q)).slice(0, limit);

  res.json({ q, games, library, news, tips });
});

// --- Stats / grouping summary ---
router.get('/stats', (req, res) => {
  const releases = getAll('games').map(decorateGame);
  const library = getAll('library_games');
  const platformSet = new Set();
  for (const record of [...releases, ...library]) {
    splitPlatforms(record.platforms).forEach(p => platformSet.add(p));
  }
  const genreSet = new Set();
  for (const record of [...releases, ...library]) {
    String(record.genre || '').split(/\s*·\s*/).map(s => s.trim()).filter(Boolean).forEach(g => genreSet.add(g));
  }
  const upcoming = releases.filter(g => g.status === 'upcoming').length;
  const newsArticles = getAll('news');
  res.json({
    games: releases.length,
    upcoming,
    library: library.length,
    platforms: platformSet.size,
    genres: genreSet.size,
    news: newsArticles.length,
    tips: countAll('pro_tips'),
    subscribers: getAll('subscribers').filter(s => s.is_active).length,
    newsletters: countAll('newsletters'),
    newsCategories: groupBy(newsArticles, newsCategory).map(g => ({ name: g.name, count: g.count })),
  });
});

router.use((req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

module.exports = router;
