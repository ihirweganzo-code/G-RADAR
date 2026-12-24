const express = require('express');
const { getAll, getById, insert, update, remove, removeWhere, countAll } = require('../db/database');
const { flash } = require('../middleware/auth');
const { slugify } = require('../db/library-data');

const router = express.Router();

const str = value => String(value ?? '').trim();
const bool = value => value === '1' || value === 'true' || value === 'on' || value === true;

function nextSortOrder(items) {
  return items.reduce((max, item) => Math.max(max, item.sort_order || 0), -1) + 1;
}

// --- Dashboard summary API (JSON) ---
function splitList(value) {
  if (Array.isArray(value)) return value.map(v => String(v).trim()).filter(Boolean);
  return String(value || '').split(/\s*[,·/|]\s*/).map(v => v.trim()).filter(Boolean);
}

function countMap(items, keyFn) {
  const map = new Map();
  for (const item of items) {
    const raw = keyFn(item);
    const keys = Array.isArray(raw) ? raw : [raw];
    for (const key of keys) {
      const k = String(key || 'Other');
      map.set(k, (map.get(k) || 0) + 1);
    }
  }
  return [...map.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function monthLabel(key) {
  if (!key || !/^\d{4}-\d{2}/.test(key)) return key || 'Unknown';
  const [year, month] = key.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${names[Math.max(0, Math.min(11, parseInt(month, 10) - 1))]} ${year.slice(2)}`;
}

function byMonth(items, dateFn) {
  const map = new Map();
  for (const item of items) {
    const date = dateFn(item);
    if (!date) continue;
    const key = String(date).slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(key)) continue;
    map.set(key, (map.get(key) || 0) + 1);
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, count]) => ({ key, label: monthLabel(key), count }));
}

function gameStatusFor(game) {
  if (!game.release_date) return 'tba';
  const t = new Date(`${game.release_date}T00:00:00`);
  if (Number.isNaN(t.getTime())) return 'tba';
  return t.getTime() > Date.now() ? 'upcoming' : 'released';
}

router.get('/api/summary', (req, res) => {
  const releases = getAll('games');
  const library = getAll('library_games');
  const news = getAll('news');
  const tips = getAll('pro_tips');
  const users = getAll('users');
  const subscribers = getAll('subscribers');
  const newsletters = getAll('newsletters');
  const ticker = getAll('ticker_items');

  const statusCounts = { upcoming: 0, released: 0, tba: 0 };
  releases.forEach(g => { statusCounts[gameStatusFor(g)]++; });

  const watchCounts = new Map();
  users.forEach(u => (Array.isArray(u.watchlist) ? u.watchlist : []).forEach(id => {
    watchCounts.set(id, (watchCounts.get(id) || 0) + 1);
  }));
  const topWatchlist = [...watchCounts.entries()]
    .map(([id, count]) => {
      const g = getById('games', id);
      if (g) return { id, title: g.title, kind: 'release', count };
      const l = getById('library_games', id);
      if (l) return { id, title: l.title, kind: 'library', count };
      return null;
    })
    .filter(Boolean)
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const recentUsers = users.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 5)
    .map(u => ({ username: u.username, email: u.email, created_at: u.created_at }));
  const recentSubscribers = subscribers.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 6)
    .map(s => ({ email: s.email, is_active: !!s.is_active, created_at: s.created_at }));
  const recentNews = news.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 5)
    .map(a => ({ title: a.title, category: a.category, created_at: a.created_at }));
  const recentReleases = releases.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 5)
    .map(g => ({ title: g.title, release_date: g.release_date, status: gameStatusFor(g), created_at: g.created_at }));
  const recentNewsletters = newsletters.slice().sort((a, b) => (b.issue_number || 0) - (a.issue_number || 0)).slice(0, 4)
    .map(n => ({ id: n.id, issue_number: n.issue_number, title: n.title, created_at: n.created_at }));

  const activity = [
    ...users.map(u => ({ type: 'user', text: `New user @${u.username}`, at: u.created_at })),
    ...subscribers.map(s => ({ type: 'subscriber', text: `Newsletter signup ${s.email}`, at: s.created_at })),
    ...news.map(n => ({ type: 'news', text: `Article: ${n.title}`, at: n.created_at })),
    ...releases.map(g => ({ type: 'release', text: `Release tracked: ${g.title}`, at: g.created_at })),
    ...newsletters.map(n => ({ type: 'newsletter', text: `Newsletter #${n.issue_number}`, at: n.created_at })),
  ].filter(a => a.at).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 12);

  res.json({
    generated_at: new Date().toISOString(),
    totals: {
      releases: releases.length,
      upcoming: statusCounts.upcoming,
      library: library.length,
      news: news.length,
      tips: tips.length,
      users: users.length,
      subscribersActive: subscribers.filter(s => s.is_active).length,
      subscribersTotal: subscribers.length,
      newsletters: newsletters.length,
      tickerActive: ticker.filter(t => t.is_active).length,
    },
    charts: {
      releasesByMonth: byMonth(releases, g => g.release_date),
      releasesByGenre: countMap(releases, g => String(g.genre || 'Other').split(/\s*·\s*/).map(s => s.trim()).filter(Boolean)),
      releasesByStatus: statusCounts,
      libraryByGenre: countMap(library, g => g.genre || 'Other'),
      libraryByPlatform: countMap(library, g => splitList(g.platforms)),
      newsByCategory: countMap(news, a => String(a.category || 'General').split(/\s*·\s*/)[0].trim() || 'General'),
      tipsByGame: countMap(tips, t => t.game_name || 'General'),
      subscribersByMonth: byMonth(subscribers, s => s.created_at),
      usersByMonth: byMonth(users, u => u.created_at),
    },
    topWatchlist,
    recent: {
      users: recentUsers,
      subscribers: recentSubscribers,
      news: recentNews,
      releases: recentReleases,
      newsletters: recentNewsletters,
    },
    activity,
  });
});

