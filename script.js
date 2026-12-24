// GRADAR interactions: grouped releases, news filters, pro tips, live countdowns,
// API-driven content, mobile nav, newsletter signup and shared 3D helpers.

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(pointer: fine)').matches;

function escapeHtml(value) {
  const div = document.createElement('div');
  div.textContent = value == null ? '' : String(value);
  return div.innerHTML;
}

function splitTokens(value) {
  return String(value || '').split(/\s*[,·/|]\s*/).map(v => v.trim()).filter(Boolean);
}

function newsCategory(article) {
  return String(article.category || 'General').split(/\s*·\s*/)[0].trim() || 'General';
}

function formatDate(value) {
  if (!value) return 'TBA';
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

// --- Mobile hamburger menu ---
const hamburger = document.getElementById('hamburger');
const mainNav = document.getElementById('mainNav');

if (hamburger && mainNav) {
  hamburger.addEventListener('click', () => {
    const isOpen = mainNav.classList.toggle('nav-open');
    hamburger.setAttribute('aria-expanded', String(isOpen));
    hamburger.classList.toggle('is-active', isOpen);
  });

  mainNav.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      mainNav.classList.remove('nav-open');
      hamburger.setAttribute('aria-expanded', 'false');
      hamburger.classList.remove('is-active');
    });
  });
}

// --- Launch countdowns ([data-release="YYYY-MM-DD"]) ---
const DAY_MS = 86400000;
const HOUR_MS = 3600000;

function updateCountdowns() {
  document.querySelectorAll('[data-release]').forEach(el => {
    const num = el.querySelector('strong');
    const label = el.querySelector('span');
    if (!num || !label) return;

    const raw = el.dataset.release;
    if (!raw) {
      num.textContent = 'TBA';
      label.textContent = 'no date';
      return;
    }

    const target = new Date(`${raw}T00:00:00`);
    if (Number.isNaN(target.getTime())) {
      num.textContent = 'TBA';
      label.textContent = 'no date';
      return;
    }

    const diff = target.getTime() - Date.now();
    if (diff <= 0) {
      num.textContent = 'LIVE';
      label.textContent = 'out now';
      return;
    }

    const days = Math.ceil(diff / DAY_MS);
    if (days > 1) {
      num.textContent = days;
      label.textContent = 'days out';
    } else {
      const hours = Math.max(1, Math.ceil(diff / HOUR_MS));
      num.textContent = hours;
      label.textContent = hours === 1 ? 'hour out' : 'hours out';
    }
  });
}

updateCountdowns();
setInterval(updateCountdowns, 60000);

// --- Release shelf ---
const releaseState = {
  games: [],
  status: 'all',
  genre: 'all',
  search: '',
};

const ICONS = [
  '<path d="M10 44 8 20l12 10 12-16 12 16 12-10-2 24z" fill="#ffc145" /><rect x="10" y="48" width="44" height="6" rx="2" fill="#ffc145" opacity=".65" />',
  '<g stroke="#ff3ea5" stroke-width="6" stroke-linecap="round"><path d="M14 52 50 12" /><path d="M26 54 56 22" /><path d="M8 44 40 8" /></g>',
  '<circle cx="30" cy="34" r="22" fill="#ff3ea5" /><circle cx="42" cy="26" r="17" fill="#1c1430" />',
  '<path d="M32 8 58 54H6z" fill="none" stroke="#4defff" stroke-width="4" stroke-linejoin="round" /><circle cx="32" cy="38" r="6" fill="#4defff" />',
  '<g transform="rotate(45 32 32)"><rect x="28" y="4" width="8" height="34" rx="2" fill="#4defff" /><rect x="18" y="38" width="28" height="6" rx="3" fill="#ffc145" /><rect x="28" y="44" width="8" height="14" rx="3" fill="#9c8fb8" /></g>',
  '<circle cx="32" cy="32" r="18" fill="none" stroke="#ffc145" stroke-width="5" /><g stroke="#ffc145" stroke-width="5" stroke-linecap="round"><path d="M32 6v10" /><path d="M32 48v10" /><path d="M6 32h10" /><path d="M48 32h10" /></g><circle cx="32" cy="32" r="4" fill="#ffc145" />',
];

