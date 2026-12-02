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
const load = name => cache[name] || (cache[name] = fetch('data/' + name + '.json').then(r => { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json(); }));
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
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', reset: '<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4.5h4.5"/>',
  note: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>', print: '<path d="M7 8V3h10v5"/><rect x="4" y="8" width="16" height="9" rx="2"/><path d="M7 14h10v7H7z"/>',
  pen: '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z"/>', bus: '<rect x="5" y="4" width="14" height="13" rx="3"/><path d="M5 11h14M8 20v-3M16 20v-3"/><path d="M8.5 14h.01M15.5 14h.01"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'
};
const icon = (n, size = 20) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;
const logo = (size = 28) => `<svg viewBox="0 0 28 28" width="${size}" height="${size}" aria-hidden="true"><rect width="28" height="28" rx="7" fill="#f0562b"/><circle cx="14" cy="18.5" r="2.3" fill="#fff"/><path d="M8.6 15.4a5.6 5.6 0 0 1 10.8 0M5.4 12.6a9 9 0 0 1 17.2 0" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/></svg>`;

// ---------------------------------------------------------------- drawn basemap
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
  map.setMaxBounds([[18.8, 72.4], [19.42, 73.45]]);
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
// one flat image of the map: every canvas layer in stacking order, then the labels
function snapshot(map, lab) {
  const c = map.getContainer(), r = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), out = document.createElement('canvas');
  out.width = Math.round(r.width * dpr); out.height = Math.round(r.height * dpr); const ctx = out.getContext('2d'); ctx.scale(dpr, dpr); ctx.fillStyle = BASE.sea; ctx.fillRect(0, 0, r.width, r.height);
  const zi = e => parseInt(getComputedStyle(e.parentElement).zIndex, 10) || 0;
  for (const cv of $$('canvas', c).sort((a, b) => zi(a) - zi(b))) { const q = cv.getBoundingClientRect(); try { ctx.drawImage(cv, q.left - r.left, q.top - r.top, q.width, q.height); } catch (e) {} }
  if (lab) { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const p of lab.placed) { ctx.font = (p.k === 'r' ? '700 10px ' : p.k === 'w' || p.k === 'p' ? 'italic 11px ' : '10.5px ') + 'IBM Plex Sans, sans-serif'; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3; ctx.strokeText(p.t, p.x, p.y); ctx.fillStyle = p.k === 'w' ? '#4a7da6' : p.k === 'p' ? '#4b7a52' : p.k === 'r' ? '#5a6672' : '#3d4a57'; ctx.fillText(p.t, p.x, p.y); } }
  try { return out.toDataURL('image/png'); } catch (e) { return null; }
}
return { $, $$, esc, nfi, pct, people, cssv, D, load, hav, icon, logo, addBase, snapshot, BASE };
})();
