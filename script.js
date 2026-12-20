// GRADAR interactions: pointer-driven 3D tilt for the release cartridges,
// live launch countdowns, API-driven content loading, mobile nav, and newsletter signup.

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// --- Mobile hamburger menu ---
const hamburger = document.getElementById('hamburger');
const mainNav = document.getElementById('mainNav');

if (hamburger && mainNav) {
    hamburger.addEventListener('click', () => {
        const isOpen = mainNav.classList.toggle('nav-open');
        hamburger.setAttribute('aria-expanded', isOpen);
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

function updateCountdowns() {
    document.querySelectorAll('[data-release]').forEach((el) => {
        const target = new Date(`${el.dataset.release}T00:00:00`);
        if (Number.isNaN(target.getTime())) return;

        const num = el.querySelector('strong');
        const label = el.querySelector('span');
        if (!num || !label) return;

        const days = Math.ceil((target.getTime() - Date.now()) / DAY_MS);

        if (days > 1) {
            num.textContent = days;
            label.textContent = 'days out';
        } else if (days === 1) {
            num.textContent = '1';
            label.textContent = 'day out';
        } else {
            num.textContent = 'LIVE';
            label.textContent = 'out now';
        }
    });
}

updateCountdowns();
setInterval(updateCountdowns, DAY_MS);

// --- API: Load games from backend ---
async function loadGames() {
    const shelf = document.getElementById('gamesShelf');
    if (!shelf) return;

    try {
        const res = await fetch('/api/games');
        if (!res.ok) throw new Error('Failed to load games');
        const games = await res.json();

        if (games.length === 0) {
            shelf.innerHTML = '<p class="loading-placeholder">No games tracked yet.</p>';
            return;
        }

        const svgIcons = [
            '<path d="M10 44 8 20l12 10 12-16 12 16 12-10-2 24z" fill="#ffc145" /><rect x="10" y="48" width="44" height="6" rx="2" fill="#ffc145" opacity=".65" />',
            '<g stroke="#ff3ea5" stroke-width="6" stroke-linecap="round"><path d="M14 52 50 12" /><path d="M26 54 56 22" /><path d="M8 44 40 8" /></g>',
            '<circle cx="30" cy="34" r="22" fill="#ff3ea5" /><circle cx="42" cy="26" r="17" fill="#1c1430" />',
            '<path d="M32 8 58 54H6z" fill="none" stroke="#4defff" stroke-width="4" stroke-linejoin="round" /><circle cx="32" cy="38" r="6" fill="#4defff" />',
            '<g transform="rotate(45 32 32)"><rect x="28" y="4" width="8" height="34" rx="2" fill="#4defff" /><rect x="18" y="38" width="28" height="6" rx="3" fill="#ffc145" /><rect x="28" y="44" width="8" height="14" rx="3" fill="#9c8fb8" /></g>',
            '<circle cx="32" cy="32" r="18" fill="none" stroke="#ffc145" stroke-width="5" /><g stroke="#ffc145" stroke-width="5" stroke-linecap="round"><path d="M32 6v10" /><path d="M32 48v10" /><path d="M6 32h10" /><path d="M48 32h10" /></g><circle cx="32" cy="32" r="4" fill="#ffc145" />'
        ];

        shelf.innerHTML = games.map((g, i) => `
            <article class="cart" data-tilt>
                <div class="cart-body">
                    <svg class="cart-icon" viewBox="0 0 64 64" aria-hidden="true">
                        ${g.icon_svg || svgIcons[i % svgIcons.length]}
                    </svg>
                    <span class="cart-genre">${escapeHtml(g.genre || '')}</span>
                    <h3>${escapeHtml(g.title)}</h3>
                    <p>${escapeHtml(g.description || '')}</p>
                    <div class="cart-footer">
                        <div class="countdown" data-release="${g.release_date || ''}"><strong>—</strong><span>days out</span></div>
                        <span class="platforms">${escapeHtml(g.platforms || '')}</span>
                    </div>
                </div>
                <div class="cart-spine" aria-hidden="true"></div>
            </article>
        `).join('');

        updateCountdowns();
        rebindTilt();
    } catch (err) {
        console.error('Failed to load games:', err);
        shelf.innerHTML = '<p class="loading-placeholder">Could not load releases.</p>';
    }
}

// --- API: Load news from backend ---
async function loadNews() {
    const grid = document.getElementById('newsGrid');
    if (!grid) return;

    try {
        const res = await fetch('/api/news');
        if (!res.ok) throw new Error('Failed to load news');
        const articles = await res.json();

        if (articles.length === 0) {
            grid.innerHTML = '<p class="loading-placeholder">No news yet.</p>';
            return;
        }

        const thumbSvgs = [
            '<svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="tg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff3ea5"/><stop offset="1" stop-color="#ffc145"/></linearGradient></defs><rect width="120" height="80" fill="url(#tg1)"/><circle cx="60" cy="36" r="16" fill="#ffe9b0"/><rect y="52" width="120" height="28" fill="#0b0714"/></svg>',
            '<svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="tg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd0f0"/><stop offset="1" stop-color="#e8f6ff"/></linearGradient></defs><rect width="120" height="80" fill="url(#tg2)"/><rect y="58" width="120" height="22" fill="#fff"/><circle cx="24" cy="44" r="9" fill="#d0342c"/><circle cx="48" cy="44" r="9" fill="#22aa44"/><circle cx="72" cy="44" r="9" fill="#2a4bd7"/><circle cx="96" cy="44" r="9" fill="#e8842c"/></svg>',
            '<svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice"><rect width="120" height="80" fill="#101820"/><g transform="translate(28 22)"><path d="M21 0h22c9 0 16 7 17 16l1 7c.4 4-4 6.6-7 4.3L46 21H18l-8 6.3c-3 2.3-7.4-.3-7-4.3l1-7C5 7 12 0 21 0z" fill="#9bf00b"/></g></svg>',
            '<svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice"><rect width="120" height="80" fill="#3a0d12"/><g fill="#c8cdd6"><rect x="54" y="22" width="12" height="36"/><rect x="42" y="34" width="36" height="12"/></g></svg>',
            '<svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice"><rect width="120" height="80" fill="#101a33"/><path d="M45 22h30v8c0 11-7 17-15 17s-15-6-15-17z" fill="#ffc145"/><rect x="57" y="47" width="6" height="10" fill="#ffc145"/><rect x="48" y="57" width="24" height="6" rx="2" fill="#ffc145"/></svg>',
            '<svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice"><rect width="120" height="80" fill="#16414d"/><path d="M0 60q15-8 30 0t30 0 30 0 30 0v20H0z" fill="#0e3038"/><line x1="70" y1="18" x2="70" y2="58" stroke="#0b0714" stroke-width="4"/><rect x="74" y="20" width="28" height="18" fill="#111"/><circle cx="88" cy="29" r="4" fill="#e8e6df"/></svg>'
        ];

        grid.innerHTML = articles.map((a, i) => {
            const featureClass = a.is_feature ? ' news-card--feature' : '';
            return `
                <article class="news-card${featureClass}">
                    <div class="news-thumb">
                        ${thumbSvgs[i % thumbSvgs.length]}
                    </div>
                    <div class="news-copy">
                        <span class="news-tag">${escapeHtml(a.category || '')}</span>
                        <h3>${escapeHtml(a.title)}</h3>
                        <p>${escapeHtml(a.description || '')}</p>
                        <span class="news-meta">${escapeHtml(a.source || '')} · ${escapeHtml(a.source_date || '')}</span>
                    </div>
                </article>
            `;
        }).join('');
    } catch (err) {
        console.error('Failed to load news:', err);
        grid.innerHTML = '<p class="loading-placeholder">Could not load news.</p>';
    }
}

// --- API: Load ticker from backend ---
async function loadTicker() {
    const track = document.getElementById('tickerTrack');
    if (!track) return;

    try {
        const res = await fetch('/api/ticker');
        if (!res.ok) throw new Error('Failed to load ticker');
        const items = await res.json();

        if (items.length === 0) return;

        const html = items.map(item => `<span>${escapeHtml(item.text)}</span><span class="dot">●</span>`).join('');
        track.innerHTML = html + html;
    } catch (err) {
        console.error('Ticker load failed, using defaults:', err);
    }
}

// --- API: Load stats ---
async function loadStats() {
    try {
        const res = await fetch('/api/stats');
        if (!res.ok) return;
        const stats = await res.json();
        const gamesEl = document.getElementById('statGames');
        const platformsEl = document.getElementById('statPlatforms');
        if (gamesEl) gamesEl.textContent = stats.games + '+';
        if (platformsEl) platformsEl.textContent = stats.platforms + '+';
    } catch (err) {
        console.error('Stats load failed:', err);
    }
}

// --- Signup form: POST to backend ---
const signupForm = document.getElementById('signupForm');

if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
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

            const data = await res.json();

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

// --- Helper: rebind tilt on dynamically created cards ---
function rebindTilt() {
    if (reduceMotion) return;
    document.querySelectorAll('[data-tilt]').forEach((card) => {
        if (card.dataset.tiltBound) return;
        card.dataset.tiltBound = 'true';
        card.addEventListener('mousemove', (e) => {
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const rotateY = ((x / rect.width) - 0.5) * 18;
            const rotateX = ((y / rect.height) - 0.5) * -18;
            card.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-6px)`;
        });
        card.addEventListener('mouseleave', () => {
            card.style.transform = '';
        });
    });
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// --- Load all dynamic content ---
loadTicker();
loadGames();
loadNews();
loadStats();
