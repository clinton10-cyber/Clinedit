/* Clinedit effects, transitions, colour filters and in/out animations. All drawn with the 2D canvas so they work on any phone. */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const lerp = (a, b, p) => a + (b - a) * p;
  const ease = p => p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------------- colour filters (CSS filter strings) ---------------- */
  const FILTERS = [
    ['none', 'None', ''], ['vivid', 'Vivid', 'saturate(1.5) contrast(1.1)'], ['warm', 'Warm', 'sepia(0.25) saturate(1.3) brightness(1.04)'],
    ['cool', 'Cool', 'hue-rotate(185deg) saturate(0.9) brightness(1.05) sepia(0.1)'], ['fade', 'Fade', 'contrast(0.85) brightness(1.1) saturate(0.8)'],
    ['noir', 'Noir', 'grayscale(1) contrast(1.35) brightness(0.95)'], ['bw', 'Black and white', 'grayscale(1)'], ['sepia', 'Sepia', 'sepia(0.9)'],
    ['retro', 'Retro', 'sepia(0.45) hue-rotate(-12deg) saturate(1.3) contrast(0.95)'], ['cinema', 'Cinema', 'contrast(1.2) saturate(0.85) brightness(0.95) sepia(0.12)'],
    ['sunset', 'Sunset', 'sepia(0.3) saturate(1.7) hue-rotate(-18deg)'], ['mint', 'Mint', 'hue-rotate(60deg) saturate(1.1) brightness(1.05)'],
    ['pop', 'Pop', 'saturate(2) contrast(1.15)'], ['matte', 'Matte', 'contrast(0.88) brightness(1.06) saturate(0.85)'],
    ['cyber', 'Cyber', 'hue-rotate(180deg) saturate(1.7) contrast(1.2)'], ['golden', 'Golden hour', 'sepia(0.4) saturate(1.4) brightness(1.06)'],
    ['frost', 'Frost', 'hue-rotate(190deg) saturate(0.7) brightness(1.12)'], ['dim', 'Dim', 'brightness(0.7) contrast(1.1)'],
    ['bright', 'Bright', 'brightness(1.25) contrast(0.95)'], ['drama', 'Drama', 'contrast(1.4) saturate(1.1) brightness(0.9)'],
    ['invert', 'Negative', 'invert(1)'], ['rose', 'Rose', 'hue-rotate(-40deg) saturate(1.3) brightness(1.05)']
  ].map(a => ({ id: a[0], name: a[1], css: a[2] }));

  /* adj: {b,c,s,bl,h,sep} -> CSS filter string. Defaults mean "no change". */
  function filterCss(adj, filterId) {
    const f = FILTERS.find(x => x.id === filterId), parts = [];
    if (f && f.css) parts.push(f.css);
    adj = adj || {};
    if (adj.b != null && adj.b !== 1) parts.push('brightness(' + adj.b + ')');
    if (adj.c != null && adj.c !== 1) parts.push('contrast(' + adj.c + ')');
    if (adj.s != null && adj.s !== 1) parts.push('saturate(' + adj.s + ')');
    if (adj.h) parts.push('hue-rotate(' + adj.h + 'deg)');
    return parts.join(' ');
  }

  /* ---------------- effects ---------------- */
  const EFFECTS = [];
  const addE = (id, name, group, fn, def) => EFFECTS.push({ id, name, group, fn, def: def == null ? 0.5 : def });
  const plain = g => g.ctx.drawImage(g.src, 0, 0);
  const keepAlpha = g => { const c = g.ctx; c.globalCompositeOperation = 'destination-in'; c.drawImage(g.src, 0, 0); c.globalCompositeOperation = 'source-over'; };
  let NOISE = null;
  const noise = () => {
    if (!NOISE) {
      NOISE = mk(256, 256); const c = NOISE.getContext('2d'), id = c.createImageData(256, 256);
      for (let i = 0; i < id.data.length; i += 4) { const v = Math.random() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
      c.putImageData(id, 0, 0);
    }
    return NOISE;
  };
  const frameSeed = (g, rate) => Math.floor(g.t * (rate || 12));

  addE('blur', 'Blur', 'Basic', g => { g.ctx.filter = 'blur(' + (g.a * 24 * g.s).toFixed(1) + 'px)'; plain(g); g.ctx.filter = 'none'; });
  addE('glow', 'Glow', 'Basic', g => {
    const c = g.ctx; plain(g); const T = g.tmp(), tc = T.getContext('2d');
    tc.filter = 'blur(' + (10 * g.s).toFixed(1) + 'px) brightness(1.4)'; tc.drawImage(g.src, 0, 0); tc.filter = 'none';
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = g.a; c.drawImage(T, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; g.free(T);
  });
  addE('vignette', 'Vignette', 'Basic', g => {
    const c = g.ctx; plain(g); const r = Math.hypot(g.w, g.h) / 2, gr = c.createRadialGradient(g.w / 2, g.h / 2, r * 0.35, g.w / 2, g.h / 2, r);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,' + (g.a * 0.95).toFixed(2) + ')'); c.fillStyle = gr; c.fillRect(0, 0, g.w, g.h); keepAlpha(g);
  });
  addE('grain', 'Film grain', 'Basic', g => {
    const c = g.ctx; plain(g); const ox = Math.random() * 256 | 0, oy = Math.random() * 256 | 0;
    c.save(); c.translate(-ox, -oy); c.fillStyle = c.createPattern(noise(), 'repeat'); c.globalCompositeOperation = 'overlay'; c.globalAlpha = g.a * 0.8;
    c.fillRect(0, 0, g.w + 256, g.h + 256); c.restore(); keepAlpha(g);
  });
  addE('letterbox', 'Cinema bars', 'Basic', g => { const c = g.ctx; plain(g); const b = g.a * 0.18 * g.h; c.fillStyle = '#000'; c.fillRect(0, 0, g.w, b); c.fillRect(0, g.h - b, g.w, b); }, 0.6);
  addE('sharpglow', 'Dream', 'Basic', g => {
    const c = g.ctx; c.filter = 'brightness(' + (1 + g.a * 0.15) + ') saturate(' + (1 + g.a * 0.3) + ')'; plain(g); c.filter = 'none';
    const T = g.tmp(), tc = T.getContext('2d'); tc.filter = 'blur(' + (14 * g.s).toFixed(1) + 'px)'; tc.drawImage(g.src, 0, 0); tc.filter = 'none';
    c.globalAlpha = g.a * 0.55; c.drawImage(T, 0, 0); c.globalAlpha = 1; g.free(T);
  });
  addE('ink', 'Ink', 'Basic', g => { g.ctx.filter = 'grayscale(1) contrast(' + (1.5 + g.a * 2) + ') brightness(1.1)'; plain(g); g.ctx.filter = 'none'; });
  addE('duotone', 'Duotone', 'Basic', g => {
    const c = g.ctx; c.filter = 'grayscale(1) contrast(1.1)'; plain(g); c.filter = 'none';
    const gr = c.createLinearGradient(0, 0, g.w, g.h); gr.addColorStop(0, '#ff2d95'); gr.addColorStop(1, '#2b6cff');
    c.globalCompositeOperation = 'color'; c.globalAlpha = 0.4 + g.a * 0.6; c.fillStyle = gr; c.fillRect(0, 0, g.w, g.h); c.globalAlpha = 1; keepAlpha(g);
  });
  addE('hue', 'Color cycle', 'Basic', g => { g.ctx.filter = 'hue-rotate(' + ((g.t * 90 * (0.4 + g.a)) % 360).toFixed(0) + 'deg) saturate(1.3)'; plain(g); g.ctx.filter = 'none'; });
  addE('tiltshift', 'Tilt shift', 'Basic', g => {
    const c = g.ctx; c.filter = 'blur(' + (g.a * 14 * g.s).toFixed(1) + 'px)'; plain(g); c.filter = 'none';
    const T = g.tmp(), tc = T.getContext('2d'); tc.drawImage(g.src, 0, 0); tc.globalCompositeOperation = 'destination-in';
    const gr = tc.createLinearGradient(0, 0, 0, g.h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.35, 'rgba(0,0,0,1)'); gr.addColorStop(0.65, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    tc.fillStyle = gr; tc.fillRect(0, 0, g.w, g.h); c.drawImage(T, 0, 0); g.free(T);
  });

  addE('rgb', 'RGB split', 'Glitch', g => {
    const c = g.ctx, T = g.tmp(), tc = T.getContext('2d'), d = g.a * 18 * g.s;
    c.fillStyle = '#000'; c.fillRect(0, 0, g.w, g.h); c.globalCompositeOperation = 'lighter';
    [['#f00', -d, 0], ['#0f0', 0, 0], ['#00f', d, 0]].forEach(p => {
      tc.globalCompositeOperation = 'source-over'; tc.clearRect(0, 0, g.w, g.h); tc.drawImage(g.src, p[1], p[2]);
      tc.globalCompositeOperation = 'multiply'; tc.fillStyle = p[0]; tc.fillRect(0, 0, g.w, g.h); c.drawImage(T, 0, 0);
    });
    c.globalCompositeOperation = 'source-over'; keepAlpha(g); g.free(T);
  });
  addE('glitch', 'Glitch', 'Glitch', g => {
    const c = g.ctx, k = frameSeed(g, 10); plain(g);
    const n = 3 + Math.floor(g.a * 10);
    for (let i = 0; i < n; i++) {
      const sy = hash(k * 31 + i) * g.h, sh = (0.01 + hash(k * 17 + i * 3 + 1) * 0.08) * g.h, dx = (hash(k * 7 + i * 5 + 2) - 0.5) * g.a * 0.3 * g.w;
      c.drawImage(g.src, 0, sy, g.w, sh, dx, sy, g.w, sh);
    }
    c.globalCompositeOperation = 'screen'; c.globalAlpha = 0.3 * g.a;
    for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#0ff' : '#f0f'; c.fillRect(0, hash(k + i * 9) * g.h, g.w, (2 + hash(k * 3 + i) * 6) * g.s); }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  });
  addE('vhs', 'VHS', 'Glitch', g => {
    const c = g.ctx, step = Math.max(3, Math.round(5 * g.s)), k = frameSeed(g, 15);
    c.filter = 'saturate(0.8) contrast(1.1)';
    for (let y = 0; y < g.h; y += step) {
      let off = Math.sin(y * 0.04 + g.t * 6) * g.a * 5 * g.s;
      if (hash(k * 13 + Math.floor(y / (g.h / 18))) > 0.96) off += g.a * 40 * g.s;
      c.drawImage(g.src, 0, y, g.w, step, off, y, g.w, step);
    }
    c.filter = 'none'; c.fillStyle = 'rgba(0,0,0,' + (0.12 * g.a + 0.04) + ')';
    for (let y = 0; y < g.h; y += 3 * Math.max(1, g.s * 1.5)) c.fillRect(0, y, g.w, Math.max(1, g.s));
    const by = ((g.t * 0.35) % 1.2 - 0.1) * g.h; c.fillStyle = 'rgba(255,255,255,' + (0.08 * g.a) + ')'; c.fillRect(0, by, g.w, 14 * g.s);
  });
  addE('shake', 'Shake', 'Motion', g => {
    const c = g.ctx, k = frameSeed(g, 24), m = g.a * 22 * g.s;
    c.save(); c.translate(g.w / 2 + (hash(k) - 0.5) * m, g.h / 2 + (hash(k + 99) - 0.5) * m); c.rotate((hash(k + 7) - 0.5) * g.a * 0.05); c.scale(1.08, 1.08); c.drawImage(g.src, -g.w / 2, -g.h / 2); c.restore();
  });
  addE('pulse', 'Beat zoom', 'Motion', g => {
    const c = g.ctx, z = 1 + g.a * 0.14 * Math.pow(Math.abs(Math.sin(g.t * Math.PI * 2)), 3);
    c.save(); c.translate(g.w / 2, g.h / 2); c.scale(z, z); c.drawImage(g.src, -g.w / 2, -g.h / 2); c.restore();
  });
  addE('spin', 'Sway', 'Motion', g => {
    const c = g.ctx; c.save(); c.translate(g.w / 2, g.h / 2); c.rotate(Math.sin(g.t * 2) * g.a * 0.12); c.scale(1.25, 1.25); c.drawImage(g.src, -g.w / 2, -g.h / 2); c.restore();
  });
  addE('wave', 'Wave', 'Motion', g => {
    const c = g.ctx, step = Math.max(2, Math.round(4 * g.s));
    for (let y = 0; y < g.h; y += step) c.drawImage(g.src, 0, y, g.w, step, Math.sin(y * 0.02 / Math.max(g.s, 0.3) + g.t * 4) * g.a * 30 * g.s, y, g.w, step);
  });
  addE('bulge', 'Bulge', 'Motion', g => {
    const c = g.ctx, step = Math.max(2, Math.round(4 * g.s));
    for (let y = 0; y < g.h; y += step) {
      const dy = (y + step / 2 - g.h / 2) / (g.h / 2), sx = 1 + g.a * 0.4 * (1 - dy * dy), ww = g.w * sx;
      c.drawImage(g.src, 0, y, g.w, step, g.w / 2 - ww / 2, y, ww, step);
    }
  });
  addE('flicker', 'Flicker', 'Motion', g => { g.ctx.filter = 'brightness(' + (1 - g.a * 0.5 * hash(frameSeed(g, 18))).toFixed(2) + ')'; plain(g); g.ctx.filter = 'none'; });
  addE('strobe', 'Strobe', 'Motion', g => { const on = Math.floor(g.t * 8) % 2; g.ctx.filter = on ? 'invert(' + g.a + ')' : 'none'; plain(g); g.ctx.filter = 'none'; });
  addE('flash', 'Flash', 'Motion', g => {
    const c = g.ctx; plain(g); const k = Math.pow(Math.max(0, Math.sin(g.t * Math.PI * 1.5)), 8);
    c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,255,255,' + (g.a * k).toFixed(2) + ')'; c.fillRect(0, 0, g.w, g.h); c.globalCompositeOperation = 'source-over'; keepAlpha(g);
  });

  addE('pixel', 'Pixelate', 'Shape', g => {
    const c = g.ctx, sz = Math.max(2, Math.round((4 + g.a * 44) * g.s)), T = g.tmp(), tc = T.getContext('2d');
    const sw = Math.max(1, Math.ceil(g.w / sz)), sh = Math.max(1, Math.ceil(g.h / sz));
    tc.drawImage(g.src, 0, 0, sw, sh); c.imageSmoothingEnabled = false; c.drawImage(T, 0, 0, sw, sh, 0, 0, sw * sz, sh * sz); c.imageSmoothingEnabled = true; g.free(T);
  });
  addE('mirror', 'Mirror', 'Shape', g => {
    const c = g.ctx; plain(g); c.save(); c.translate(g.w, 0); c.scale(-1, 1); c.drawImage(g.src, 0, 0, g.w / 2, g.h, 0, 0, g.w / 2, g.h); c.restore();
  }, 1);
  addE('kaleido', 'Kaleidoscope', 'Shape', g => {
    const c = g.ctx, hw = g.w / 2, hh = g.h / 2;
    [[0, 0, 1, 1], [g.w, 0, -1, 1], [0, g.h, 1, -1], [g.w, g.h, -1, -1]].forEach(q => { c.save(); c.translate(q[0], q[1]); c.scale(q[2], q[3]); c.drawImage(g.src, 0, 0, g.w, g.h, 0, 0, hw, hh); c.restore(); });
  }, 1);
  addE('grid', 'Grid 2x2', 'Shape', g => {
    const c = g.ctx, hw = g.w / 2, hh = g.h / 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) c.drawImage(g.src, 0, 0, g.w, g.h, i * hw, j * hh, hw, hh);
  }, 1);
  addE('split3', 'Triple', 'Shape', g => {
    const c = g.ctx, tw = g.w / 3;
    for (let i = 0; i < 3; i++) c.drawImage(g.src, g.w / 2 - tw / 2, 0, tw, g.h, i * tw, 0, tw, g.h);
  }, 1);

  addE('scan', 'Scanlines', 'Retro', g => {
    const c = g.ctx; plain(g); c.fillStyle = 'rgba(0,0,0,' + (0.1 + g.a * 0.35).toFixed(2) + ')'; const st = Math.max(2, Math.round(4 * g.s));
    for (let y = 0; y < g.h; y += st * 2) c.fillRect(0, y, g.w, st);
  });
  addE('oldfilm', 'Old film', 'Retro', g => {
    const c = g.ctx, k = frameSeed(g, 14); c.filter = 'sepia(0.8) contrast(1.1) brightness(0.95)'; plain(g); c.filter = 'none';
    c.save(); const ox = Math.random() * 256 | 0, oy = Math.random() * 256 | 0; c.translate(-ox, -oy); c.fillStyle = c.createPattern(noise(), 'repeat'); c.globalCompositeOperation = 'overlay'; c.globalAlpha = 0.6; c.fillRect(0, 0, g.w + 256, g.h + 256); c.restore();
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 3; i++) if (hash(k + i * 5) > 0.5) { c.fillStyle = 'rgba(255,255,240,' + (0.25 + 0.3 * hash(k * 3 + i)) + ')'; c.fillRect(hash(k * 11 + i) * g.w, 0, Math.max(1, g.s * 1.5), g.h); }
    const r = Math.hypot(g.w, g.h) / 2, gr = c.createRadialGradient(g.w / 2, g.h / 2, r * 0.4, g.w / 2, g.h / 2, r); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(20,10,0,0.6)'); c.fillStyle = gr; c.fillRect(0, 0, g.w, g.h);
  });
  addE('snow', 'Snow', 'Overlay', g => {
    const c = g.ctx; plain(g); c.fillStyle = 'rgba(255,255,255,0.85)';
    const n = Math.floor(30 + g.a * 140);
    for (let i = 0; i < n; i++) {
      const x = (hash(i * 3.1) * g.w + Math.sin(g.t * 1.3 + i) * 20 * g.s) % g.w, y = ((hash(i * 7.7) * g.h + g.t * (60 + hash(i) * 90) * g.s) % g.h), r = (1 + hash(i * 5.3) * 3) * g.s;
      c.beginPath(); c.arc((x + g.w) % g.w, y, r, 0, TAU); c.fill();
    }
  });
  addE('lightleak', 'Light leak', 'Overlay', g => {
    const c = g.ctx; plain(g); const x = (0.5 + 0.5 * Math.sin(g.t * 0.8)) * g.w;
    const gr = c.createRadialGradient(x, g.h * 0.2, 0, x, g.h * 0.2, g.w * 0.9); gr.addColorStop(0, 'rgba(255,150,60,0.9)'); gr.addColorStop(0.5, 'rgba(255,60,120,0.35)'); gr.addColorStop(1, 'rgba(255,60,120,0)');
    c.globalCompositeOperation = 'screen'; c.globalAlpha = g.a; c.fillStyle = gr; c.fillRect(0, 0, g.w, g.h); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; keepAlpha(g);
  });
  addE('sparkle', 'Sparkle', 'Overlay', g => {
    const c = g.ctx; plain(g); c.globalCompositeOperation = 'lighter';
    const n = Math.floor(10 + g.a * 30);
    for (let i = 0; i < n; i++) {
      const life = (g.t * 0.8 + hash(i * 2.3)) % 1, x = hash(i * 9.1) * g.w, y = hash(i * 4.7) * g.h, r = Math.sin(life * Math.PI) * (6 + hash(i) * 10) * g.s;
      c.strokeStyle = 'rgba(255,255,255,' + Math.sin(life * Math.PI).toFixed(2) + ')'; c.lineWidth = Math.max(1, g.s * 1.5);
      c.beginPath(); c.moveTo(x - r, y); c.lineTo(x + r, y); c.moveTo(x, y - r); c.lineTo(x, y + r); c.stroke();
    }
    c.globalCompositeOperation = 'source-over';
  });

  /* ---------------- transitions: fn(ctx, A, B, p, w, h, seed) with p already eased ---------------- */
  const TRANS = [];
  const addT = (id, name, group, fn) => TRANS.push({ id, name, group, fn });
  const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  addT('fade', 'Dissolve', 'Basic', (c, A, B, p, w, h) => { c.drawImage(A, 0, 0); c.globalAlpha = p; c.drawImage(B, 0, 0); c.globalAlpha = 1; });
  addT('fadeblack', 'Fade through black', 'Basic', (c, A, B, p, w, h) => { c.drawImage(p < 0.5 ? A : B, 0, 0); c.fillStyle = 'rgba(0,0,0,' + (p < 0.5 ? p * 2 : 2 - p * 2) + ')'; c.fillRect(0, 0, w, h); });
  addT('fadewhite', 'Fade through white', 'Basic', (c, A, B, p, w, h) => { c.drawImage(p < 0.5 ? A : B, 0, 0); c.fillStyle = 'rgba(255,255,255,' + (p < 0.5 ? p * 2 : 2 - p * 2) + ')'; c.fillRect(0, 0, w, h); });
  addT('flash', 'Flash', 'Basic', (c, A, B, p, w, h) => { c.drawImage(p < 0.5 ? A : B, 0, 0); const k = Math.pow(1 - Math.abs(p - 0.5) * 2, 2); c.fillStyle = 'rgba(255,255,255,' + k + ')'; c.fillRect(0, 0, w, h); });
  addT('burn', 'Burn', 'Basic', (c, A, B, p, w, h) => { const b = Math.sin(p * Math.PI); c.filter = 'brightness(' + (1 + b * 2) + ') saturate(' + (1 + b) + ')'; c.drawImage(A, 0, 0); c.globalAlpha = p; c.drawImage(B, 0, 0); c.globalAlpha = 1; c.filter = 'none'; });

  Object.keys(DIRS).forEach(d => {
    const v = DIRS[d];
    addT('push' + d, 'Push ' + d, 'Slide', (c, A, B, p, w, h) => { c.drawImage(A, v[0] * w * p, v[1] * h * p); c.drawImage(B, -v[0] * w * (1 - p), -v[1] * h * (1 - p)); });
    addT('cover' + d, 'Cover ' + d, 'Slide', (c, A, B, p, w, h) => { c.drawImage(A, 0, 0); c.drawImage(B, -v[0] * w * (1 - p), -v[1] * h * (1 - p)); });
    addT('reveal' + d, 'Reveal ' + d, 'Slide', (c, A, B, p, w, h) => { c.drawImage(B, 0, 0); c.drawImage(A, v[0] * w * p, v[1] * h * p); });
    addT('wipe' + d, 'Wipe ' + d, 'Wipe', (c, A, B, p, w, h) => {
      c.drawImage(A, 0, 0); c.save(); c.beginPath();
      if (v[0]) c.rect(v[0] < 0 ? w * (1 - p) : 0, 0, w * p, h); else c.rect(0, v[1] < 0 ? h * (1 - p) : 0, w, h * p);
      c.clip(); c.drawImage(B, 0, 0); c.restore();
    });
  });
  ['left', 'right'].forEach(d => addT('whip' + d, 'Whip pan ' + d, 'Slide', (c, A, B, p, w, h) => {
    const s = DIRS[d][0], b = Math.sin(p * Math.PI); c.filter = 'blur(' + (b * 34 * (w / 720)).toFixed(1) + 'px)'; c.drawImage(A, s * w * p * 1.2, 0); c.drawImage(B, -s * w * (1 - p) * 1.2, 0); c.filter = 'none';
  }));

  const clipDraw = (c, A, B, p, w, h, path) => { c.drawImage(A, 0, 0); c.save(); c.beginPath(); path(c); c.clip(); c.drawImage(B, 0, 0); c.restore(); };
  addT('circleopen', 'Circle open', 'Wipe', (c, A, B, p, w, h) => clipDraw(c, A, B, p, w, h, k => k.arc(w / 2, h / 2, Math.hypot(w, h) / 2 * p, 0, TAU)));
  addT('circleclose', 'Circle close', 'Wipe', (c, A, B, p, w, h) => { c.drawImage(B, 0, 0); c.save(); c.beginPath(); c.arc(w / 2, h / 2, Math.hypot(w, h) / 2 * (1 - p), 0, TAU); c.clip(); c.drawImage(A, 0, 0); c.restore(); });
  addT('diamond', 'Diamond', 'Wipe', (c, A, B, p, w, h) => clipDraw(c, A, B, p, w, h, k => { const rx = w * p * 1.1, ry = h * p * 1.1; k.moveTo(w / 2, h / 2 - ry); k.lineTo(w / 2 + rx, h / 2); k.lineTo(w / 2, h / 2 + ry); k.lineTo(w / 2 - rx, h / 2); k.closePath(); }));
  addT('clock', 'Clock wipe', 'Wipe', (c, A, B, p, w, h) => clipDraw(c, A, B, p, w, h, k => { k.moveTo(w / 2, h / 2); k.arc(w / 2, h / 2, Math.hypot(w, h), -Math.PI / 2, -Math.PI / 2 + p * TAU); k.closePath(); }));
  addT('diagonal', 'Diagonal wipe', 'Wipe', (c, A, B, p, w, h) => clipDraw(c, A, B, p, w, h, k => {
    if (p <= 0.5) { k.moveTo(0, 0); k.lineTo(2 * p * w, 0); k.lineTo(0, 2 * p * h); } else { const q = 2 * p - 1; k.moveTo(0, 0); k.lineTo(w, 0); k.lineTo(w, q * h); k.lineTo(q * w, h); k.lineTo(0, h); }
    k.closePath();
  }));
  addT('barnh', 'Barn doors open', 'Wipe', (c, A, B, p, w, h) => clipDraw(c, A, B, p, w, h, k => k.rect(w / 2 - w * p / 2, 0, w * p, h)));
  addT('barnv', 'Barn doors vertical', 'Wipe', (c, A, B, p, w, h) => clipDraw(c, A, B, p, w, h, k => k.rect(0, h / 2 - h * p / 2, w, h * p)));
  addT('doors', 'Split doors', 'Wipe', (c, A, B, p, w, h) => {
    c.drawImage(B, 0, 0); c.drawImage(A, 0, 0, w / 2, h, -w / 2 * p, 0, w / 2, h); c.drawImage(A, w / 2, 0, w / 2, h, w / 2 + w / 2 * p, 0, w / 2, h);
  });
  addT('blinds', 'Blinds', 'Wipe', (c, A, B, p, w, h) => {
    c.drawImage(A, 0, 0); const n = 8, ch = h / n;
    for (let i = 0; i < n; i++) c.drawImage(B, 0, i * ch, w, ch * p, 0, i * ch, w, ch * p);
  });
  addT('mosaic', 'Mosaic', 'Wipe', (c, A, B, p, w, h, seed) => {
    c.drawImage(A, 0, 0); const cols = 10, cw = w / cols, rows = Math.ceil(h / cw), ch = h / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if (hash(i * 13 + j * 7 + (seed || 0)) < p) c.drawImage(B, i * cw, j * ch, cw + 1, ch + 1, i * cw, j * ch, cw + 1, ch + 1);
  });

  addT('zoomin', 'Zoom in', 'Zoom', (c, A, B, p, w, h) => {
    c.drawImage(B, 0, 0); const s = 1 + p * 0.8; c.save(); c.globalAlpha = 1 - p; c.translate(w / 2, h / 2); c.scale(s, s); c.drawImage(A, -w / 2, -h / 2); c.restore();
  });
  addT('zoomout', 'Zoom out', 'Zoom', (c, A, B, p, w, h) => {
    c.drawImage(A, 0, 0); const s = 1.6 - p * 0.6; c.save(); c.globalAlpha = p; c.translate(w / 2, h / 2); c.scale(s, s); c.drawImage(B, -w / 2, -h / 2); c.restore();
  });
  addT('crosszoom', 'Cross zoom', 'Zoom', (c, A, B, p, w, h) => {
    const b = Math.sin(p * Math.PI); c.filter = 'blur(' + (b * 14 * (w / 720)).toFixed(1) + 'px)';
    c.save(); c.translate(w / 2, h / 2); c.scale(1 + p * 1.2, 1 + p * 1.2); c.globalAlpha = 1 - p; c.drawImage(A, -w / 2, -h / 2); c.restore();
    c.save(); c.translate(w / 2, h / 2); c.scale(2.2 - p * 1.2, 2.2 - p * 1.2); c.globalAlpha = p; c.drawImage(B, -w / 2, -h / 2); c.restore(); c.globalAlpha = 1; c.filter = 'none';
  });
  addT('spin', 'Spin', 'Zoom', (c, A, B, p, w, h) => {
    c.save(); c.translate(w / 2, h / 2); c.rotate(p * Math.PI * 0.6); const s = 1 - p * 0.5; c.scale(s, s); c.globalAlpha = 1 - p; c.drawImage(A, -w / 2, -h / 2); c.restore();
    c.save(); c.translate(w / 2, h / 2); c.rotate(-(1 - p) * Math.PI * 0.6); const s2 = 0.5 + p * 0.5; c.scale(s2, s2); c.globalAlpha = p; c.drawImage(B, -w / 2, -h / 2); c.restore(); c.globalAlpha = 1;
  });
  addT('flip', 'Flip', 'Zoom', (c, A, B, p, w, h) => {
    const k = p < 0.5 ? 1 - p * 2 : p * 2 - 1; c.save(); c.translate(w / 2, 0); c.scale(Math.max(0.001, k), 1); c.drawImage(p < 0.5 ? A : B, -w / 2, 0); c.restore();
  });
  addT('shakezoom', 'Shake zoom', 'Zoom', (c, A, B, p, w, h, seed) => {
    const b = Math.sin(p * Math.PI), m = b * 24 * (w / 720), s = 1 + b * 0.25;
    c.save(); c.translate(w / 2 + (hash(seed + 1) - 0.5) * m, h / 2 + (hash(seed + 2) - 0.5) * m); c.scale(s, s); c.drawImage(A, -w / 2, -h / 2); c.globalAlpha = p; c.drawImage(B, -w / 2, -h / 2); c.restore(); c.globalAlpha = 1;
  });

  addT('blur', 'Blur dissolve', 'Effect', (c, A, B, p, w, h) => {
    const k = (w / 720) * 30; c.filter = 'blur(' + (p * k).toFixed(1) + 'px)'; c.drawImage(A, 0, 0); c.filter = 'blur(' + ((1 - p) * k).toFixed(1) + 'px)'; c.globalAlpha = p; c.drawImage(B, 0, 0); c.globalAlpha = 1; c.filter = 'none';
  });
  addT('glitch', 'Glitch', 'Effect', (c, A, B, p, w, h, seed) => {
    const b = Math.sin(p * Math.PI), src = p < 0.5 ? A : B; c.drawImage(src, 0, 0);
    const n = Math.floor(4 + b * 14);
    for (let i = 0; i < n; i++) {
      const sy = hash(seed * 7 + i) * h, sh = (0.01 + hash(seed * 3 + i * 2) * 0.1) * h, dx = (hash(seed * 5 + i * 3) - 0.5) * b * 0.5 * w, s2 = hash(seed + i * 9) > 0.5 ? A : B;
      c.drawImage(s2, 0, sy, w, sh, dx, sy, w, sh);
    }
    c.globalCompositeOperation = 'screen'; c.globalAlpha = 0.3 * b; c.fillStyle = '#f0f'; c.fillRect(hash(seed) * w * 0.2, 0, w, 3); c.fillStyle = '#0ff'; c.fillRect(0, hash(seed + 5) * h, w, 3 + hash(seed + 6) * 8); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  });
  addT('pixelate', 'Pixelate', 'Effect', (c, A, B, p, w, h) => {
    const b = Math.sin(p * Math.PI), sz = Math.max(1, Math.round((2 + b * 60) * (w / 720))), src = p < 0.5 ? A : B;
    const T = document.createElement('canvas'); const sw = Math.max(1, Math.ceil(w / sz)), sh = Math.max(1, Math.ceil(h / sz)); T.width = sw; T.height = sh;
    T.getContext('2d').drawImage(src, 0, 0, sw, sh); c.imageSmoothingEnabled = false; c.drawImage(T, 0, 0, sw, sh, 0, 0, sw * sz, sh * sz); c.imageSmoothingEnabled = true;
  });
  addT('ripple', 'Ripple', 'Effect', (c, A, B, p, w, h) => {
    const b = Math.sin(p * Math.PI), step = Math.max(2, Math.round(4 * (w / 720)));
    for (let y = 0; y < h; y += step) {
      const off = Math.sin(y * 0.03 + p * 12) * b * 40 * (w / 720); c.globalAlpha = 1; c.drawImage(A, 0, y, w, step, off, y, w, step);
      c.globalAlpha = p; c.drawImage(B, 0, y, w, step, off, y, w, step);
    }
    c.globalAlpha = 1;
  });
  addT('stretch', 'Stretch', 'Effect', (c, A, B, p, w, h) => {
    c.drawImage(B, 0, 0); const k = Math.max(0.001, 1 - p); c.save(); c.globalAlpha = 1 - p * p; c.translate(0, h / 2); c.scale(1 + p * 0.5, k); c.drawImage(A, 0, -h / 2); c.restore(); c.globalAlpha = 1;
  });

  /* ---------------- in / out animations: return transform changes for progress p (0 start, 1 settled) ---------------- */
  const ANIMS = [
    ['fade', 'Fade', p => ({ op: p })], ['zoomin', 'Zoom in', p => ({ s: 0.6 + 0.4 * p, op: p })], ['zoomout', 'Zoom out', p => ({ s: 1.5 - 0.5 * p, op: p })],
    ['slideleft', 'Slide from right', p => ({ x: (1 - p) * 0.6, op: p })], ['slideright', 'Slide from left', p => ({ x: -(1 - p) * 0.6, op: p })],
    ['slideup', 'Slide from bottom', p => ({ y: (1 - p) * 0.6, op: p })], ['slidedown', 'Slide from top', p => ({ y: -(1 - p) * 0.6, op: p })],
    ['spin', 'Spin', p => ({ r: (1 - p) * -180, s: 0.4 + 0.6 * p, op: p })],
    ['pop', 'Pop', p => ({ s: p < 0.7 ? (p / 0.7) * 1.15 : 1.15 - 0.15 * ((p - 0.7) / 0.3), op: Math.min(1, p * 3) })],
    ['bounce', 'Bounce', p => ({ y: -Math.abs(Math.sin(p * Math.PI * 2.5)) * (1 - p) * 0.25, op: Math.min(1, p * 4) })]
  ].map(a => ({ id: a[0], name: a[1], fn: a[2] }));

  window.Fx = { effects: EFFECTS, transitions: TRANS, filters: FILTERS, anims: ANIMS, filterCss, ease, hash, lerp, clamp, mk };
})();
