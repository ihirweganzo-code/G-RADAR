// Interactive 3D release radar — self-contained canvas 3D projection, no dependencies.
// Drag to orbit, wheel to zoom, click blips to inspect, keyboard accessible.

(function () {
  const canvas = document.getElementById('radar3d');
  const shell = document.getElementById('radarShell');
  const infoEl = document.getElementById('radarInfo');
  if (!canvas || !shell || !infoEl) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const esc = (window.GRADAR && window.GRADAR.escapeHtml)
    ? window.GRADAR.escapeHtml
    : value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DAY_MS = 86400000;
  const WORLD_R = 178;
  const RINGS = [42, 84, 126, 168, 178];

  const LIB_COLORS = ['#4defff', '#ff3ea5', '#ffc145', '#b48cff', '#6ef0a8', '#ff8a5c'];

  const state = {
    yaw: 0.55,
    pitch: 0.62,
    distance: 480,
    targetDistance: 480,
    velYaw: 0,
    velPitch: 0,
    dragging: false,
    pointerId: null,
    moved: 0,
    lastX: 0,
    lastY: 0,
    mouseX: 0,
    mouseY: 0,
    pointerInside: false,
    items: [],
    projected: [],
    selected: null,
    hovered: null,
    pendingSelect: null,
    time: 0,
    lastFrame: 0,
    width: 0,
    height: 0,
    dpr: 1,
    cx: 0,
    cy: 0,
    focal: 500,
    sweep: 0,
    loaded: false,
  };

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function hashString(text) {
    let hash = 0;
    for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    return hash;
  }

  function splitList(value) {
    if (Array.isArray(value)) return value;
    return String(value || '').split(/\s*[,·/|]\s*/).map(v => v.trim()).filter(Boolean);
  }

  function releaseStatus(game) {
    if (game.status) return game.status;
    if (!game.release_date) return 'tba';
    const target = new Date(`${game.release_date}T00:00:00`);
    if (Number.isNaN(target.getTime())) return 'tba';
    return target.getTime() > Date.now() ? 'upcoming' : 'released';
  }

  function daysUntil(game) {
    if (typeof game.days_until === 'number') return game.days_until;
    if (!game.release_date) return null;
    const target = new Date(`${game.release_date}T00:00:00`);
    if (Number.isNaN(target.getTime())) return null;
    return Math.ceil((target.getTime() - Date.now()) / DAY_MS);
  }

  function buildItems(games, library) {
    const items = [];

    games.forEach((game, index) => {
      const status = releaseStatus(game);
      const days = daysUntil(game);
      const upcoming = status === 'upcoming';
      const featured = !!game.featured;
      let radius;
      if (upcoming) radius = clamp(42 + Math.max(0, days || 0) * 0.16, 44, 116);
      else if (status === 'released') radius = 104 + (index % 3) * 12;
      else radius = 92 + (index % 3) * 10;

      const angle = (index / Math.max(games.length, 1)) * Math.PI * 2 + 0.45;
      const elevation = upcoming ? (featured ? 46 : 28 + (index % 2) * 8) : 16 + (index % 2) * 4;
      const color = featured ? '#ff3ea5' : (upcoming ? '#4defff' : (status === 'released' ? '#ffc145' : '#b48cff'));

      items.push({
        kind: 'release',
        data: game,
        angle,
        radius,
        elevation,
        x: Math.cos(angle) * radius,
        z: Math.sin(angle) * radius,
        y: elevation,
        color,
        size: featured ? 1.35 : 1,
        phase: index * 1.7,
        label: String(game.title || 'Untitled').slice(0, 22),
      });
    });

    library.forEach((game, index) => {
      const angle = (index / Math.max(library.length, 1)) * Math.PI * 2 + 0.15;
      const radius = 154 + (index % 3) * 8;
      const color = LIB_COLORS[hashString(String(game.genre || '') + game.title) % LIB_COLORS.length];
      items.push({
        kind: 'library',
        data: game,
        angle,
        radius,
        elevation: 7 + (index % 4) * 3,
        x: Math.cos(angle) * radius,
        z: Math.sin(angle) * radius,
        y: 7 + (index % 4) * 3,
        color,
        size: 0.9,
        phase: index * 0.9,
        label: String(game.title || 'Untitled').slice(0, 22),
      });
    });

    return items;
  }

  function resize() {
    const rect = shell.getBoundingClientRect();
    const width = Math.max(240, Math.round(rect.width));
    const height = Math.max(320, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = width;
    state.height = height;
    state.dpr = dpr;
    state.cx = width / 2;
    state.cy = height / 2 + height * 0.04;
    state.focal = Math.min(width, height) * 1.12;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function projectPoint(x, y, z) {
    const cosY = Math.cos(state.yaw);
    const sinY = Math.sin(state.yaw);
    const x1 = x * cosY - z * sinY;
    const z1 = x * sinY + z * cosY;

    const cosP = Math.cos(state.pitch);
    const sinP = Math.sin(state.pitch);
    const y2 = y * cosP - z1 * sinP;
    const depth = state.distance - (z1 * cosP + y * sinP);
    if (depth < 60) return null;

    const scale = state.focal / depth;
    return {
      sx: state.cx + x1 * scale,
      sy: state.cy - y2 * scale,
      depth,
      scale,
    };
  }

  function roundedRect(x, y, w, h, r) {
    const radius = Math.min(r, h / 2, w / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawPlane() {
    ctx.save();

    // Concentric radar rings
    for (let rIndex = 0; rIndex < RINGS.length; rIndex++) {
      const radius = RINGS[rIndex];
      const segments = 72;
      const isOuter = rIndex === RINGS.length - 1;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= segments; i++) {
        const angle = (i / segments) * Math.PI * 2;
        const p = projectPoint(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
        if (!p) { started = false; continue; }
        if (!started) { ctx.moveTo(p.sx, p.sy); started = true; }
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.strokeStyle = isOuter ? 'rgba(77, 239, 255, 0.42)' : 'rgba(77, 239, 255, 0.16)';
      ctx.lineWidth = isOuter ? 1.4 : 1;
      ctx.stroke();
    }

    // Radial spokes
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const a = projectPoint(Math.cos(angle) * 42, 0, Math.sin(angle) * 42);
      const b = projectPoint(Math.cos(angle) * WORLD_R, 0, Math.sin(angle) * WORLD_R);
      if (!a || !b) continue;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(255, 62, 165, 0.18)' : 'rgba(77, 239, 255, 0.10)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Sweep beam
    const sweepStart = state.sweep;
    const sweepWidth = 0.62;
    const center = projectPoint(0, 0, 0);
    if (center) {
      ctx.beginPath();
      ctx.moveTo(center.sx, center.sy);
      const steps = 18;
      for (let i = 0; i <= steps; i++) {
        const angle = sweepStart + (i / steps) * sweepWidth;
        const p = projectPoint(Math.cos(angle) * WORLD_R, 0, Math.sin(angle) * WORLD_R);
        if (p) ctx.lineTo(p.sx, p.sy);
      }
      ctx.closePath();
      const edge = projectPoint(Math.cos(sweepStart + sweepWidth / 2) * WORLD_R, 0, Math.sin(sweepStart + sweepWidth / 2) * WORLD_R);
      const gradient = ctx.createRadialGradient(center.sx, center.sy, 0, center.sx, center.sy, edge ? Math.hypot(edge.sx - center.sx, edge.sy - center.sy) : 180);
      gradient.addColorStop(0, 'rgba(77, 239, 255, 0.22)');
      gradient.addColorStop(1, 'rgba(77, 239, 255, 0.02)');
      ctx.fillStyle = gradient;
      ctx.fill();

      const lead = projectPoint(Math.cos(sweepStart) * WORLD_R, 0, Math.sin(sweepStart) * WORLD_R);
      if (lead) {
        ctx.beginPath();
        ctx.moveTo(center.sx, center.sy);
        ctx.lineTo(lead.sx, lead.sy);
        ctx.strokeStyle = 'rgba(77, 239, 255, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Center hub
    if (center) {
      const hub = ctx.createRadialGradient(center.sx, center.sy, 0, center.sx, center.sy, 26);
      hub.addColorStop(0, 'rgba(77, 239, 255, 0.35)');
      hub.addColorStop(1, 'rgba(77, 239, 255, 0)');
      ctx.fillStyle = hub;
      ctx.beginPath();
      ctx.arc(center.sx, center.sy, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(center.sx, center.sy, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#4defff';
      ctx.fill();
    }

    ctx.restore();
  }

  function drawFrame(dt) {
    const time = state.time;

    // Update camera motion
    if (!state.dragging) {
      state.yaw += state.velYaw;
      state.pitch = clamp(state.pitch + state.velPitch, 0.14, 1.32);
      state.velYaw *= 0.93;
      state.velPitch *= 0.93;
      if (Math.abs(state.velYaw) < 0.0002) state.velYaw = 0;
      if (Math.abs(state.velPitch) < 0.0002) state.velPitch = 0;
      if (!reduceMotion) state.yaw += dt * 0.11;
    }
    state.distance += (state.targetDistance - state.distance) * 0.12;
    if (!reduceMotion) state.sweep = (state.sweep + dt * 0.85) % (Math.PI * 2);

    ctx.clearRect(0, 0, state.width, state.height);

    // Starfield / dust in the radar volume
    drawPlane();

    const projected = [];
    for (const item of state.items) {
      const floatY = item.y + (reduceMotion ? 0 : Math.sin(time * 1.1 + item.phase) * 1.8);
      const elevated = projectPoint(item.x, floatY, item.z);
      const base = projectPoint(item.x, 0, item.z);
      if (!elevated || !base) continue;

      const baseRadius = item.kind === 'release' ? (item.size > 1 ? 6.4 : 4.8) : 2.6;
      const pixelRadius = Math.max(2.2, baseRadius * elevated.scale * item.size);
      projected.push({
        item,
        sx: elevated.sx,
        sy: elevated.sy,
        depth: elevated.depth,
        scale: elevated.scale,
        baseSx: base.sx,
        baseSy: base.sy,
        r: pixelRadius,
      });
    }

    projected.sort((a, b) => b.depth - a.depth);

    // Update hovered blip
    let hovered = null;
    if (state.pointerInside && !state.dragging) {
      let best = Infinity;
      for (const entry of projected) {
        if (entry.sx < -40 || entry.sx > state.width + 40 || entry.sy < -40 || entry.sy > state.height + 40) continue;
        const dist = Math.hypot(entry.sx - state.mouseX, entry.sy - state.mouseY);
        const hit = Math.max(15, entry.r + 9);
        if (dist <= hit && dist < best) {
          best = dist;
          hovered = entry.item;
        }
      }
    }
    if (hovered !== state.hovered) {
      state.hovered = hovered;
      canvas.style.cursor = hovered ? 'pointer' : (state.dragging ? 'grabbing' : 'grab');
    }

    // Stems + blips
    for (const entry of projected) {
      const { item } = entry;
      const selected = state.selected === item;
      const isHovered = state.hovered === item;
      const color = item.color;

      // Stem from plane up to blip
      ctx.beginPath();
      ctx.moveTo(entry.baseSx, entry.baseSy);
      ctx.lineTo(entry.sx, entry.sy);
      ctx.strokeStyle = hexToRgba(color, selected || isHovered ? 0.6 : 0.24);
      ctx.lineWidth = selected || isHovered ? 1.4 : 1;
      ctx.stroke();

      // Ground ring
      ctx.beginPath();
      ctx.ellipse(entry.baseSx, entry.baseSy, entry.r * 1.8, entry.r * 0.7, 0, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba(color, selected ? 0.85 : 0.3);
      ctx.lineWidth = selected ? 1.5 : 1;
      ctx.stroke();

      // Pulse for selected / hovered
      if (selected || isHovered) {
        const pulse = reduceMotion ? 0.55 : (Math.sin(time * 4) + 1) / 2;
        ctx.beginPath();
        ctx.arc(entry.sx, entry.sy, entry.r * 2.1 + pulse * 8, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(color, selected ? 0.75 : 0.45);
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // Glow
      const glowRadius = entry.r * 4.6;
      const glow = ctx.createRadialGradient(entry.sx, entry.sy, 0, entry.sx, entry.sy, glowRadius);
      glow.addColorStop(0, hexToRgba(color, selected ? 0.85 : 0.6));
      glow.addColorStop(0.4, hexToRgba(color, 0.22));
      glow.addColorStop(1, hexToRgba(color, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(entry.sx, entry.sy, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Core
      ctx.beginPath();
      ctx.arc(entry.sx, entry.sy, entry.r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.stroke();

      if (selected) {
        ctx.beginPath();
        ctx.arc(entry.sx, entry.sy, entry.r + 4, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    // Labels (drawn over blips, far to near)
    ctx.textBaseline = 'middle';
    for (const entry of projected) {
      const { item } = entry;
      const selected = state.selected === item;
      const isHovered = state.hovered === item;
      const showLabel = item.kind === 'release' || selected || isHovered;
      if (!showLabel) continue;
      if (entry.sx < -20 || entry.sx > state.width + 20 || entry.sy < -20 || entry.sy > state.height + 20) continue;
      if (state.selected && state.selected !== item && item.kind === 'release' && entry.depth > state.distance + 190) continue;

      ctx.font = selected ? '700 11.5px "Space Grotesk", sans-serif' : '500 11px "Space Grotesk", sans-serif';
      const text = item.label;
      const textWidth = ctx.measureText(text).width;
      const paddingX = 7;
      const boxW = textWidth + paddingX * 2 + (selected ? 8 : 4);
      const boxH = 19;
      let boxX = clamp(entry.sx - boxW / 2, 6, state.width - boxW - 6);
      let boxY = entry.sy - entry.r - boxH - 8;
      if (boxY < 6) boxY = entry.sy + entry.r + 8;

      roundedRect(boxX, boxY, boxW, boxH, 5);
      ctx.fillStyle = selected ? 'rgba(20, 12, 36, 0.94)' : 'rgba(11, 7, 20, 0.78)';
      ctx.fill();
      ctx.strokeStyle = hexToRgba(item.color, selected ? 0.9 : 0.35);
      ctx.lineWidth = 1;
      ctx.stroke();

      if (selected) {
        ctx.beginPath();
        ctx.arc(boxX + 7, boxY + boxH / 2, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = item.color;
        ctx.fill();
      }

      ctx.fillStyle = selected ? '#ffffff' : 'rgba(243, 239, 250, 0.9)';
      ctx.textAlign = 'left';
      ctx.fillText(text, boxX + paddingX + (selected ? 7 : 0), boxY + boxH / 2 + 0.5);
    }

    state.projected = projected;
  }

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '#4defff').replace('#', '');
    const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
    const value = parseInt(full, 16);
    if (Number.isNaN(value)) return `rgba(77, 239, 255, ${alpha})`;
    const r = (value >> 16) & 255;
    const g = (value >> 8) & 255;
    const b = value & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function escapeText(value) {
    return esc(value == null ? '' : String(value));
  }

  function statusText(status) {
    if (status === 'upcoming') return 'Upcoming';
    if (status === 'released') return 'Out now';
    return 'Date TBA';
  }

  function updateInfo() {
    const item = state.selected;
    if (!item) {
      infoEl.innerHTML = '<p class="radar-info-empty">Click a signal blip to inspect a release. Drag the radar to orbit.</p>';
      return;
    }
    const data = item.data;

    if (item.kind === 'release') {
      const status = releaseStatus(data);
      const days = daysUntil(data);
      const platforms = splitList(data.platform_list || data.platforms).join(' / ') || 'TBA';
      let timing = 'Date TBA';
      if (data.release_date) {
        const date = new Date(`${data.release_date}T00:00:00`);
        const dateText = Number.isNaN(date.getTime())
          ? data.release_date
          : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
        timing = dateText;
        if (status === 'upcoming' && typeof days === 'number') timing += ` · ${days} day${days === 1 ? '' : 's'} out`;
        if (status === 'released') timing += ' · out now';
      }
      infoEl.innerHTML = `
        <div class="radar-info-head">
          <span class="radar-kind">Release</span>
          <span class="radar-status radar-status--${escapeText(status)}">${statusText(status)}</span>
        </div>
        <h3>${escapeText(data.title)}</h3>
        <p class="radar-info-meta">${escapeText(data.genre || '')} · ${escapeText(platforms)}</p>
        <p class="radar-info-desc">${escapeText(data.description || '')}</p>
        <div class="radar-info-foot">
          <strong>${escapeText(timing)}</strong>
          <button type="button" class="radar-clear" data-radar-clear>Clear</button>
        </div>`;
      return;
    }

    const platforms = splitList(data.platform_list || data.platforms).join(' / ') || 'TBA';
    infoEl.innerHTML = `
      <div class="radar-info-head">
        <span class="radar-kind">Library</span>
        <span class="radar-status">${escapeText(data.year || 'Classic')}</span>
      </div>
      <h3>${escapeText(data.title)}</h3>
      <p class="radar-info-meta">${escapeText(data.genre || '')} · ${escapeText(platforms)}</p>
      <p class="radar-info-desc">${escapeText(data.description || '')}</p>
      <div class="radar-info-foot">
        <strong>${escapeText(data.genre || 'Catalogue')}</strong>
        <button type="button" class="radar-clear" data-radar-clear>Clear</button>
      </div>`;
  }

  function selectItem(item) {
    if (state.selected === item) {
      state.selected = null;
    } else {
      state.selected = item;
      state.pendingSelect = null;
    }
    updateInfo();
  }

  function findItemByData(detail) {
    if (!detail) return null;
    return state.items.find(item => item.data.id && detail.id && item.data.id === detail.id)
      || state.items.find(item => String(item.data.title).toLowerCase() === String(detail.title || '').toLowerCase())
      || null;
  }

  function hitTest(x, y) {
    let best = null;
    let bestDist = Infinity;
    for (const entry of state.projected) {
      if (entry.sx < -30 || entry.sx > state.width + 30 || entry.sy < -30 || entry.sy > state.height + 30) continue;
      const dist = Math.hypot(entry.sx - x, entry.sy - y);
      const hit = Math.max(16, entry.r + 10);
      if (dist <= hit && dist < bestDist) {
        bestDist = dist;
        best = entry.item;
      }
    }
    return best;
  }

  function pointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== undefined && e.button !== 0) return;
    const pos = pointerPos(e);
    state.pointerInside = true;
    state.mouseX = pos.x;
    state.mouseY = pos.y;
    state.dragging = true;
    state.pointerId = e.pointerId;
    state.moved = 0;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    state.velYaw = 0;
    state.velPitch = 0;
    canvas.setPointerCapture?.(e.pointerId);
    canvas.style.cursor = 'grabbing';
    shell.classList.add('is-dragging');
  });

  canvas.addEventListener('pointermove', e => {
    const pos = pointerPos(e);
    state.mouseX = pos.x;
    state.mouseY = pos.y;
    state.pointerInside = true;
    if (state.dragging && e.pointerId === state.pointerId) {
      const dx = e.clientX - state.lastX;
      const dy = e.clientY - state.lastY;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      state.moved += Math.abs(dx) + Math.abs(dy);
      state.yaw += dx * 0.006;
      state.pitch = clamp(state.pitch + dy * 0.0045, 0.14, 1.32);
      state.velYaw = dx * 0.0035;
      state.velPitch = dy * 0.0026;
    }
  });

  function endDrag(e) {
    if (!state.dragging || (e && e.pointerId !== state.pointerId)) return;
    state.dragging = false;
    state.pointerId = null;
    shell.classList.remove('is-dragging');
    canvas.style.cursor = state.hovered ? 'pointer' : 'grab';
    if (e && state.moved < 6) {
      const pos = pointerPos(e);
      const item = hitTest(pos.x, pos.y);
      if (item) {
        state.velYaw = 0;
        state.velPitch = 0;
        selectItem(item);
      }
    }
  }

  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', () => {
    state.dragging = false;
    state.pointerId = null;
    shell.classList.remove('is-dragging');
    canvas.style.cursor = 'grab';
  });
  canvas.addEventListener('pointerleave', () => {
    if (!state.dragging) {
      state.pointerInside = false;
      state.hovered = null;
    }
  });
  canvas.addEventListener('pointerenter', () => {
    state.pointerInside = true;
  });

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    state.targetDistance = clamp(state.targetDistance + e.deltaY * 0.45, 280, 800);
  }, { passive: false });

  canvas.addEventListener('keydown', e => {
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', 'Escape', '+', '=', '-', '_'];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'ArrowLeft') state.yaw -= 0.12;
    else if (e.key === 'ArrowRight') state.yaw += 0.12;
    else if (e.key === 'ArrowUp') state.pitch = clamp(state.pitch - 0.07, 0.14, 1.32);
    else if (e.key === 'ArrowDown') state.pitch = clamp(state.pitch + 0.07, 0.14, 1.32);
    else if (e.key === '+' || e.key === '=') state.targetDistance = clamp(state.targetDistance - 40, 280, 800);
    else if (e.key === '-' || e.key === '_') state.targetDistance = clamp(state.targetDistance + 40, 280, 800);
    else if (e.key === 'Escape') { state.selected = null; updateInfo(); }
    else if (e.key === 'Enter') {
      const releases = state.items.filter(item => item.kind === 'release');
      if (!releases.length) return;
      const index = releases.indexOf(state.selected);
      state.selected = releases[(index + 1) % releases.length];
      updateInfo();
    }
  });

  infoEl.addEventListener('click', e => {
    if (!e.target.closest('[data-radar-clear]')) return;
    state.selected = null;
    updateInfo();
  });

  window.addEventListener('radar:select', e => {
    const item = findItemByData(e.detail);
    if (item) {
      state.selected = item;
      state.velYaw = 0;
      state.velPitch = 0;
      updateInfo();
    } else if (!state.loaded) {
      state.pendingSelect = e.detail;
    }
  });

  function frame(timestamp) {
    const dt = Math.min(0.05, state.lastFrame ? (timestamp - state.lastFrame) / 1000 : 0.016);
    state.lastFrame = timestamp;
    state.time += dt;
    drawFrame(dt);
    window.requestAnimationFrame(frame);
  }

  async function loadRadarData() {
    let games = [];
    let library = [];
    try {
      const [gamesRes, libraryRes] = await Promise.all([
        fetch('/api/games'),
        fetch('/api/library'),
      ]);
      if (gamesRes.ok) games = await gamesRes.json();
      if (libraryRes.ok) library = await libraryRes.json();
    } catch (err) {
      console.error('Radar data load failed:', err);
    }

    state.items = buildItems(Array.isArray(games) ? games : [], Array.isArray(library) ? library : []);
    state.loaded = true;

    if (state.pendingSelect) {
      const item = findItemByData(state.pendingSelect);
      state.pendingSelect = null;
      if (item) {
        state.selected = item;
        updateInfo();
      }
    }
  }

  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => resize());
    observer.observe(shell);
  } else {
    window.addEventListener('resize', resize);
  }

  resize();
  updateInfo();
  loadRadarData();
  updateInfo();
  window.requestAnimationFrame(frame);
})();
