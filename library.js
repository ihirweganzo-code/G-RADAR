// Game library (API-driven, grouped by genre) + account panel (register / sign in / profile).

const { escapeHtml: escapeHtmlLib, splitTokens: splitTokensLib, rebindTilt: rebindTiltLib } = window.GRADAR || {
  escapeHtml: value => String(value == null ? '' : value),
  splitTokens: value => String(value || '').split(/\s*[,·/|]\s*/).filter(Boolean),
  rebindTilt: () => {},
};

const libraryState = {
  games: [],
  genre: 'all',
  platform: 'all',
  sort: 'default',
  query: '',
};

const libraryGrid = document.getElementById('libraryGrid');
const noResults = document.getElementById('noResults');

function hueFor(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) % 360;
  return hash;
}

function matchesLibrary(game) {
  if (libraryState.genre !== 'all' && String(game.genre || '').toLowerCase() !== libraryState.genre.toLowerCase()) return false;
  if (libraryState.platform !== 'all') {
    const platforms = game.platform_list || splitTokensLib(game.platforms);
    if (!platforms.some(p => p.toLowerCase() === libraryState.platform.toLowerCase())) return false;
  }
  if (libraryState.query) {
    const haystack = [game.title, game.description, game.genre, game.platforms, game.year].join(' ').toLowerCase();
    if (!haystack.includes(libraryState.query)) return false;
  }
  return true;
}