const STATUS_LABELS = {
  upcoming: { title: 'Incoming launches', sub: 'Still on approach' },
  released: { title: 'Out now', sub: 'Already live on the grid' },
  tba: { title: 'Date unknown', sub: 'Keeping a lock on these' },
};

function releaseMatches(game) {
  if (releaseState.status !== 'all' && game.status !== releaseState.status) return false;
  if (releaseState.genre !== 'all') {
    const tokens = splitTokens(game.genre).map(g => g.toLowerCase());
    if (!tokens.includes(releaseState.genre.toLowerCase())) return false;
  }
  if (releaseState.search) {
    const haystack = [game.title, game.description, game.genre, game.platforms].join(' ').toLowerCase();
    if (!haystack.includes(releaseState.search)) return false;
  }
  return true;
}

function renderReleases() {
  const shelf = document.getElementById('gamesShelf');
  if (!shelf) return;

  const filtered = releaseState.games.filter(releaseMatches);
  if (!filtered.length) {
    shelf.innerHTML = '<p class="empty-state">No releases match those filters. Try clearing them.</p>';
    return;
  }

  const order = ['upcoming', 'released', 'tba'];
  const groups = {};
  filtered.forEach(game => {
    const status = order.includes(game.status) ? game.status : 'tba';
    (groups[status] = groups[status] || []).push(game);
  });

  shelf.innerHTML = order.filter(status => groups[status]?.length).map((status, groupIndex) => {
    const meta = STATUS_LABELS[status];
    const cards = groups[status].map((g, i) => {
      const platforms = (g.platform_list || splitTokens(g.platforms)).join(' / ');
      return `
        <article class="cart ${g.featured ? 'cart--featured' : ''}" data-tilt data-game-id="${escapeHtml(g.id)}" tabindex="0" aria-label="${escapeHtml(g.title)} — press Enter for details">
          <div class="cart-body">
            <div class="cart-topline">
              <svg class="cart-icon" viewBox="0 0 64 64" aria-hidden="true">
                ${g.icon_svg || ICONS[(groupIndex * 2 + i) % ICONS.length]}
              </svg>
              ${g.featured ? '<span class="cart-flag">FEATURED</span>' : ''}
            </div>
            <span class="cart-genre">${escapeHtml(g.genre || '')}</span>
            <h3>${escapeHtml(g.title)}</h3>
            <p>${escapeHtml(g.description || '')}</p>
            <div class="cart-footer">
              <div class="countdown" data-release="${escapeHtml(g.release_date || '')}"><strong>—</strong><span>days out</span></div>
              <span class="platforms">${escapeHtml(platforms || 'TBA')}</span>
            </div>
            <div class="cart-meta">
              <span>${escapeHtml(formatDate(g.release_date))}</span>
              <div class="card-actions">
                <button type="button" class="watch-btn" data-watch-toggle="${escapeHtml(g.id)}" data-watch-kind="release" data-watch-title="${escapeHtml(g.title)}" aria-pressed="false" aria-label="Save ${escapeHtml(g.title)} to watchlist" title="Save to watchlist"><span class="watch-icon" aria-hidden="true">☆</span><span class="watch-label">Watch</span></button>
                <button type="button" class="cart-radar-btn" data-radar-locate="${escapeHtml(g.id)}">Locate on radar ↑</button>
              </div>
            </div>
          </div>
          <div class="cart-spine" aria-hidden="true"></div>
        </article>`;
    }).join('');

    return `
      <div class="release-group">
        <div class="group-heading">
          <h3>${meta.title} <span class="group-count">${groups[status].length}</span></h3>
          <span>${meta.sub}</span>
        </div>
        <div class="shelf">${cards}</div>
      </div>`;
  }).join('');

  updateCountdowns();
  rebindTilt(shelf);
}

