/* Clinedit by Clinton Tech: screens and editor interface. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const N = window.Native || {
    getNet: () => 'wifi', openUrl: u => { window.open(u, '_blank'); return true; }, setBars() {}, getPref: () => '', setPref() {}, hasAI: () => false, aiList: () => '[]',
    aiSave: () => '{"ok":false,"error":"Open this in the Clinedit app"}', aiRemove: () => '{"ok":true}', aiActive: () => '{"ok":true}', aiAsk() {}, aiTest() {}, aiTranscribe() {}
  };
  const j = s => { try { return JSON.parse(s); } catch (e) { return {}; } };
  const pad = n => String(n).padStart(2, '0');
  const dur = s => { s = Math.round(s); return Math.floor(s / 60) + ':' + pad(s % 60); };
  const toast = (() => { let t = 0; return m => { const el = $('#toast'); el.textContent = m; el.classList.add('show'); clearTimeout(t); t = setTimeout(() => el.classList.remove('show'), 2800); }; })();
  const ICON = {
    back: '<path d="M15 5l-7 7 7 7"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-.8.6-1.5 1-1.5 2M12 17h.01"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14"/>', undo: '<path d="M9 14l-5-5 5-5M4 9h10a6 6 0 010 12h-3"/>', redo: '<path d="M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3"/>',
    prev: '<path d="M15 5l-7 7 7 7M5 5v14"/>', next: '<path d="M9 5l7 7-7 7M19 5v14"/>', flag: '<path d="M6 21V4M6 4h11l-2 4 2 4H6"/>',
    zin: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5M11 8v6M8 11h6"/>', zout: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5M8 11h6"/>',
    share: '<path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', mk: '<path d="M12 3l2 5 5 .5-4 3.5 1.2 5L12 14.5 7.8 17l1.2-5L5 8.5 10 8z"/>'
  };
  const svg = n => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[n] + '</svg>';
  const ib = (id, name, label, cls) => `<button class="ibtn ${cls || ''}" id="${id}" aria-label="${label}">${svg(name)}</button>`;
  const app = $('#app'), layer = $('#layer');
  const pickFiles = (accept, multiple, cb) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = !!multiple; i.style.display = 'none'; layer.appendChild(i);
    i.onchange = () => { const f = Array.from(i.files || []); i.remove(); if (f.length) cb(f); }; i.click();
  };
  const copyText = t => { try { navigator.clipboard.writeText(t).then(() => toast('Copied'), () => toast('Select the text and copy it')); } catch (e) { toast('Select the text and copy it'); } };

  /* ---------- providers (keys stay on the Android side) ---------- */
  const PROVIDERS = [
    { id: 'gemini', name: 'Google Gemini', link: 'https://aistudio.google.com/apikey', model: 'gemini-2.5-flash', note: 'Makes captions and runs the AI tools.' },
    { id: 'openai', name: 'OpenAI', link: 'https://platform.openai.com/api-keys', model: 'gpt-4o-mini', note: 'Makes captions (Whisper) and runs the AI tools.' },
    { id: 'groq', name: 'Groq', link: 'https://console.groq.com/keys', model: 'llama-3.1-8b-instant', note: 'Makes captions (Whisper) and runs the AI tools.' },
    { id: 'openrouter', name: 'OpenRouter', link: 'https://openrouter.ai/keys', model: 'openrouter/auto', note: 'Runs the AI tools. Captions only work if the model you pick accepts audio.' },
    { id: 'anthropic', name: 'Anthropic (Claude)', link: 'https://console.anthropic.com/settings/keys', model: 'claude-sonnet-5-5', note: 'Runs the AI tools. It cannot make captions from audio.' },
    { id: 'custom', name: 'Custom server', link: '', model: '', note: 'Any server that follows the OpenAI format.' }
  ];
  let profiles = [];
  const loadProfiles = () => { try { profiles = JSON.parse(N.aiList() || '[]'); } catch (e) { profiles = []; } };
  const testAI = provider => new Promise(res => { const id = 't' + Date.now(); const prev = window.__ai; window.__ai = (i, js) => { if (i === id) { window.__ai = prev; res(j(js)); } else prev(i, js); }; try { N.aiTest(id, provider); } catch (e) { window.__ai = prev; res({ ok: false, error: 'Request failed' }); } });

  let back = null;       // where Settings and Help return to

  /* ---------- home ---------- */
  async function home() {
    stopEditor(); view = 'home';
    let ps = []; try { await Store.loadAll(); ps = (await Store.allProjects()).sort((a, b) => b.updated - a.updated); } catch (e) {}
    const th = p => { const c = Model.allClips(p).find(x => x.media && Store.media[x.media] && Store.media[x.media].thumb); return c ? Store.media[c.media].thumb : ''; };
    app.innerHTML = `<div class="bar"><h1>Clinedit</h1>${ib('bhelp', 'help', 'Instructions')}${ib('bset', 'gear', 'Settings')}</div>
      <div class="scroll">
        ${AI.hasAI() ? '' : '<div class="card hint"><span>Add an API key to make captions and use the AI tools.</span><button class="btn small fill" id="bkey">Add key</button></div>'}
        <div class="row" style="margin:0 0 14px"><button class="btn fill" id="bnew" style="flex:1">New project</button><button class="btn" id="bimp" style="flex:1">Open template</button></div>
        ${ps.length ? ps.map(p => `<div class="proj" data-id="${p.id}"><div class="th" style="background-image:url('${th(p)}')">${th(p) ? '' : esc(p.ratio)}</div><div class="t"><b>${esc(p.name)}</b><small>${p.ratio} · ${dur(Model.projectDur(p))} · ${new Date(p.updated).toLocaleDateString()}</small></div><button class="ibtn del" aria-label="Delete project">${svg('trash')}</button></div>`).join('') : '<div class="empty">No projects yet.<br>Tap New project to start.</div>'}
      </div>`;
    $('#bhelp').onclick = () => helpScreen(home); $('#bset').onclick = () => { back = home; settings(); };
    const bk = $('#bkey'); if (bk) bk.onclick = () => { back = home; settings(); };
    $('#bnew').onclick = newProjectSheet;
    $('#bimp').onclick = () => importTemplate();
    $$('.proj').forEach(el => {
      el.onclick = async e => {
        const id = el.dataset.id;
        if (e.target.closest('.del')) { const b = $('.del', el); if (!b.dataset.x) { b.dataset.x = 1; b.textContent = 'Sure?'; setTimeout(() => { if (b.isConnected) home(); }, 2500); return; } await Store.delProject(id); home(); return; }
        openProject(await Store.getProject(id));
      };
    });
  }
  function newProjectSheet() {
    layer.innerHTML = `<div class="over"><div class="box"><h4 style="margin:0 0 10px">Shape of the video</h4><div class="row" id="rs">${Object.keys(Model.RATIOS).map(r => `<button class="btn" data-r="${r}" style="flex:1">${r}</button>`).join('')}</div><p style="color:var(--ink2);font-size:.82rem;margin:10px 0">9:16 is tall (Reels, TikTok, Shorts). 16:9 is wide (YouTube).</p><button class="btn" id="rc" style="width:100%">Cancel</button></div></div>`;
    $('#rc').onclick = () => layer.innerHTML = '';
    $$('#rs button').forEach(b => b.onclick = async () => { layer.innerHTML = ''; const p = Model.newProject(b.dataset.r, 'Project ' + new Date().toLocaleDateString()); await Store.putProject(p); openProject(p); });
  }
  function importTemplate() {
    pickFiles('.json,.zip,application/json,application/zip,application/octet-stream', false, async f => {
      try {
        toast('Reading the template');
        const r = await Importer.fromFile(f[0]); await Store.putProject(r.project); await openProject(r.project, r.report);
      } catch (e) { toast(e.message || 'Could not open that file'); }
    });
  }

  /* ---------- settings ---------- */
  function settings() {
    view = 'settings'; loadProfiles();
    const saved = id => profiles.find(p => p.provider === id);
    app.innerHTML = `<div class="bar">${ib('sback', 'back', 'Back')}<h2>Settings</h2></div>
      <div class="scroll">
        <div class="sec"><h3>AI keys</h3>
          <p style="margin:0 0 12px;color:var(--ink2);font-size:.86rem">Add a key from any provider. Captions need a key that can read audio (Gemini, OpenAI, Groq). The AI tools use the key marked active. Keys stay on this phone.</p>
          ${PROVIDERS.map(p => {
            const s = saved(p.id);
            return `<div class="card prov" data-p="${p.id}"><div class="top"><h4>${p.name}</h4><span>${s ? (s.active ? '<span class="tag ok">Active</span>' : '<span class="tag">Saved</span>') : ''}</span></div><p>${p.note}</p>
              ${p.id === 'custom' ? `<input class="fld" data-f="base" placeholder="Server address, for example http://192.168.1.5:8080/v1" value="${esc(s ? s.baseUrl : '')}" autocapitalize="off" autocomplete="off">` : ''}
              <input class="fld" data-f="key" type="password" placeholder="${s ? 'Key saved: ' + esc(s.masked) + '. Paste a new one to replace it' : 'Paste your API key'}" autocapitalize="off" autocomplete="off">
              <input class="fld" data-f="model" placeholder="Model (default: ${esc(p.model || 'enter a model name')})" value="${esc(s ? s.model : '')}" autocapitalize="off" autocomplete="off">
              <div class="row"><button class="btn small fill" data-a="save">Save</button>${s ? '<button class="btn small" data-a="test">Test</button>' : ''}${s && !s.active ? '<button class="btn small" data-a="use">Make active</button>' : ''}${p.link ? '<button class="btn small blue" data-a="get">Get a key</button>' : ''}${s ? '<button class="btn small red" data-a="rm">Remove</button>' : ''}</div>
              <div class="status"></div></div>`;
          }).join('')}
        </div>
        <div class="sec"><h3>About</h3><button class="btn" id="shelp" style="width:100%">Instructions</button></div>
        <div class="foot"><b>Clinedit</b><br>Made by Clinton Tech</div>
      </div>`;
    $('#sback').onclick = () => (back || home)();
    $('#shelp').onclick = () => helpScreen(settings);
    $$('.prov').forEach(card => {
      const id = card.dataset.p, p = PROVIDERS.find(x => x.id === id), st = $('.status', card), f = n => $('[data-f="' + n + '"]', card);
      const say = (m, cls) => { st.textContent = m; st.className = 'status ' + (cls || ''); };
      $$('[data-a]', card).forEach(b => b.onclick = async () => {
        const a = b.dataset.a;
        if (a === 'get') { if (!N.openUrl(p.link)) say('Could not open the link. Copy it: ' + p.link, 'bad'); return; }
        if (a === 'save') { const r = j(N.aiSave(id, f('key').value, f('model').value, f('base') ? f('base').value : '')); if (!r.ok) { say(r.error || 'Could not save', 'bad'); return; } toast(p.name + ' key saved'); settings(); }
        else if (a === 'use') { const r = j(N.aiActive(id)); if (r.ok) { toast(p.name + ' is now active'); settings(); } else say(r.error, 'bad'); }
        else if (a === 'rm') { if (!b.dataset.x) { b.dataset.x = 1; b.textContent = 'Tap again to remove'; return; } N.aiRemove(id); toast('Key removed'); settings(); }
        else if (a === 'test') { b.disabled = true; say('Testing'); const r = await testAI(id); b.disabled = false; r.ok ? say('Works. The key and model answered.', 'good') : say(r.error || 'The test failed', 'bad'); }
      });
    });
  }

  /* ---------- instructions ---------- */
  function helpScreen(ret) {
    view = 'help';
    app.innerHTML = `<div class="bar">${ib('hback', 'back', 'Back')}<h2>Instructions</h2></div>
      <div class="scroll help">
        <div class="sec"><h3>Start</h3><ol><li>Tap New project and pick the shape: 9:16 for Reels, TikTok and Shorts, 16:9 for YouTube.</li><li>Open the Media tool, tap Import, and pick videos, photos or music. Tap a clip to put it on the main track. Overlay puts it on top, at the playhead.</li></ol></div>
        <div class="sec"><h3>The timeline</h3><ul><li>The white line in the middle is the playhead. Drag the timeline sideways to move through the video.</li><li>Tap a clip to select it. Drag the white handles to trim. Drag the clip itself to move it. On the main track, dragging changes the order.</li><li>Split cuts the clip at the playhead. Delete and Copy work on the selected clip. Undo and Redo are at the top.</li><li>The frame buttons next to the time step one frame back or forward. The time shows minutes, seconds and frames.</li></ul></div>
        <div class="sec"><h3>Frame marks</h3><p>Tap the flag to add a marker at the playhead. The arrows jump between markers. Open Markers to rename, recolour or delete them. Keyframes are different: with a clip selected, Keyframe lets you set scale, position, rotation and opacity at a frame, and Clinedit moves smoothly between them. Yellow diamonds on the clip show where they are.</p></div>
        <div class="sec"><h3>Effects, filters and transitions</h3><ul><li>Effects: glitch, shake, blur, VHS, grain, mirror and more. Add several to one clip and set how strong each is.</li><li>Filters change the colours. Adjust gives you brightness, contrast, saturation and hue.</li><li>Transitions sit between two clips on the main track. Select the second clip, open Transition and pick one. Animate adds in and out movement to any clip.</li></ul></div>
        <div class="sec"><h3>Text and captions</h3><p>Text adds a title. With a text clip selected you can change the words, colour, outline, background and font. Captions in the AI tool write the words of a video clip for you, timed to the speech.</p></div>
        <div class="sec"><h3>AI tools</h3><ol><li>Open Settings, pick a provider, tap Get a key, create a key on the provider's page, paste it in and tap Save.</li><li>Captions turn the speech in the selected clip into text clips. They work for Nigerian English and Nigerian Pidgin. Use a Gemini, OpenAI or Groq key.</li><li>Fix captions corrects spelling in all captions. Auto edit picks transitions and looks from a short description. Writer suggests a title, description and hashtags.</li></ol></div>
        <div class="sec"><h3>Templates</h3><p>Open template on the home screen opens a CapCut draft (a draft_content.json file, or a zip that holds one) or a Clinedit template. Clinedit rebuilds the clips, text, speed, transitions and keyframes it understands, then asks you to pick the original video files again. CapCut effects, stickers and filters are not copied, and the app lists what it skipped. Newer CapCut versions encrypt their drafts; those cannot be opened. In the Template tool, Save as template stores your own project the same way.</p></div>
        <div class="sec"><h3>Export</h3><p>Tap Export, pick the size and frame rate, and start. The video plays through once while it is recorded, so keep the screen on and the app open. The file is saved in Movies/Clinedit.</p></div>
        <div class="foot"><b>Clinedit</b><br>Made by Clinton Tech</div>
      </div>`;
    $('#hback').onclick = () => (ret || home)();
  }

  /* ================= editor ================= */
  let view = 'home', E = null, P = null, sel = null, tool = null, pps = 70, undoS = [], redoS = [], saveT = 0, progAt = 0, report = null;
  const tcode = t => { const f = Math.round(t * P.fps), s = Math.floor(f / P.fps); return pad(Math.floor(s / 60)) + ':' + pad(s % 60) + ':' + pad(f % P.fps); };
  const selClip = () => { const l = sel && Model.findClip(P, sel); return l ? l.clip : null; };
  const selTrack = () => { const l = sel && Model.findClip(P, sel); return l ? l.track : null; };

  function stopEditor() { if (E) { E.pause(); } }
  function snap() { undoS.push(JSON.stringify({ tracks: P.tracks, markers: P.markers, ratio: P.ratio })); if (undoS.length > 60) undoS.shift(); redoS = []; updUndo(); }
  function restoreSnap(s) { const o = JSON.parse(s); P.tracks = o.tracks; P.markers = o.markers; if (o.ratio !== P.ratio) { P.ratio = o.ratio; E.setSize(P.ratio); } if (sel && !Model.findClip(P, sel)) sel = null; }
  function light() { P.updated = Date.now(); clearTimeout(saveT); saveT = setTimeout(() => Store.putProject(P), 500); E.touch(); }
  function changed() { light(); renderTL(); updTime(); renderTools(); refreshPanel(); }
  function updUndo() { const u = $('#bundo'), r = $('#bredo'); if (u) u.classList.toggle('dis', !undoS.length); if (r) r.classList.toggle('dis', !redoS.length); }
  function undo() { if (!undoS.length) return; redoS.push(JSON.stringify({ tracks: P.tracks, markers: P.markers, ratio: P.ratio })); restoreSnap(undoS.pop()); changed(); updUndo(); }
  function redo() { if (!redoS.length) return; undoS.push(JSON.stringify({ tracks: P.tracks, markers: P.markers, ratio: P.ratio })); restoreSnap(redoS.pop()); changed(); updUndo(); }

  async function openProject(p, rep) {
    if (!p) return; await Store.loadAll();
    Model.allClips(p).forEach(c => { if (c.media && !Store.media[c.media]) Store.media[c.media] = { id: c.media, name: c.name || 'media', kind: c.kind === 'audio' ? 'audio' : (c.kind === 'image' ? 'image' : 'video'), dur: c.dur, w: 0, h: 0, thumb: '', missing: true, url: '' }; });
    P = p; sel = null; tool = null; undoS = []; redoS = []; report = rep || null; view = 'editor';
    if (!E) { E = new Engine(); E.onResize = mountCanvas; E.onTime = onTime; }
    E.load(P);
    app.innerHTML = `<div id="ed">
      <div class="top">${ib('bback', 'back', 'Back')}<input id="pname" value="${esc(P.name)}" aria-label="Project name">${ib('bundo', 'undo', 'Undo', 'dis')}${ib('bredo', 'redo', 'Redo', 'dis')}${ib('bhelp2', 'help', 'Instructions')}<button class="btn fill small" id="bexp">Export</button></div>
      <div class="stage"><div class="pv" id="pv"></div></div>
      <div class="tbar"><span class="tc" id="tc"></span>${ib('bstepb', 'prev', 'Back one frame')}${ib('bplay', 'play', 'Play')}${ib('bstepf', 'next', 'Forward one frame')}${ib('bmark', 'flag', 'Add marker')}${ib('bzo', 'zout', 'Zoom out')}${ib('bzi', 'zin', 'Zoom in')}</div>
      <div class="tl"><div class="tlsc" id="tlsc"></div><div class="playhead"></div></div>
      <div class="panel" id="panel" hidden></div>
      <div class="tools" id="tools"></div></div>`;
    mountCanvas(E.renderer.out); bindEditor(); renderTL(); updTime(); renderTools(); updUndo();
    if (report && report.missing && report.missing.length) relinkDialog();
    else if (report && report.skipped && report.skipped.length) toast('Skipped: ' + report.skipped.slice(0, 4).join(', '));
  }
  function mountCanvas(c) { const pv = $('#pv'); if (pv) { pv.innerHTML = ''; pv.appendChild(c); } }
  function onTime(t, playing) {
    updTime(); const b = $('#bplay'); if (b) b.innerHTML = svg(playing ? 'pause' : 'play');
    const sc = $('#tlsc'); if (sc && playing) { progAt = performance.now(); sc.scrollLeft = t * pps; }
  }
  function updTime() { const el = $('#tc'); if (el && P) el.innerHTML = tcode(E.t) + ' <small>/ ' + tcode(E.dur) + '</small>'; }

  function bindEditor() {
    $('#bback').onclick = async () => { E.pause(); clearTimeout(saveT); P.name = $('#pname').value || P.name; await Store.putProject(P); home(); };
    $('#pname').onchange = () => { P.name = $('#pname').value || 'Untitled'; light(); };
    $('#bundo').onclick = undo; $('#bredo').onclick = redo;
    $('#bhelp2').onclick = () => { E.pause(); Store.putProject(P); helpScreen(() => openProject(P)); };
    $('#bexp').onclick = exportDialog;
    $('#bplay').onclick = () => E.toggle();
    const step = d => { E.pause(); E.seek(Model.frame(P, E.t) + d / P.fps); centerOn(); };
    $('#bstepb').onclick = () => step(-1); $('#bstepf').onclick = () => step(1);
    $('#bmark').onclick = () => { snap(); const cols = ['#ff4d5e', '#ffd400', '#4cc38a', '#4da3ff', '#c27bff']; P.markers.push({ t: Model.frame(P, E.t), label: 'Mark ' + (P.markers.length + 1), color: cols[P.markers.length % cols.length] }); P.markers.sort((a, b) => a.t - b.t); changed(); toast('Marker added at ' + tcode(E.t)); };
    $('#bzi').onclick = () => zoom(1.4); $('#bzo').onclick = () => zoom(1 / 1.4);
    const sc = $('#tlsc');
    sc.addEventListener('scroll', () => { if (performance.now() - progAt < 120) return; if (E.playing) E.pause(); E.seek(Model.frame(P, sc.scrollLeft / pps)); });
    sc.addEventListener('click', e => {
      const mk = e.target.closest('.mk'); if (mk) { E.seek(P.markers[+mk.dataset.m].t); centerOn(); return; }
      const cl = e.target.closest('.clip');
      if (cl) { if (sel !== cl.dataset.id) { sel = cl.dataset.id; renderTL(); renderTools(); refreshPanel(); } return; }
      if (sel) { sel = null; renderTL(); renderTools(); refreshPanel(); }
    });
    sc.addEventListener('pointerdown', e => {
      const h = e.target.closest('.h'), cl = e.target.closest('.clip'); if (!cl) return; const l = Model.findClip(P, cl.dataset.id); if (!l) return;
      if (h) startTrim(e, l, h.classList.contains('l') ? 'l' : 'r', cl); else if (cl.classList.contains('sel')) startMove(e, l, cl);
    });
  }
  const centerOn = () => { const sc = $('#tlsc'); if (sc) { progAt = performance.now(); sc.scrollLeft = E.t * pps; } };
  function zoom(k) { pps = Math.max(18, Math.min(420, pps * k)); renderTL(); centerOn(); }

  /* ---------- timeline ---------- */
  function renderTL() {
    const sc = $('#tlsc'); if (!sc) return; const half = Math.floor(sc.clientWidth / 2), total = Math.max(E.dur, 1), width = half * 2 + total * pps + 60;
    const steps = [0.5, 1, 2, 5, 10, 30, 60], step = steps.find(s => s * pps >= 56) || 60; let tk = '';
    for (let t = 0; t <= total + step; t += step) tk += `<i class="tk" style="left:${half + t * pps}px"></i><span class="tl2" style="left:${half + t * pps}px">${dur(t)}</span>`;
    const mk = P.markers.map((m, i) => `<i class="mk" data-m="${i}" style="left:${half + m.t * pps}px;background:${m.color}" title="${esc(m.label)}"></i>`).join('');
    const sc0 = sc.scrollLeft;
    sc.innerHTML = `<div class="tlin" style="width:${width}px"><div class="ruler">${tk}${mk}</div>` + P.tracks.map(tr => {
      const cl = tr.clips.map(c => {
        const m = c.media && Store.media[c.media], thumb = m && m.thumb ? `background-image:url('${m.thumb}');` : '', o = tr.id !== 'V1' && c.kind !== 'text' && c.kind !== 'audio' ? ' o' : '';
        const kf = Model.keyframeTimes(c).map(t => `<i class="kfd" style="left:${t * pps}px"></i>`).join('');
        const label = c.kind === 'text' ? (c.text && c.text.str || 'Text') : (c.name || (m && m.name) || c.kind);
        const bd = [c.speed !== 1 ? c.speed.toFixed(2).replace(/\.?0+$/, '') + 'x' : '', c.fx && c.fx.length ? 'fx' : '', c.filter && c.filter !== 'none' ? 'filter' : ''].filter(Boolean).join(' ');
        return `<div class="clip k-${c.kind}${o}${c.id === sel ? ' sel' : ''}" data-id="${c.id}" style="left:${half + c.start * pps}px;width:${Math.max(6, c.dur * pps)}px;${thumb}"><span class="cl">${esc(label)}</span>${bd ? `<span class="badge">${bd}</span>` : ''}${c.tr ? '<span class="trb">T</span>' : ''}${kf}${c.id === sel ? '<b class="h l"></b><b class="h r"></b>' : ''}</div>`;
      }).join('');
      return `<div class="lane" data-t="${tr.id}" data-n="${tr.name}">${cl}</div>`;
    }).join('') + '</div>';
    sc.scrollLeft = sc0 || E.t * pps;
  }
  const snapTime = (ns, clip) => {
    const cands = [0, E.t]; P.markers.forEach(m => cands.push(m.t)); Model.allClips(P).forEach(c => { if (c !== clip) { cands.push(c.start, c.start + c.dur); } });
    const th = 8 / pps; let best = ns, bd = th;
    cands.forEach(c => { [[ns, c], [ns + clip.dur, c - clip.dur]].forEach(([v, target]) => { const d = Math.abs(v - c); if (d < bd) { bd = d; best = target; } }); }); return Math.max(0, best);
  };
  function startMove(e, loc, el) {
    const clip = loc.clip, x0 = e.clientX, s0 = clip.start; let moved = false; el.setPointerCapture(e.pointerId);
    const mv = ev => { const dx = ev.clientX - x0; if (Math.abs(dx) > 4) moved = true; el.style.transform = 'translateX(' + dx + 'px)'; };
    const up = ev => {
      el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.style.transform = '';
      if (!moved) return; snap(); const dt = (ev.clientX - x0) / pps;
      if (loc.track.id === 'V1') {
        const center = clip.start + dt + clip.dur / 2, others = loc.track.clips.filter(c => c !== clip).sort((a, b) => a.start - b.start); Model.Ops.reorderMain(P, clip, others.filter(c => c.start + c.dur / 2 < center).length);
      } else {
        const ns = snapTime(Math.max(0, s0 + dt), clip), under = document.elementFromPoint(ev.clientX, ev.clientY), ln = under && under.closest && under.closest('.lane');
        if (ln && ln.dataset.t !== loc.track.id && ln.dataset.t !== 'V1') { const to = Model.trackOf(P, ln.dataset.t); if (to && to.type === loc.track.type) { loc.track.clips = loc.track.clips.filter(c => c !== clip); to.clips.push(clip); } }
        clip.start = ns;
      }
      changed();
    };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  function startTrim(e, loc, side, el) {
    const clip = loc.clip, x0 = e.clientX, hold = el.querySelector('.h.' + side), c0 = { start: clip.start, dur: clip.dur, in: clip.in }, media = clip.kind === 'video' || clip.kind === 'audio'; e.stopPropagation();
    hold.setPointerCapture(e.pointerId); const half = Math.floor($('#tlsc').clientWidth / 2); let delta = 0;
    const calc = dt => {
      if (side === 'r') return Math.max(0.1, Math.min(c0.dur + dt, media ? Model.maxDur(Object.assign({}, clip, { in: c0.in })) : 600)) - c0.dur;
      const lo = media ? -c0.in / clip.speed : (loc.track.id === 'V1' ? -1e9 : -c0.start); return Math.max(lo, Math.min(dt, c0.dur - 0.1));
    };
    const mv = ev => { delta = calc((ev.clientX - x0) / pps); if (side === 'r') el.style.width = Math.max(6, (c0.dur + delta) * pps) + 'px'; else { el.style.left = (half + (c0.start + delta) * pps) + 'px'; el.style.width = Math.max(6, (c0.dur - delta) * pps) + 'px'; } };
    const up = () => {
      hold.removeEventListener('pointermove', mv); hold.removeEventListener('pointerup', up); hold.removeEventListener('pointercancel', up);
      if (!delta) return; snap(); if (side === 'r') Model.Ops.trimRight(P, clip, c0.dur + delta); else Model.Ops.trimLeft(P, clip, delta); changed();
    };
    hold.addEventListener('pointermove', mv); hold.addEventListener('pointerup', up); hold.addEventListener('pointercancel', up);
  }

  /* ---------- toolbar ---------- */
  function renderTools() {
    const el = $('#tools'); if (!el) return; const c = selClip(), tr = selTrack(); let b = [];
    if (!c) b = [['media', 'Media'], ['text', 'Text'], ['audio', 'Audio'], ['ai', 'AI'], ['markers', 'Markers'], ['canvas', 'Canvas'], ['template', 'Template']];
    else {
      b = [['done', 'Done'], ['split', 'Split'], ['del', 'Delete'], ['dup', 'Copy']];
      if (c.kind === 'text') b.push(['edittext', 'Edit text']);
      if (c.kind === 'video' || c.kind === 'audio') b.push(['speed', 'Speed'], ['vol', 'Volume']);
      if (c.kind !== 'audio') b.push(['xform', 'Transform'], ['kf', 'Keyframe'], ['fx', 'Effects']);
      if (c.kind === 'video' || c.kind === 'image') b.push(['filter', 'Filter'], ['adjust', 'Adjust']);
      if (tr && tr.id === 'V1' && tr.clips.slice().sort((x, y) => x.start - y.start)[0] !== c) b.push(['trans', 'Transition']);
      if (c.kind !== 'audio') b.push(['anim', 'Animate']);
      if (c.kind === 'audio') b.push(['anim', 'Fade']);
    }
    el.innerHTML = b.map(x => `<button data-k="${x[0]}" class="${tool === x[0] ? 'on' : ''}">${x[1]}</button>`).join('');
    $$('button', el).forEach(x => x.onclick = () => toolTap(x.dataset.k));
  }
  function toolTap(k) {
    const c = selClip();
    if (k === 'done') { sel = null; tool = null; renderTL(); renderTools(); refreshPanel(); return; }
    if (k === 'split') { if (!c) return; snap(); const b = Model.Ops.split(P, c, E.t); if (!b) { undoS.pop(); updUndo(); toast('Move the playhead inside the clip to split it'); return; } sel = b.id; changed(); return; }
    if (k === 'del') { snap(); Model.Ops.remove(P, c); sel = null; tool = null; changed(); return; }
    if (k === 'dup') { snap(); const b = Model.Ops.duplicate(P, c); if (b) sel = b.id; changed(); return; }
    tool = tool === k ? null : k; renderTools(); refreshPanel();
  }
  const TOOLS_NEED_CLIP = ['speed', 'vol', 'xform', 'kf', 'fx', 'filter', 'adjust', 'trans', 'anim', 'edittext'];
  function refreshPanel() {
    const p = $('#panel'); if (!p) return;
    if (tool && TOOLS_NEED_CLIP.includes(tool) && !selClip()) tool = null;
    if (!tool) { p.hidden = true; p.innerHTML = ''; renderTL2(); return; }
    p.hidden = false; const fn = PANELS[tool]; p.innerHTML = '<div class="pin"></div>'; if (fn) fn($('.pin', p)); renderTL2();
  }
  function renderTL2() { const sc = $('#tlsc'); if (sc) { /* the panel changes the timeline's height */ sc.scrollLeft = E.t * pps; } }

  /* ================= tool panels ================= */
  const PANELS = {};
  const slider = (id, label, min, max, step, val, fmt) => `<div class="sl"><label>${label}</label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><output id="${id}o">${(fmt || (v => v))(val)}</output></div>`;
  function bind(id, fn, fmt, onEnd) {
    const e = $('#' + id), o = $('#' + id + 'o'); e.onpointerdown = () => snap();
    e.oninput = () => { const v = +e.value; o.textContent = (fmt || (x => x))(v); fn(v); light(); }; if (onEnd) e.onchange = onEnd;
  }
  const chips = (list, cur, attr) => `<div class="chips">${list.map(x => `<button class="chip ${x.id === cur ? 'on' : ''}" data-${attr || 'id'}="${x.id}">${esc(x.name)}</button>`).join('')}</div>`;
  const COLORS = ['#ffffff', '#000000', '#ff4d5e', '#ffd400', '#4cc38a', '#4da3ff', '#c27bff', '#ff8a3d'];
  const swatches = (id, cur) => `<div class="row" id="${id}">${COLORS.map(c => `<button class="sw" data-c="${c}" style="background:${c};${c.toLowerCase() === (cur || '').toLowerCase() ? 'outline:2px solid var(--acc2)' : ''}" aria-label="${c}"></button>`).join('')}</div>`;
  const lt = c => Math.max(0, Math.min(c.dur, E.t - c.start));
  const pct = v => Math.round(v * 100) + '%';

  async function importFiles(files) {
    let ok = 0;
    for (let i = 0; i < files.length; i++) { toast('Importing ' + (i + 1) + ' of ' + files.length); try { await Store.addFile(files[i]); ok++; } catch (e) { toast(e.message || 'Could not import ' + files[i].name); await new Promise(r => setTimeout(r, 1200)); } }
    if (ok) toast('Imported ' + ok + (ok > 1 ? ' files' : ' file')); refreshPanel(); renderTL();
  }
  PANELS.media = el => {
    const list = Object.values(Store.media).sort((a, b) => (b.added || 0) - (a.added || 0));
    el.innerHTML = `<h4>Media <button class="btn small fill" id="imp">Import</button></h4><div class="grid">${list.map(m => `<div class="tile ${m.missing ? 'miss' : ''}" data-id="${m.id}"><div class="im" style="background-image:url('${m.thumb || ''}')">${m.thumb ? '' : esc(m.kind)}</div><span class="du">${m.kind === 'image' ? 'photo' : dur(m.dur)}</span>${m.kind !== 'audio' ? '<button class="ov">Overlay</button>' : ''}<div class="nm">${esc(m.name)}</div></div>`).join('') || '<div class="empty" style="grid-column:1/-1">Import videos, photos or music.</div>'}</div>`;
    $('#imp').onclick = () => pickFiles('video/*,image/*,audio/*', true, importFiles);
    $$('.tile', el).forEach(t => t.onclick = e => {
      const m = Store.media[t.dataset.id]; if (!m) return; if (m.missing) { toast('This file is missing. Use Template, then Relink.'); return; }
      snap(); let c;
      if (m.kind === 'audio') c = Model.Ops.addAudio(P, m, E.t); else if (e.target.closest('.ov')) c = Model.Ops.addOverlay(P, m, E.t, 'V2'); else c = Model.Ops.addMain(P, m);
      if (m.kind !== 'audio' && !e.target.closest('.ov')) E.seek(c.start); changed(); toast('Added ' + m.name);
    });
  };
  PANELS.audio = el => {
    const list = Object.values(Store.media).filter(m => m.kind === 'audio');
    el.innerHTML = `<h4>Audio <button class="btn small fill" id="impa">Import music</button></h4>${list.length ? list.map(m => `<button class="btn" data-id="${m.id}" style="width:100%;justify-content:space-between;margin:0 0 6px"><span>${esc(m.name)}</span><small>${dur(m.dur)}</small></button>`).join('') : '<div class="empty">Import a music or sound file.</div>'}<p style="color:var(--ink2);font-size:.8rem">Tap a file to add it at the playhead. Videos keep their own sound; use Volume to change it.</p>`;
    $('#impa').onclick = () => pickFiles('audio/*', true, importFiles);
    $$('button[data-id]', el).forEach(b => b.onclick = () => { const m = Store.media[b.dataset.id]; if (m.missing) { toast('This file is missing.'); return; } snap(); Model.Ops.addAudio(P, m, E.t); changed(); toast('Added ' + m.name); });
  };
  PANELS.text = el => {
    el.innerHTML = `<h4>Text</h4><button class="btn fill" id="addt" style="width:100%">Add text at playhead</button><p style="color:var(--ink2);font-size:.8rem;margin-top:8px">Select a text clip on the timeline to change its words and style.</p>`;
    $('#addt').onclick = () => { snap(); const c = Model.Ops.addText(P, E.t, 'Your text', 'T1'); sel = c.id; tool = 'edittext'; changed(); };
  };
  PANELS.edittext = el => {
    const c = selClip(), T = c.text;
    el.innerHTML = `<h4>Edit text</h4><textarea class="fld" id="ttx" rows="2">${esc(T.str)}</textarea>
      ${slider('tsz', 'Size', 0.03, 0.2, 0.005, T.size, v => Math.round(v * 1000) / 10)}
      <div class="sl"><label>Colour</label></div>${swatches('tcol', T.color)}<div class="sl" style="margin-top:8px"><label>Outline</label></div>${swatches('tstk', T.stroke)}
      ${slider('tsw', 'Outline size', 0, 0.3, 0.01, T.sw, pct)}
      <div class="chips" style="margin-top:8px">${['sans', 'serif', 'hand', 'mono'].map(f => `<button class="chip ${T.font === f ? 'on' : ''}" data-f="${f}">${f === 'hand' ? 'Handwriting' : f[0].toUpperCase() + f.slice(1)}</button>`).join('')}<button class="chip ${T.bold ? 'on' : ''}" id="tb">Bold</button><button class="chip ${T.type ? 'on' : ''}" id="tty">Typewriter</button><button class="chip ${T.bg ? 'on' : ''}" id="tbg">Background</button></div>
      <div class="chips"><button class="chip" data-p="-0.3">Top</button><button class="chip" data-p="0">Middle</button><button class="chip" data-p="0.3">Bottom</button></div>`;
    const ta = $('#ttx'); ta.onpointerdown = () => {}; ta.onfocus = () => snap(); ta.oninput = () => { T.str = ta.value; light(); renderTLclipLabel(c); };
    bind('tsz', v => T.size = v, v => Math.round(v * 1000) / 10); bind('tsw', v => T.sw = v, pct);
    $$('#tcol .sw', el).forEach(b => b.onclick = () => { snap(); T.color = b.dataset.c; changed(); }); $$('#tstk .sw', el).forEach(b => b.onclick = () => { snap(); T.stroke = b.dataset.c; changed(); });
    $$('[data-f]', el).forEach(b => b.onclick = () => { snap(); T.font = b.dataset.f; changed(); });
    $('#tb').onclick = () => { snap(); T.bold = !T.bold; changed(); }; $('#tty').onclick = () => { snap(); T.type = !T.type; changed(); }; $('#tbg').onclick = () => { snap(); T.bg = T.bg ? '' : 'rgba(0,0,0,0.6)'; changed(); };
    $$('[data-p]', el).forEach(b => b.onclick = () => { snap(); c.y = +b.dataset.p; c.kf && delete c.kf.y; changed(); });
  };
  const renderTLclipLabel = c => { const e = $('.clip[data-id="' + c.id + '"] .cl'); if (e) e.textContent = c.text.str; };

  PANELS.fx = el => {
    const c = selClip(), groups = Array.from(new Set(Fx.effects.map(e => e.group)));
    el.innerHTML = `<h4>Effects</h4>${groups.map(g => `<div class="chips">${Fx.effects.filter(e => e.group === g).map(e => `<button class="chip ${c.fx.some(f => f.id === e.id) ? 'on' : ''}" data-id="${e.id}">${esc(e.name)}</button>`).join('')}</div>`).join('')}<div id="fxl"></div>`;
    $('#fxl', el).innerHTML = c.fx.map((f, i) => { const d = Fx.effects.find(x => x.id === f.id); return d ? slider('fa' + i, d.name, 0, 1, 0.01, f.a == null ? d.def : f.a, pct) : ''; }).join('');
    c.fx.forEach((f, i) => { const d = Fx.effects.find(x => x.id === f.id); if (d) bind('fa' + i, v => f.a = v, pct); });
    $$('.chip', el).forEach(b => b.onclick = () => { snap(); const i = c.fx.findIndex(f => f.id === b.dataset.id); if (i >= 0) c.fx.splice(i, 1); else c.fx.push({ id: b.dataset.id, a: Fx.effects.find(e => e.id === b.dataset.id).def }); changed(); });
  };
  PANELS.filter = el => {
    const c = selClip(); el.innerHTML = `<h4>Filter</h4>${chips(Fx.filters, c.filter)}`;
    $$('.chip', el).forEach(b => b.onclick = () => { snap(); c.filter = b.dataset.id; changed(); });
  };
  PANELS.adjust = el => {
    const c = selClip(), a = c.adj;
    el.innerHTML = `<h4>Adjust <button class="btn small" id="rst">Reset</button></h4>${slider('ab', 'Brightness', 0.2, 2, 0.01, a.b, pct)}${slider('ac', 'Contrast', 0.2, 2, 0.01, a.c, pct)}${slider('as', 'Saturation', 0, 2.5, 0.01, a.s, pct)}${slider('ah', 'Hue', -180, 180, 1, a.h, v => v + '°')}`;
    bind('ab', v => a.b = v, pct); bind('ac', v => a.c = v, pct); bind('as', v => a.s = v, pct); bind('ah', v => a.h = v, v => v + '°');
    $('#rst').onclick = () => { snap(); c.adj = { b: 1, c: 1, s: 1, h: 0 }; changed(); };
  };
  PANELS.trans = el => {
    const c = selClip(), groups = Array.from(new Set(Fx.transitions.map(t => t.group))), cur = c.tr && c.tr.id;
    el.innerHTML = `<h4>Transition <button class="btn small" id="trp">Preview</button></h4><div class="chips"><button class="chip ${cur ? '' : 'on'}" data-id="">None</button></div>${groups.map(g => `<div style="color:var(--ink2);font-size:.72rem;margin:2px 0 4px">${g}</div><div class="chips">${Fx.transitions.filter(t => t.group === g).map(t => `<button class="chip ${t.id === cur ? 'on' : ''}" data-id="${t.id}">${esc(t.name)}</button>`).join('')}</div>`).join('')}${slider('trd', 'Length', 0.2, 2, 0.05, c.tr ? c.tr.d : 0.6, v => v.toFixed(2) + 's')}`;
    bind('trd', v => { if (c.tr) c.tr.d = v; }, v => v.toFixed(2) + 's');
    const prev = () => { const d = c.tr ? c.tr.d : 0.6; E.seek(Math.max(0, c.start - d / 2 - 0.3)); E.play(); setTimeout(() => E.pause(), (d + 0.7) * 1000); };
    $('#trp').onclick = () => { if (!c.tr) { toast('Pick a transition first'); return; } prev(); };
    $$('.chip', el).forEach(b => b.onclick = () => { snap(); if (!b.dataset.id) c.tr = null; else { const A = Model.trackOf(P, 'V1').clips.slice().sort((x, y) => x.start - y.start); const i = A.indexOf(c); c.tr = { id: b.dataset.id, d: Math.min(+$('#trd').value || 0.6, A[i - 1].dur * 0.9, c.dur * 0.9) }; } changed(); if (c.tr) prev(); });
  };
  PANELS.anim = el => {
    const c = selClip(), isA = c.kind === 'audio';
    if (isA) {
      el.innerHTML = `<h4>Fade</h4>${slider('fi', 'Fade in', 0, 5, 0.1, c.ain ? c.ain.d : 0, v => v.toFixed(1) + 's')}${slider('fo', 'Fade out', 0, 5, 0.1, c.aout ? c.aout.d : 0, v => v.toFixed(1) + 's')}`;
      bind('fi', v => c.ain = v > 0 ? { id: 'fade', d: v } : null, v => v.toFixed(1) + 's'); bind('fo', v => c.aout = v > 0 ? { id: 'fade', d: v } : null, v => v.toFixed(1) + 's'); return;
    }
    const sec = (k, label) => `<div style="color:var(--ink2);font-size:.72rem;margin:2px 0 4px">${label}</div><div class="chips"><button class="chip ${c[k] && c[k].id ? '' : 'on'}" data-k="${k}" data-id="">None</button>${Fx.anims.map(a => `<button class="chip ${c[k] && c[k].id === a.id ? 'on' : ''}" data-k="${k}" data-id="${a.id}">${a.name}</button>`).join('')}</div>${slider(k + 'd', 'Length', 0.2, 2, 0.05, c[k] ? c[k].d : 0.6, v => v.toFixed(2) + 's')}`;
    el.innerHTML = `<h4>Animate</h4>${sec('ain', 'In')}${sec('aout', 'Out')}`;
    ['ain', 'aout'].forEach(k => bind(k + 'd', v => { if (c[k]) c[k].d = v; }, v => v.toFixed(2) + 's'));
    $$('.chip', el).forEach(b => b.onclick = () => { snap(); const k = b.dataset.k; c[k] = b.dataset.id ? { id: b.dataset.id, d: +$('#' + k + 'd').value || 0.6 } : null; changed(); E.seek(k === 'ain' ? c.start : Math.max(c.start, c.start + c.dur - (c[k] ? c[k].d : 0.5))); });
  };
  const setProp = (c, prop, v) => { const k = c.kf && c.kf[prop]; if (k && k.length) { const t = lt(c), i = k.findIndex(x => Math.abs(x.t - t) < 0.02); if (i >= 0) k[i].v = v; else { k.push({ t, v }); k.sort((a, b) => a.t - b.t); } } else c[prop] = v; };
  PANELS.xform = el => {
    const c = selClip(), t = lt(c), val = p => Model.kv(c, p, t), media = c.kind === 'video' || c.kind === 'image';
    el.innerHTML = `<h4>Transform <button class="btn small" id="xr">Reset</button></h4>${slider('xs', 'Scale', 0.1, 4, 0.01, val('s'), pct)}${slider('xx', 'Left / right', -1, 1, 0.005, val('x'), v => Math.round(v * 100))}${slider('xy', 'Up / down', -1, 1, 0.005, val('y'), v => Math.round(v * 100))}${slider('xr2', 'Rotate', -180, 180, 1, val('r'), v => v + '°')}${slider('xo', 'Opacity', 0, 1, 0.01, val('op'), pct)}
      <div class="chips"><button class="chip ${c.flipX ? 'on' : ''}" id="fx1">Flip left/right</button><button class="chip ${c.flipY ? 'on' : ''}" id="fy1">Flip up/down</button>${media ? ['blur', 'fit', 'fill'].map(f => `<button class="chip ${c.fit === f ? 'on' : ''}" data-fit="${f}">${f === 'blur' ? 'Fit + blur' : f === 'fit' ? 'Fit' : 'Fill'}</button>`).join('') : ''}</div>
      ${c.kf && Object.keys(c.kf).length ? '<p style="color:var(--ink2);font-size:.78rem;margin:4px 0 0">This clip has keyframes. Changes apply at the playhead.</p>' : ''}`;
    bind('xs', v => setProp(c, 's', v), pct); bind('xx', v => setProp(c, 'x', v), v => Math.round(v * 100)); bind('xy', v => setProp(c, 'y', v), v => Math.round(v * 100)); bind('xr2', v => setProp(c, 'r', v), v => v + '°'); bind('xo', v => setProp(c, 'op', v), pct);
    $('#fx1').onclick = () => { snap(); c.flipX = !c.flipX; changed(); }; $('#fy1').onclick = () => { snap(); c.flipY = !c.flipY; changed(); };
    $$('[data-fit]', el).forEach(b => b.onclick = () => { snap(); c.fit = b.dataset.fit; changed(); });
    $('#xr').onclick = () => { snap(); Object.assign(c, { s: 1, x: 0, y: 0, r: 0, op: 1, flipX: false, flipY: false }); c.kf = {}; changed(); };
  };
  PANELS.kf = el => {
    const c = selClip(), t = lt(c), has = Model.hasKeyframeAt(c, t), times = Model.keyframeTimes(c);
    el.innerHTML = `<h4>Keyframes</h4><p style="color:var(--ink2);font-size:.8rem;margin:0 0 8px">Move the playhead, set Transform values, and add a keyframe. Clinedit moves smoothly between keyframes. They show as yellow diamonds on the clip.</p>
      <div class="row" style="margin:0 0 10px"><button class="btn fill small" id="kadd">${has ? 'Update keyframe here' : 'Add keyframe here'}</button><button class="btn small ${has ? '' : 'dis'}" id="kdel" ${has ? '' : 'disabled'}>Remove here</button><button class="btn small red" id="kclr" ${times.length ? '' : 'disabled'}>Clear all</button></div>
      <div class="chips">${times.map(x => `<button class="chip" data-t="${x}">${(c.start + x).toFixed(2)}s</button>`).join('') || '<span style="color:var(--ink2);font-size:.8rem">No keyframes yet.</span>'}</div>`;
    $('#kadd').onclick = () => { snap(); Model.setKeyframe(c, lt(c)); changed(); toast('Keyframe saved at ' + tcode(E.t)); };
    $('#kdel').onclick = () => { snap(); Model.removeKeyframe(c, lt(c)); changed(); }; $('#kclr').onclick = () => { snap(); c.kf = {}; changed(); };
    $$('[data-t]', el).forEach(b => b.onclick = () => { E.seek(c.start + +b.dataset.t); centerOn(); refreshPanel(); });
  };
  PANELS.speed = el => {
    const c = selClip(); el.innerHTML = `<h4>Speed</h4>${slider('spd', 'Speed', 0.1, 8, 0.05, c.speed, v => v.toFixed(2) + 'x')}<div class="chips">${[0.25, 0.5, 1, 1.5, 2, 4].map(v => `<button class="chip ${c.speed === v ? 'on' : ''}" data-v="${v}">${v}x</button>`).join('')}</div><p style="color:var(--ink2);font-size:.78rem;margin:0">Slower speeds make the clip longer, faster speeds make it shorter.</p>`;
    const e = $('#spd'); e.onpointerdown = () => snap(); e.oninput = () => { $('#spdo').textContent = (+e.value).toFixed(2) + 'x'; }; e.onchange = () => { Model.Ops.setSpeed(P, c, +e.value); changed(); };
    $$('[data-v]', el).forEach(b => b.onclick = () => { snap(); Model.Ops.setSpeed(P, c, +b.dataset.v); changed(); });
  };
  PANELS.vol = el => {
    const c = selClip(); el.innerHTML = `<h4>Volume</h4>${slider('vl', 'Volume', 0, 2, 0.01, c.vol, pct)}<div class="chips"><button class="chip ${c.muted ? 'on' : ''}" id="mut">Mute</button></div>${slider('fi', 'Fade in', 0, 5, 0.1, c.ain && c.kind === 'audio' ? c.ain.d : 0, v => v.toFixed(1) + 's')}${slider('fo', 'Fade out', 0, 5, 0.1, c.aout && c.kind === 'audio' ? c.aout.d : 0, v => v.toFixed(1) + 's')}`;
    bind('vl', v => c.vol = v, pct); $('#mut').onclick = () => { snap(); c.muted = !c.muted; changed(); };
    if (c.kind === 'audio') { bind('fi', v => c.ain = v > 0 ? { id: 'fade', d: v } : null, v => v.toFixed(1) + 's'); bind('fo', v => c.aout = v > 0 ? { id: 'fade', d: v } : null, v => v.toFixed(1) + 's'); } else { $('#fi').parentNode.hidden = true; $('#fo').parentNode.hidden = true; }
  };
  PANELS.markers = el => {
    el.innerHTML = `<h4>Markers <button class="btn small fill" id="madd">Add at playhead</button></h4>${P.markers.length ? P.markers.map((m, i) => `<div class="row" style="margin:0 0 6px;flex-wrap:nowrap"><button class="sw" data-c="${i}" style="background:${m.color}" aria-label="Change colour"></button><input class="fld" data-l="${i}" value="${esc(m.label)}" style="margin:0;flex:1"><button class="btn small" data-g="${i}">${tcode(m.t)}</button><button class="ibtn" data-d="${i}" aria-label="Delete marker">${svg('trash')}</button></div>`).join('') : '<div class="empty">No markers yet. Markers help you find frames: tap the flag next to the time.</div>'}`;
    const cols = ['#ff4d5e', '#ffd400', '#4cc38a', '#4da3ff', '#c27bff'];
    $('#madd').onclick = () => { snap(); P.markers.push({ t: Model.frame(P, E.t), label: 'Mark ' + (P.markers.length + 1), color: cols[P.markers.length % cols.length] }); P.markers.sort((a, b) => a.t - b.t); changed(); };
    $$('[data-g]', el).forEach(b => b.onclick = () => { E.seek(P.markers[+b.dataset.g].t); centerOn(); });
    $$('[data-d]', el).forEach(b => b.onclick = () => { snap(); P.markers.splice(+b.dataset.d, 1); changed(); });
    $$('[data-c]', el).forEach(b => b.onclick = () => { snap(); const m = P.markers[+b.dataset.c]; m.color = cols[(cols.indexOf(m.color) + 1) % cols.length]; changed(); });
    $$('[data-l]', el).forEach(i => i.onchange = () => { P.markers[+i.dataset.l].label = i.value; light(); });
  };
  PANELS.canvas = el => {
    el.innerHTML = `<h4>Canvas</h4><div class="chips">${Object.keys(Model.RATIOS).map(r => `<button class="chip ${P.ratio === r ? 'on' : ''}" data-r="${r}">${r}</button>`).join('')}</div><p style="color:var(--ink2);font-size:.8rem;margin:0">Changes the shape of the whole video. Clips stay in place and are fitted again.</p>`;
    $$('[data-r]', el).forEach(b => b.onclick = () => { snap(); P.ratio = b.dataset.r; E.setSize(P.ratio); changed(); });
  };
  PANELS.template = el => {
    const miss = missingList().length;
    el.innerHTML = `<h4>Template</h4><div class="row"><button class="btn" id="tsave">Save as template</button><button class="btn" id="topen">Open a template</button>${miss ? `<button class="btn fill" id="trel">Relink ${miss} missing file${miss > 1 ? 's' : ''}</button>` : ''}</div><p style="color:var(--ink2);font-size:.8rem;margin:8px 0 0">A template keeps your clips, text, effects, transitions and keyframes, without the videos. Opening one asks you to pick your own footage. It also opens CapCut draft files (draft_content.json, or a zip that holds one).</p>`;
    $('#tsave').onclick = () => {
      const data = JSON.stringify(Importer.toTemplate(P)), b64 = btoa(unescape(encodeURIComponent(data))), name = (P.name || 'project').replace(/[^A-Za-z0-9_-]+/g, '_') + '.clinedit.json';
      if (window.Native && N.saveFile) toast(N.saveFile(b64, name, 'application/json', 'doc') ? 'Saved ' + name + ' to Downloads/Clinedit' : 'Could not save the template'); else { const a = document.createElement('a'); a.href = 'data:application/json;base64,' + b64; a.download = name; a.click(); }
    };
    $('#topen').onclick = () => importTemplate(); const r = $('#trel'); if (r) r.onclick = relinkDialog;
  };

  /* ---------- AI panel ---------- */
  PANELS.ai = el => {
    const keyHint = AI.hasAI() ? '' : '<div class="card hint" style="margin:0 0 10px"><span>These tools need an API key.</span><button class="btn small fill" id="gokey">Add key</button></div>';
    el.innerHTML = `<h4>AI tools</h4>${keyHint}<div class="row" style="margin:0 0 8px"><button class="btn" id="acap">Captions</button><button class="btn" id="afix">Fix captions</button><button class="btn" id="awr">Writer</button></div>
      <textarea class="fld" id="abrief" rows="2" placeholder="Auto edit: describe the video, for example: fast travel reel, upbeat, with punchy cuts"></textarea><button class="btn fill" id="aedit" style="width:100%">Auto edit</button>
      <div class="status" id="ast" style="margin-top:8px"></div><div id="aout"></div>`;
    const st = (m, cls) => { const s = $('#ast'); if (s) { s.textContent = m; s.className = 'status ' + (cls || ''); } };
    const run = async (label, fn) => {
      const bs = $$('button', el); bs.forEach(b => b.disabled = true); st(label + '…');
      try { await fn(); } catch (e) { st(e.message || 'Something went wrong', 'bad'); } finally { bs.forEach(b => { if (b.isConnected) b.disabled = false; }); }
    };
    const g = $('#gokey'); if (g) g.onclick = () => { E.pause(); Store.putProject(P); back = () => openProject(P); settings(); };
    $('#acap').onclick = () => run('Making captions', async () => {
      let c = selClip(); if (!c || (c.kind !== 'video' && c.kind !== 'audio')) { const v = Model.trackOf(P, 'V1').clips.filter(x => x.kind === 'video'); c = v.length === 1 ? v[0] : null; }
      if (!c) throw new Error('Select the video or audio clip to caption first.');
      snap(); const n = await AI.captions(P, c, (i, t) => st('Making captions, part ' + i + ' of ' + t + '…')); changed(); st('Added ' + n + ' caption' + (n === 1 ? '' : 's') + ' on the text track.', 'good');
    });
    $('#afix').onclick = () => run('Fixing captions', async () => { snap(); const n = await AI.fixCaptions(P); changed(); st('Checked ' + n + ' captions.', 'good'); });
    $('#awr').onclick = () => run('Writing', async () => { const t = await AI.writer(P); st('', ''); $('#aout').innerHTML = `<pre class="out">${esc(t)}</pre><button class="btn small" id="acp" style="margin-top:6px">Copy</button>`; $('#acp').onclick = () => copyText(t); });
    $('#aedit').onclick = () => run('Planning the edit', async () => { const b = $('#abrief').value.trim(); if (!b) throw new Error('Describe the video first.'); snap(); const r = await AI.autoEdit(P, b); changed(); st('Edited ' + r.changed + ' clip' + (r.changed === 1 ? '' : 's') + '.' + (r.note ? ' Music idea: ' + r.note : ''), 'good'); });
  };

  /* ---------- relink missing media ---------- */
  const missingList = () => { const ids = new Set(); Model.allClips(P).forEach(c => { if (c.media && Store.media[c.media] && Store.media[c.media].missing) ids.add(c.media); }); return Array.from(ids).map(id => Store.media[id]); };
  function relinkDialog() {
    const ms = missingList(); if (!ms.length) { layer.innerHTML = ''; toast('All media is linked'); return; }
    layer.innerHTML = `<div class="over"><div class="box"><h4 style="margin:0 0 6px">Find your media</h4><p style="color:var(--ink2);font-size:.84rem;margin:0 0 8px">This project needs these files. Choose them from your phone. Files are matched by name.</p><div style="max-height:34vh;overflow:auto;margin:0 0 10px">${ms.map(m => `<div style="padding:6px 0;border-bottom:1px solid var(--line)"><b style="font-size:.86rem">${esc(m.name)}</b> <small style="color:var(--ink2)">${m.kind}</small></div>`).join('')}</div><div class="row"><button class="btn fill" id="rpick" style="flex:1">Choose files</button><button class="btn" id="rdone" style="flex:1">Later</button></div></div></div>`;
    $('#rdone').onclick = () => { layer.innerHTML = ''; };
    $('#rpick').onclick = () => pickFiles('video/*,image/*,audio/*', true, async files => {
      const left = ms.slice(); let linked = 0; snap();
      for (let i = 0; i < files.length; i++) {
        toast('Importing ' + (i + 1) + ' of ' + files.length); let nm; try { nm = await Store.addFile(files[i]); } catch (e) { continue; }
        const base = n => n.toLowerCase().replace(/\.[^.]+$/, ''); let k = left.findIndex(m => m.name.toLowerCase() === files[i].name.toLowerCase());
        if (k < 0) k = left.findIndex(m => base(m.name) === base(files[i].name)); if (k < 0) k = left.findIndex(m => m.kind === nm.kind); if (k < 0) continue;
        const old = left.splice(k, 1)[0]; Model.allClips(P).forEach(c => { if (c.media === old.id) { c.media = nm.id; if (c.kind !== 'text' && c.kind !== 'audio') c.kind = nm.kind === 'image' ? 'image' : 'video'; c.name = nm.name; } }); delete Store.media[old.id]; linked++;
      }
      changed(); E.disposeAll(); toast('Linked ' + linked + ' file' + (linked === 1 ? '' : 's')); relinkDialog();
    });
  }

  /* ---------- export ---------- */
  const blobB64 = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(b); });
  function exportDialog() {
    E.pause(); if (!E.dur) { toast('Add something to the timeline first'); return; }
    layer.innerHTML = `<div class="over"><div class="box"><h4 style="margin:0 0 10px">Export video</h4>
      <div class="sl"><label>Size</label><select class="fld" id="xq" style="margin:0"><option value="1280">720p (faster)</option><option value="1920">1080p</option></select></div>
      <div class="sl"><label>Frames</label><select class="fld" id="xf" style="margin:0"><option value="24">24 per second</option><option value="30" selected>30 per second</option><option value="60">60 per second</option></select></div>
      <p style="color:var(--ink2);font-size:.8rem;margin:6px 0 12px">The video plays once while it is recorded (about ${dur(E.dur)}). Keep the screen on and stay in the app.</p>
      <div class="row"><button class="btn fill" id="xgo" style="flex:1">Start</button><button class="btn" id="xno" style="flex:1">Cancel</button></div></div></div>`;
    $('#xno').onclick = () => { layer.innerHTML = ''; }; $('#xgo').onclick = () => runExport(+$('#xq').value, +$('#xf').value);
  }
  async function runExport(long, fps) {
    layer.innerHTML = `<div class="over"><div class="box"><h4 style="margin:0">Exporting</h4><div class="prog"><i id="xbar"></i></div><div id="xlab" style="color:var(--ink2);font-size:.85rem">Starting</div><button class="btn red" id="xcan" style="width:100%;margin-top:12px">Cancel</button></div></div>`;
    $('#xcan').onclick = () => { E.cancel = true; $('#xlab').textContent = 'Stopping'; };
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12); let h = 0, blobs = [], ext = 'mp4', mime = 'video/mp4', name = '';
    const onChunk = async blob => {
      if (window.Native && N.fileOpen) {
        if (!h) { mime = (blob.type || 'video/mp4').split(';')[0]; ext = /mp4/.test(mime) ? 'mp4' : 'webm'; name = 'clinedit_' + stamp + '.' + ext; h = N.fileOpen(name, mime, 'video'); if (!h) throw new Error('Could not create the file'); }
        for (let o = 0; o < blob.size; o += 786432) if (!N.fileWrite(h, await blobB64(blob.slice(o, o + 786432)))) throw new Error('Could not write the file');
      } else blobs.push(blob);
    };
    try {
      const r = await E.exportVideo({ long, fps, onChunk, onProgress: p => { const b = $('#xbar'); if (b) b.style.width = (p * 100).toFixed(0) + '%'; const l = $('#xlab'); if (l && !E.cancel) l.textContent = Math.round(p * 100) + '% of ' + dur(E.dur); } });
      if (h) { const ok = N.fileClose(h, !r.cancelled); toast(r.cancelled ? 'Export cancelled' : ok ? 'Saved ' + name + ' to Movies/Clinedit' : 'Could not finish the file'); }
      else if (!r.cancelled) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(blobs, { type: r.mime })); a.download = 'clinedit_' + stamp + '.' + (/mp4/.test(r.mime) ? 'mp4' : 'webm'); a.click(); toast('Export finished'); }
    } catch (e) { if (h) N.fileClose(h, false); toast(e.message || 'Export failed'); }
    layer.innerHTML = ''; renderTL(); updTime();
  }

  /* ---------- system ---------- */
  window.__back = () => {
    if (layer.firstChild) { if (!$('#xcan')) layer.innerHTML = ''; return true; }
    if (view === 'editor') { if (tool) { tool = null; renderTools(); refreshPanel(); return true; } if (sel) { sel = null; renderTL(); renderTools(); refreshPanel(); return true; } const b = $('#bback'); if (b) b.click(); return true; }
    if (view === 'settings') { (back || home)(); return true; }
    if (view === 'help') { const b = $('#hback'); if (b) b.click(); return true; }
    return false;
  };
  try { N.setBars('#0f1115', true); } catch (e) {}
  window.addEventListener('beforeunload', () => { if (P) Store.putProject(P); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && E && E.playing && !E.exporting) E.pause(); if (document.hidden && P && view === 'editor') Store.putProject(P); });
  home();
})();