function renderLibrary() {
  if (!libraryGrid) return;
  let games = libraryState.games.filter(matchesLibrary);

  if (libraryState.sort === 'year') games = games.slice().sort((a, b) => (b.year || 0) - (a.year || 0));
  else if (libraryState.sort === 'title') games = games.slice().sort((a, b) => String(a.title).localeCompare(String(b.title)));
  else games = games.slice().sort((a, b) => (a.sort_order ?? 9999) - (b.sort_order ?? 9999));

  if (noResults) noResults.hidden = games.length > 0;
  if (!games.length) {
    libraryGrid.innerHTML = '';
    return;
  }

  const grouped = new Map();
  games.forEach(game => {
    const key = game.genre || 'Other';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(game);
  });

  const entries = [...grouped.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  libraryGrid.innerHTML = entries.map(([genre, items]) => {
    const heading = `
      <div class="group-heading library-group-heading">
        <h3>${escapeHtmlLib(genre)} <span class="group-count">${items.length}</span></h3>
        <span>${items.length === 1 ? '1 title' : `${items.length} titles`} in this group</span>
      </div>`;
    const cards = items.map(game => {
      const platforms = game.platform_list || splitTokensLib(game.platforms);
      const hue = hueFor(game.title);
      const cover = game.image_url
        ? `<img src="${escapeHtmlLib(game.image_url)}" alt="${escapeHtmlLib(game.title)} cover" loading="lazy">`
        : `<b>${escapeHtmlLib(game.title)}</b>`;
      return `
        <article class="game" data-tilt data-library-id="${escapeHtmlLib(game.id)}" style="--h:${hue}" tabindex="0" aria-label="${escapeHtmlLib(game.title)} — press Enter for details">
          <div class="poster">${cover}<span class="poster-year">${escapeHtmlLib(game.year || '—')}</span></div>
          <div class="game-body">
            <h3>${escapeHtmlLib(game.title)}</h3>
            <small>${escapeHtmlLib(game.genre || '')}${game.year ? ` · ${escapeHtmlLib(game.year)}` : ''}</small>
            <p>${escapeHtmlLib(game.description || '')}</p>
            <div class="game-footer">
              <small>${escapeHtmlLib(platforms.join(' / '))}</small>
              <div class="game-actions">
                <button type="button" class="watch-btn watch-btn--lib" data-watch-toggle="${escapeHtmlLib(game.id)}" data-watch-kind="library" data-watch-title="${escapeHtmlLib(game.title)}" aria-pressed="false" aria-label="Save ${escapeHtmlLib(game.title)} to watchlist" title="Save to watchlist"><span class="watch-icon" aria-hidden="true">☆</span><span class="watch-label">Watch</span></button>
                <button type="button" class="game-radar-btn" data-library-radar="${escapeHtmlLib(game.id)}">Scan in 3D</button>
              </div>
            </div>
          </div>
        </article>`;
    }).join('');
    return heading + cards;
  }).join('');

  libraryGrid.querySelectorAll('img').forEach(img => img.addEventListener('error', () => img.remove()));
  rebindTiltLib(libraryGrid);
}

function buildLibraryFilters() {
  const genreChips = document.getElementById('genreChips');
  const platformFilter = document.getElementById('platformFilter');

  if (genreChips) {
    const genres = [...new Set(libraryState.games.map(g => g.genre).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    genreChips.innerHTML = ['all', ...genres].map(genre => `
      <button type="button" class="chip-btn ${genre === 'all' ? 'is-active' : ''}" data-genre="${escapeHtmlLib(genre)}">${genre === 'all' ? 'All genres' : escapeHtmlLib(genre)}</button>
    `).join('');
    genreChips.querySelectorAll('[data-genre]').forEach(btn => {
      btn.addEventListener('click', () => {
        libraryState.genre = btn.dataset.genre;
        genreChips.querySelectorAll('[data-genre]').forEach(b => b.classList.toggle('is-active', b === btn));
        renderLibrary();
      });
    });
  }

  if (platformFilter) {
    const platforms = new Set();
    libraryState.games.forEach(g => (g.platform_list || splitTokensLib(g.platforms)).forEach(p => platforms.add(p)));
    [...platforms].sort((a, b) => a.localeCompare(b)).forEach(platform => {
      const option = document.createElement('option');
      option.value = platform;
      option.textContent = platform;
      platformFilter.appendChild(option);
    });
    platformFilter.addEventListener('change', () => {
      libraryState.platform = platformFilter.value;
      renderLibrary();
    });
  }
}

async function loadLibrary() {
  if (!libraryGrid) return;

  const sortSelect = document.getElementById('libSort');
  if (sortSelect) {
    sortSelect.addEventListener('change', () => {
      libraryState.sort = sortSelect.value;
      renderLibrary();
    });
  }

  try {
    const res = await fetch('/api/library');
    if (!res.ok) throw new Error('Failed to load library');
    libraryState.games = await res.json();
    buildLibraryFilters();
    renderLibrary();
  } catch (err) {
    console.error('Failed to load library:', err);
    libraryGrid.innerHTML = '<p class="loading-placeholder">Could not load the game library.</p>';
  }
}

// Shared search box
window.addEventListener('gradar:search', e => {
  libraryState.query = String(e.detail || '').trim().toLowerCase();
  renderLibrary();
});

// Send library game to 3D radar
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-library-radar]');
  if (!btn) return;
  const game = libraryState.games.find(g => g.id === btn.dataset.libraryRadar);
  if (!game) return;
  window.dispatchEvent(new CustomEvent('radar:select', { detail: game }));
  const shell = document.getElementById('radarShell');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  shell?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
});

loadLibrary();

// ================= Account / Auth =================
const authShell = document.getElementById('authShell');
const registerForm = document.getElementById('registerForm');
const loginForm = document.getElementById('loginForm');
const profilePanel = document.getElementById('profilePanel');
const registerMsg = document.getElementById('registerMsg');
const loginMsg = document.getElementById('loginMsg');
const navAccount = document.getElementById('navAccount');
let currentAuthTab = 'register';

function setMsg(el, text, isError = false) {
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('is-error', isError);
  el.classList.toggle('is-success', !isError && !!text);
}