async function loadGames() {
  const shelf = document.getElementById('gamesShelf');
  if (!shelf) return;

  try {
    const res = await fetch('/api/games');
    if (!res.ok) throw new Error('Failed to load games');
    const games = await res.json();
    releaseState.games = games;

    const genreSelect = document.getElementById('releaseGenre');
    if (genreSelect) {
      const genres = new Set();
      games.forEach(g => splitTokens(g.genre).forEach(token => genres.add(token)));
      [...genres].sort((a, b) => a.localeCompare(b)).forEach(genre => {
        const option = document.createElement('option');
        option.value = genre;
        option.textContent = genre;
        genreSelect.appendChild(option);
      });
      genreSelect.addEventListener('change', () => {
        releaseState.genre = genreSelect.value;
        renderReleases();
      });
    }

    const filterBar = document.getElementById('releaseFilters');
    if (filterBar) {
      filterBar.querySelectorAll('[data-release-filter]').forEach(btn => {
        btn.addEventListener('click', () => {
          releaseState.status = btn.dataset.releaseFilter;
          filterBar.querySelectorAll('[data-release-filter]').forEach(b => b.classList.toggle('is-active', b === btn));
          renderReleases();
        });
      });
    }

    renderReleases();
  } catch (err) {
    console.error('Failed to load games:', err);
    shelf.innerHTML = '<p class="loading-placeholder">Could not load releases.</p>';
  }
}

// --- News ---
const newsState = { articles: [], category: 'all' };

const THUMB_SVGS = [
  '<svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="tg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff3ea5"/><stop offset="1" stop-color="#ffc145"/></linearGradient></defs><rect width="120" height="80" fill="url(#tg1)"/><circle cx="60" cy="36" r="16" fill="#ffe9b0"/><rect y="52" width="120" height="28" fill="#0b0714"/></svg>',
  '<svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="tg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd0f0"/><stop offset="1" stop-color="#e8f6ff"/></linearGradient></defs><rect width="120" height="80" fill="url(#tg2)"/><rect y="58" width="120" height="22" fill="#fff"/><circle cx="24" cy="44" r="9" fill="#d0342c"/><circle cx="48" cy="44" r="9" fill="#22aa44"/><circle cx="72" cy="44" r="9" fill="#2a4bd7"/><circle cx="96" cy="44" r="9" fill="#e8842c"/></svg>',
  '<svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice"><rect width="120" height="80" fill="#101820"/><g transform="translate(28 22)"><path d="M21 0h22c9 0 16 7 17 16l1 7c.4 4-4 6.6-7 4.3L46 21H18l-8 6.3c-3 2.3-7.4-.3-7-4.3l1-7C5 7 12 0 21 0z" fill="#9bf00b"/></g></svg>',
  '<svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice"><rect width="120" height="80" fill="#3a0d12"/><g fill="#c8cdd6"><rect x="54" y="22" width="12" height="36"/><rect x="42" y="34" width="36" height="12"/></g></svg>',
  '<svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice"><rect width="120" height="80" fill="#101a33"/><path d="M45 22h30v8c0 11-7 17-15 17s-15-6-15-17z" fill="#ffc145"/><rect x="57" y="47" width="6" height="10" fill="#ffc145"/><rect x="48" y="57" width="24" height="6" rx="2" fill="#ffc145"/></svg>',
  '<svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice"><rect width="120" height="80" fill="#16414d"/><path d="M0 60q15-8 30 0t30 0 30 0 30 0v20H0z" fill="#0e3038"/><line x1="70" y1="18" x2="70" y2="58" stroke="#0b0714" stroke-width="4"/><rect x="74" y="20" width="28" height="18" fill="#111"/><circle cx="88" cy="29" r="4" fill="#e8e6df"/></svg>',
];

