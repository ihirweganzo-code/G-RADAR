// Interactive admin dashboard: live stats, charts, activity feed.
(function () {
  const PALETTE = ['#4defff', '#ff3ea5', '#ffc145', '#b48cff', '#6ef0a8', '#ff8a5c', '#7aa2ff', '#ff6b81'];
  const FONT = '11px "Share Tech Mono", monospace';
  const charts = {};
  let dashData = null;
  const hover = { releases: -1, news: -1, library: -1, audience: -1 };

  function esc(value) {
    const div = document.createElement('div');
    div.textContent = value == null ? '' : String(value);
    return div.innerHTML;
  }

  function getCanvas(id) {
    return document.getElementById(id);
  }

  function prepCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const parentWidth = canvas.parentElement ? canvas.parentElement.clientWidth : 400;
    const w = Math.max(200, Math.round(rect.width || parentWidth));
    const h = Math.max(140, Math.round(rect.height || 230));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function ensureTip(canvas) {
    const parent = canvas.parentElement;
    let tip = parent.querySelector(':scope > .chart-tooltip');
    if (!tip) {
      tip = document.createElement('div');
      tip.className = 'chart-tooltip';
      parent.appendChild(tip);
    }
    return tip;
  }

  function showTip(canvas, text, x, y) {
    const tip = ensureTip(canvas);
    tip.textContent = text;
    tip.style.opacity = '1';
    const maxX = canvas.clientWidth - 10;
    tip.style.left = `${Math.min(maxX, Math.max(8, x + 12))}px`;
    tip.style.top = `${Math.max(6, y - 30)}px`;
  }

  function hideTip(canvas) {
    const tip = canvas.parentElement.querySelector(':scope > .chart-tooltip');
    if (tip) tip.style.opacity = '0';
  }

  function drawEmpty(ctx, w, h, text) {
    ctx.fillStyle = 'rgba(156, 143, 184, 0.7)';
    ctx.font = FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text || 'No data yet', w / 2, h / 2);
  }

  function roundTopRect(ctx, x, y, w, h, r) {
    if (h <= 0) return;
    const radius = Math.min(r, w / 2, h);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + radius);
    ctx.arcTo(x, y, x + radius, y, radius);
    ctx.arcTo(x + w, y, x + w, y + radius, radius);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  }

  // --- Bar chart ---
  function paintBars(canvasId, data, activeIndex, color) {
    const canvas = getCanvas(canvasId);
    if (!canvas) return;
    const { ctx, w, h } = prepCanvas(canvas);
    if (!data || !data.length) {
      charts[canvasId] = null;
      drawEmpty(ctx, w, h);
      return;
    }
    const pad = { top: 16, right: 10, bottom: 34, left: 34 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const maxVal = Math.max(1, ...data.map(d => d.count));
    const niceMax = Math.max(4, Math.ceil(maxVal / 4) * 4);

    ctx.font = FONT;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const value = Math.round((niceMax / 4) * i);
      const y = pad.top + plotH - (plotH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.strokeStyle = i === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.06)';
      ctx.stroke();
      ctx.fillStyle = 'rgba(156,143,184,0.7)';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(value), pad.left - 8, y);
    }

    const slot = plotW / data.length;
    const barW = Math.min(46, Math.max(6, slot * 0.58));
    const bars = [];
    data.forEach((item, i) => {
      const x = pad.left + i * slot + (slot - barW) / 2;
      const barH = Math.max(plotH > 0 ? 2 : 0, (item.count / niceMax) * plotH);
      const y = pad.top + plotH - barH;
      const isActive = i === activeIndex;
      const grad = ctx.createLinearGradient(0, y, 0, pad.top + plotH);
      grad.addColorStop(0, isActive ? '#ffffff' : color);
      grad.addColorStop(1, isActive ? color : `${color}55`);
      ctx.fillStyle = grad;
      roundTopRect(ctx, x, y, barW, barH, 4);
      ctx.fill();
      bars.push({ x, y, w: barW, h: barH, index: i });

      const every = Math.max(1, Math.ceil(34 / Math.max(slot, 1)));
      if (i % every === 0) {
        ctx.fillStyle = 'rgba(156,143,184,0.8)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const label = String(item.label || item.name || '');
        ctx.fillText(label.length > 12 ? `${label.slice(0, 11)}…` : label, pad.left + i * slot + slot / 2, pad.top + plotH + 10);
      }
    });

    charts[canvasId] = { kind: 'bars', bars, data, pad, w, h, plotTop: pad.top, plotBottom: pad.top + plotH };
  }

  function bindBarHover(canvasId, getData, color, formatTip) {
    const canvas = getCanvas(canvasId);
    if (!canvas) return;
    canvas.addEventListener('mousemove', e => {
      const layout = charts[canvasId];
      if (!layout) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      let idx = -1;
      layout.bars.forEach(bar => {
        if (x >= bar.x - 5 && x <= bar.x + bar.w + 5 && y >= layout.plotTop && y <= layout.plotBottom + 6) idx = bar.index;
      });
      if (idx !== hover[canvasId]) {
        hover[canvasId] = idx;
        paintBars(canvasId, getData(), idx, color);
      }
      if (idx >= 0) {
        const item = getData()[idx];
        showTip(canvas, formatTip(item), x, y);
      } else {
        hideTip(canvas);
      }
    });
    canvas.addEventListener('mouseleave', () => {
      if (hover[canvasId] !== -1) {
        hover[canvasId] = -1;
        paintBars(canvasId, getData(), -1, color);
      }
      hideTip(canvas);
    });
  }

  // --- Donut chart ---
  function aggregateDonut(data, maxSegments = 6) {
    const sorted = data.slice().sort((a, b) => b.count - a.count);
    if (sorted.length <= maxSegments) return sorted;
    const head = sorted.slice(0, maxSegments);
    const rest = sorted.slice(maxSegments).reduce((sum, item) => sum + item.count, 0);
    if (rest > 0) head.push({ name: 'Other', count: rest });
    return head;
  }

  function paintDonut(activeIndex) {
    const canvas = getCanvas('chartLibrary');
    if (!canvas) return;
    const { ctx, w, h } = prepCanvas(canvas);
    const source = dashData && dashData.charts.libraryByGenre ? dashData.charts.libraryByGenre : [];
    const data = aggregateDonut(source, 6);
    if (!data.length) {
      charts.library = null;
      drawEmpty(ctx, w, h);
      return;
    }
    const total = data.reduce((sum, d) => sum + d.count, 0);
    const cx = w / 2;
    const cy = h / 2;
    const outer = Math.max(36, Math.min(w, h) / 2 - 14);
    const inner = outer * 0.62;
    let angle = -Math.PI / 2;
    const segments = [];
    data.forEach((item, i) => {
      const sweep = (item.count / total) * Math.PI * 2;
      const color = PALETTE[i % PALETTE.length];
      const isActive = i === activeIndex;
      const grow = isActive ? 3 : 0;
      ctx.beginPath();
      ctx.arc(cx, cy, outer + grow, angle, angle + sweep);
      ctx.arc(cx, cy, inner, angle + sweep, angle, true);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.globalAlpha = activeIndex === -1 || isActive ? 1 : 0.4;
      ctx.fill();
      ctx.globalAlpha = 1;
      segments.push({ start: angle, end: angle + sweep, color, item, index: i });
      angle += sweep;
    });

    ctx.fillStyle = '#f3effa';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 22px "Space Grotesk", sans-serif';
    ctx.fillText(String(total), cx, cy - 6);
    ctx.fillStyle = 'rgba(156,143,184,0.85)';
    ctx.font = FONT;
    ctx.fillText('library games', cx, cy + 15);

    const legend = document.getElementById('libraryLegend');
    if (legend) {
      legend.innerHTML = data.map((item, i) => `
        <div class="legend-row ${i === activeIndex ? 'is-active' : ''}">
          <span><i style="--c:${PALETTE[i % PALETTE.length]}"></i>${esc(item.name)}</span>
          <strong>${item.count}</strong>
        </div>`).join('');
    }
    charts.library = { cx, cy, inner, outer, segments };
  }

  function bindDonutHover() {
    const canvas = getCanvas('chartLibrary');
    if (!canvas) return;
    canvas.addEventListener('mousemove', e => {
      const layout = charts.library;
      if (!layout) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left - layout.cx;
      const y = e.clientY - rect.top - layout.cy;
      const dist = Math.hypot(x, y);
      let idx = -1;
      if (dist >= layout.inner && dist <= layout.outer + 4) {
        let angle = Math.atan2(y, x);
        if (angle < -Math.PI / 2) angle += Math.PI * 2;
        const seg = layout.segments.find(s => angle >= s.start && angle <= s.end);
        if (seg) idx = seg.index;
      }
      if (idx !== hover.library) {
        hover.library = idx;
        paintDonut(idx);
      }
      if (idx >= 0) {
        const seg = layout.segments.find(s => s.index === idx);
        showTip(canvas, `${seg.item.name}: ${seg.item.count} games`, e.clientX - rect.left, e.clientY - rect.top);
      } else {
        hideTip(canvas);
      }
    });
    canvas.addEventListener('mouseleave', () => {
      if (hover.library !== -1) {
        hover.library = -1;
        paintDonut(-1);
      }
      hideTip(canvas);
    });
  }

  // --- Line / area chart (multi-series) ---
  function paintAudience(activeIndex) {
    const canvas = getCanvas('chartAudience');
    if (!canvas) return;
    const { ctx, w, h } = prepCanvas(canvas);
    const subs = (dashData && dashData.charts.subscribersByMonth) || [];
    const users = (dashData && dashData.charts.usersByMonth) || [];
    const keys = [...new Set([...subs.map(p => p.key), ...users.map(p => p.key)])].sort();
    if (!keys.length) {
      charts.audience = null;
      drawEmpty(ctx, w, h, 'No audience history yet');
      return;
    }
    const subMap = new Map(subs.map(p => [p.key, p.count]));
    const userMap = new Map(users.map(p => [p.key, p.count]));
    const series = [
      { name: 'Subscribers', color: '#4defff', values: keys.map(k => subMap.get(k) || 0) },
      { name: 'Users', color: '#ff3ea5', values: keys.map(k => userMap.get(k) || 0) },
    ];
    const labels = keys.map(k => {
      const [yr, mo] = k.split('-');
      const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return `${names[Math.max(0, Math.min(11, parseInt(mo, 10) - 1))]} ${yr.slice(2)}`;
    });

    const pad = { top: 16, right: 14, bottom: 32, left: 34 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const maxVal = Math.max(1, ...series.flatMap(s => s.values));
    const niceMax = Math.max(4, Math.ceil(maxVal / 4) * 4);

    ctx.font = FONT;
    for (let i = 0; i <= 4; i++) {
      const y = pad.top + plotH - (plotH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.strokeStyle = i === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(156,143,184,0.7)';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.round((niceMax / 4) * i)), pad.left - 8, y);
    }

    const xFor = i => keys.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (keys.length - 1)) * plotW;
    const yFor = value => pad.top + plotH - (value / niceMax) * plotH;
    const points = [];

    series.forEach(s => {
      ctx.beginPath();
      s.values.forEach((value, i) => {
        const x = xFor(i);
        const y = yFor(value);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        points.push({ series: s.name, color: s.color, x, y, value, index: i });
      });
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.lineTo(xFor(keys.length - 1), pad.top + plotH);
      ctx.lineTo(xFor(0), pad.top + plotH);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
      grad.addColorStop(0, `${s.color}30`);
      grad.addColorStop(1, `${s.color}00`);
      ctx.fillStyle = grad;
      ctx.fill();

      s.values.forEach((value, i) => {
        const x = xFor(i);
        const y = yFor(value);
        const active = i === activeIndex;
        ctx.beginPath();
        ctx.arc(x, y, active ? 5 : 3, 0, Math.PI * 2);
        ctx.fillStyle = active ? '#ffffff' : s.color;
        ctx.fill();
        if (active) {
          ctx.beginPath();
          ctx.arc(x, y, 8, 0, Math.PI * 2);
          ctx.strokeStyle = s.color;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      });
    });

    if (activeIndex >= 0 && activeIndex < keys.length) {
      const x = xFor(activeIndex);
      ctx.beginPath();
      ctx.moveTo(x, pad.top);
      ctx.lineTo(x, pad.top + plotH);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const every = Math.max(1, Math.ceil(42 / Math.max(plotW / Math.max(keys.length - 1, 1), 1)));
    labels.forEach((label, i) => {
      if (i % every !== 0 && i !== labels.length - 1) return;
      ctx.fillStyle = 'rgba(156,143,184,0.8)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(label, xFor(i), pad.top + plotH + 10);
    });

    charts.audience = { keys, labels, series, points, xFor, pad, plotW, plotH, w, h, seriesFor: series };
  }

  function bindAudienceHover() {
    const canvas = getCanvas('chartAudience');
    if (!canvas) return;
    canvas.addEventListener('mousemove', e => {
      const layout = charts.audience;
      if (!layout) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (x < layout.pad.left - 8 || x > layout.w - layout.pad.right + 8) {
        if (hover.audience !== -1) { hover.audience = -1; paintAudience(-1); }
        hideTip(canvas);
        return;
      }
      let nearest = 0;
      let best = Infinity;
      layout.keys.forEach((key, i) => {
        const dist = Math.abs(layout.xFor(i) - x);
        if (dist < best) { best = dist; nearest = i; }
      });
      if (nearest !== hover.audience) {
        hover.audience = nearest;
        paintAudience(nearest);
      }
      const parts = layout.seriesFor.map(s => `${s.name}: ${s.values[nearest]}`).join(' · ');
      showTip(canvas, `${layout.labels[nearest]} — ${parts}`, x, y);
    });
    canvas.addEventListener('mouseleave', () => {
      if (hover.audience !== -1) { hover.audience = -1; paintAudience(-1); }
      hideTip(canvas);
    });
  }

  function redrawCharts() {
    if (!dashData) return;
    paintBars('chartReleases', dashData.charts.releasesByMonth, hover.releases, '#4defff');
    paintBars('chartNews', dashData.charts.newsByCategory, hover.news, '#ffc145');
    paintDonut(hover.library);
    paintAudience(hover.audience);
  }

  // --- DOM renderers ---
  function animateNumber(el, target) {
    const start = parseInt(el.textContent, 10);
    if (!Number.isFinite(start) || start === target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.textContent = target;
      return;
    }
    const duration = 450;
    const t0 = performance.now();
    function step(now) {
      const progress = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = Math.round(start + (target - start) * eased);
      if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function updateStats() {
    document.querySelectorAll('[data-stat]').forEach(el => {
      const key = el.dataset.stat;
      if (dashData.totals[key] != null) animateNumber(el, dashData.totals[key]);
    });
    const meta = document.getElementById('chartReleasesMeta');
    if (meta) meta.textContent = `${dashData.totals.upcoming} upcoming · ${dashData.totals.releases} total`;
  }

  function timeAgo(iso) {
    if (!iso) return '';
    const diff = Date.now() - new Date(iso).getTime();
    if (!Number.isFinite(diff)) return '';
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    return new Date(iso).toLocaleDateString();
  }

  function renderWatchlist() {
    const el = document.getElementById('dashWatchlist');
    if (!el) return;
    const items = dashData.topWatchlist || [];
    if (!items.length) {
      el.innerHTML = '<p class="dash-empty">No watchlist activity yet. User watchlists will appear here.</p>';
      return;
    }
    const max = Math.max(1, ...items.map(i => i.count));
    el.innerHTML = items.map(item => `
      <div class="dash-row">
        <div class="dash-row-main">
          <span class="badge">${item.kind === 'release' ? 'Release' : 'Library'}</span>
          <strong>${esc(item.title)}</strong>
        </div>
        <div class="dash-bar"><span style="width:${Math.round((item.count / max) * 100)}%"></span></div>
        <span class="dash-count">${item.count}</span>
      </div>`).join('');
  }

  function renderActivity() {
    const el = document.getElementById('dashActivity');
    if (!el) return;
    const items = dashData.activity || [];
    if (!items.length) {
      el.innerHTML = '<p class="dash-empty">No activity recorded yet.</p>';
      return;
    }
    el.innerHTML = items.map(item => `
      <div class="activity-row">
        <span class="activity-dot activity-dot--${esc(item.type)}"></span>
        <span class="activity-text">${esc(item.text)}</span>
        <span class="activity-time">${esc(timeAgo(item.at))}</span>
      </div>`).join('');
  }

  function renderUsers() {
    const el = document.getElementById('dashUsers');
    if (!el) return;
    const users = dashData.recent.users || [];
    if (!users.length) {
      el.innerHTML = '<p class="dash-empty">No users yet.</p>';
      return;
    }
    el.innerHTML = users.map(u => `
      <div class="dash-row dash-row--user">
        <span class="user-dot">${esc(String(u.username || '?').charAt(0).toUpperCase())}</span>
        <div class="dash-row-main dash-row-main--col">
          <strong>${esc(u.username)}</strong>
          <span>${esc(u.email)}</span>
        </div>
        <span class="dash-time">${esc(timeAgo(u.created_at))}</span>
      </div>`).join('');
  }

  function renderSubscribers() {
    const el = document.getElementById('dashSubscribers');
    if (!el) return;
    const subs = dashData.recent.subscribers || [];
    if (!subs.length) {
      el.innerHTML = '<p class="dash-empty">No subscribers yet.</p>';
      return;
    }
    el.innerHTML = subs.map(s => `
      <div class="dash-row">
        <div class="dash-row-main dash-row-main--col">
          <strong>${esc(s.email)}</strong>
          <span class="badge badge-${s.is_active ? 'active' : 'inactive'}">${s.is_active ? 'Active' : 'Unsubscribed'}</span>
        </div>
        <span class="dash-time">${esc(timeAgo(s.created_at))}</span>
      </div>`).join('');
  }

  function renderAll() {
    if (!dashData) return;
    updateStats();
    renderWatchlist();
    renderActivity();
    renderUsers();
    renderSubscribers();
    requestAnimationFrame(redrawCharts);
  }

  async function loadDashboard() {
    const btn = document.getElementById('dashRefresh');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Refreshing…';
    }
    try {
      const res = await fetch('/admin/api/summary', { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error('Could not load summary');
      dashData = await res.json();
      renderAll();
    } catch (err) {
      console.error('Dashboard load failed:', err);
      const activity = document.getElementById('dashActivity');
      if (activity) activity.innerHTML = '<p class="dash-empty">Could not load dashboard data. Try refreshing.</p>';
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = '↻ Refresh';
      }
    }
  }

  function updateClock() {
    const clock = document.getElementById('dashClock');
    if (clock) clock.textContent = new Date().toLocaleTimeString();
  }

  // --- Init ---
  const refreshBtn = document.getElementById('dashRefresh');
  if (refreshBtn) refreshBtn.addEventListener('click', loadDashboard);
  updateClock();
  setInterval(updateClock, 1000);

  bindBarHover('chartReleases', () => (dashData ? dashData.charts.releasesByMonth : []), '#4defff', item => `${item.label}: ${item.count} release${item.count === 1 ? '' : 's'}`);
  bindBarHover('chartNews', () => (dashData ? dashData.charts.newsByCategory : []), '#ffc145', item => `${item.name}: ${item.count} article${item.count === 1 ? '' : 's'}`);
  bindDonutHover();
  bindAudienceHover();

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(redrawCharts, 120);
  });

  loadDashboard();
})();
