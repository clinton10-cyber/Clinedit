/* AI features. Keys stay on the Android side; this file only asks the bridge to run a request. */
(function () {
  'use strict';
  const N = window.Native || {};
  const cbs = {}; let seq = 0;
  window.__ai = (id, js) => { const f = cbs[id]; if (f) { delete cbs[id]; let r; try { r = JSON.parse(js); } catch (e) { r = { ok: false, error: 'Bad reply' }; } f(r); } };
  const call = (fn, ...args) => new Promise(res => { const id = 'a' + (++seq); cbs[id] = res; try { fn(id, ...args); } catch (e) { delete cbs[id]; res({ ok: false, error: 'Request failed' }); } });
  const LANG = ' The people using this app write and speak Nigerian English and Nigerian Pidgin. Keep Pidgin as Pidgin and English as English; never translate between them.';
  const ask = (system, prompt, max) => call((id, s, p, m) => N.aiAsk(id, s, p, m), system + LANG, prompt, max || 2000);
  const hasAI = () => { try { return !!N.hasAI(); } catch (e) { return false; } };
  const jsonOf = txt => { const t = String(txt || ''), a = Math.min(...['[', '{'].map(c => { const i = t.indexOf(c); return i < 0 ? 1e9 : i; })), b = Math.max(t.lastIndexOf(']'), t.lastIndexOf('}')); if (a >= 1e9 || b <= a) return null; try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { return null; } };

  /* ---- audio extraction: decode a file's sound to 16 kHz mono and cut it into WAV chunks ---- */
  function wavB64(f32) {
    const n = f32.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, f32[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
    const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s);
  }
  async function decode(media) {
    if (!media || !media.blob) throw new Error('This clip\'s file is missing. Relink it first.');
    if (media.blob.size > 600 * 1024 * 1024) throw new Error('This file is too large to read the sound from on a phone.');
    const ac = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
    try {
      const ab = await ac.decodeAudioData(await media.blob.arrayBuffer()), ch = ab.numberOfChannels, out = new Float32Array(ab.length);
      for (let c = 0; c < ch; c++) { const d = ab.getChannelData(c); for (let i = 0; i < out.length; i++) out[i] += d[i] / ch; }
      return out;
    } catch (e) { throw new Error('Could not read the sound in this file.'); } finally { try { ac.close(); } catch (e) {} }
  }

  /* ---- auto captions ---- */
  async function captions(p, clip, progress) {
    if (!hasAI()) throw new Error('Add a Gemini, OpenAI or Groq key in Settings first.');
    if (clip.kind !== 'video' && clip.kind !== 'audio') throw new Error('Pick a video or audio clip first.');
    const media = Store.media[clip.media], pcm = await decode(media), SR = 16000;
    const srcA = clip.in, srcB = clip.in + clip.dur * clip.speed, CH = 40, out = [];
    const n = Math.ceil((srcB - srcA) / CH);
    for (let i = 0; i < n; i++) {
      const a = srcA + i * CH, b = Math.min(srcB, a + CH);
      if (progress) progress(i + 1, n);
      const chunk = pcm.subarray(Math.floor(a * SR), Math.floor(b * SR)); if (chunk.length < SR * 0.3) continue;
      const r = await call((id, w) => N.aiTranscribe(id, w), wavB64(chunk));
      if (!r.ok) throw new Error(r.error || 'Captions failed');
      const segs = r.segments || [], len = b - a;
      segs.forEach((s, k) => {
        let s0 = s.s, e0 = s.e; if (!(e0 > s0)) { s0 = len * k / segs.length; e0 = len * (k + 1) / segs.length; }
        out.push({ t: s.t, s: a + Math.max(0, s0), e: a + Math.min(len, e0) });
      });
    }
    // source time -> timeline time, then keep the lines apart
    out.sort((x, y) => x.s - y.s);
    const items = out.map(o => ({ t: o.t, start: clip.start + (o.s - clip.in) / clip.speed, end: clip.start + (o.e - clip.in) / clip.speed }));
    items.forEach((it, i) => { const nx = items[i + 1]; it.end = Math.min(it.end, nx ? nx.start - 0.02 : 1e9, it.start + 4.5); if (it.end - it.start < 0.5) it.end = it.start + 0.5; });
    const tr = Model.trackOf(p, 'T1'); tr.clips = tr.clips.filter(c => c.cap !== clip.id);
    items.forEach(it => { const c = Model.newClip('text', { start: it.start, dur: it.end - it.start, y: 0.3, name: 'Caption', cap: clip.id, text: { str: it.t, font: 'sans', size: 0.062, color: '#ffffff', stroke: '#000000', sw: 0.14, bg: '', bold: true, align: 'center', type: false } }); tr.clips.push(c); });
    return items.length;
  }

  async function fixCaptions(p) {
    const caps = Model.allClips(p).filter(c => c.cap && c.text); if (!caps.length) throw new Error('Make captions first.');
    const r = await ask('You fix spelling and punctuation in video captions. You get a JSON array of caption lines. Return a JSON array with the same number of items, in the same order, each one corrected but with the same meaning and language. Do not merge, split or drop lines. Return only the JSON array.', JSON.stringify(caps.map(c => c.text.str)), 4000);
    if (!r.ok) throw new Error(r.error || 'The AI did not answer');
    const arr = jsonOf(r.text); if (!Array.isArray(arr) || arr.length !== caps.length) throw new Error('The AI reply did not match the captions. Try again.');
    caps.forEach((c, i) => { if (typeof arr[i] === 'string' && arr[i].trim()) c.text.str = arr[i].trim(); }); return caps.length;
  }

  /* ---- writer: title, description and hashtags from what is said in the video ---- */
  async function writer(p) {
    const caps = Model.allClips(p).filter(c => c.text).sort((a, b) => a.start - b.start).map(c => c.text.str).join(' ').slice(0, 6000);
    if (!caps.trim()) throw new Error('Add text or make captions first, so the AI knows what the video says.');
    const r = await ask('You write posts for short videos. From the text of the video, write: 3 title options, one short description of 2 sentences, and 10 hashtags. Plain text only, with the labels Titles:, Description: and Hashtags:.', caps, 1200);
    if (!r.ok) throw new Error(r.error || 'The AI did not answer'); return String(r.text).trim();
  }

  /* ---- auto edit: the AI picks transitions, looks and a title from a short brief ---- */
  async function autoEdit(p, brief) {
    const v1 = Model.trackOf(p, 'V1').clips.slice().sort((a, b) => a.start - b.start); if (!v1.length) throw new Error('Add clips to the main track first.');
    const catalog = { transitions: Fx.transitions.map(t => t.id), filters: Fx.filters.map(f => f.id), effects: Fx.effects.map(e => e.id), animations: Fx.anims.map(a => a.id) };
    const clips = v1.map((c, i) => ({ i, name: c.name, seconds: +c.dur.toFixed(1), kind: c.kind }));
    const sys = 'You are a video editor. Plan an edit from the brief. Use only ids from the catalog. Reply with only JSON: {"title":"short on-screen title or empty","music_note":"one line","clips":[{"i":0,"filter":"id or none","effects":[{"id":"effect id","amount":0.1-1}],"transition":"transition id or none (not for clip 0)","transition_seconds":0.3-1,"animation_in":"animation id or none"}]}. Keep effects light: at most one per clip, and most clips none. Match the mood of the brief.';
    const r = await ask(sys, 'Brief: ' + brief + '\nClips: ' + JSON.stringify(clips) + '\nCatalog: ' + JSON.stringify(catalog), 2500);
    if (!r.ok) throw new Error(r.error || 'The AI did not answer');
    const plan = jsonOf(r.text); if (!plan || !Array.isArray(plan.clips)) throw new Error('The AI reply could not be used. Try again.');
    let changed = 0;
    plan.clips.forEach(pc => {
      const c = v1[pc.i]; if (!c) return;
      if (pc.filter && Fx.filters.some(f => f.id === pc.filter)) c.filter = pc.filter;
      c.fx = (pc.effects || []).filter(e => Fx.effects.some(x => x.id === e.id)).slice(0, 2).map(e => ({ id: e.id, a: Math.min(1, Math.max(0.1, +e.amount || 0.5)) }));
      if (pc.i > 0 && pc.transition && Fx.transitions.some(t => t.id === pc.transition)) c.tr = { id: pc.transition, d: Math.min(Math.max(0.2, +pc.transition_seconds || 0.5), c.dur * 0.8, v1[pc.i - 1].dur * 0.8) };
      if (pc.animation_in && Fx.anims.some(a => a.id === pc.animation_in)) c.ain = { id: pc.animation_in, d: 0.5 };
      changed++;
    });
    if (plan.title && String(plan.title).trim()) { const t = Model.Ops.addText(p, 0.3, String(plan.title).trim().slice(0, 60), 'T2'); t.dur = Math.min(3, Model.projectDur(p)); t.ain = { id: 'pop', d: 0.5 }; t.y = -0.25; t.text.size = 0.09; }
    return { changed, note: plan.music_note || '' };
  }

  window.AI = { ask, hasAI, captions, fixCaptions, writer, autoEdit };
})();