function renderNews() {
  const grid = document.getElementById('newsGrid');
  if (!grid) return;

  const articles = newsState.articles
    .filter(a => newsState.category === 'all' || newsCategory(a).toLowerCase() === newsState.category.toLowerCase())
    .sort((a, b) => Number(!!b.is_feature) - Number(!!a.is_feature) || new Date(b.created_at) - new Date(a.created_at));

  if (!articles.length) {
    grid.innerHTML = '<p class="empty-state">No news in this category yet.</p>';
    return;
  }

  grid.innerHTML = articles.map((a, i) => {
    const featureClass = a.is_feature ? ' news-card--feature' : '';
    return `
      <article class="news-card${featureClass}" data-tilt>
        <div class="news-thumb">${THUMB_SVGS[i % THUMB_SVGS.length]}</div>
        <div class="news-copy">
          <span class="news-tag">${escapeHtml(a.category || '')}</span>
          <h3>${escapeHtml(a.title)}</h3>
          <p>${escapeHtml(a.description || '')}</p>
          <span class="news-meta">${escapeHtml(a.source || '')} · ${escapeHtml(a.source_date || '')}</span>
        </div>
      </article>`;
  }).join('');

  rebindTilt(grid);
}

function buildNewsFilters() {
  const wrap = document.getElementById('newsFilters');
  if (!wrap) return;
  const categories = [...new Set(newsState.articles.map(newsCategory))].sort((a, b) => a.localeCompare(b));
  wrap.innerHTML = ['all', ...categories].map(cat => `
    <button type="button" class="chip-btn ${cat.toLowerCase() === newsState.category.toLowerCase() ? 'is-active' : ''}" data-news-category="${escapeHtml(cat)}">${cat === 'all' ? 'All' : escapeHtml(cat)}</button>
  `).join('');

  wrap.querySelectorAll('[data-news-category]').forEach(btn => {
    btn.addEventListener('click', () => {
      newsState.category = btn.dataset.newsCategory;
      wrap.querySelectorAll('[data-news-category]').forEach(b => b.classList.toggle('is-active', b === btn));
      renderNews();
    });
  });
}

async function loadNews() {
  const grid = document.getElementById('newsGrid');
  if (!grid) return;

  try {
    const res = await fetch('/api/news');
    if (!res.ok) throw new Error('Failed to load news');
    newsState.articles = await res.json();
    buildNewsFilters();
    renderNews();
  } catch (err) {
    console.error('Failed to load news:', err);
    grid.innerHTML = '<p class="loading-placeholder">Could not load news.</p>';
  }
}

// --- Pro tips ---
async function loadTips() {
  const grid = document.getElementById('tipsGrid');
  if (!grid) return;

  try {
    const res = await fetch('/api/tips');
    if (!res.ok) throw new Error('Failed to load tips');
    const tips = await res.json();

    if (!tips.length) {
      grid.innerHTML = '<p class="loading-placeholder">No pro tips yet.</p>';
      return;
    }

    const grouped = new Map();
    tips.forEach(tip => {
      const key = tip.game_name || 'General';
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(tip);
    });

    grid.innerHTML = [...grouped.entries()].map(([game, entries]) => `
      <div class="tip-group">
        <div class="tip-game-heading">
          <span class="tip-game">${escapeHtml(game)}</span>
          <span class="group-count">${entries.length}</span>
        </div>
        ${entries.map(tip => `
          <article class="tip-card" data-tilt>
            <h4>${escapeHtml(tip.title)}</h4>
            <p>${escapeHtml(tip.description || '')}</p>
          </article>`).join('')}
      </div>`).join('');

    rebindTilt(grid);
  } catch (err) {
    console.error('Failed to load tips:', err);
    grid.innerHTML = '<p class="loading-placeholder">Could not load pro tips.</p>';
  }
}

