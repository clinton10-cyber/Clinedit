/* Template import: CapCut draft files (draft_content.json, alone or inside a zip) and Clinedit templates (.clinedit.json). */
(function () {
  'use strict';
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const base = p => String(p || '').split(/[\\/]/).pop();
  const US = 1e6;

  const TR_MAP = [
    [/white|闪白/i, 'fadewhite'], [/black|黑场/i, 'fadeblack'], [/flash|闪/i, 'flash'], [/glitch|故障/i, 'glitch'], [/pixel|mosaic|马赛克/i, 'pixelate'], [/ripple|wave|水波/i, 'ripple'],
    [/blur|模糊/i, 'blur'], [/circle|round|圆/i, 'circleopen'], [/clock|radial/i, 'clock'], [/diamond|菱形/i, 'diamond'], [/blind|百叶/i, 'blinds'], [/zoom.*out|缩小/i, 'zoomout'], [/zoom|cross|放大|拉近/i, 'crosszoom'],
    [/spin|rotate|旋转/i, 'spin'], [/flip|翻/i, 'flip'], [/shake|抖/i, 'shakezoom'], [/burn|overexpose|曝光/i, 'burn'], [/whip|swish/i, 'whipleft'],
    [/wipe|擦/i, 'wiperight'], [/slide|push|推|move/i, 'pushleft'], [/cover/i, 'coverleft'], [/door|barn/i, 'barnh'], [/dissolve|fade|叠化|溶解|淡/i, 'fade']
  ];
  const mapTransition = name => { for (const [re, id] of TR_MAP) if (re.test(name || '')) return id; return 'fade'; };
  const mapAnim = name => {
    const n = String(name || '');
    if (/fade|渐显|淡/i.test(n)) return 'fade'; if (/zoom.*out|缩小/i.test(n)) return 'zoomout'; if (/zoom|scale|放大/i.test(n)) return 'zoomin';
    if (/spin|rotate|旋转/i.test(n)) return 'spin'; if (/bounce|弹/i.test(n)) return 'bounce'; if (/pop|jump/i.test(n)) return 'pop';
    if (/up|bottom|上/i.test(n)) return 'slideup'; if (/down|top|下/i.test(n)) return 'slidedown'; if (/left|左/i.test(n)) return 'slideright'; if (/right|右/i.test(n)) return 'slideleft'; if (/slide|move|滑/i.test(n)) return 'slideleft';
    return 'fade';
  };

  function ratioOf(w, h) {
    if (!w || !h) return '9:16'; const r = w / h, opts = { '9:16': 9 / 16, '16:9': 16 / 9, '1:1': 1, '4:5': 4 / 5, '3:4': 3 / 4 };
    return Object.keys(opts).sort((a, b) => Math.abs(opts[a] - r) - Math.abs(opts[b] - r))[0];
  }
  const rgbHex = c => '#' + c.slice(0, 3).map(v => Math.max(0, Math.min(255, Math.round((v <= 1 ? v * 255 : v)))).toString(16).padStart(2, '0')).join('');

  function readText(m) {
    let str = '', color = m.text_color || '', size = num(m.font_size, 15);
    try {
      const c = typeof m.content === 'string' ? JSON.parse(m.content) : m.content;
      if (c && c.text != null) str = c.text;
      const st = c && c.styles && c.styles[0];
      if (st) { if (st.size) size = st.size; const col = st.fill && st.fill.content && st.fill.content.solid && st.fill.content.solid.color; if (col) color = rgbHex(col); }
    } catch (e) { str = String(m.content || ''); }
    if (!str && m.base_content) str = m.base_content;
    return { str: str.replace(/<[^>]+>/g, '') || 'Text', color: /^#/.test(color) ? color : '#ffffff', size };
  }

  function fromCapcut(d) {
    const M = d.materials || {}, byId = {}, report = { source: 'capcut', clips: 0, missing: [], skipped: [] };
    ['videos', 'audios', 'texts', 'transitions', 'speeds', 'material_animations', 'video_effects', 'effects', 'stickers', 'canvases'].forEach(k => (M[k] || []).forEach(x => { byId[x.id] = { k, m: x }; }));
    const cc = d.canvas_config || {}, p = Model.newProject(ratioOf(cc.width, cc.height), d.name || 'CapCut import');
    p.fps = Math.min(60, Math.max(15, Math.round(num(d.fps, 30))));
    const mediaFor = {};   // material id -> clinedit media
    const getMedia = (mat, kind) => {
      if (!mediaFor[mat.id]) {
        const name = base(mat.path) || mat.material_name || mat.name || 'media'; const k = kind === 'audio' ? 'audio' : (mat.type === 'photo' ? 'image' : 'video');
        const m = Store.addMissing(name, k, num(mat.duration, 5 * US) / US, mat.width, mat.height); mediaFor[mat.id] = m; report.missing.push({ id: m.id, name, kind: k });
      }
      return mediaFor[mat.id];
    };
    const vIdx = { video: 0, audio: 0, text: 0 }, vIds = ['V1', 'V2', 'V3'], aIds = ['A1', 'A2'], tIds = ['T1', 'T2'];
    const skip = new Set();

    (d.tracks || []).forEach(tr => {
      const type = tr.type;
      if (!['video', 'audio', 'text'].includes(type)) { (tr.segments || []).forEach(s => { const r = (s.extra_material_refs || []).map(i => byId[i]).find(Boolean); skip.add((r && (r.m.name || r.m.effect_id)) || type); }); if (type !== 'filter' && type !== 'effect' && type !== 'sticker') skip.add(type); return; }
      const slot = Math.min(vIdx[type]++, type === 'video' ? 2 : 1), trackId = (type === 'video' ? vIds : type === 'audio' ? aIds : tIds)[slot], track = Model.trackOf(p, trackId);
      const segs = (tr.segments || []).slice().sort((a, b) => num(a.target_timerange && a.target_timerange.start, 0) - num(b.target_timerange && b.target_timerange.start, 0));
      let prev = null;
      segs.forEach(sg => {
        const tt = sg.target_timerange || {}, st = sg.source_timerange || {}, start = num(tt.start, 0) / US, dur = Math.max(0.1, num(tt.duration, US) / US);
        const refs = (sg.extra_material_refs || []).map(i => byId[i]).filter(Boolean);
        const sp = refs.find(r => r.k === 'speeds'), speed = num(sg.speed, sp ? num(sp.m.speed, 1) : 1) || 1;
        const cl = sg.clip || {};
        const common = {
          start, dur, speed, vol: num(sg.volume, 1), s: num(cl.scale && cl.scale.x, 1), x: num(cl.transform && cl.transform.x, 0) * 0.5, y: -num(cl.transform && cl.transform.y, 0) * 0.5,
          r: num(cl.rotation, 0), op: num(cl.alpha, 1), flipX: !!(cl.flip && cl.flip.horizontal), flipY: !!(cl.flip && cl.flip.vertical)
        };
        let clip = null;
        if (type === 'text') {
          const mat = byId[sg.material_id]; if (!mat) return; const t = readText(mat.m);
          clip = Model.newClip('text', Object.assign(common, { name: 'Text', text: { str: t.str, font: 'sans', size: Math.min(0.14, Math.max(0.04, t.size / 200)), color: t.color, stroke: '#000000', sw: 0.1, bg: '', bold: true, align: 'center', type: false } }));
        } else {
          const mat = byId[sg.material_id]; if (!mat) return; const mm = getMedia(mat.m, type === 'audio' ? 'audio' : 'video');
          clip = Model.newClip(type === 'audio' ? 'audio' : (mm.kind === 'image' ? 'image' : 'video'), Object.assign(common, { media: mm.id, name: mm.name, in: num(st.start, 0) / US, fit: trackId === 'V1' ? 'blur' : 'fit' }));
          if (mm.kind === 'image') clip.speed = 1;
        }
        const tran = refs.find(r => r.k === 'transitions');
        if (tran && prev) { /* a CapCut transition sits at the end of this segment, between it and the next */ prev.pendingTr = { id: mapTransition(tran.m.name), d: Math.min(1.5, Math.max(0.2, num(tran.m.duration, 0.5 * US) / US)) }; }
        if (prev && prev.pendingTr) { clip.tr = prev.pendingTr; delete prev.pendingTr; }
        if (tran) clip.pendingTr = { id: mapTransition(tran.m.name), d: Math.min(1.5, Math.max(0.2, num(tran.m.duration, 0.5 * US) / US)) };
        const an = refs.find(r => r.k === 'material_animations');
        if (an) (an.m.animations || []).forEach(a => { const o = { id: mapAnim(a.name), d: Math.min(1.5, Math.max(0.2, num(a.duration, 0.5 * US) / US)) }; if (a.type === 'in') clip.ain = o; else if (a.type === 'out') clip.aout = o; });
        const MAP = { KFTypeScaleX: 's', KFTypeUniformScale: 's', KFTypePositionX: 'x', KFTypePositionY: 'y', KFTypeRotation: 'r', KFTypeAlpha: 'op' };
        (sg.common_keyframes || []).forEach(k => {
          const prop = MAP[k.property_type]; if (!prop) return;
          const list = (k.keyframe_list || []).map(f => { let v = num(f.values && f.values[0], 0); if (prop === 'x') v *= 0.5; if (prop === 'y') v *= -0.5; return { t: num(f.time_offset, 0) / US, v }; });
          if (list.length) clip.kf[prop] = list;
        });
        track.clips.push(clip); prev = clip; report.clips++;
      });
      track.clips.forEach(c => { delete c.pendingTr; });
    });
    Model.repackMain(p);
    const vt = Model.trackOf(p, 'V1'); vt.clips.forEach((c, i) => { if (c.tr) { const A = vt.clips[i - 1]; if (A) c.tr.d = Math.min(c.tr.d, A.dur * 0.9, c.dur * 0.9); } });
    report.skipped = Array.from(skip).filter(Boolean).slice(0, 20);
    return { project: p, report };
  }

  function fromClinedit(d) {
    const p = d.project, report = { source: 'clinedit', clips: 0, missing: [], skipped: [] }, remap = {};
    Object.keys(d.media || {}).forEach(id => { const m = d.media[id]; const nm = Store.media[id] && !Store.media[id].missing ? Store.media[id] : Store.addMissing(m.name, m.kind, m.dur, m.w, m.h); remap[id] = nm.id; if (nm.missing) report.missing.push({ id: nm.id, name: m.name, kind: m.kind }); });
    p.id = Store.uid(); p.created = p.updated = Date.now();
    Model.allClips(p).forEach(c => { if (c.media && remap[c.media]) c.media = remap[c.media]; report.clips++; });
    return { project: p, report };
  }

  async function readJson(file) {
    const buf = new Uint8Array(await file.arrayBuffer()); let text = '';
    if (buf[0] === 0x50 && buf[1] === 0x4b) {   // zip
      const files = fflate.unzipSync(buf), names = Object.keys(files).filter(n => /\.json$/i.test(n));
      const pick = names.find(n => /draft_content\.json$/i.test(n)) || names.find(n => /draft_info\.json$/i.test(n)) || names.find(n => /template.*\.json$|\.clinedit\.json$/i.test(n)) || names[0];
      if (!pick) throw new Error('No project file found inside the zip.');
      text = new TextDecoder().decode(files[pick]);
    } else text = new TextDecoder().decode(buf);
    try { return JSON.parse(text); }
    catch (e) { throw new Error('This file is encrypted or is not a project file. Newer CapCut versions lock their drafts, so Clinedit can only open drafts that are saved as plain JSON, or Clinedit templates.'); }
  }

  async function fromFile(file) {
    const d = await readJson(file);
    if (d && d.clinedit && d.project) return fromClinedit(d);
    if (d && Array.isArray(d.tracks) && d.materials) return fromCapcut(d);
    throw new Error('This does not look like a CapCut draft or a Clinedit template.');
  }
  function toTemplate(p) {
    const media = {}; Model.allClips(p).forEach(c => { const m = c.media && Store.media[c.media]; if (m) media[m.id] = { name: m.name, kind: m.kind, dur: m.dur, w: m.w, h: m.h }; });
    return { clinedit: 1, project: p, media };
  }
  window.Importer = { fromFile, toTemplate, fromCapcut };
})();