// Dashboard
router.get('/', (req, res) => {
  const games = getAll('games');
  const upcoming = games.filter(g => {
    if (!g.release_date) return false;
    const t = new Date(`${g.release_date}T00:00:00`);
    return !Number.isNaN(t.getTime()) && t.getTime() > Date.now();
  }).length;

  res.render('dashboard', {
    active: 'dashboard',
    stats: {
      games: games.length,
      upcoming,
      library: countAll('library_games'),
      news: countAll('news'),
      tips: countAll('pro_tips'),
      users: countAll('users'),
      subscribers: getAll('subscribers').filter(s => s.is_active).length,
      newsletters: countAll('newsletters'),
    },
  });
});

// --- Games (upcoming releases) ---
router.get('/games', (req, res) => {
  const games = getAll('games').sort((a, b) => (a.release_date || '').localeCompare(b.release_date || ''));
  res.render('games/index', { active: 'games', games });
});

router.get('/games/new', (req, res) => {
  res.render('games/form', { active: 'games', game: null });
});

function gameFields(body) {
  return {
    title: str(body.title),
    description: str(body.description),
    genre: str(body.genre),
    platforms: str(body.platforms),
    release_date: str(body.release_date),
    icon_svg: str(body.icon_svg),
    featured: bool(body.featured),
  };
}

router.post('/games', (req, res) => {
  const data = gameFields(req.body);
  if (!data.title) {
    flash(req, 'Title is required', 'error');
    return res.redirect('/admin/games/new');
  }
  insert('games', data);
  flash(req, 'Game created');
  res.redirect('/admin/games');
});

router.get('/games/:id/edit', (req, res) => {
  const game = getById('games', req.params.id);
  if (!game) return res.redirect('/admin/games');
  res.render('games/form', { active: 'games', game });
});

router.post('/games/:id', (req, res) => {
  const data = gameFields(req.body);
  if (!data.title) {
    flash(req, 'Title is required', 'error');
    return res.redirect(`/admin/games/${req.params.id}/edit`);
  }
  update('games', req.params.id, data);
  flash(req, 'Game updated');
  res.redirect('/admin/games');
});

router.post('/games/:id/delete', (req, res) => {
  remove('games', req.params.id);
  flash(req, 'Game deleted');
  res.redirect('/admin/games');
});