function showAuthTab(tab) {
  currentAuthTab = tab;
  if (!authShell) return;
  authShell.classList.remove('is-authenticated');
  if (profilePanel) profilePanel.hidden = true;
  authShell.querySelectorAll('[data-auth-tab]').forEach(btn => {
    const active = btn.dataset.authTab === tab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  authShell.querySelectorAll('[data-auth-panel]').forEach(panel => {
    panel.hidden = panel.dataset.authPanel !== tab;
  });
  setMsg(registerMsg, '');
  setMsg(loginMsg, '');
}

function renderUser(user) {
  if (!authShell) return;
  if (user) {
    authShell.classList.add('is-authenticated');
    authShell.querySelectorAll('[data-auth-tab]').forEach(btn => {
      btn.classList.add('is-hidden');
      btn.setAttribute('aria-selected', 'false');
    });
    authShell.querySelectorAll('[data-auth-panel]').forEach(panel => { panel.hidden = true; });
    if (profilePanel) profilePanel.hidden = false;
    const avatar = document.getElementById('profileAvatar');
    const name = document.getElementById('profileName');
    const email = document.getElementById('profileEmail');
    const meta = document.getElementById('profileMeta');
    if (avatar) avatar.textContent = String(user.username || 'G').charAt(0).toUpperCase();
    if (name) name.textContent = user.username;
    if (email) email.textContent = user.email;
    if (meta) {
      const joined = user.created_at ? new Date(user.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '';
      meta.textContent = joined ? `Operator since ${joined}` : 'Signal locked';
    }
    if (navAccount) navAccount.textContent = `@${user.username}`;
    window.GRADAR_AUTH_USER = user;
  } else {
    authShell.classList.remove('is-authenticated');
    authShell.querySelectorAll('[data-auth-tab]').forEach(btn => btn.classList.remove('is-hidden'));
    if (profilePanel) profilePanel.hidden = true;
    if (navAccount) navAccount.textContent = 'Account';
    window.GRADAR_AUTH_USER = null;
    showAuthTab(currentAuthTab);
  }
  window.dispatchEvent(new CustomEvent('gradar:auth', { detail: { user: user || null } }));
}

if (authShell) {
  authShell.querySelectorAll('[data-auth-tab]').forEach(btn => {
    btn.addEventListener('click', () => showAuthTab(btn.dataset.authTab));
  });
}

async function checkSession() {
  try {
    const res = await fetch('/user/me', { headers: { Accept: 'application/json' } });
    if (!res.ok) return renderUser(null);
    const data = await res.json();
    renderUser(data.user || null);
  } catch (err) {
    renderUser(null);
  }
}

async function postJson(url, payload) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

if (registerForm) {
  registerForm.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = registerForm.querySelector('button[type="submit"]');
    const payload = Object.fromEntries(new FormData(registerForm));
    btn.disabled = true;
    setMsg(registerMsg, 'Creating account…');
    try {
      const { res, data } = await postJson('/user/register', payload);
      if (res.ok && data.user) {
        registerForm.reset();
        setMsg(registerMsg, 'Account created. Welcome to GRADAR.');
        renderUser(data.user);
      } else {
        setMsg(registerMsg, data.error || 'Could not create account. Try again.', true);
      }
    } catch (err) {
      setMsg(registerMsg, 'Network error. Try again.', true);
    }
    btn.disabled = false;
  });
}

if (loginForm) {
  loginForm.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = loginForm.querySelector('button[type="submit"]');
    const payload = Object.fromEntries(new FormData(loginForm));
    btn.disabled = true;
    setMsg(loginMsg, 'Signing in…');
    try {
      const { res, data } = await postJson('/user/login', payload);
      if (res.ok && data.user) {
        loginForm.reset();
        setMsg(loginMsg, 'Signed in.');
        renderUser(data.user);
      } else {
        setMsg(loginMsg, data.error || 'Invalid credentials.', true);
      }
    } catch (err) {
      setMsg(loginMsg, 'Network error. Try again.', true);
    }
    btn.disabled = false;
  });
}

const logoutBtn = document.getElementById('logoutBtn');
if (logoutBtn) {
  logoutBtn.addEventListener('click', async () => {
    try {
      await fetch('/user/logout', { method: 'POST', headers: { Accept: 'application/json' } });
    } catch (err) { /* ignore */ }
    renderUser(null);
    showAuthTab('register');
  });
}

if (authShell) checkSession();
