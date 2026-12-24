/* Shared helpers: formatting, icons, the drawn basemap and its labels. */
window.CS = (() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nfi = n => Math.round(n).toLocaleString('en-IN');
const pct = v => v == null ? 'n/a' : (v * 100).toFixed(v > 0 && v < 0.095 ? 1 : 0) + '%';
// Indian units: lakh from one lakh up, crore from one crore up
const people = n => { const a = Math.abs(n); if (a >= 1e7) return (n / 1e7).toFixed(2).replace(/\.?0+$/, '') + ' crore'; if (a >= 1e5) return (n / 1e5).toFixed(a >= 1e6 ? 1 : 2).replace(/\.?0+$/, '') + ' lakh'; return nfi(Math.round(n / 100) * 100); };
const cssv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const D = {}, cache = {};
// A data file beside the page. When the engine serves the page and lets this visitor in, it hands out its own fuller copy instead.
const load = name => cache[name] || (cache[name] = internal && (engine.data || []).includes(name) ? api('data/' + name) : fetch('data/' + name + '.json').then(r => { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json(); }));
// the published copy of a snapshot, whoever is looking: a screen that draws only what is published reads this one. An engine
// that has let the visitor in makes it from the results it holds now, which may rest on files of the city's own.
const absent = name => new Error('These results are not in this build yet (' + name + ').');
const pubs = {}, pub = name => pubs[name] || (pubs[name] = (internal && engine.cuts ? api('cut/' + name).catch(e => { throw e.status === 404 ? absent(name) : e; }) : fetch('data/' + name + '.json').then(r => { if (!r.ok) throw absent(name); return r.json(); })).catch(e => { delete pubs[name]; throw e; }));
// what has to be read again once an engine has let the visitor in
const entered = [], onEnter = f => entered.push(f);
const hav = (la1, lo1, la2, lo2) => { const p = Math.PI / 180, a = Math.sin((la2 - la1) * p / 2) ** 2 + Math.cos(la1 * p) * Math.cos(la2 * p) * Math.sin((lo2 - lo1) * p / 2) ** 2; return 2 * 6371.0088 * Math.asin(Math.sqrt(a)); };

const P = {
  home: '<path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/><path d="M10 19v-5h4v5"/>',
  decide: '<circle cx="6" cy="6" r="2.2"/><circle cx="18" cy="18" r="2.2"/><path d="M6 8.2v4.3a3.5 3.5 0 0 0 3.5 3.5h6.3"/><path d="M14 6h6M17 3v6"/>',
  explore: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
  live: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
  evidence: '<path d="M12 3l7 3v5.5c0 4.3-2.9 7.6-7 9.5-4.1-1.9-7-5.2-7-9.5V6l7-3z"/><path d="M8.8 12.2l2.2 2.2 4.2-4.6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.6 2.4c-.8.5-1.2 1-1.2 2"/><path d="M12 17h.01"/>',
  plan: '<path d="M4 7h9M19 7h1M4 17h3M13 17h7"/><circle cx="16" cy="7" r="2.2"/><circle cx="10" cy="17" r="2.2"/>',
  rank: '<rect x="4" y="11" width="4" height="9" rx="1"/><rect x="10" y="4" width="4" height="16" rx="1"/><rect x="16" y="14" width="4" height="6" rx="1"/>',
  site: '<path d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/>',
  gaps: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.6"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  metro: '<rect x="6" y="3" width="12" height="13" rx="3"/><path d="M6 10h12M9 20l1.5-4M15 20l-1.5-4"/><path d="M9.5 13.2h.01M14.5 13.2h.01"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', chev: '<path d="M6 9l6 6 6-6"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  left: '<path d="M14.5 6l-6 6 6 6"/>', right: '<path d="M9.5 6l6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', reset: '<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4.5h4.5"/>',
  note: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>', print: '<path d="M7 8V3h10v5"/><rect x="4" y="8" width="16" height="9" rx="2"/><path d="M7 14h10v7H7z"/>',
  signals: '<rect x="8" y="2.5" width="8" height="19" rx="3"/><circle cx="12" cy="7" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="17" r="1.6"/>',
  sim: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5l5.5 3.5-5.5 3.5z"/>',
  projects: '<path d="M3 6h8M7 12h9M12 18h9"/>',
  demand: '<circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="12" cy="19" r="2"/><path d="M7 6h10M6.2 7.6l4.8 9.6M17.8 7.6L13 17.2"/>',
  monsoon: '<path d="M7 15a4 4 0 0 1 .5-8 5.5 5.5 0 0 1 10.6 1.5A3.3 3.3 0 0 1 17.5 15z"/><path d="M9 18l-1 3M13 18l-1 3M17 18l-1 3"/>',
  roads: '<path d="M8 3L5 21M16 3l3 18"/><path d="M12 4v3M12 10.5v3M12 17v3"/>',
  safety: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
  buses: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l4-5"/><path d="M4 19h16"/>',
  siting: '<path d="M4 21V9l6-4v16M10 21V11l6-3v13M3 21h18"/><path d="M19 8V4M17 6h4"/>',
  ask: '<path d="M5 5h14v11H10l-4 3.5V16H5z"/><path d="M9 9.5h6M9 12.5h4"/>',
  play: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  pen: '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z"/>', bus: '<rect x="5" y="4" width="14" height="13" rx="3"/><path d="M5 11h14M8 20v-3M16 20v-3"/><path d="M8.5 14h.01M15.5 14h.01"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'
};
const icon = (n, size = 20) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

// ---------------------------------------------------------------- drawn basemap
const MAP_CREDIT = 'OpenStreetMap, DataMeet, India_GTFS, MCGM';          // what these maps are drawn from, named on each
const BASE = { sea: '#cfe0ec', land: '#f4f2ec', park: '#d6e7ce', lake: '#b3d1e8', road: '#ffffff', casing: '#cfc9b9', rail: '#55626f' };
function addBase(map, o = {}) {
  const b = D.base; if (!b || !window.L) return null;
  map.getContainer().style.background = BASE.sea;
  const mk = (n, z) => { const p = map.getPane(n) || map.createPane(n); p.style.zIndex = z; p.style.pointerEvents = 'none'; return L.canvas({ pane: n, padding: 0.3 }); };
  const rLand = mk('cs-land', 300), rRoad = mk('cs-road', 404), f0 = b.frame, ll = g => g.map(r => r.map(p => [p[1] >= f0[3] - 1e-4 ? 20.3 : p[1] <= f0[1] + 1e-4 ? 18.1 : p[1], p[0] >= f0[2] - 1e-4 ? 74.3 : p[0]]));
  for (const g of b.land) L.polygon(ll(g), { renderer: rLand, stroke: true, color: '#b9c9d6', weight: 0.8, fillColor: BASE.land, fillOpacity: 1, interactive: false }).addTo(map);
  for (const g of b.park) L.polygon(ll(g), { renderer: rLand, stroke: false, fillColor: BASE.park, fillOpacity: 1, interactive: false }).addTo(map);
  for (const g of b.lakes) L.polygon(ll(g), { renderer: rLand, stroke: false, fillColor: BASE.lake, fillOpacity: 1, interactive: false }).addTo(map);
  const dec = d => { const pts = []; let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; pts.push([y / 1e5, x / 1e5]); } return pts; };
  const roads = L.layerGroup();
  for (const r of b.roads) { const pts = dec(r[1]); if (r[0] === 1) L.polyline(pts, { renderer: rRoad, color: BASE.casing, weight: 3, opacity: 0.55, interactive: false }).addTo(roads); }
  for (const r of b.roads) L.polyline(dec(r[1]), { renderer: rRoad, color: BASE.road, weight: r[0] === 1 ? 1.8 : 0.9, opacity: r[0] === 1 ? 0.95 : 0.8, interactive: false }).addTo(roads);
  roads.addTo(map);
  if (o.rail !== false) load('rail').then(r => { for (const k in r.lines) for (const c of r.lines[k]) { L.polyline(c, { renderer: rRoad, color: BASE.rail, weight: 2.2, opacity: 0.9, interactive: false }).addTo(map); L.polyline(c, { renderer: rRoad, color: '#ffffff', weight: 1, opacity: 0.9, dashArray: '5 6', interactive: false }).addTo(map); } });
  map.setMaxBounds([[18.8, 72.307], [19.42, 73.45]]);
  const lab = labels(map, b.labels);
  return { roads, labels: lab };
}
// place labels: ranked, with simple collision avoidance, redrawn after each move
function labels(map, list) {
  const pane = map.getPane('cs-label') || map.createPane('cs-label'); pane.style.zIndex = 440; pane.style.pointerEvents = 'none';
  const minZoom = [0, 10.5, 12, 13.2], state = { placed: [] };
  const draw = () => {
    const z = map.getZoom(), sz = map.getSize(), boxes = [], out = []; state.placed = [];
    for (const L_ of list.slice().sort((a, b) => a[4] - b[4])) {
      if (z < minZoom[L_[4]]) continue;
      const cp = map.latLngToContainerPoint([L_[2], L_[3]]); if (cp.x < -40 || cp.y < -10 || cp.x > sz.x + 40 || cp.y > sz.y + 10) continue;
      const big = L_[1] === 'r' || L_[1] === 'w' || L_[1] === 'p', w = L_[0].length * (big ? 6.9 : 5.9) + 8, h = 15, bx = [cp.x - w / 2, cp.y - h / 2, cp.x + w / 2, cp.y + h / 2];
      if (boxes.some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) continue;
      boxes.push(bx); const lp = map.latLngToLayerPoint([L_[2], L_[3]]);
      out.push(`<span class="ml ml-${L_[1]}" style="left:${Math.round(lp.x)}px;top:${Math.round(lp.y)}px">${esc(L_[0])}</span>`); state.placed.push({ t: L_[0], k: L_[1], x: cp.x, y: cp.y });
    }
    pane.innerHTML = out.join('');
  };
  map.on('moveend zoomend resize', draw); map.on('zoomstart', () => { pane.innerHTML = ''; }); draw();
  state.draw = draw; return state;
}
// one flat image of the map: every canvas layer in stacking order, then the labels that show, then the names a screen has
// put by its own marks (.nm, one line each)
function snapshot(map, lab) {
  const c = map.getContainer(), r = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), out = document.createElement('canvas');
  out.width = Math.round(r.width * dpr); out.height = Math.round(r.height * dpr); const ctx = out.getContext('2d'); ctx.scale(dpr, dpr); ctx.fillStyle = BASE.sea; ctx.fillRect(0, 0, r.width, r.height);
  const zi = e => parseInt(getComputedStyle(e.parentElement).zIndex, 10) || 0;
  for (const cv of $$('canvas', c).sort((a, b) => zi(a) - zi(b))) { const q = cv.getBoundingClientRect(); try { ctx.drawImage(cv, q.left - r.left, q.top - r.top, q.width, q.height); } catch (e) {} }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; const own = (map.getPane('cs-label') || {}).children || [], off = e => e && e.style.visibility === 'hidden';
  if (lab) { for (const [i, p] of lab.placed.entries()) { if (off(own[i])) continue; ctx.font = (p.k === 'r' ? '700 10px ' : p.k === 'w' || p.k === 'p' ? 'italic 11px ' : '10.5px ') + 'IBM Plex Sans, sans-serif'; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3; ctx.strokeText(p.t, p.x, p.y); ctx.fillStyle = p.k === 'w' ? '#4a7da6' : p.k === 'p' ? '#4b7a52' : p.k === 'r' ? '#5a6672' : '#3d4a57'; ctx.fillText(p.t, p.x, p.y); } }
  for (const e of $$('.nm', c)) { if (off(e)) continue; const q = e.getBoundingClientRect(), x = (q.left + q.right) / 2 - r.left, y = (q.top + q.bottom) / 2 - r.top; ctx.font = '600 12px IBM Plex Sans, sans-serif'; ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 3.5; ctx.strokeText(e.textContent, x, y); ctx.fillStyle = '#0f1c2e'; ctx.fillText(e.textContent, x, y); }
  try { return out.toDataURL('image/png'); } catch (e) { return null; }
}
// one layer of a grid of water depths as a picture: two bits a cell, dry or one of three bands
const WATER = ['#8dbdf2', '#1c62bd', '#0b2a66'];
function depthPicture(G, layer) {
  const n = G.nx * G.ny, raw = atob(layer), cv = document.createElement('canvas'), rgb = WATER.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))); cv.width = G.nx; cv.height = G.ny;
  const ctx = cv.getContext('2d'), im = ctx.createImageData(G.nx, G.ny);
  for (let i = 0; i < n; i++) { const b = (raw.charCodeAt(i >> 2) >> (6 - 2 * (i & 3))) & 3; if (!b) continue; const c = rgb[b - 1], o = i * 4; im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 240; }
  ctx.putImageData(im, 0, 0); return cv;
}
// ---------------------------------------------------------------- a side panel that drags and folds
// view: a screen with its side panel first and a map beside it. prop: the custom property on the page's root that holds the
// panel's width. key: where this browser keeps that width. A script in the page's head puts both the width and the fold back
// before anything is drawn, and the style sheet holds the width between its limits when the window is smaller than it was.
// After a change the view gets a 'cs-side' event, at most one a frame, so that its map can take its new size.
const SIDE = { least: 300, most: 720, share: 0.6, step: 16, leap: 64 };
function splitter(view, prop, key) {
  if (!view) return null;
  const root = document.documentElement, panel = view.firstElementChild, fold = key.replace('side', 'fold'), cls = fold.slice(3), bar = document.createElement('div'), tab = document.createElement('button');
  const keep = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };
  const folded = () => root.classList.contains(cls), width = () => Math.round(panel.getBoundingClientRect().width), most = () => Math.max(SIDE.least, Math.floor(Math.min(SIDE.most, view.clientWidth * SIDE.share)));
  let frame = 0, grab = null;
  const now = () => { cancelAnimationFrame(frame); frame = 0; view.dispatchEvent(new Event('cs-side')); }, tell = () => { if (!frame) frame = requestAnimationFrame(now); };
  const read = () => { if (!view.clientWidth || folded()) return; bar.setAttribute('aria-valuemin', SIDE.least); bar.setAttribute('aria-valuemax', most()); bar.setAttribute('aria-valuenow', Math.min(most(), width())); };
  const size = w => { root.style.setProperty(prop, Math.round(Math.min(most(), Math.max(SIDE.least, w))) + 'px'); read(); tell(); };
  const save = () => { const w = parseInt(root.style.getPropertyValue(prop), 10); if (w) keep(key, w); };          // the width that was chosen, also where a small window shows less of it
  const reset = () => { root.style.removeProperty(prop); keep(key, null); read(); tell(); };
  const face = () => { const f = folded(); tab.innerHTML = f ? icon('right', 15) + '<span>Show panel</span>' : icon('left', 16); tab.setAttribute('aria-expanded', !f); if (f) { tab.removeAttribute('aria-label'); tab.title = ''; } else { tab.setAttribute('aria-label', 'Hide panel'); tab.title = 'Hide panel'; } };
  const open = on => { root.classList.toggle(cls, !on); keep(fold, on ? null : '1'); face(); read(); tell(); };
  view.classList.add('sp'); bar.className = 'sp-bar'; tab.className = 'sp-tab'; tab.type = 'button';
  for (const [k, v] of [['role', 'separator'], ['tabindex', '0'], ['aria-orientation', 'vertical'], ['aria-label', 'Drag to resize the panel'], ['aria-controls', panel.id], ['title', 'Drag to resize the panel. Double-click to reset it.']]) bar.setAttribute(k, v);
  tab.setAttribute('aria-controls', panel.id); panel.after(bar, tab);
  bar.onpointerdown = e => { if (e.button) return; grab = e.clientX - panel.getBoundingClientRect().right; bar.setPointerCapture(e.pointerId); view.classList.add('sizing'); };
  bar.onpointermove = e => { if (grab != null) size(e.clientX - grab - panel.getBoundingClientRect().left); };
  bar.onpointerup = bar.onpointercancel = bar.onlostpointercapture = () => { if (grab == null) return; grab = null; view.classList.remove('sizing'); save(); now(); };
  bar.ondblclick = reset;
  bar.onkeydown = e => { if (e.altKey || e.ctrlKey || e.metaKey) return; const by = e.shiftKey ? SIDE.leap : SIDE.step, to = { ArrowLeft: width() - by, ArrowRight: width() + by, Home: SIDE.least, End: most() }[e.key];
    if (e.key === 'Enter') { e.preventDefault(); reset(); } else if (to != null) { e.preventDefault(); size(to); save(); } };
  // the second click of a double-click must not land on what has just come to stand under the pointer
  let still = 0; tab.onclick = () => { open(folded()); view.classList.add('turning'); clearTimeout(still); still = setTimeout(() => view.classList.remove('turning'), 400); };
  face(); if (window.ResizeObserver) { const o = new ResizeObserver(read); o.observe(view); o.observe(panel); }
  return { open, get folded() { return folded(); } };
}
// the engine, when it is the one serving this page. CS.engine is null until asked, then false or its health reply.
let engine = null, internal = false;
const held = k => { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } };
const hold = (k, v) => { try { if (v) sessionStorage.setItem(k, v); else sessionStorage.removeItem(k); } catch (e) {} };
// what a call to the engine carries, kept for this browser tab only: a signed-in person's session, or a key typed in
function auth() { const h = {}, key = held('cs-api-key'), tok = held('cs-session'); if (key) h['X-API-Key'] = key; if (tok) h.Authorization = 'Bearer ' + tok; return h; }
async function api(path, o = {}) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), o.ms || 20000), tok = held('cs-session');
  try { const r = await fetch('api/' + path, { method: o.body ? 'POST' : 'GET', headers: Object.assign(o.body ? { 'Content-Type': 'application/json' } : {}, auth()), body: o.body ? JSON.stringify(o.body) : undefined, signal: c.signal });
    if (!r.ok) { let m = 'HTTP ' + r.status; try { m = (await r.json()).detail || m; } catch (e) {} if (r.status === 401 && tok) { hold('cs-session', ''); hold('cs-who', ''); } const err = new Error(m); err.status = r.status; throw err; } return o.text ? await r.text() : await r.json(); }
  catch (e) { if (e.status) throw e; throw new Error(e.name === 'AbortError' ? 'the engine took too long' : (e.message || 'failed')); }
  finally { clearTimeout(t); }
}
// a person on the engine's list signs in with their own name; the session ends when they sign out, when it runs out,
// or when whoever runs the engine takes them off the list
async function signIn(name, password) { const r = await api('sign-in', { body: { name, password } }); hold('cs-session', r.token); hold('cs-who', r.name); return r; }
async function signOut() { try { await api('sign-out', { body: {} }); } catch (e) {} hold('cs-session', ''); hold('cs-who', ''); }
async function findEngine() { try { const h = await api('health', { ms: 4000 }); engine = h && h.engine ? h : false; } catch (e) { engine = false; } return engine; }
// The engine keeps further pages for the people it lets in. This page holds none of them: it asks the engine for the
// list and runs what comes back. Returns true when they are in place, false when there is no engine or it wants a key.
async function loadInternal() {
  if (internal || !engine || !engine.internal) return internal;
  let list; try { list = await api('internal/files'); } catch (e) { if (e.status === 401) return false; throw e; }
  const css = await Promise.all((list.css || []).map(f => api('internal/file/' + f, { text: true }))), js = await Promise.all((list.js || []).map(f => api('internal/file/' + f, { text: true })));
  internal = true; document.body.dataset.internal = '1'; engine.data = list.data || []; engine.published = list.published || []; engine.ask = !!list.ask; engine.cuts = !!list.cuts; engine.shown = list.shown || null;
  for (const name of engine.data) delete cache[name];
  if (engine.cuts) { for (const name in pubs) delete pubs[name]; entered.forEach(f => f()); }
  css.forEach(t => { const st = document.createElement('style'); st.textContent = t; document.head.appendChild(st); });
  js.forEach((t, i) => { const sc = document.createElement('script'); sc.textContent = t + '\n//# sourceURL=internal/' + list.js[i]; document.head.appendChild(sc); });
  return true;
}
return { $, $$, esc, nfi, pct, people, cssv, D, load, pub, onEnter, hav, icon, addBase, snapshot, depthPicture, splitter, BASE, WATER, MAP_CREDIT, api, auth, signIn, signOut, findEngine, loadInternal, get engine() { return engine; }, get internal() { return internal; }, get who() { return held('cs-who'); } };
})();