// --- Library (catalogue) ---
router.get('/library', (req, res) => {
  const games = getAll('library_games').sort((a, b) => (a.sort_order ?? 9999) - (b.sort_order ?? 9999) || String(a.title).localeCompare(String(b.title)));
  res.render('library/index', { active: 'library', games });
});

router.get('/library/new', (req, res) => {
  res.render('library/form', { active: 'library', game: null });
});

function libraryFields(body) {
  return {
    title: str(body.title),
    genre: str(body.genre),
    year: parseInt(body.year, 10) || null,
    platforms: str(body.platforms),
    description: str(body.description),
    image_url: str(body.image_url),
    sort_order: parseInt(body.sort_order, 10) || 0,
  };
}

function uniqueSlug(title, ignoreId) {
  const base = slugify(title) || 'game';
  let candidate = base;
  let counter = 2;
  while (getAll('library_games').some(g => g.slug === candidate && g.id !== ignoreId)) {
    candidate = `${base}-${counter++}`;
  }
  return candidate;
}

router.post('/library', (req, res) => {
  const data = libraryFields(req.body);
  if (!data.title) {
    flash(req, 'Title is required', 'error');
    return res.redirect('/admin/library/new');
  }
  insert('library_games', { ...data, slug: uniqueSlug(data.title) });
  flash(req, 'Library game created');
  res.redirect('/admin/library');
});

router.get('/library/:id/edit', (req, res) => {
  const game = getById('library_games', req.params.id);
  if (!game) return res.redirect('/admin/library');
  res.render('library/form', { active: 'library', game });
});

router.post('/library/:id', (req, res) => {
  const existing = getById('library_games', req.params.id);
  if (!existing) return res.redirect('/admin/library');
  const data = libraryFields(req.body);
  if (!data.title) {
    flash(req, 'Title is required', 'error');
    return res.redirect(`/admin/library/${req.params.id}/edit`);
  }
  update('library_games', existing.id, { ...data, slug: uniqueSlug(data.title, existing.id) });
  flash(req, 'Library game updated');
  res.redirect('/admin/library');
});

router.post('/library/:id/delete', (req, res) => {
  remove('library_games', req.params.id);
  flash(req, 'Library game deleted');
  res.redirect('/admin/library');
});

// --- News ---
router.get('/news', (req, res) => {
  const articles = getAll('news').sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.render('news/index', { active: 'news', articles });
});

router.get('/news/new', (req, res) => {
  res.render('news/form', { active: 'news', article: null });
});

function newsFields(body) {
  return {
    title: str(body.title),
    description: str(body.description),
    category: str(body.category),
    source: str(body.source),
    source_date: str(body.source_date),
    is_feature: bool(body.is_feature),
  };
}

router.post('/news', (req, res) => {
  const data = newsFields(req.body);
  if (!data.title) {
    flash(req, 'Title is required', 'error');
    return res.redirect('/admin/news/new');
  }
  insert('news', data);
  flash(req, 'Article created');
  res.redirect('/admin/news');
});

router.get('/news/:id/edit', (req, res) => {
  const article = getById('news', req.params.id);
  if (!article) return res.redirect('/admin/news');
  res.render('news/form', { active: 'news', article });
});

router.post('/news/:id', (req, res) => {
  const data = newsFields(req.body);
  if (!data.title) {
    flash(req, 'Title is required', 'error');
    return res.redirect(`/admin/news/${req.params.id}/edit`);
  }
  update('news', req.params.id, data);
  flash(req, 'Article updated');
  res.redirect('/admin/news');
});

router.post('/news/:id/delete', (req, res) => {
  remove('news', req.params.id);
  flash(req, 'Article deleted');
  res.redirect('/admin/news');
});

// --- Subscribers ---
router.get('/subscribers', (req, res) => {
  const subscribers = getAll('subscribers').sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.render('subscribers', { active: 'subscribers', subscribers });
});

router.post('/subscribers/:id/toggle', (req, res) => {
  const sub = getById('subscribers', req.params.id);
  if (sub) {
    update('subscribers', sub.id, {
      is_active: !sub.is_active,
      unsubscribed_at: sub.is_active ? new Date().toISOString() : null,
    });
  }
  flash(req, 'Subscriber updated');
  res.redirect('/admin/subscribers');
});

