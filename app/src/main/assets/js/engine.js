/* Clinedit engine: project model, frame renderer, player (video + audio) and exporter. */
(function () {
  'use strict';
  const { clamp, ease, hash, mk } = Fx;
  const uid = () => Store.uid();

  /* ================= model ================= */
  const RATIOS = { '9:16': [9, 16], '16:9': [16, 9], '1:1': [1, 1], '4:5': [4, 5], '3:4': [3, 4] };
  const dims = (ratio, longEdge) => { const r = RATIOS[ratio] || RATIOS['9:16'], k = longEdge / Math.max(r[0], r[1]); return [Math.round(r[0] * k / 2) * 2, Math.round(r[1] * k / 2) * 2]; };
  const TRACKS = [['V1', 'v', 'Main'], ['V2', 'v', 'Overlay'], ['V3', 'v', 'Overlay 2'], ['T1', 't', 'Text'], ['T2', 't', 'Text 2'], ['A1', 'a', 'Audio'], ['A2', 'a', 'Audio 2']];

  function newProject(ratio, name) {
    return { id: uid(), name: name || 'Untitled', ratio: ratio || '9:16', fps: 30, tracks: TRACKS.map(t => ({ id: t[0], type: t[1], name: t[2], clips: [] })), markers: [], created: Date.now(), updated: Date.now() };
  }
  function newClip(kind, o) {
    return Object.assign({
      id: uid(), kind, media: null, start: 0, dur: 3, in: 0, speed: 1, vol: 1, muted: false, s: 1, x: 0, y: 0, r: 0, op: 1, flipX: false, flipY: false,
      fit: 'blur', filter: 'none', adj: { b: 1, c: 1, s: 1, h: 0 }, fx: [], tr: null, ain: null, aout: null, kf: {}, text: null, name: ''
    }, o || {});
  }
  const trackOf = (p, id) => p.tracks.find(t => t.id === id);
  const allClips = p => { const o = []; p.tracks.forEach(t => t.clips.forEach(c => o.push(c))); return o; };
  const findClip = (p, id) => { for (const t of p.tracks) { const c = t.clips.find(x => x.id === id); if (c) return { clip: c, track: t }; } return null; };
  const projectDur = p => allClips(p).reduce((m, c) => Math.max(m, c.start + c.dur), 0);
  const frame = (p, t) => Math.round(t * p.fps) / p.fps;
  const repackMain = p => {
    const t = trackOf(p, 'V1'); t.clips.sort((a, b) => a.start - b.start); let cur = 0;
    t.clips.forEach((c, i) => { c.start = cur; cur += c.dur; if (i === 0) c.tr = null; });
  };
  const mediaLimit = c => { const m = Store.media[c.media]; return m && (c.kind === 'video' || c.kind === 'audio') && m.dur > 0 ? m.dur : Infinity; };
  const maxDur = c => { const lim = mediaLimit(c); return lim === Infinity ? 600 : Math.max(0.1, (lim - c.in) / c.speed); };

  const Ops = {
    addMain(p, m, at) {
      const t = trackOf(p, 'V1'), c = newClip(m.kind === 'image' ? 'image' : 'video', { media: m.id, dur: m.kind === 'image' ? 4 : Math.max(0.2, m.dur), name: m.name });
      t.clips.push(c); if (at != null) c.start = at - 0.001; else c.start = 1e9; repackMain(p); return c;
    },
    addOverlay(p, m, t0, trackId) {
      const c = newClip(m.kind === 'image' ? 'image' : 'video', { media: m.id, start: t0, dur: m.kind === 'image' ? 4 : Math.max(0.2, m.dur), fit: 'fit', s: 0.5, name: m.name });
      trackOf(p, trackId || 'V2').clips.push(c); return c;
    },
    addAudio(p, m, t0) {
      const c = newClip('audio', { media: m.id, start: t0, dur: Math.max(0.2, m.dur), name: m.name });
      trackOf(p, 'A1').clips.push(c); return c;
    },
    addText(p, t0, str, trackId) {
      const c = newClip('text', { start: t0, dur: 3, y: 0.28, name: 'Text', text: { str: str || 'Your text', font: 'sans', size: 0.075, color: '#ffffff', stroke: '#000000', sw: 0.12, bg: '', bold: true, align: 'center', type: false } });
      trackOf(p, trackId || 'T1').clips.push(c); return c;
    },
    split(p, clip, t) {
      const loc = findClip(p, clip.id); if (!loc) return null;
      if (t <= clip.start + 0.05 || t >= clip.start + clip.dur - 0.05) return null;
      const b = JSON.parse(JSON.stringify(clip)); b.id = uid(); const d1 = t - clip.start;
      b.start = t; b.dur = clip.dur - d1; b.tr = null; b.in = clip.in + d1 * clip.speed;
      Object.keys(clip.kf || {}).forEach(k => { b.kf[k] = clip.kf[k].filter(x => x.t >= d1).map(x => ({ t: x.t - d1, v: x.v })); clip.kf[k] = clip.kf[k].filter(x => x.t <= d1); });
      clip.dur = d1; clip.aout = null; b.ain = null;
      loc.track.clips.push(b); if (loc.track.id === 'V1') repackMain(p); return b;
    },
    remove(p, clip) { const loc = findClip(p, clip.id); if (!loc) return; loc.track.clips = loc.track.clips.filter(c => c !== clip); if (loc.track.id === 'V1') repackMain(p); },
    duplicate(p, clip) {
      const loc = findClip(p, clip.id); if (!loc) return null; const b = JSON.parse(JSON.stringify(clip)); b.id = uid(); b.tr = null;
      if (loc.track.id === 'V1') { b.start = clip.start + clip.dur - 0.001; loc.track.clips.push(b); repackMain(p); } else { b.start = clip.start + clip.dur; loc.track.clips.push(b); }
      return b;
    },
    setSpeed(p, clip, sp) {
      sp = clamp(sp, 0.1, 8); const src = clip.dur * clip.speed; clip.speed = sp; clip.dur = Math.max(0.1, Math.min(src / sp, maxDur(clip)));
      if (findClip(p, clip.id).track.id === 'V1') repackMain(p);
    },
    trimRight(p, clip, dur) { clip.dur = clamp(dur, 0.1, clip.kind === 'video' || clip.kind === 'audio' ? maxDur(clip) : 600); if (findClip(p, clip.id).track.id === 'V1') repackMain(p); },
    trimLeft(p, clip, delta) {   /* delta > 0 cuts the start off, delta < 0 gives it back */
      const media = clip.kind === 'video' || clip.kind === 'audio';
      let d = clamp(delta, media ? -clip.in / clip.speed : -clip.start, clip.dur - 0.1);
      if (!media && findClip(p, clip.id).track.id !== 'V1') d = clamp(delta, -clip.start, clip.dur - 0.1);
      clip.dur -= d; if (media) clip.in += d * clip.speed; clip.kf && Object.keys(clip.kf).forEach(k => clip.kf[k].forEach(x => x.t -= d));
      const t = findClip(p, clip.id).track;
      if (t.id === 'V1') repackMain(p); else clip.start += d;
    },
    reorderMain(p, clip, index) {
      const t = trackOf(p, 'V1'); t.clips.sort((a, b) => a.start - b.start); const from = t.clips.indexOf(clip); if (from < 0) return;
      t.clips.splice(from, 1); t.clips.splice(clamp(index, 0, t.clips.length), 0, clip); let cur = 0; t.clips.forEach((c, i) => { c.start = cur; cur += c.dur; if (i === 0) c.tr = null; });
    }
  };

  /* keyframes: clip.kf[prop] = [{t (seconds from clip start), v}] */
  function kv(clip, prop, lt) {
    const k = clip.kf && clip.kf[prop];
    if (!k || !k.length) return clip[prop];
    if (lt <= k[0].t) return k[0].v; if (lt >= k[k.length - 1].t) return k[k.length - 1].v;
    for (let i = 1; i < k.length; i++) if (lt <= k[i].t) { const a = k[i - 1], b = k[i], p = (lt - a.t) / Math.max(1e-6, b.t - a.t); return a.v + (b.v - a.v) * p; }
    return clip[prop];
  }
  const KF_PROPS = ['s', 'x', 'y', 'r', 'op'];
  function setKeyframe(clip, lt) {
    clip.kf = clip.kf || {};
    KF_PROPS.forEach(p => {
      const arr = clip.kf[p] = clip.kf[p] || [], v = kv(clip, p, lt), i = arr.findIndex(k => Math.abs(k.t - lt) < 0.02);
      if (i >= 0) arr[i].v = v; else { arr.push({ t: lt, v }); arr.sort((a, b) => a.t - b.t); }
    });
  }
  const hasKeyframeAt = (clip, lt) => KF_PROPS.some(p => (clip.kf && clip.kf[p] || []).some(k => Math.abs(k.t - lt) < 0.02));
  function removeKeyframe(clip, lt) { KF_PROPS.forEach(p => { if (clip.kf && clip.kf[p]) { clip.kf[p] = clip.kf[p].filter(k => Math.abs(k.t - lt) >= 0.02); if (!clip.kf[p].length) delete clip.kf[p]; } }); }
  const keyframeTimes = clip => { const s = new Set(); KF_PROPS.forEach(p => (clip.kf && clip.kf[p] || []).forEach(k => s.add(Math.round(k.t * 1000) / 1000))); return Array.from(s).sort((a, b) => a - b); };

  function animMod(clip, lt) {
    const out = { s: 1, x: 0, y: 0, r: 0, op: 1 };
    const apply = (a, p) => { const f = Fx.anims.find(x => x.id === a.id); if (!f) return; const m = f.fn(clamp(ease(p), 0, 1)); if (m.s != null) out.s *= m.s; if (m.x) out.x += m.x; if (m.y) out.y += m.y; if (m.r) out.r += m.r; if (m.op != null) out.op *= m.op; };
    if (clip.ain && clip.ain.id && lt < clip.ain.d) apply(clip.ain, lt / clip.ain.d);
    if (clip.aout && clip.aout.id && lt > clip.dur - clip.aout.d) apply(clip.aout, (clip.dur - lt) / clip.aout.d);
    return out;
  }

  /* ================= renderer ================= */
  const FONTS = { sans: 'system-ui,-apple-system,Roboto,sans-serif', serif: 'Georgia,"Times New Roman",serif', hand: "'Caveat Note','Segoe Print',cursive", mono: 'ui-monospace,Menlo,Consolas,monospace' };
  const reset = c => { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.filter = 'none'; c.imageSmoothingEnabled = true; };

  class Renderer {
    constructor(w, h) { this.w = w; this.h = h; this.s = w / 720; this.out = mk(w, h); this.octx = this.out.getContext('2d'); this.pool = []; }
    tmp() { const c = this.pool.pop() || mk(this.w, this.h), x = c.getContext('2d'); reset(x); x.clearRect(0, 0, this.w, this.h); return c; }
    free(c) { if (c && this.pool.length < 12) this.pool.push(c); }

    drawText(c, clip, lt) {
      const T = clip.text || {}, w = this.w, px = Math.max(8, (T.size || 0.07) * w), fam = FONTS[T.font] || FONTS.sans;
      c.font = (T.bold ? '700 ' : '400 ') + px + 'px ' + fam; c.textAlign = 'center'; c.textBaseline = 'middle';
      let str = String(T.str || '');
      if (T.type) { const n = Math.floor(str.length * clamp(lt / Math.max(0.3, Math.min(clip.dur * 0.7, str.length * 0.06)), 0, 1)); str = str.slice(0, n); }
      const maxW = w * 0.88, lines = [];
      str.split('\n').forEach(par => { let cur = ''; par.split(' ').forEach(wd => { const t = cur ? cur + ' ' + wd : wd; if (cur && c.measureText(t).width > maxW) { lines.push(cur); cur = wd; } else cur = t; }); lines.push(cur); });
      const lh = px * 1.25, y0 = this.h / 2 - (lines.length - 1) * lh / 2;
      if (T.bg) { const bw = Math.max(...lines.map(l => c.measureText(l).width)) + px * 0.8, bh = lines.length * lh + px * 0.4; c.fillStyle = T.bg; c.fillRect(w / 2 - bw / 2, this.h / 2 - bh / 2, bw, bh); }
      lines.forEach((l, i) => {
        const y = y0 + i * lh;
        if (T.stroke && T.sw > 0) { c.lineJoin = 'round'; c.lineWidth = px * T.sw; c.strokeStyle = T.stroke; c.strokeText(l, w / 2, y); }
        c.fillStyle = T.color || '#fff'; c.fillText(l, w / 2, y);
      });
    }
    drawSource(c, src, clip) {
      const w = this.w, h = this.h, sw = src.w, sh = src.h; if (!sw || !sh) return;
      const fit = Math.min(w / sw, h / sh), fill = Math.max(w / sw, h / sh);
      if (clip.fit === 'blur' && Math.abs(fit - fill) > 0.002) {
        c.save(); c.filter = 'blur(' + (26 * this.s).toFixed(1) + 'px) brightness(0.55)'; const k = fill * 1.12; c.drawImage(src.el, w / 2 - sw * k / 2, h / 2 - sh * k / 2, sw * k, sh * k); c.restore(); c.filter = 'none';
      }
      const k = clip.fit === 'fill' ? fill : fit; c.drawImage(src.el, w / 2 - sw * k / 2, h / 2 - sh * k / 2, sw * k, sh * k);
    }
    /* one clip as a full-frame layer with colour, effects and transform applied */
    layer(clip, t, getSrc) {
      const lt = t - clip.start; let cur = this.tmp(), c = cur.getContext('2d');
      if (clip.kind === 'text') this.drawText(c, clip, lt);
      else { const src = getSrc(clip, t); if (src) this.drawSource(c, src, clip); }
      const css = Fx.filterCss(clip.adj, clip.filter);
      if (css) { const d = this.tmp(), dc = d.getContext('2d'); dc.filter = css; dc.drawImage(cur, 0, 0); dc.filter = 'none'; this.free(cur); cur = d; }
      for (const f of clip.fx || []) {
        const def = Fx.effects.find(e => e.id === f.id); if (!def) continue;
        const d = this.tmp(); def.fn({ src: cur, ctx: d.getContext('2d'), w: this.w, h: this.h, t: lt, a: f.a == null ? def.def : f.a, s: this.s, tmp: () => this.tmp(), free: x => this.free(x) });
        this.free(cur); cur = d;
      }
      const m = animMod(clip, lt);
      const s = kv(clip, 's', lt) * m.s, x = kv(clip, 'x', lt) + m.x, y = kv(clip, 'y', lt) + m.y, r = kv(clip, 'r', lt) + m.r, op = clamp(kv(clip, 'op', lt) * m.op, 0, 1);
      if (s !== 1 || x || y || r || op !== 1 || clip.flipX || clip.flipY) {
        const d = this.tmp(), dc = d.getContext('2d'); dc.globalAlpha = op; dc.translate(this.w / 2 + x * this.w, this.h / 2 + y * this.h); dc.rotate(r * Math.PI / 180); dc.scale(s * (clip.flipX ? -1 : 1), s * (clip.flipY ? -1 : 1)); dc.drawImage(cur, -this.w / 2, -this.h / 2);
        this.free(cur); cur = d;
      }
      return cur;
    }
    drawMain(track, t, getSrc) {
      const cl = track.clips.slice().sort((a, b) => a.start - b.start), c = this.octx;
      for (let i = 1; i < cl.length; i++) {
        const A = cl[i - 1], B = cl[i]; if (!B.tr || !B.tr.id) continue; const tr = Fx.transitions.find(x => x.id === B.tr.id); if (!tr) continue;
        const d = Math.min(B.tr.d, A.dur * 0.9, B.dur * 0.9), a0 = B.start - d / 2;
        if (t >= a0 && t < a0 + d) {
          const LA = this.layer(A, t, getSrc), LB = this.layer(B, t, getSrc), T = this.tmp();
          tr.fn(T.getContext('2d'), LA, LB, ease((t - a0) / d), this.w, this.h, Math.floor(t * 12)); c.drawImage(T, 0, 0); this.free(LA); this.free(LB); this.free(T); return;
        }
      }
      const cur = cl.find(k => t >= k.start && t < k.start + k.dur); if (cur) { const L = this.layer(cur, t, getSrc); c.drawImage(L, 0, 0); this.free(L); }
    }
    renderFrame(p, t, getSrc) {
      const c = this.octx; reset(c); c.fillStyle = '#000'; c.fillRect(0, 0, this.w, this.h);
      for (const tr of p.tracks) {
        if (tr.type === 'a') continue;
        if (tr.id === 'V1') { this.drawMain(tr, t, getSrc); continue; }
        for (const clip of tr.clips) if (t >= clip.start && t < clip.start + clip.dur) { const L = this.layer(clip, t, getSrc); c.drawImage(L, 0, 0); this.free(L); }
      }
    }
  }

  /* ================= player ================= */
  class Engine {
    constructor() {
      this.p = null; this.t = 0; this.playing = false; this.dirty = true; this.entries = new Map(); this.images = new Map();
      this.ac = null; this.last = 0; this.exporting = false; this.onTime = null; this.onEnd = null; this.running = true;
      this.setSize('9:16');
      const loop = now => { if (!this.running) return; this.tick(now); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
    audio() {
      if (this.ac) return this.ac;
      try {
        const ac = this.ac = new (window.AudioContext || window.webkitAudioContext)();
        this.master = ac.createGain(); this.monitor = ac.createGain(); this.recDest = ac.createMediaStreamDestination();
        this.master.connect(this.monitor); this.monitor.connect(ac.destination); this.master.connect(this.recDest);
      } catch (e) { this.ac = null; }
      return this.ac;
    }
    setSize(ratio) { const d = dims(ratio, 640); this.renderer = new Renderer(d[0], d[1]); this.previewRenderer = this.renderer; this.dirty = true; if (this.onResize) this.onResize(this.renderer.out); }
    load(p) { this.disposeAll(); this.p = p; this.setSize(p.ratio); this.t = 0; this.dirty = true; }
    get dur() { return this.p ? projectDur(this.p) : 0; }
    touch() { this.dirty = true; }

    /* ---- sources ---- */
    mediaTime(clip, t) { const m = Store.media[clip.media], lim = m && m.dur > 0 ? m.dur - 0.04 : 1e9; return clamp(clip.in + (t - clip.start) * clip.speed, 0, Math.max(0, lim)); }
    entry(clip) {
      let e = this.entries.get(clip.id); if (e) return e;
      const m = Store.media[clip.media]; if (!m || !m.url) return null;
      const el = document.createElement(clip.kind === 'audio' ? 'audio' : 'video'); el.preload = 'auto'; el.playsInline = true; el.src = m.url;
      ['seeked', 'loadeddata', 'canplay'].forEach(ev => el.addEventListener(ev, () => { this.dirty = true; }));
      e = { el, gain: null, node: null }; const ac = this.audio();
      if (ac) { try { e.node = ac.createMediaElementSource(el); e.gain = ac.createGain(); e.gain.gain.value = 0; e.node.connect(e.gain); e.gain.connect(this.master); } catch (err) {} }
      this.entries.set(clip.id, e); return e;
    }
    drop(id) {
      const e = this.entries.get(id); if (!e) return;
      try { e.el.pause(); } catch (x) {} try { if (e.node) e.node.disconnect(); if (e.gain) e.gain.disconnect(); } catch (x) {}
      e.el.removeAttribute('src'); try { e.el.load(); } catch (x) {} this.entries.delete(id);
    }
    disposeAll() { Array.from(this.entries.keys()).forEach(id => this.drop(id)); this.images.clear(); }
    getSrc(clip) {
      if (clip.kind === 'image') {
        const m = Store.media[clip.media]; if (!m || !m.url) return null; let img = this.images.get(clip.media);
        if (!img) { img = new Image(); img.onload = () => { this.dirty = true; }; img.src = m.url; this.images.set(clip.media, img); }
        return img.complete && img.naturalWidth ? { el: img, w: img.naturalWidth, h: img.naturalHeight } : null;
      }
      const e = this.entries.get(clip.id); if (!e) return null;
      return e.el.readyState >= 2 && e.el.videoWidth ? { el: e.el, w: e.el.videoWidth, h: e.el.videoHeight } : null;
    }

    /* ---- sync video and audio elements to the playhead ---- */
    syncAll() {
      if (!this.p) return;
      const t = this.t, want = [];
      for (const tr of this.p.tracks) if (tr.type !== 't') for (const c of tr.clips) {
        if (c.kind === 'image' || !c.media) continue;
        let pre = 0.8, post = 0.8; if (c.tr) pre += c.tr.d / 2;
        const nx = tr.clips.find(k => k.tr && Math.abs(k.start - (c.start + c.dur)) < 0.05); if (nx) post += nx.tr.d / 2;
        if (t >= c.start - pre && t < c.start + c.dur + post) want.push({ c, d: Math.abs(t - Math.min(Math.max(t, c.start), c.start + c.dur)) });
      }
      want.sort((a, b) => a.d - b.d);
      const keep = new Set(want.slice(0, 5).map(x => x.c.id));
      for (const id of Array.from(this.entries.keys())) { if (!keep.has(id)) this.drop(id); }
      for (const { c } of want.slice(0, 5)) this.syncClip(c, t);
    }
    syncClip(clip, t) {
      const e = this.entry(clip); if (!e) return; const el = e.el, inRange = t >= clip.start && t < clip.start + clip.dur, target = this.mediaTime(clip, t);
      const rate = clamp(clip.speed, 0.0625, 16); if (el.playbackRate !== rate) el.playbackRate = rate;
      if (this.playing && inRange) {
        if (el.paused) { if (Math.abs(el.currentTime - target) > 0.05) el.currentTime = target; const pr = el.play(); if (pr && pr.catch) pr.catch(() => {}); }
        else if (Math.abs(el.currentTime - target) > 0.3 && !el.seeking) el.currentTime = target;
      } else {
        if (!el.paused) el.pause();
        if (!el.seeking && Math.abs(el.currentTime - target) > 0.03) el.currentTime = target;
      }
      if (e.gain) {
        let g = inRange && this.playing && !clip.muted ? clip.vol : 0; const lt = t - clip.start;
        if (clip.ain && clip.ain.id && lt < clip.ain.d) g *= lt / clip.ain.d; if (clip.aout && clip.aout.id && lt > clip.dur - clip.aout.d) g *= (clip.dur - lt) / clip.aout.d;
        e.gain.gain.value = clamp(g, 0, 4);
      }
    }

    /* ---- transport ---- */
    tick(now) {
      if (!this.p) return;
      if (this.playing) {
        this.t += Math.min(0.1, (now - this.last) / 1000);
        if (this.t >= this.dur) { this.t = this.dur; this.pause(); if (this.onEnd) this.onEnd(); }
        this.syncAll(); this.dirty = true;
      } else if (this.dirty) this.syncAll();
      this.last = now;
      if (this.dirty) { this.dirty = false; this.renderer.renderFrame(this.p, this.t, c => this.getSrc(c)); if (this.onTime) this.onTime(this.t, this.playing); }
    }
    seek(t) { this.t = clamp(t, 0, Math.max(0, this.dur)); this.dirty = true; if (this.onTime) this.onTime(this.t, this.playing); }
    play() {
      if (!this.p || this.playing) return; const ac = this.audio(); if (ac && ac.state === 'suspended') ac.resume();
      if (this.t >= this.dur - 0.02) this.t = 0; this.playing = true; this.last = performance.now(); this.dirty = true;
    }
    pause() { this.playing = false; this.dirty = true; this.entries.forEach(e => { try { e.el.pause(); if (e.gain) e.gain.gain.value = 0; } catch (x) {} }); if (this.onTime) this.onTime(this.t, false); }
    toggle() { this.playing ? this.pause() : this.play(); }

    /* ---- export: plays the project once at export size and records it ---- */
    async exportVideo(opt) {
      const p = this.p, fps = opt.fps || 30, d = dims(p.ratio, opt.long || 1280), dur = this.dur;
      if (!dur) throw new Error('The timeline is empty');
      if (!window.MediaRecorder) throw new Error('This device cannot record video');
      const ac = this.audio(), r = new Renderer(d[0], d[1]);
      this.renderer = r; this.exporting = true; this.cancel = false; this.pause(); this.seek(0);
      this.disposeAll(); if (this.monitor) this.monitor.gain.value = 0;
      const stream = r.out.captureStream(fps);
      if (ac && this.recDest) this.recDest.stream.getAudioTracks().forEach(tr => stream.addTrack(tr));
      const types = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
      const mime = types.find(t => MediaRecorder.isTypeSupported(t)) || '';
      const bits = Math.round(d[0] * d[1] * fps * 0.12);
      const rec = new MediaRecorder(stream, Object.assign({ videoBitsPerSecond: bits, audioBitsPerSecond: 128000 }, mime ? { mimeType: mime } : {}));
      let chain = Promise.resolve(); const done = new Promise(res => { rec.onstop = res; });
      rec.ondataavailable = ev => { if (ev.data && ev.data.size) chain = chain.then(() => opt.onChunk(ev.data)); };
      const finished = new Promise(res => { this.onEnd = res; });
      const iv = setInterval(() => { if (opt.onProgress) opt.onProgress(Math.min(1, this.t / dur)); if (this.cancel) this.onEnd && this.onEnd(); }, 250);
      try {
        rec.start(1000); this.play(); await finished; await new Promise(s => setTimeout(s, 400));
        rec.stop(); await done; await chain;
      } finally {
        clearInterval(iv); this.onEnd = null; this.exporting = false; this.pause(); this.renderer = this.previewRenderer; if (this.monitor) this.monitor.gain.value = 1; this.disposeAll(); this.seek(0);
      }
      return { mime: (rec.mimeType || mime || 'video/webm').split(';')[0], cancelled: this.cancel };
    }
    dispose() { this.running = false; this.disposeAll(); }
  }

  window.Model = { RATIOS, TRACKS, dims, newProject, newClip, trackOf, allClips, findClip, projectDur, frame, repackMain, maxDur, Ops, kv, setKeyframe, removeKeyframe, hasKeyframeAt, keyframeTimes, KF_PROPS, FONTS };
  window.Renderer = Renderer; window.Engine = Engine;
})();
