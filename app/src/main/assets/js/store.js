/* Storage: imported media and projects live in IndexedDB so they are still there next time the app opens. */
(function () {
  'use strict';
  let db = null;
  const open = () => db ? Promise.resolve(db) : new Promise((res, rej) => {
    const r = indexedDB.open('clinedit', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('media', { keyPath: 'id' }); d.createObjectStore('projects', { keyPath: 'id' }); };
    r.onsuccess = () => { db = r.result; res(db); };
    r.onerror = () => rej(r.error);
  });
  const tx = (store, mode, fn) => open().then(d => new Promise((res, rej) => {
    const t = d.transaction(store, mode), s = t.objectStore(store), q = fn(s);
    t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  }));

  const media = {};   // id -> {id,name,kind,dur,w,h,thumb,url,blob,missing}
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const timeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);
  const once = (el, ev) => new Promise((res, rej) => { el.addEventListener(ev, res, { once: true }); el.addEventListener('error', () => rej(new Error('Could not read the file')), { once: true }); });

  function thumbOf(src, sw, sh) {
    const w = 160, h = Math.max(1, Math.round(160 * sh / sw)), c = document.createElement('canvas'); c.width = w; c.height = Math.min(h, 160);
    try { c.getContext('2d').drawImage(src, 0, 0, w, c.height); return c.toDataURL('image/jpeg', 0.7); } catch (e) { return ''; }
  }

  async function probe(file) {
    const kind = (file.type || '').startsWith('video') ? 'video' : (file.type || '').startsWith('audio') ? 'audio' : (file.type || '').startsWith('image') ? 'image' : null;
    if (!kind) throw new Error('Unsupported file: ' + file.name);
    const url = URL.createObjectURL(file);
    try {
      if (kind === 'image') {
        const img = new Image(); img.src = url; await timeout(img.decode(), 10000, 'Image took too long to load');
        return { kind, dur: 5, w: img.naturalWidth, h: img.naturalHeight, thumb: thumbOf(img, img.naturalWidth, img.naturalHeight) };
      }
      const el = document.createElement(kind === 'video' ? 'video' : 'audio'); el.preload = 'metadata'; el.muted = true; el.src = url;
      await timeout(once(el, 'loadedmetadata'), 15000, 'Could not read ' + file.name);
      const dur = isFinite(el.duration) ? el.duration : 0;
      if (kind === 'audio') return { kind, dur, w: 0, h: 0, thumb: '' };
      const w = el.videoWidth, h = el.videoHeight; let thumb = '';
      try { el.currentTime = Math.min(0.5, dur / 2); await timeout(once(el, 'seeked'), 8000, 'seek'); thumb = thumbOf(el, w, h); } catch (e) {}
      return { kind, dur, w, h, thumb };
    } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }

  async function addFile(file) {
    const info = await probe(file);
    const rec = { id: uid(), name: file.name, kind: info.kind, dur: info.dur, w: info.w, h: info.h, thumb: info.thumb, blob: file, added: Date.now(), size: file.size };
    await tx('media', 'readwrite', s => s.put(rec));
    media[rec.id] = Object.assign({}, rec, { url: URL.createObjectURL(file) });
    return media[rec.id];
  }
  async function loadAll() {
    const all = await tx('media', 'readonly', s => s.getAll());
    (all || []).forEach(r => { if (!media[r.id]) media[r.id] = Object.assign({}, r, { url: URL.createObjectURL(r.blob) }); });
    return media;
  }
  const delMedia = id => { const m = media[id]; if (m && m.url) URL.revokeObjectURL(m.url); delete media[id]; return tx('media', 'readwrite', s => s.delete(id)); };
  const putProject = p => tx('projects', 'readwrite', s => s.put(JSON.parse(JSON.stringify(p))));
  const getProject = id => tx('projects', 'readonly', s => s.get(id));
  const allProjects = () => tx('projects', 'readonly', s => s.getAll()).then(a => a || []);
  const delProject = id => tx('projects', 'readwrite', s => s.delete(id));
  /* a placeholder for media a template needs but the phone does not have yet */
  const addMissing = (name, kind, dur, w, h) => { const id = 'm_' + uid(); media[id] = { id, name, kind, dur: dur || 5, w: w || 0, h: h || 0, thumb: '', missing: true, url: '' }; return media[id]; };

  window.Store = { media, addFile, loadAll, delMedia, putProject, getProject, allProjects, delProject, addMissing, uid };
})();