router.post('/subscribers/:id/delete', (req, res) => {
  remove('subscribers', req.params.id);
  flash(req, 'Subscriber removed');
  res.redirect('/admin/subscribers');
});

// --- Users ---
router.get('/users', (req, res) => {
  const users = getAll('users')
    .map(u => ({ id: u.id, username: u.username, email: u.email, is_active: u.is_active !== false, created_at: u.created_at }))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.render('users', { active: 'users', users });
});

router.post('/users/:id/toggle', (req, res) => {
  const user = getById('users', req.params.id);
  if (user) update('users', user.id, { is_active: user.is_active === false });
  flash(req, 'User updated');
  res.redirect('/admin/users');
});

router.post('/users/:id/delete', (req, res) => {
  remove('users', req.params.id);
  flash(req, 'User deleted');
  res.redirect('/admin/users');
});

// --- Newsletters ---
const NEWSLETTER_CHILD_TYPES = {
  news: {
    collection: 'newsletter_news',
    fields: body => ({
      title: str(body.title),
      description: str(body.description),
      category: str(body.category) || 'News',
      source: str(body.source) || 'GRADAR',
      is_feature: bool(body.is_feature),
    }),
  },
  games: {
    collection: 'newsletter_games',
    fields: body => ({
      title: str(body.title),
      description: str(body.description),
      studio: str(body.studio),
      genre: str(body.genre),
      art_colors: str(body.art_colors) || '#2a2410,#0d1512',
    }),
  },
  tips: {
    collection: 'newsletter_tips',
    fields: body => ({
      game_name: str(body.game_name),
      title: str(body.title),
      description: str(body.description),
    }),
  },
  updates: {
    collection: 'newsletter_updates',
    fields: body => ({
      title: str(body.title),
      status: str(body.status) || 'live',
      lines: str(body.lines),
    }),
  },
};

function newsletterBundle(newsletter) {
  return {
    newsletter,
    news: getAll('newsletter_news').filter(n => n.newsletter_id === newsletter.id).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)),
    games: getAll('newsletter_games').filter(g => g.newsletter_id === newsletter.id).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)),
    tips: getAll('newsletter_tips').filter(t => t.newsletter_id === newsletter.id).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)),
    updates: getAll('newsletter_updates').filter(u => u.newsletter_id === newsletter.id).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)),
  };
}

router.get('/newsletters', (req, res) => {
  const newsletters = getAll('newsletters')
    .sort((a, b) => (b.issue_number || 0) - (a.issue_number || 0))
    .map(n => {
      const bundle = newsletterBundle(n);
      return {
        ...n,
        counts: { news: bundle.news.length, games: bundle.games.length, tips: bundle.tips.length, updates: bundle.updates.length },
      };
    });
  res.render('newsletters/index', { active: 'newsletters', newsletters });
});

router.post('/newsletters', (req, res) => {
  const existing = getAll('newsletters');
  const nextIssue = existing.reduce((max, n) => Math.max(max, Number(n.issue_number) || 0), 0) + 1;
  const newsletter = insert('newsletters', {
    issue_number: parseInt(req.body.issue_number, 10) || nextIssue,
    title: str(req.body.title) || 'LEVEL UP WEEKLY',
    deck: str(req.body.deck) || 'Your weekly loadout: the drops worth knowing, the games worth starting, and the plays worth practicing.',
    week: str(req.body.week),
    read_time: str(req.body.read_time) || '6 min',
    published_at: new Date().toISOString(),
  });
  flash(req, `Newsletter issue #${newsletter.issue_number} created`);
  res.redirect(`/admin/newsletters/${newsletter.id}`);
});

router.get('/newsletters/:id', (req, res) => {
  const newsletter = getById('newsletters', req.params.id);
  if (!newsletter) return res.redirect('/admin/newsletters');
  const bundle = newsletterBundle(newsletter);
  res.render('newsletters/edit', { active: 'newsletters', ...bundle });
});

