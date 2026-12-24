// GRADAR interactive layer: per-user watchlist, detail modal, live search dropdown,
// toast notifications, keyboard shortcuts and back-to-top.
(function () {
  const STORAGE_KEY = 'gradar.watchlist';
  const reduceMotion = (window.GRADAR && typeof window.GRADAR.reduceMotion === 'boolean')
    ? window.GRADAR.reduceMotion
    : window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function esc(value) {
    if (window.GRADAR && window.GRADAR.escapeHtml) return window.GRADAR.escapeHtml(value);
    const div = document.createElement('div');
    div.textContent = value == null ? '' : String(value);
    return div.innerHTML;
  }

  function tokens(value) {
    if (window.GRADAR && window.GRADAR.splitTokens) return window.GRADAR.splitTokens(value);
    return String(value || '').split(/\s*[,·/|]\s*/).map(v => v.trim()).filter(Boolean);
  }

  function fmtDate(value) {
    if (!value) return 'TBA';
    if (window.GRADAR && window.GRADAR.formatDate) return window.GRADAR.formatDate(value);
    const d = new Date(`${value}T00:00:00`);
    return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString();
  }

  const watchGrid = document.getElementById('watchlistGrid');
  const watchHint = document.getElementById('watchlistHint');
  const watchClear = document.getElementById('watchlistClear');
  const watchCount = document.getElementById('watchCount');
  const navWatchlist = document.getElementById('navWatchlist');
  const searchInput = document.getElementById('gameSearch');
  const searchDropdown = document.getElementById('searchDropdown');
  const searchWrap = document.getElementById('searchWrap');

  const state = {
    auth: false,
    user: null,
    authSynced: false,
    syncing: null,
    ids: [],
    items: [],
    catalog: new Map(),
    modalGame: null,
    modalOpener: null,
  };

  // ================= Toast =================
  let toastHost = null;
  function getToastHost() {
    if (toastHost) return toastHost;
    toastHost = document.createElement('div');
    toastHost.className = 'toast-host';
    toastHost.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastHost);
    return toastHost;
  }

  function toast(message, type = 'info') {
    const host = getToastHost();
    const el = document.createElement('div');
    el.className = `toast toast--${type}`;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    const icons = { success: '★', error: '!', info: '◈' };
    el.innerHTML = `<span class="toast-icon" aria-hidden="true">${icons[type] || icons.info}</span><span class="toast-msg">${esc(message)}</span>`;
    host.appendChild(el);
    while (host.children.length > 3) host.firstElementChild.remove();
    requestAnimationFrame(() => el.classList.add('is-visible'));
    const remove = () => {
      el.classList.remove('is-visible');
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 220);
    };
    const timer = setTimeout(remove, type === 'error' ? 4200 : 2800);
    el.addEventListener('click', () => {
      clearTimeout(timer);
      remove();
    });
  }

  // ================= Watchlist state helpers =================
  function readLocalIds() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(id => typeof id === 'string') : [];
    } catch (err) {
      return [];
    }
  }

  function writeLocalIds(ids) {
    try {
      if (ids.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
      else localStorage.removeItem(STORAGE_KEY);
    } catch (err) { /* storage unavailable */ }
  }

  function clearLocalIds() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (err) { /* ignore */ }
  }

  function findEntry(id) {
    if (!id) return null;
    const entry = state.catalog.get(id);
    if (entry) return entry;
    const item = state.items.find(it => it.game.id === id);
    if (item) return { kind: item.kind, game: item.game };
    try {
      if (typeof releaseState !== 'undefined') {
        const game = releaseState.games.find(g => g.id === id);
        if (game) return { kind: 'release', game };
      }
    } catch (err) { /* ignore */ }
    try {
      if (typeof libraryState !== 'undefined') {
        const game = libraryState.games.find(g => g.id === id);
        if (game) return { kind: 'library', game };
      }
    } catch (err) { /* ignore */ }
    for (const entryItem of state.catalog.values()) {
      if (entryItem.game.id === id) return entryItem;
    }
    return null;
  }

  function statusLabel(status) {
    if (status === 'upcoming') return 'Upcoming';
    if (status === 'released') return 'Out now';
    return 'TBA';
  }

  function setIds(ids, items) {
    state.ids = Array.from(new Set((Array.isArray(ids) ? ids : []).filter(id => typeof id === 'string')));
    if (Array.isArray(items)) {
      state.items = items
        .map(it => ({ kind: it.kind, game: it.game }))
        .filter(it => it && it.game && it.game.id);
    }
    if (state.auth) clearLocalIds();
    else writeLocalIds(state.ids);
    reconcileItems();
    updateWatchBadges();
  }

  function reconcileItems() {
    const existing = new Map(state.items.map(it => [it.game.id, it]));
    state.items = state.ids.map(id => {
      const entry = state.catalog.get(id);
      if (entry) return { kind: entry.kind, game: entry.game };
      return existing.get(id) || null;
    }).filter(Boolean);
    renderWatchlist();
    syncWatchButtons();
  }

  function updateWatchBadges() {
    const count = state.ids.length;
    if (watchCount) {
      watchCount.textContent = String(count);
      watchCount.hidden = count === 0;
    }
    if (navWatchlist) navWatchlist.setAttribute('aria-label', `Watchlist, ${count} saved`);
    if (watchClear) watchClear.hidden = count === 0;
    if (watchHint) {
      if (state.auth) {
        watchHint.textContent = `Synced to @${state.user ? state.user.username : 'your account'} · ${count} saved.`;
      } else if (count) {
        watchHint.textContent = `${count} saved on this device. Sign in to sync across browsers.`;
      } else {
        watchHint.textContent = 'Saved on this device. Sign in to sync across browsers.';
      }
    }
  }

  function syncWatchButtons() {
    const saved = new Set(state.ids);
    document.querySelectorAll('[data-watch-toggle]').forEach(btn => {
      const id = btn.dataset.watchToggle;
      const watching = saved.has(id);
      btn.classList.toggle('is-watching', watching);
      btn.setAttribute('aria-pressed', String(watching));
      const icon = btn.querySelector('.watch-icon');
      const label = btn.querySelector('.watch-label');
      if (icon) icon.textContent = watching ? '★' : '☆';
      if (label) label.textContent = watching ? 'Watching' : 'Watch';
      const title = btn.dataset.watchTitle || findEntry(id)?.game.title || 'this game';
      btn.title = watching ? 'Remove from watchlist' : 'Save to watchlist';
      btn.setAttribute('aria-label', watching ? `Remove ${title} from watchlist` : `Save ${title} to watchlist`);
    });
  }

  function renderWatchlist() {
    if (!watchGrid) return;

    if (!state.ids.length) {
      watchGrid.innerHTML = `
        <div class="watchlist-empty">
          <div class="watchlist-empty-icon" aria-hidden="true">◎</div>
          <h3>No signals saved yet</h3>
          <p>Tap the <span class="watch-inline-icon" aria-hidden="true">☆</span> Watch button on any release or library game to track it here.</p>
          <button type="button" class="btn btn-3d btn-primary btn-compact" data-scroll-target="#releases">Browse releases</button>
        </div>`;
      return;
    }

    if (!state.items.length) {
      watchGrid.innerHTML = '<div class="loading-placeholder">Resolving saved games…</div>';
      return;
    }

    watchGrid.innerHTML = state.items.map(({ kind, game }) => {
      const isRelease = kind === 'release';
      const platforms = game.platform_list || tokens(game.platforms);
      const status = isRelease ? (game.status || 'tba') : '';
      const meta = isRelease
        ? `${esc(game.genre || '')}${game.release_date ? ` · ${esc(fmtDate(game.release_date))}` : ''}`
        : `${esc(game.genre || '')}${game.year ? ` · ${esc(game.year)}` : ''}`;
      return `
        <article class="watch-card" data-watch-card="${esc(game.id)}">
          <div class="watch-card-top">
            <span class="watch-kind">${isRelease ? 'Release' : 'Library'}</span>
            ${isRelease ? `<span class="watch-tag watch-tag--${esc(status)}">${esc(statusLabel(status))}</span>` : ''}
            <button type="button" class="watch-remove" data-watch-remove="${esc(game.id)}" aria-label="Remove ${esc(game.title)} from watchlist" title="Remove from watchlist">×</button>
          </div>
          <h3>${esc(game.title)}</h3>
          <p class="watch-meta">${meta}</p>
          <p class="watch-desc">${esc(game.description || '')}</p>
          <div class="watch-platforms">${platforms.slice(0, 4).map(p => `<span>${esc(p)}</span>`).join('')}</div>
          <div class="watch-card-actions">
            <button type="button" class="btn btn-3d btn-ghost btn-compact" data-open-watch="${esc(game.id)}">Details</button>
            <button type="button" class="btn btn-3d btn-primary btn-compact" data-watch-radar="${esc(game.id)}">${isRelease ? 'Locate on radar ↑' : 'Scan in 3D'}</button>
          </div>
        </article>`;
    }).join('');
  }

  async function toggleWatch(id) {
    if (!id) return;
    if (state.auth) {
      try {
        const res = await fetch('/api/watchlist/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ id }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          state.auth = false;
          state.user = null;
          state.authSynced = false;
          window.GRADAR_AUTH_USER = null;
          toggleGuest(id);
          toast('Session expired — saving to this device instead.', 'info');
          return;
        }
        if (!res.ok) throw new Error(data.error || 'Could not update watchlist');
        setIds(data.ids || [], data.items || []);
        toast(data.watching ? 'Added to watchlist ★' : 'Removed from watchlist', data.watching ? 'success' : 'info');
      } catch (err) {
        toast(err.message || 'Could not update watchlist', 'error');
      }
      return;
    }
    toggleGuest(id);
  }

  function toggleGuest(id) {
    const watching = state.ids.includes(id);
    const ids = watching ? state.ids.filter(x => x !== id) : [...state.ids, id];
    setIds(ids);
    toast(watching ? 'Removed from watchlist' : 'Added to watchlist ★', watching ? 'info' : 'success');
  }

  async function syncWithServer(allowToast) {
    if (state.syncing) return state.syncing;
    state.syncing = (async () => {
      const localIds = readLocalIds();
      try {
        const res = localIds.length
          ? await fetch('/api/watchlist/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ ids: localIds }),
          })
          : await fetch('/api/watchlist', { headers: { Accept: 'application/json' } });

        if (res.status === 401) {
          applyGuest();
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not sync watchlist');
        state.authSynced = true;
        setIds(data.ids || [], data.items || []);
        if (allowToast && localIds.length) {
          toast(`Watchlist synced to your account — ${state.ids.length} saved`, 'success');
        }
      } catch (err) {
        console.error('Watchlist sync failed:', err);
        if (allowToast) toast('Could not sync watchlist right now', 'error');
      } finally {
        state.syncing = null;
      }
    })();
    return state.syncing;
  }

  function applyAuth(user) {
    const sameUser = state.auth && state.user && state.user.id === user.id && state.authSynced;
    state.auth = true;
    state.user = user;
    if (sameUser) {
      updateWatchBadges();
      syncWatchButtons();
      return;
    }
    state.authSynced = false;
    syncWithServer(true);
  }

  function applyGuest() {
    state.auth = false;
    state.user = null;
    state.authSynced = false;
    state.ids = readLocalIds();
    state.items = [];
    reconcileItems();
    updateWatchBadges();
  }

  window.addEventListener('gradar:auth', e => {
    const user = e.detail && e.detail.user;
    if (user) applyAuth(user);
    else applyGuest();
  });

  async function initAuth() {
    try {
      const res = await fetch('/user/me', { headers: { Accept: 'application/json' } });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.user) {
          applyAuth(data.user);
          return;
        }
      }
    } catch (err) { /* fall through to guest mode */ }
    if (state.auth && state.user) return;
    applyGuest();
  }

  // ================= Catalog (local resolution for guest/offline) =================
  async function loadCatalog() {
    try {
      const [gamesRes, libRes] = await Promise.all([fetch('/api/games'), fetch('/api/library')]);
      if (gamesRes.ok) {
        const games = await gamesRes.json();
        games.forEach(game => state.catalog.set(game.id, { kind: 'release', game }));
      }
      if (libRes.ok) {
        const lib = await libRes.json();
        lib.forEach(game => state.catalog.set(game.id, { kind: 'library', game }));
      }
    } catch (err) {
      console.error('Catalog load failed:', err);
    }
    reconcileItems();
    updateWatchBadges();
  }

  // ================= Detail modal =================
  function daysOutLabel(game) {
    if (!game.release_date) return '';
    const target = new Date(`${game.release_date}T00:00:00`);
    if (Number.isNaN(target.getTime())) return '';
    const diff = target.getTime() - Date.now();
    if (diff <= 0) return 'Out now';
    const days = Math.ceil(diff / 86400000);
    if (days <= 1) {
      const hours = Math.max(1, Math.ceil(diff / 3600000));
      return `${hours} hour${hours === 1 ? '' : 's'} out`;
    }
    return `${days} days out`;
  }

  function openModal(entry, opener) {
    const modal = document.getElementById('gameModal');
    const body = document.getElementById('modalBody');
    if (!modal || !body || !entry || !entry.game) return;

    state.modalGame = { kind: entry.kind, game: entry.game };
    state.modalOpener = opener || document.activeElement;

    const g = entry.game;
    const isRelease = entry.kind === 'release';
    const status = isRelease ? (g.status || 'tba') : '';
    const platforms = g.platform_list || tokens(g.platforms);
    const dateLine = isRelease && g.release_date
      ? `<div class="modal-date-row">
           <div><span class="modal-date-label">Launch window</span><strong>${esc(fmtDate(g.release_date))}</strong></div>
           <span class="modal-days">${esc(daysOutLabel(g))}</span>
         </div>`
      : '';

    body.innerHTML = `
      <div class="modal-head">
        <div class="modal-tags">
          <span class="modal-kind">${isRelease ? 'Release' : 'Library'}</span>
          ${isRelease ? `<span class="watch-tag watch-tag--${esc(status)}">${esc(statusLabel(status))}</span>` : (g.year ? `<span class="modal-year">${esc(g.year)}</span>` : '')}
        </div>
        <h2 id="modalTitle">${esc(g.title)}</h2>
        <p class="modal-genre">${esc(g.genre || '')}</p>
      </div>
      ${dateLine}
      <p class="modal-desc">${esc(g.description || 'No description available yet.')}</p>
      <div class="modal-section">
        <h3>Platforms</h3>
        <div class="modal-platforms">${platforms.length ? platforms.map(p => `<span>${esc(p)}</span>`).join('') : '<span>TBA</span>'}</div>
      </div>
      <div class="modal-actions">
        <button type="button" class="watch-btn watch-btn--modal" id="modalWatchBtn" data-watch-toggle="${esc(g.id)}" data-watch-kind="${esc(entry.kind)}" data-watch-title="${esc(g.title)}" aria-pressed="false"><span class="watch-icon" aria-hidden="true">☆</span><span class="watch-label">Watch</span></button>
        <button type="button" class="btn btn-3d btn-primary btn-compact" data-modal-radar="${esc(g.id)}">${isRelease ? 'Locate on radar ↑' : 'Scan in 3D'}</button>
      </div>`;

    modal.hidden = false;
    document.body.classList.add('modal-open');
    requestAnimationFrame(() => modal.classList.add('is-open'));
    syncWatchButtons();

    const panel = modal.querySelector('.modal-panel');
    setTimeout(() => panel?.focus(), 30);
  }

  function closeModal() {
    const modal = document.getElementById('gameModal');
    if (!modal || modal.hidden) return;
    modal.classList.remove('is-open');
    document.body.classList.remove('modal-open');
    state.modalGame = null;
    const finish = () => {
      if (!modal.classList.contains('is-open')) modal.hidden = true;
    };
    if (reduceMotion) finish();
    else setTimeout(finish, 180);
    const opener = state.modalOpener;
    state.modalOpener = null;
    if (opener && typeof opener.focus === 'function' && document.contains(opener)) {
      opener.focus({ preventScroll: true });
    }
  }

  function trapModalFocus(e, modal) {
    const panel = modal.querySelector('.modal-panel');
    const focusables = [...modal.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      .filter(el => el.offsetParent !== null);
    if (!focusables.length) {
      e.preventDefault();
      panel?.focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function locateOnRadar(entry) {
    if (!entry || !entry.game) return;
    window.dispatchEvent(new CustomEvent('radar:select', { detail: entry.game }));
    const shell = document.getElementById('radarShell');
    shell?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  }

  // ================= Live search dropdown =================
  const searchState = {
    query: '',
    hits: [],
    active: -1,
    loading: false,
    timer: null,
    controller: null,
  };

  function setSearchOpen(open) {
    if (!searchDropdown || !searchInput) return;
    searchDropdown.hidden = !open;
    searchInput.setAttribute('aria-expanded', String(open));
    if (!open) searchInput.removeAttribute('aria-activedescendant');
  }

  function closeSearchDropdown() {
    if (!searchDropdown || searchDropdown.hidden) return;
    clearTimeout(searchState.timer);
    if (searchState.controller) {
      searchState.controller.abort();
      searchState.controller = null;
    }
    searchState.query = '';
    searchState.hits = [];
    searchState.active = -1;
    searchState.loading = false;
    searchDropdown.innerHTML = '';
    setSearchOpen(false);
  }

  function buildHits(data) {
    const hits = [];
    (data.games || []).forEach(game => hits.push({ type: 'game', kind: 'release', label: 'Release', game, item: { kind: 'release', game } }));
    (data.library || []).forEach(game => hits.push({ type: 'game', kind: 'library', label: 'Library', game, item: { kind: 'library', game } }));
    (data.news || []).forEach(article => hits.push({ type: 'news', label: 'News', article, title: article.title }));
    (data.tips || []).forEach(tip => hits.push({ type: 'tip', label: 'Tip', tip, title: tip.title }));
    return hits;
  }

  function renderSearchHit(hit, index) {
    const active = index === searchState.active;
    let title = '';
    let meta = '';
    let icon = '◈';
    if (hit.type === 'game') {
      title = hit.game.title;
      icon = hit.kind === 'release' ? '◈' : '▣';
      meta = hit.kind === 'release'
        ? `${hit.game.genre || 'Release'}${hit.game.release_date ? ` · ${fmtDate(hit.game.release_date)}` : ''}`
        : `${hit.game.genre || 'Library'}${hit.game.year ? ` · ${hit.game.year}` : ''}`;
    } else if (hit.type === 'news') {
      title = hit.article.title;
      icon = '✦';
      meta = `${hit.article.category || 'News'}${hit.article.source ? ` · ${hit.article.source}` : ''}`;
    } else {
      title = hit.tip.title;
      icon = '▲';
      meta = `${hit.tip.game_name || 'General'} · Pro tip`;
    }
    return `
      <button type="button" class="search-hit${active ? ' is-active' : ''}" id="search-hit-${index}" data-search-hit="${index}" role="option" aria-selected="${active}">
        <span class="search-hit-icon" aria-hidden="true">${icon}</span>
        <span class="search-hit-main">
          <strong>${esc(title)}</strong>
          <small>${esc(meta)}</small>
        </span>
        <span class="search-hit-tag">${esc(hit.label)}</span>
      </button>`;
  }

  function renderSearchDropdown() {
    if (!searchDropdown || searchDropdown.hidden) return;
    if (searchState.loading) {
      searchDropdown.innerHTML = '<div class="search-empty">Scanning the grid…</div>';
      return;
    }
    if (!searchState.hits.length) {
      searchDropdown.innerHTML = `<div class="search-empty">No results for “${esc(searchState.query)}”. Try a genre, platform or game title.</div>`;
      return;
    }
    const groups = [
      { title: 'Releases', filter: h => h.type === 'game' && h.kind === 'release' },
      { title: 'Library', filter: h => h.type === 'game' && h.kind === 'library' },
      { title: 'News', filter: h => h.type === 'news' },
      { title: 'Pro Tips', filter: h => h.type === 'tip' },
    ];
    let index = 0;
    const html = groups.map(group => {
      const rows = [];
      searchState.hits.forEach(hit => {
        if (group.filter(hit)) rows.push(renderSearchHit(hit, index++));
      });
      return rows.length
        ? `<div class="search-group"><div class="search-group-label">${group.title}</div>${rows.join('')}</div>`
        : '';
    }).join('');
    searchDropdown.innerHTML = html;
    if (searchState.active >= 0) {
      searchInput?.setAttribute('aria-activedescendant', `search-hit-${searchState.active}`);
    } else {
      searchInput?.removeAttribute('aria-activedescendant');
    }
  }

  function selectSearchHit(index) {
    const hit = searchState.hits[index];
    if (!hit) return;
    closeSearchDropdown();
    if (hit.type === 'game') {
      openModal(hit.item, searchInput);
    } else if (hit.type === 'news') {
      window.dispatchEvent(new CustomEvent('gradar:focus-item', { detail: { type: 'news', title: hit.title, category: hit.article.category } }));
    } else {
      window.dispatchEvent(new CustomEvent('gradar:focus-item', { detail: { type: 'tip', title: hit.title } }));
    }
  }

  async function runSearch(q) {
    if (searchState.controller) searchState.controller.abort();
    const controller = new AbortController();
    searchState.controller = controller;
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&limit=4`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('Search failed');
      const data = await res.json();
      if (searchState.query !== q) return;
      searchState.hits = buildHits(data);
      searchState.loading = false;
      searchState.active = searchState.hits.length ? 0 : -1;
      setSearchOpen(true);
      renderSearchDropdown();
    } catch (err) {
      if (err.name === 'AbortError') return;
      if (searchState.query !== q) return;
      searchState.loading = false;
      searchState.hits = [];
      searchState.active = -1;
      setSearchOpen(true);
      if (searchDropdown) searchDropdown.innerHTML = '<div class="search-empty">Search failed. Try again.</div>';
    }
  }

  function scheduleSearch(value) {
    const q = value.trim();
    clearTimeout(searchState.timer);
    if (searchState.controller) {
      searchState.controller.abort();
      searchState.controller = null;
    }
    if (q.length < 2) {
      closeSearchDropdown();
      return;
    }
    searchState.query = q;
    searchState.loading = true;
    searchState.hits = [];
    searchState.active = -1;
    setSearchOpen(true);
    renderSearchDropdown();
    searchState.timer = setTimeout(() => runSearch(q), 220);
  }

  function setupSearch() {
    if (!searchInput || !searchDropdown) return;
    searchInput.addEventListener('input', () => scheduleSearch(searchInput.value));
    searchInput.addEventListener('search', () => scheduleSearch(searchInput.value));
    searchInput.addEventListener('focus', () => {
      if (searchInput.value.trim().length >= 2 && searchDropdown.hidden) scheduleSearch(searchInput.value);
    });

    // Capture phase so we can intercept Enter before script.js scrolls to the library.
    searchInput.addEventListener('keydown', e => {
      if (!['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(e.key)) return;
      const isOpen = !searchDropdown.hidden;
      if (e.key === 'Escape') {
        if (isOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
          closeSearchDropdown();
        }
        return;
      }
      if (!isOpen) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!searchState.hits.length) return;
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        searchState.active = (searchState.active + dir + searchState.hits.length) % searchState.hits.length;
        renderSearchDropdown();
        searchDropdown.querySelector('.search-hit.is-active')?.scrollIntoView({ block: 'nearest' });
        return;
      }
      if (e.key === 'Enter') {
        if (searchState.loading) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        if (searchState.hits.length) {
          e.preventDefault();
          e.stopImmediatePropagation();
          selectSearchHit(searchState.active >= 0 ? searchState.active : 0);
        } else {
          closeSearchDropdown();
        }
      }
    }, true);

    if (searchWrap) {
      searchWrap.addEventListener('focusout', () => {
        setTimeout(() => {
          if (!searchWrap.contains(document.activeElement)) closeSearchDropdown();
        }, 0);
      });
    }
  }

  // ================= Global click / keyboard delegation =================
  document.addEventListener('click', e => {
    const target = e.target;
    if (!target.closest('#searchWrap')) closeSearchDropdown();

    const closeBtn = target.closest('[data-modal-close]');
    if (closeBtn) {
      e.preventDefault();
      closeModal();
      return;
    }

    const watchBtn = target.closest('[data-watch-toggle]');
    if (watchBtn) {
      e.preventDefault();
      toggleWatch(watchBtn.dataset.watchToggle);
      return;
    }

    const removeBtn = target.closest('[data-watch-remove]');
    if (removeBtn) {
      e.preventDefault();
      toggleWatch(removeBtn.dataset.watchRemove);
      return;
    }

    const watchRadarBtn = target.closest('[data-watch-radar]');
    if (watchRadarBtn) {
      e.preventDefault();
      const entry = findEntry(watchRadarBtn.dataset.watchRadar);
      if (entry) locateOnRadar(entry);
      return;
    }

    const modalRadarBtn = target.closest('[data-modal-radar]');
    if (modalRadarBtn) {
      e.preventDefault();
      const id = modalRadarBtn.dataset.modalRadar;
      const entry = (state.modalGame && state.modalGame.game.id === id)
        ? state.modalGame
        : findEntry(id);
      closeModal();
      if (entry) locateOnRadar(entry);
      return;
    }

    const openWatchBtn = target.closest('[data-open-watch]');
    if (openWatchBtn) {
      e.preventDefault();
      const entry = findEntry(openWatchBtn.dataset.openWatch);
      if (entry) openModal(entry, openWatchBtn);
      return;
    }

    const scrollBtn = target.closest('[data-scroll-target]');
    if (scrollBtn) {
      e.preventDefault();
      document.querySelector(scrollBtn.dataset.scrollTarget)?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
      return;
    }

    const searchHit = target.closest('[data-search-hit]');
    if (searchHit) {
      e.preventDefault();
      selectSearchHit(Number(searchHit.dataset.searchHit));
      return;
    }

    if (target.closest('button, a, input, select, textarea, label')) return;

    const card = target.closest('.cart[data-game-id], .game[data-library-id]');
    if (card) {
      const id = card.dataset.gameId || card.dataset.libraryId;
      const kind = card.dataset.libraryId ? 'library' : 'release';
      const entry = findEntry(id);
      if (entry) openModal(entry, card);
    }
  });

  document.addEventListener('keydown', e => {
    const modal = document.getElementById('gameModal');
    if (modal && !modal.hidden) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
      } else if (e.key === 'Tab') {
        trapModalFocus(e, modal);
      }
      return;
    }

    if (e.key === 'Escape') {
      closeSearchDropdown();
      return;
    }

    const target = e.target;
    const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
    if (e.key === '/' && !typing) {
      e.preventDefault();
      searchInput?.focus();
      searchInput?.select?.();
      return;
    }

    if ((e.key === 'Enter' || e.key === ' ') && !typing) {
      const card = target.closest ? target.closest('.cart[data-game-id], .game[data-library-id]') : null;
      if (card) {
        e.preventDefault();
        const id = card.dataset.gameId || card.dataset.libraryId;
        const entry = findEntry(id);
        if (entry) openModal(entry, card);
      }
    }
  });

  if (watchClear) {
    watchClear.addEventListener('click', async () => {
      if (!state.ids.length) return;
      if (!state.auth) {
        setIds([]);
        toast('Watchlist cleared', 'info');
        return;
      }
      watchClear.disabled = true;
      let failed = false;
      try {
        for (const id of [...state.ids]) {
          const res = await fetch(`/api/watchlist/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: { Accept: 'application/json' },
          });
          if (!res.ok) failed = true;
        }
        if (failed) {
          toast('Some games could not be removed. Re-syncing…', 'error');
          await syncWithServer(false);
        } else {
          setIds([], []);
          toast('Watchlist cleared', 'info');
        }
      } catch (err) {
        toast('Could not clear watchlist', 'error');
        await syncWithServer(false);
      } finally {
        watchClear.disabled = false;
      }
    });
  }

  // Keep watch buttons in sync when the shelves re-render.
  if ('MutationObserver' in window) {
    const observer = new MutationObserver(() => syncWatchButtons());
    ['gamesShelf', 'libraryGrid'].forEach(id => {
      const el = document.getElementById(id);
      if (el) observer.observe(el, { childList: true, subtree: true });
    });
  }

  // ================= Back to top =================
  function initBackToTop() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'back-to-top';
    btn.id = 'backToTop';
    btn.setAttribute('aria-label', 'Back to top');
    btn.innerHTML = '<span aria-hidden="true">↑</span><span class="back-to-top-label">Top</span>';
    document.body.appendChild(btn);
    btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }));
    let ticking = false;
    const update = () => {
      btn.classList.toggle('is-visible', window.scrollY > 620);
      ticking = false;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
    update();
  }

  // ================= Init =================
  state.ids = readLocalIds();
  updateWatchBadges();
  renderWatchlist();
  setupSearch();
  initBackToTop();
  loadCatalog();
  initAuth();
})();