// --- Ticker ---
async function loadTicker() {
  const track = document.getElementById('tickerTrack');
  if (!track) return;

  try {
    const res = await fetch('/api/ticker');
    if (!res.ok) throw new Error('Failed to load ticker');
    const items = await res.json();
    if (!items.length) return;
    const html = items.map(item => `<span>${escapeHtml(item.text)}</span><span class="dot">●</span>`).join('');
    track.innerHTML = html + html;
  } catch (err) {
    console.error('Ticker load failed, using defaults:', err);
  }
}

// --- Stats ---
async function loadStats() {
  try {
    const res = await fetch('/api/stats');
    if (!res.ok) return;
    const stats = await res.json();
    const gamesEl = document.getElementById('statGames');
    const platformsEl = document.getElementById('statPlatforms');
    const libraryEl = document.getElementById('statLibrary');
    if (gamesEl) gamesEl.textContent = `${stats.games}+`;
    if (platformsEl) platformsEl.textContent = stats.platforms;
    if (libraryEl) libraryEl.textContent = stats.library;
  } catch (err) {
    console.error('Stats load failed:', err);
  }
}

// --- Signup form ---
const signupForm = document.getElementById('signupForm');
if (signupForm) {
  signupForm.addEventListener('submit', async e => {
    e.preventDefault();
    const emailInput = signupForm.querySelector('input[name="email"]');
    const email = emailInput ? emailInput.value.trim() : '';
    const btn = signupForm.querySelector('button[type="submit"]');
    const originalText = btn.textContent;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;

    btn.textContent = 'Sending...';
    btn.disabled = true;

    try {
      const res = await fetch('/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        signupForm.innerHTML = '<p class="signup-done">Signal locked. See you Friday.</p>';
      } else {
        btn.textContent = data.error || 'Error — try again';
        btn.disabled = false;
        setTimeout(() => { btn.textContent = originalText; }, 3000);
      }
    } catch (err) {
      btn.textContent = 'Network error';
      btn.disabled = false;
      setTimeout(() => { btn.textContent = originalText; }, 3000);
    }
  });
}

// --- Search: releases immediately, library via shared event ---
const gameSearch = document.getElementById('gameSearch');
if (gameSearch) {
  gameSearch.addEventListener('input', () => {
    releaseState.search = gameSearch.value.trim().toLowerCase();
    renderReleases();
    window.dispatchEvent(new CustomEvent('gradar:search', { detail: gameSearch.value.trim() }));
  });
  gameSearch.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById('library')?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  });
}

// --- Locate release on 3D radar ---
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-radar-locate]');
  if (!btn) return;
  const game = releaseState.games.find(g => g.id === btn.dataset.radarLocate);
  if (!game) return;
  window.dispatchEvent(new CustomEvent('radar:select', { detail: game }));
  document.getElementById('radarShell')?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
});

// --- Shared 3D tilt for cards ---
function rebindTilt(root = document) {
  if (reduceMotion || !finePointer) return;
  root.querySelectorAll('[data-tilt]').forEach(card => {
    if (card.dataset.tiltBound) return;
    card.dataset.tiltBound = 'true';

    card.addEventListener('pointermove', e => {
      const rect = card.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const rotateY = (px - 0.5) * 16;
      const rotateX = (py - 0.5) * -16;
      card.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-6px)`;
      card.style.setProperty('--glare-x', `${px * 100}%`);
      card.style.setProperty('--glare-y', `${py * 100}%`);
    });

    card.addEventListener('pointerleave', () => {
      card.style.transform = '';
      card.style.removeProperty('--glare-x');
      card.style.removeProperty('--glare-y');
    });
  });
}

window.GRADAR = {
  escapeHtml,
  splitTokens,
  reduceMotion,
  rebindTilt,
  formatDate,
};

// --- Load all dynamic content ---
loadTicker();
loadGames();
loadNews();
loadTips();
loadStats();