router.post('/newsletters/:id', (req, res) => {
  const newsletter = getById('newsletters', req.params.id);
  if (!newsletter) return res.redirect('/admin/newsletters');
  update('newsletters', newsletter.id, {
    issue_number: parseInt(req.body.issue_number, 10) || newsletter.issue_number,
    title: str(req.body.title) || newsletter.title,
    deck: str(req.body.deck),
    week: str(req.body.week),
    read_time: str(req.body.read_time) || newsletter.read_time,
  });
  flash(req, 'Newsletter updated');
  res.redirect(`/admin/newsletters/${newsletter.id}`);
});

router.post('/newsletters/:id/delete', (req, res) => {
  const newsletter = getById('newsletters', req.params.id);
  if (newsletter) {
    for (const type of Object.values(NEWSLETTER_CHILD_TYPES)) {
      removeWhere(type.collection, item => item.newsletter_id === newsletter.id);
    }
    remove('newsletters', newsletter.id);
    flash(req, 'Newsletter deleted');
  }
  res.redirect('/admin/newsletters');
});

router.post('/newsletters/:id/items/:type', (req, res) => {
  const newsletter = getById('newsletters', req.params.id);
  const type = NEWSLETTER_CHILD_TYPES[req.params.type];
  if (!newsletter || !type) return res.redirect('/admin/newsletters');

  const fields = type.fields(req.body);
  if (!fields.title) {
    flash(req, 'A title is required', 'error');
    return res.redirect(`/admin/newsletters/${newsletter.id}`);
  }
  const items = getAll(type.collection).filter(item => item.newsletter_id === newsletter.id);
  insert(type.collection, { newsletter_id: newsletter.id, ...fields, sort_order: nextSortOrder(items) });
  flash(req, `${req.params.type.slice(0, -1)} item added`);
  res.redirect(`/admin/newsletters/${newsletter.id}`);
});

router.post('/newsletters/:id/items/:type/:itemId/delete', (req, res) => {
  const newsletter = getById('newsletters', req.params.id);
  const type = NEWSLETTER_CHILD_TYPES[req.params.type];
  if (newsletter && type) {
    const item = getById(type.collection, req.params.itemId);
    if (item && item.newsletter_id === newsletter.id) {
      remove(type.collection, item.id);
      flash(req, 'Item removed');
    }
  }
  res.redirect(`/admin/newsletters/${req.params.id}`);
});

// --- Ticker ---
router.get('/ticker', (req, res) => {
  const items = getAll('ticker_items').sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  res.render('ticker', { active: 'ticker', items });
});

router.post('/ticker', (req, res) => {
  const text = str(req.body.text);
  if (text) {
    const items = getAll('ticker_items');
    insert('ticker_items', { text, is_active: true, sort_order: nextSortOrder(items) });
  }
  flash(req, 'Ticker item added');
  res.redirect('/admin/ticker');
});

router.post('/ticker/:id/toggle', (req, res) => {
  const item = getById('ticker_items', req.params.id);
  if (item) update('ticker_items', item.id, { is_active: !item.is_active });
  flash(req, 'Ticker item updated');
  res.redirect('/admin/ticker');
});

router.post('/ticker/:id/delete', (req, res) => {
  remove('ticker_items', req.params.id);
  flash(req, 'Ticker item removed');
  res.redirect('/admin/ticker');
});

// --- Pro Tips ---
router.get('/tips', (req, res) => {
  const tips = getAll('pro_tips').sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  res.render('tips', { active: 'tips', tips });
});

router.post('/tips', (req, res) => {
  const game_name = str(req.body.game_name);
  const title = str(req.body.title);
  const description = str(req.body.description);
  if (!game_name || !title) {
    flash(req, 'Game name and title are required', 'error');
    return res.redirect('/admin/tips');
  }
  const items = getAll('pro_tips');
  insert('pro_tips', { game_name, title, description, sort_order: nextSortOrder(items) });
  flash(req, 'Tip added');
  res.redirect('/admin/tips');
});

router.post('/tips/:id/delete', (req, res) => {
  remove('pro_tips', req.params.id);
  flash(req, 'Tip removed');
  res.redirect('/admin/tips');
});

module.exports = router;
