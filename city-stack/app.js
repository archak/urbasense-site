(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nfi = n => Math.round(n).toLocaleString('en-IN');
const nf1 = n => (Math.round(n * 10) / 10).toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = v => v == null ? 'n/a' : (v * 100).toFixed(v > 0 && v < 0.095 ? 1 : 0) + '%';
const hhmm = min => String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(Math.round(min % 60)).padStart(2, '0');
const store = { get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
const cssv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

const D = {};                 // loaded data
const load = CS.load;
const S = { unit: 'ward', ind: 'dens', hub: 'BKC', sel: null, from: null, live: null, tab: 'map' };
const SEQ = ['#cce3fd', '#84b9f3', '#338ced', '#1b64be', '#0e3d7e'];
const DIV = ['#1b64be', '#84b9f3', '#e2e5e3', '#f29c98', '#c7302f'];
const LINECOL = { Western: '#b8432c', Central: '#24589f', Harbour: '#86509a', 'Trans-Harbour': '#c98a00', Uran: '#16857a' };
const HUBS = [['BKC', 'Bandra Kurla Complex'], ['NP', 'Nariman Point'], ['FORT', 'Fort and CSMT'], ['LP', 'Lower Parel'], ['SEEPZ', 'Andheri MIDC and SEEPZ'], ['POWAI', 'Powai'], ['T2', 'Mumbai Airport T2'], ['BEL', 'CBD Belapur'], ['NMIA', 'Navi Mumbai Airport']];

// ------------------------------------------------------------------ network
async function getJSON(url, ms = 20000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
  catch (e) { throw new Error(e.name === 'AbortError' ? 'timed out' : (e.message || 'failed')); }
  finally { clearTimeout(t); }
}
const SAMPLE_KEY = '579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b';   // data.gov.in public sample key, 10 rows per call
const srcUrl = id => window.SOURCES.find(s => s.id === id).url;
const API = {
  status: 'https://maps.reclaim.city/mumbai/rt/status.json',
  cpcb: (key, limit, offset) => `https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69?api-key=${encodeURIComponent(key)}&format=json&filters%5Bcity%5D=Mumbai&limit=${limit}&offset=${offset}`,
  overpass: q => 'https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q)
};

async function detectMode() {
  let ok = false;
  try { await getJSON(API.status, 7000); ok = true; } catch (e) { try { await getJSON(srcUrl('om_wx'), 7000); ok = true; } catch (e2) {} }
  S.live = ok;
  const m = $('#mode'); m.className = 'mode ' + (ok ? 'live' : 'snap');
  m.querySelector('span').textContent = ok ? 'Live feeds on' : 'Stored data';
  m.title = ok ? 'This page can reach outside data services.' : 'This page cannot reach outside data services. Stored data only.';
  for (const id of ['l-live', 'l-aq', 'l-base']) { const c = $('#' + id); c.disabled = !ok; if (!ok) c.parentElement.classList.add('muted'); }
  if (ok) { $('#l-base').checked = true; toggleBase(); }
  PAGES.sources(); renderLive(); renderProfile();
}

// ------------------------------------------------------------------ indicators
const IND = [
  { k: 'dens', label: 'Population density', unit: 'people per km²', get: r => r.pop / r.area, fmt: v => nfi(Math.round(v / 100) * 100), note: 'Census 2011 residents divided by zone area.' },
  { k: 'slum', label: 'Share of residents in slums', get: r => slumOf(r), fmt: pct, get note() { return `Ward figures are MCGM Census 2011 counts. Electoral-ward figures are modelled from slum footprints.${CS.area.towns.length ? ` Data not available outside ${CS.area.core}.` : ''}`; } },
  { k: 'bph', label: 'Buses per hour within 400 m', unit: 'buses per hour', get: r => r.bph, fmt: v => nfi(v), note: 'Morning peak, 8 to 10 am, all routes and directions, averaged over residents. BEST volume calibrated to the fleet.' },
  { k: 'afreq', label: 'Residents with a bus every 5 minutes', get: r => r.afreq, fmt: pct, note: 'Share of residents with 12 or more peak buses per hour within 400 m.' },
  { k: 'arail', label: 'Residents within 1 km of rail or metro', get: r => r.arail, fmt: pct, note: 'Straight-line distance to the nearest suburban rail or open metro station.' },
  { k: 'acc45', label: 'City reachable within 45 minutes', get: r => r.acc45, fmt: pct, get note() { return `Share of the residents of ${CS.area.name} reachable by bus, train, metro and walking, leaving between 8 and 9 am. Metro trains come as often as their operators publish.`; } },
  { k: 'hub', label: 'Travel time to a job hub', unit: 'minutes', get: r => r['t_' + S.hub], fmt: v => nfi(v) + ' min', breaks: [30, 45, 60, 90], note: 'Door to door by bus, train, metro and walking, leaving between 8 and 9 am. Metro trains come as often as their operators publish.' },
  { k: 'gap', label: 'Service gap score', get: r => r.gap, fmt: v => (v > 0 ? '+' : '') + nfi(v), div: true, breaks: [-50, -20, 20, 50], note: 'Density rank minus accessibility rank. A high positive score marks a crowded zone that is poorly connected.' },
  { k: 'from', label: 'Travel time from the selected zone', unit: 'minutes', ew: true, get: (r, i) => S.from == null ? null : D.ttm[S.from * D.tt.np + i], fmt: v => nfi(v) + ' min', breaks: [30, 45, 60, 90], note: 'Pick a zone on the map. Colours show door-to-door minutes from it to every other zone.' }
];
const ind = () => IND.find(d => d.k === S.ind);
const rows = () => S.unit === 'ward' ? D.wards.wards : D.ewards.wards;
// the share of a zone's people who live in slums, where it is known
const slumOf = r => (r.slum != null ? r.slum / r.pop : r.slumpop != null ? r.slumpop / Math.max(r.mpop, 1) : null);
function classify(def) {
  const vals = rows().map((r, i) => def.get(r, i));
  let breaks = def.breaks;
  if (!breaks) { const s = vals.filter(v => v != null && isFinite(v)).sort((a, b) => a - b); breaks = [0.2, 0.4, 0.6, 0.8].map(q => s[Math.min(s.length - 1, Math.floor(q * s.length))]); }
  const cols = def.div ? DIV : SEQ;
  const cls = v => { if (v == null || !isFinite(v)) return -1; let c = 0; while (c < breaks.length && v >= breaks[c]) c++; return c; };
  return { vals, breaks, cols, cls };
}

// ------------------------------------------------------------------ map
let map, mainCanvas, decoCanvas, markCanvas, tip, pop, baseLayer;
const L_ = {};               // layer groups
const hits = { rail: [], stops: [], live: [], aq: [] };   // marker hit lists
let zoneLayers = [], hoverZone = null;

function initMap() {
  if (!window.L) { $('#map').innerHTML = '<p style="padding:16px">The map library did not load. Check the connection and reload.</p>'; return false; }
  map = L.map('map', { preferCanvas: true, minZoom: 10, maxZoom: 17, zoomSnap: 0.5, attributionControl: true });
  map.attributionControl.setPrefix('').addAttribution(CS.MAP_CREDIT);
  for (const [n, z] of [['under', 350], ['deco', 410], ['marks', 420]]) { const p = map.createPane(n); p.style.zIndex = z; p.style.pointerEvents = 'none'; }
  mainCanvas = L.canvas({ padding: 0.3 }); decoCanvas = L.canvas({ pane: 'deco', padding: 0.3 }); markCanvas = L.canvas({ pane: 'marks', padding: 0.3 });
  tip = L.tooltip({ direction: 'top', offset: [0, -8], opacity: 1 });
  for (const k of ['rail', 'bus', 'stops', 'slums', 'live', 'aq']) L_[k] = L.layerGroup();
  map.fitBounds(CS.area.box(), { padding: [10, 10] });
  if (window.CS && CS.D.base) CS.addBase(map, { rail: false });
  $('#v-map').addEventListener('cs-side', () => map.invalidateSize({ animate: false }));          // the side panel was dragged or folded
  map.on('mousemove', e => showTip(e));
  map.on('mouseout', () => map.closeTooltip(tip));
  map.on('click', e => { if (map.getZoom() < 12) return; const h = hitMarker(e.containerPoint, 12); if (h) { pop = L.popup({ maxWidth: 260 }).setLatLng(h.ll).setContent(h.html).openOn(map); pop.h = h; pop.options.autoPan = !h.d; } });   // a popup on a bus follows its dot (busTip): it must not pull the map along
  LV.z = map.getZoom(); map.on('moveend', () => { LV.z = map.getZoom(); busGlide(); if ($('#l-stops').checked) drawStops(); });
  return true;
}
function hitMarker(pt, tol) {
  let best = null, bd = tol * tol;
  for (const k in hits) { if (!map.hasLayer(L_[k])) continue; for (const h of hits[k]) { const p = map.latLngToContainerPoint(h.ll); const d = (p.x - pt.x) ** 2 + (p.y - pt.y) ** 2; if (d < bd) { bd = d; best = h; } } }
  return best;
}
function showTip(e) {
  const h = tip.h = hitMarker(e.containerPoint, 9); let html = null, ll = e.latlng;
  if (h) { html = h.html; ll = h.ll; }
  else if (hoverZone != null) { const r = rows()[hoverZone], def = ind(), v = def.get(r, hoverZone); html = `<b>${esc(zoneName(r))}</b><br>${esc(def.label)}: ${v == null ? (def.k === 'from' ? 'select a zone' : 'data not available') : def.fmt(v)}`; }
  if (html) { tip.setLatLng(ll).setContent(html); if (!map.hasLayer(tip)) map.openTooltip(tip); } else map.closeTooltip(tip);
}
const zoneName = r => S.unit === 'ward' ? (r.place ? r.name : `Ward ${r.id}, ${r.name}`) : `${CS.area.zone(r)} (${CS.area.town(r.ward) ? CS.area.part(r.ward) : r.ward})`;
const toLL = g => g.map(poly => poly.map(ring => ring.map(p => [p[1], p[0]])));

function drawZones() {
  zoneLayers.forEach(l => l.remove()); zoneLayers = []; hoverZone = null;
  const geom = S.unit === 'ward' ? D.wards.geom : D.ewards.geom;
  geom.forEach((g, i) => {
    const l = L.polygon(toLL(g), { renderer: mainCanvas, weight: 1, color: '#ffffff', fillOpacity: 0.8 });
    l.on('mouseover', () => { hoverZone = i; }); l.on('mouseout', () => { if (hoverZone === i) hoverZone = null; });
    l.on('click', () => selectZone(i));
    l.addTo(map); zoneLayers.push(l);
  });
  styleZones();
}
function styleZones() {
  const def = ind(), c = classify(def);
  const rasterOn = $('#l-pop').checked || $('#l-bph').checked, baseOn = baseLayer && map.hasLayer(baseLayer);
  const fo = rasterOn ? 0.04 : baseOn ? 0.62 : 0.85;
  const edge = cssv('--panel') || '#fff', none = cssv('--line') || '#ccc';
  zoneLayers.forEach((l, i) => {
    const k = c.cls(c.vals[i]), selected = S.sel === i;
    l.setStyle({ fillColor: k < 0 ? none : c.cols[k], fillOpacity: k < 0 ? 0.35 : fo, color: selected ? (cssv('--ink') || '#000') : edge, weight: selected ? 3 : (S.unit === 'ward' ? 1.2 : 0.6) });
    if (selected) l.bringToFront();
  });
  drawLegend(def, c);
  $('#indnote').textContent = def.note || '';
  $('#hubwrap').hidden = S.ind !== 'hub';
}
function drawLegend(def, c) {
  const b = c.breaks, f = def.k === 'hub' || def.k === 'from' ? v => nfi(v) : def.fmt;
  let labels;
  if (def.div) labels = ['Well served for its density', 'Better than density suggests', 'In line', 'Worse than density suggests', 'Crowded and poorly connected'];
  else labels = c.cols.map((_, i) => i === 0 ? `Under ${f(b[0])}` : i === b.length ? `${f(b[i - 1])} and over` : `${f(b[i - 1])} to ${f(b[i])}`);
  let h = `<div class="t">${esc(def.label)}${def.unit ? ', ' + esc(def.unit) : ''}</div>` + c.cols.map((col, i) => `<div class="row"><span class="sw" style="background:${col}"></span>${labels[i]}</div>`).join('');
  if (def.k === 'from' && S.from == null) h += '<div class="row muted">Pick a zone to start</div>';
  else if (c.vals.some(v => v == null || !isFinite(v))) h += '<div class="row"><span class="sw" style="background:var(--line)"></span>Data not available</div>';
  if ($('#l-pop').checked) h = '<div class="t">Residents per hectare, 100 m cells</div>' + rampRow(['0', '13', '210', '3,000']) + '<div class="row muted">Zone colours are hidden while this layer is on.</div>';
  if ($('#l-bph').checked) h = '<div class="t">Peak buses per hour within 400 m</div>' + rampRow(['0', '45', '180', '400']) + '<div class="row muted">Zone colours are hidden while this layer is on.</div>';
  $('#legend').innerHTML = h;
}
const rampRow = labs => `<div style="height:10px;border-radius:2px;background:linear-gradient(90deg,${SEQ.join(',')})"></div><div style="display:flex;justify-content:space-between" class="num">${labs.map(l => `<span>${l}</span>`).join('')}</div>`;

function selectZone(i) {
  S.sel = i;
  if (S.unit === 'ew' && S.ind === 'from') S.from = i;
  styleZones(); renderProfile();
  if (window.matchMedia('(max-width:820px)').matches) $('#profile').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
async function setUnit(u) {
  if (u === S.unit) return;
  if (u === 'ew') { D.ewards = await load('ewards'); await ensureTT(); }
  S.unit = u; S.sel = null; if (u === 'ward' && S.ind === 'from') { S.ind = 'dens'; $('#ind').value = 'dens'; }
  $$('#unit button').forEach(b => b.setAttribute('aria-pressed', b.dataset.u === u));
  drawZones(); renderProfile();
}
async function ensureTT() {
  if (D.ttm) return;
  D.tt = await load('tt'); const bin = atob(D.tt.t); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); D.ttm = a;
}

// ---- overlay layers
async function toggleRail() {
  const on = $('#l-rail').checked; if (!on) { L_.rail.remove(); return; }
  if (!L_.rail.getLayers().length) {
    const r = D.rail = await load('rail');
    for (const line in r.lines) for (const c of r.lines[line]) L.polyline(c, { renderer: decoCanvas, color: LINECOL[line], weight: 3, opacity: 0.95, interactive: false }).addTo(L_.rail);
    if (D.scen) for (const l of D.scen.lines.filter(x => x.status === 'open')) { L.polyline(l.stations.map(s => [s[1], s[2]]), { renderer: decoCanvas, color: l.color, weight: 3, opacity: 0.95, interactive: false }).addTo(L_.rail); }
    hits.rail = r.stations.map(s => { L.circleMarker([s[0], s[1]], { renderer: markCanvas, radius: 3 + Math.sqrt(s[2]) / 12, color: '#15202b', weight: 1.5, fillColor: '#ffffff', fillOpacity: 1, interactive: false }).addTo(L_.rail);
      return { ll: L.latLng(s[0], s[1]), html: `<b>${esc(s[4])} station</b><br>${nfi(s[2])} trains call on a weekday<br>${s[3].join(', ')} line${s[3].length > 1 ? 's' : ''}` }; });
  }
  if (D.scen && !toggleRail.m) { toggleRail.m = 1; for (const l of D.scen.lines.filter(x => x.status === 'open')) for (const s of l.stations) { L.circleMarker([s[1], s[2]], { renderer: markCanvas, radius: 3, color: l.color, weight: 2, fillColor: '#ffffff', fillOpacity: 1, interactive: false }).addTo(L_.rail); hits.rail.push({ ll: L.latLng(s[1], s[2]), html: `<b>${esc(s[0])} metro station</b><br>${esc(l.short)}` }); } }
  L_.rail.addTo(map);
}
async function toggleBus() {
  if (!$('#l-bus').checked) { L_.bus.remove(); return; }
  if (!L_.bus.getLayers().length) {
    const b = await load('busnet'); const col = cssv('--accent') || '#b3261e';
    for (const s of b.shapes) { const d = s[3], pts = []; let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; pts.push([y / 1e5, x / 1e5]); }
      L.polyline(pts, { renderer: decoCanvas, color: col, weight: Math.max(0.6, Math.min(5, Math.sqrt(s[0]) / 4)), opacity: 0.34, interactive: false }).addTo(L_.bus); }
  }
  L_.bus.addTo(map);
}
async function toggleStops() {
  if (!$('#l-stops').checked) { L_.stops.remove(); hits.stops = []; note(''); return; }
  D.stops = D.stops || await load('stops'); L_.stops.addTo(map); drawStops();
}
function drawStops() {
  L_.stops.clearLayers(); hits.stops = [];
  if (map.getZoom() < 13.5) { note('Zoom in to see bus stops.'); return; }
  note('');
  const b = map.getBounds().pad(0.05); let list = D.stops.stops.filter(s => b.contains([s[0], s[1]]));
  if (list.length > 1500) list = list.sort((a, c) => c[2] - a[2]).slice(0, 1500);
  const col = cssv('--accent') || '#b3261e';
  for (const s of list) { L.circleMarker([s[0], s[1]], { renderer: markCanvas, radius: 2.5 + Math.sqrt(s[3]) / 3, color: '#ffffff', weight: 1, fillColor: col, fillOpacity: 0.9, interactive: false }).addTo(L_.stops);
    hits.stops.push({ ll: L.latLng(s[0], s[1]), html: `<b>${esc(s[6])}</b><br>${D.stops.ag[s[4]]} stop, ${s[5]} route${s[5] === 1 ? '' : 's'}<br>${nfi(s[2])} buses a day, ${nf1(s[3])} per peak hour` }); }
}
async function toggleSlums() {
  if (!$('#l-slums').checked) { L_.slums.remove(); return; }
  if (!L_.slums.getLayers().length) { const s = await load('slums'); for (const g of s.geom) L.polygon(g.map(ring => ring.map(p => [p[1], p[0]])), { renderer: decoCanvas, color: '#7a4a00', weight: 0.6, fillColor: '#f2a600', fillOpacity: 0.55, interactive: false }).addTo(L_.slums); }
  L_.slums.addTo(map);
}
const rasters = {};
async function toggleRaster(key, id) {
  const on = $('#' + id).checked;
  if (on) { const other = key === 'pop' ? ['bph', 'l-bph'] : ['pop', 'l-pop']; if ($('#' + other[1]).checked) { $('#' + other[1]).checked = false; rasters[other[0]] && rasters[other[0]].remove(); } }
  if (!on) { rasters[key] && rasters[key].remove(); styleZones(); return; }
  if (!rasters[key]) {
    const g = D.grid = D.grid || await load('grid'); const bin = atob(g[key]); const cv = document.createElement('canvas'); cv.width = g.nx; cv.height = g.ny; const ctx = cv.getContext('2d'); const im = ctx.createImageData(g.nx, g.ny);
    const stops = SEQ.map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
    for (let i = 0; i < bin.length; i++) { const v = bin.charCodeAt(i); if (!v) continue; const t = (v - 1) / 254 * (stops.length - 1), a = Math.floor(t), f = t - a, c0 = stops[a], c1 = stops[Math.min(stops.length - 1, a + 1)];
      im.data[i * 4] = c0[0] + (c1[0] - c0[0]) * f; im.data[i * 4 + 1] = c0[1] + (c1[1] - c0[1]) * f; im.data[i * 4 + 2] = c0[2] + (c1[2] - c0[2]) * f; im.data[i * 4 + 3] = 235; }
    ctx.putImageData(im, 0, 0);
    rasters[key] = L.imageOverlay(cv.toDataURL('image/png'), g.bounds, { pane: 'under', className: 'raster', interactive: false });
  }
  rasters[key].addTo(map); styleZones();
}
function toggleBase() {
  if (!map) return;
  if ($('#l-base').checked && S.live) { baseLayer = baseLayer || L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, opacity: 0.75, attribution: '&copy; OpenStreetMap contributors' }); baseLayer.addTo(map); }
  else if (baseLayer) baseLayer.remove();
  styleZones();
}
// the map's note: the standing lines of the live buses (busNote), and under them a passing line from any layer
const note = (t, live) => { const n = $('#mapnote'); if (live) note.live = t; else note.t = t && `<div>${esc(t)}</div>`; n.innerHTML = (note.live || '') + (note.t || ''); n.hidden = !n.firstChild; };

// ---- profile
const ord = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
function rankOf(i, get, desc) { const vals = rows().map((r, j) => get(r, j)); const v = vals[i]; return 1 + vals.filter(x => desc ? x > v : x < v).length; }
function renderProfile() {
  const p = $('#profile'); if (!D.summary) return;
  if (S.sel == null) {
    const s = D.summary;
    const core = s.places && s.places.find(q => q.id === 'core'), own = core ? core.census : s.pop, of = CS.area.towns.length ? ', ' + esc(CS.area.core) : '';
    p.innerHTML = `<h3>${esc(CS.area.name)}</h3><p class="small muted" style="margin:2px 0 8px">Select a zone on the map for its profile.</p>
      <dl class="kv"><dt>Residents, Census 2011</dt><dd>${nfi(s.pop)}</dd>${CS.area.towns.length ? s.places.map(q => `<dt class="in">${esc(q.name)}</dt><dd>${nfi(q.census)}</dd>`).join('') : ''}<dt>Area</dt><dd>${nfi(CS.area.towns.length ? s.area_ew : s.area_wards)} km²</dd><dt>Living in slums${of}</dt><dd>${pct(s.slum / own)}</dd><dt>Land under slum clusters${of}</dt><dd>${pct(s.slum_km2_poly / s.area_wards)}</dd>
      <dt>Within 400 m of a bus stop</dt><dd>${pct(s.city.a400)}</dd><dt>Within 1 km of rail or metro</dt><dd>${pct(s.city.arail)}</dd><dt>City reachable in 45 min</dt><dd>${pct(s.acc.acc45_popw)}</dd></dl>`;
    return;
  }
  const r = rows()[S.sel], n = rows().length, isW = S.unit === 'ward';
  const slumShare = slumOf(r), town = CS.area.town(isW ? r.id : r.ward);
  const hubBars = HUBS.map(([k, name]) => { const v = r['t_' + k]; return `<div class="b"><span>${name}</span><span class="tr"><i style="width:${Math.min(100, v / 130 * 100)}%"></i></span><span class="num" style="text-align:right">${nfi(v)} min</span></div>`; }).join('');
  const gr = rankOf(S.sel, x => x.gap, true);
  p.innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;align-items:start"><div><h3>${isW ? (town ? esc(r.name) : 'Ward ' + esc(r.id)) : esc(CS.area.zone(r))}</h3><p class="small muted">${isW ? (town ? 'One of the towns beside ' + esc(CS.area.core) : esc(r.name) + ', ' + r.zone) : town ? 'In ' + esc(CS.area.part(r.ward)) : 'In ward ' + esc(r.ward)}</p></div><button class="btn" id="clr">Clear</button></div>
    <dl class="kv" style="margin-top:8px"><dt>Residents, Census 2011${r.est ? ', estimated within the town' : ''}</dt><dd>${nfi(r.pop)}</dd>${isW && r.hh != null ? `<dt>Households</dt><dd>${nfi(r.hh)}</dd>` : ''}<dt>Area</dt><dd>${r.area.toFixed(2)} km²</dd><dt>Density per km²</dt><dd>${nfi(r.pop / r.area)}</dd>
    <dt>Living in slums${isW || slumShare == null ? '' : ', modelled'}</dt><dd>${slumShare == null ? 'Data not available' : pct(slumShare)}</dd><dt>Bus stops</dt><dd>${nfi(r.stops)}</dd><dt>Rail stations</dt><dd>${nfi(r.rail_st)}</dd>
    <dt>Peak buses per hour within 400 m</dt><dd>${nfi(r.bph)}</dd><dt>Residents with a bus every 5 min</dt><dd>${pct(r.afreq)}</dd><dt>Residents within 1 km of rail or metro</dt><dd>${pct(r.arail)}</dd>
    <dt>City reachable in 45 min</dt><dd>${pct(r.acc45)}</dd><dt>Service gap score</dt><dd>${(r.gap > 0 ? '+' : '') + nfi(r.gap)}</dd></dl>
    <p class="small muted" style="margin-top:6px">${ord(gr)} largest service gap of ${n} zones.</p>
    <h3 style="margin:12px 0 4px;font-size:13px">Morning travel time by bus, train, metro and walking</h3><div class="bars">${hubBars}</div>
    <div class="chips" style="margin-top:10px">${isW ? '' : '<button class="btn" id="fromhere">Travel times from here</button>'}<button class="btn" id="osmbtn"${S.live ? '' : ' disabled'}>Count facilities from OpenStreetMap</button></div>
    <div id="osmout" class="small" style="margin-top:8px">${S.live === false ? '<span class="muted">Facility counts need a live connection.</span>' : ''}</div>`;
  $('#clr').onclick = () => { S.sel = null; styleZones(); renderProfile(); };
  const fh = $('#fromhere'); if (fh) fh.onclick = () => { S.ind = 'from'; S.from = S.sel; $('#ind').value = 'from'; styleZones(); };
  $('#osmbtn').onclick = () => osmFacilities(S.sel);
}
function inRing(pt, ring) { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
const inGeom = (pt, g) => g.some(poly => inRing(pt, poly[0]) && !poly.slice(1).some(h => inRing(pt, h)));
async function osmFacilities(i) {
  const out = $('#osmout'), g = (S.unit === 'ward' ? D.wards.geom : D.ewards.geom)[i];
  let x0 = 180, y0 = 90, x1 = -180, y1 = -90; g.forEach(p => p[0].forEach(c => { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); }));
  const bb = `(${y0},${x0},${y1},${x1})`, kinds = ['hospital', 'clinic', 'school', 'college', 'police', 'fire_station', 'pharmacy', 'bank', 'fuel'];
  out.textContent = 'Asking OpenStreetMap. The public server can take up to a minute.';
  try {
    const j = await getJSON(API.overpass(`[out:json][timeout:50];(nwr["amenity"~"^(${kinds.join('|')})$"]${bb};);out center tags;`), 70000);
    const cnt = {}; for (const e of j.elements || []) { const lon = e.lon != null ? e.lon : e.center && e.center.lon, lat = e.lat != null ? e.lat : e.center && e.center.lat; if (lon == null || !inGeom([lon, lat], g)) continue; const a = e.tags.amenity; cnt[a] = (cnt[a] || 0) + 1; }
    const lab = { hospital: 'Hospitals', clinic: 'Clinics', school: 'Schools', college: 'Colleges', police: 'Police stations', fire_station: 'Fire stations', pharmacy: 'Pharmacies', bank: 'Banks', fuel: 'Fuel stations' };
    out.innerHTML = `<dl class="kv">${kinds.map(k => `<dt>${lab[k]}</dt><dd>${nfi(cnt[k] || 0)}</dd>`).join('')}</dl><p class="tiny muted" style="margin-top:4px">Mapped in OpenStreetMap, fetched ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}. Volunteer-mapped, so counts are a floor.</p>`;
  } catch (e) { out.innerHTML = `<span style="color:var(--bad)">OpenStreetMap did not answer (${esc(e.message)}). Try again in a minute.</span>`; }
}

// ---- search
function setupSearch() {
  const q = $('#q'), res = $('#qres'); let idx = null;
  const build = async () => {
    idx = [];
    D.wards.wards.forEach((w, i) => idx.push({ t: w.place ? w.name : `Ward ${w.id}`, s: w.place ? 'Town' : w.name, k: (w.place ? w.name : w.id + ' ' + w.name).toLowerCase(), go: async () => { await setUnit('ward'); selectZone(i); map.fitBounds(zoneLayers[i].getBounds(), { maxZoom: 14 }); } }));
    D.ewards.wards.forEach((z, i) => { if (z.name) idx.push({ t: z.name, s: CS.area.part(z.ward), k: z.name.toLowerCase(), go: async () => { await setUnit('ew'); selectZone(i); map.fitBounds(zoneLayers[i].getBounds(), { maxZoom: 14 }); } }); });
    const rail = D.rail || await load('rail'); rail.stations.forEach(s => idx.push({ t: s[4] + ' station', s: s[3].join(', '), k: s[4].toLowerCase() + ' station', go: () => { if (!$('#l-rail').checked) { $('#l-rail').checked = true; toggleRail(); } map.setView([s[0], s[1]], 15); } }));
    load('stops').then(st => { D.stops = st; st.stops.forEach(s => idx.push({ t: s[6], s: st.ag[s[4]] + ' bus stop', k: s[6].toLowerCase(), stop: 1, go: () => { $('#l-stops').checked = true; map.setView([s[0], s[1]], 16); toggleStops(); } })); });
  };
  q.addEventListener('input', async () => {
    const v = q.value.trim().toLowerCase(); if (v.length < 2) { res.hidden = true; return; }
    if (!idx) await build();
    const m = idx.filter(o => o.k.includes(v)).sort((a, b) => (a.stop || 0) - (b.stop || 0) || a.k.indexOf(v) - b.k.indexOf(v)).slice(0, 8);
    res.innerHTML = m.length ? m.map((o, i) => `<button data-i="${i}">${esc(o.t)} <small>${esc(o.s)}</small></button>`).join('') : '<div class="small muted" style="padding:8px 10px">No match</div>';
    res.hidden = false; $$('button', res).forEach(b => b.onclick = () => { res.hidden = true; q.value = m[+b.dataset.i].t; m[+b.dataset.i].go(); });
  });
  document.addEventListener('click', e => { if (!res.contains(e.target) && e.target !== q) res.hidden = true; });
}

// ------------------------------------------------------------------ charts
function lineChart(host, o) {
  const W = 640, H = o.h || 220, m = { l: 44, r: 12, t: 10, b: 26 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
  const xs = o.series.flatMap(s => s.pts.map(p => p[0])), ys = o.series.flatMap(s => s.pts.map(p => p[1])).concat((o.refs || []).map(r => r.y));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = o.y0 != null ? o.y0 : Math.min(0, ...ys), y1 = o.y1 || Math.max(...ys) * 1.08 || 1;
  const X = v => m.l + (v - x0) / (x1 - x0 || 1) * iw, Y = v => m.t + ih - (v - y0) / (y1 - y0 || 1) * ih;
  const yt = o.yticks || [0, 0.25, 0.5, 0.75, 1].map(f => y0 + f * (y1 - y0)), xt = o.xticks || [x0, (x0 + x1) / 2, x1];
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title || '')}">`;
  for (const t of yt) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--grid)"/><text x="${m.l - 6}" y="${Y(t) + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${o.yfmt ? o.yfmt(t) : nfi(t)}</text>`;
  for (const t of xt) s += `<text x="${X(t)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--muted)">${o.xfmt ? o.xfmt(t) : t}</text>`;
  for (const r of o.refs || []) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(r.y)}" y2="${Y(r.y)}" stroke="var(--ink)" stroke-dasharray="5 4" stroke-width="1.2"/><text x="${W - m.r}" y="${Y(r.y) - 5}" text-anchor="end" font-size="11" fill="var(--ink)">${esc(r.label)}</text>`;
  for (const se of o.series) s += `<path d="${se.pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('')}" fill="none" stroke="${se.color}" stroke-width="2" stroke-linejoin="round"${se.dash ? ' stroke-dasharray="2 4"' : ''}/>`;
  s += `<line class="cx" y1="${m.t}" y2="${m.t + ih}" stroke="var(--muted)" stroke-width="1" visibility="hidden"/></svg><div class="tip"></div>`;
  host.classList.add('chart'); host.innerHTML = s + (o.series.length > 1 ? `<div class="lg">${o.series.map(se => `<span><i style="background:${se.color}"></i>${esc(se.name)}</span>`).join('')}</div>` : '');
  const svg = $('svg', host), cx = $('.cx', host), tp = $('.tip', host), base = o.series[0].pts;
  const move = ev => { const b = svg.getBoundingClientRect(), px = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - b.left) / b.width * W; const xv = x0 + (px - m.l) / iw * (x1 - x0); let bi = 0, bd = 1e18; base.forEach((p, i) => { const d = Math.abs(p[0] - xv); if (d < bd) { bd = d; bi = i; } });
    const xx = X(base[bi][0]); cx.setAttribute('x1', xx); cx.setAttribute('x2', xx); cx.setAttribute('visibility', 'visible');
    tp.innerHTML = `<b>${o.xfmt ? o.xfmt(base[bi][0]) : base[bi][0]}</b><br>` + o.series.map(se => `${esc(se.name)}: ${se.pts[bi] ? (o.vfmt || nfi)(se.pts[bi][1]) : ''}`).join('<br>');
    tp.style.display = 'block'; const left = xx / W * b.width; tp.style.left = Math.min(b.width - tp.offsetWidth - 4, Math.max(0, left + 10)) + 'px'; tp.style.top = '4px'; };
  svg.addEventListener('mousemove', move); svg.addEventListener('touchstart', move, { passive: true }); svg.addEventListener('touchmove', move, { passive: true });
  svg.addEventListener('mouseleave', () => { cx.setAttribute('visibility', 'hidden'); tp.style.display = 'none'; });
}
function barChart(host, o) {     // vertical bars over time
  const W = 640, H = o.h || 150, m = { l: 36, r: 8, t: 8, b: 24 }, iw = W - m.l - m.r, ih = H - m.t - m.b, n = o.vals.length;
  const y1 = Math.max(o.ymin || 1, ...o.vals) * 1.1, bw = iw / n;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title || '')}">`;
  for (const f of [0, 0.5, 1]) { const y = m.t + ih - f * ih; s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}" stroke="var(--grid)"/><text x="${m.l - 5}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${(f * y1).toFixed(y1 < 5 ? 1 : 0)}</text>`; }
  o.vals.forEach((v, i) => { const h = v / y1 * ih; s += `<rect x="${m.l + i * bw + 1}" y="${m.t + ih - h}" width="${Math.max(1, bw - 2)}" height="${h}" rx="2" fill="${o.color || 'var(--s1)'}"><title>${esc(o.labels[i])}: ${v} ${o.unit || ''}</title></rect>`; });
  o.labels.forEach((l, i) => { if (i % Math.ceil(n / 6) === 0) s += `<text x="${m.l + i * bw + bw / 2}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--muted)">${esc(o.short ? o.short(l) : l)}</text>`; });
  host.classList.add('chart'); host.innerHTML = s + '</svg>';
}

// ------------------------------------------------------------------ evidence pages, in brief
// These three pages say what the app rests on and how far to trust it. The full record behind them (each model's
// inputs and steps, the figures behind each check, the whole source list) is kept by the engine for the people who run it.
const PAGES = { sources: renderSources, models: renderModels, checks: renderChecks }, SHOWN = {};
const GRADE = { high: ['High', 'good'], good: ['Good', 'good'], ind: ['Indicative', 'warn'], demo: ['Demonstration only', 'pending'] };
// models the engine builds, each with the screen that shows it and the data file its trust statement is read from
const BUILT = [['signals', 'signals', 'Signal timing on a corridor', 'How should the signals along a main road be timed?'], ['sim', 'sim', 'Traffic simulation', 'How does the road behave, vehicle by vehicle, under each way of running the signals?'],
  ['demand', 'demand', 'Travel demand', 'How many trips are made, between where, and by which mode, if fares, fuel or a metro line change?'], ['plan', 'road_cases', 'Road projects and new metro lines', 'What would a new road, a wider road or a new line do to drives, trips and carbon dioxide?'], ['monsoon', 'flood', 'Monsoon flooding', 'Where does water collect in heavy rain, and who lives there?'],
  ['riders', 'ridership', 'Riders by line', 'How many people ride each train and metro line and each operator\'s buses?'], ['buses', 'busspeed', 'Measured bus speeds', 'How fast are the buses really running?'], ['roads', 'roads', 'Car against public transport', 'Which is faster to each job centre, and for whom?'], ['safety', 'safety', 'Road-safety screening', 'Where should road-safety work start?']];
// a model whose times of day carry their own sources is graded as its screen first shows it: by its first time of day
const trustOf = d => { const r = d && (d.reliability || (d.screen && d.screen.reliability)), per = d && d.periods && d.periods.length && d.periods.every(p => p && p.prov) ? d.periods[0].prov : null, pv = d && (per || d.prov || (d.screen && d.screen.prov) || []), ck = d && (d.checks || (d.screen && d.screen.checks));
  return r ? { grade: [].concat(pv).some(x => x && x.mode === 'sample') ? 'demo' : r.grade, why: r.why, checks: Array.isArray(ck) ? { passed: ck.filter(c => c.ok).length, total: ck.length } : ck } : null; };
async function builtModels() { const have = BUILT.filter(m => window.Decide && window.Decide.has(m[0])); return (await Promise.all(have.map(m => load(m[1]).then(d => [m, trustOf(d)]).catch(() => null)))).filter(x => x && x[1]); }

function renderSources() {
  const host = $('#sources'), src = window.SOURCES || []; if (!host) return;
  host.innerHTML = `<div><h2>Data credits</h2><p class="lede" style="margin-top:6px">City Stack is built on open data, credited here as each licence asks, and on data that agencies and suppliers share under agreement. An answer that rests on sample data says so on its own screen.</p></div>
  ${(window.DOMAINS || []).map(d => { const rows_ = src.filter(x => x.d === d); return rows_.length ? `<div class="card"><h3>${esc(d)}</h3><div class="tablewrap" style="border:0;margin-top:6px"><table><tr><th>Data</th><th>From</th><th>Licence</th></tr>${rows_.map(x => `<tr><td>${esc(x.n)}</td><td>${x.h ? esc(x.h) : '<span class="muted">Open feed</span>'}</td><td class="small muted">${x.lic ? esc(x.lic) : ''}</td></tr>`).join('')}</table></div></div>` : ''; }).join('')}
  <p class="small muted" style="max-width:70ch">Further sources are held or planned under agreement or licence and are not listed here.</p>`;
}

function renderModels() {
  const s = D.summary, c = s.city, host = $('#models'); if (!host) return;
  const made = Object.entries(s.agency || {}).filter(q => q[1].worked_out).map(q => q[0]).join(' and ');
  const works = [['Where people live', `Where do the ${CS.people(s.pop)} residents live, block by block?`, 'warn', 'Adds up to the Census totals', `Adds up to the Census total for every ward${CS.area.towns.length ? ' and every town. Inside a town, how many live in each zone is an estimate from a population map' : ''}. Not yet compared with an outside count.`],
    ['Bus service on the road', 'How much bus service really runs through the day?', 'good', 'Matched to the fleet', `Matched to the number of buses each operator has on the road and, for BEST, the distance they run.${made ? ` ${made} publishes its routes and no timetable, so its buses are worked out from the routes and the size of its fleet.` : ''}`],
    ['Bus journey times', 'How long does a bus take between stops?', 'good', 'Matched to published speed', 'Matched to the average speed BEST publishes. One speed for all its routes and hours.'],
    ['Walking access to public transport', 'Who can walk to a useful bus stop or station?', 'warn', 'Partly checked', 'Distances are straight lines. Figures for slum residents are firmer, because their homes are mapped.'],
    ['Door-to-door travel times', 'How long does a morning trip take between any two parts of the city?', 'pending', 'Not yet checked', 'Built from timetables. Not yet compared with timed journeys.'],
    ['Service gaps', 'Where is the mismatch between people and connectivity largest?', 'pending', 'Screening index', 'A ranking that says where to look first. It carries the limits of the rows above.'],
    ['What-if scenarios', 'What changes if a line opens, the fleet grows or buses speed up?', 'good', 'Tested on lines held back', `Tested on metro lines it was not tuned on: ${pct(D.access.rel.within10)} of trips come within 10 minutes of a full run.`]];
  const row = (n, q, pill, label, why) => `<tr><td><b>${n}</b><div class="small muted">${q}</div></td><td><span class="pill ${pill}">${label}</span></td><td class="small">${why}</td></tr>`;
  host.innerHTML = `<div><h2>What City Stack works out, and how far to trust it</h2><p class="lede" style="margin-top:6px">Each answer in this app comes from a model that is checked against figures published by someone else. This page gives the short version. Where open data cannot support a claim, the model runs on sample data that is labelled as sample. Nothing is faked.</p></div>
  <div class="grid g4">
    <div class="card stat"><div class="v num">${pct(c.afreq)}</div><div class="k">of residents have a bus every 5 minutes within 400 m</div></div>
    <div class="card stat"><div class="v num">${pct(c.arail)}</div><div class="k">live within 1 km of a rail or metro station</div></div>
    <div class="card stat"><div class="v num">${pct(s.acc.acc45_popw)}</div><div class="k">of the city is reachable in 45 minutes from the average home</div></div>
    <div class="card stat"><div class="v num">${nfi(s.csa.median_tt)} min</div><div class="k">median door-to-door trip between two zones</div></div></div>
  <div class="grid g2"><div class="card"><h3>Access for slum and other residents${CS.area.towns.length ? ', ' + esc(CS.area.core) : ''}</h3><p class="small muted" style="margin:4px 0 8px">Share of each group.</p><div id="ch-eq"></div></div>
  <div class="card"><h3>Average morning trip to each hub</h3><p class="small muted" style="margin:4px 0 8px">Minutes door to door, averaged over all residents, with open metro lines.</p><div class="bars">${HUBS.map(([k, n]) => `<div class="b"><span>${n}</span><span class="tr"><i style="width:${s.hub_popw[k] / 100 * 100}%"></i></span><span class="num" style="text-align:right">${nfi(s.hub_popw[k])} min</span></div>`).join('')}</div></div></div>
  <div class="card"><h3>Public transport and access</h3><div class="tablewrap" style="border:0;margin-top:6px"><table><tr><th>What is worked out</th><th>Standing</th><th>How far to trust it</th></tr>${works.map(w => row(...w)).join('')}</table></div></div>
  <div class="card" id="models-built" hidden></div>
  <p class="small muted" style="max-width:70ch">The inputs, steps and limits of each model are part of the full record, which is shared with the agencies that work with the platform.</p>`;
  const eq = [['Bus stop within 400 m', c.s400, c.n400], ['Bus every 5 min within 400 m', c.sfreq, c.nfreq], ['Station within 1 km', c.srail, c.nrail]];
  $('#ch-eq').innerHTML = eq.map(([l, a, b]) => `<div style="margin-bottom:10px"><div class="small" style="font-weight:600;margin-bottom:3px">${l}</div>${[['Slum residents', a, 'var(--s2)'], ['Other residents', b, 'var(--s1)']].map(([n, v, col]) => `<div class="bars"><div class="b"><span>${n}</span><span class="tr"><i style="width:${v * 100}%;background:${col}"></i></span><span class="num" style="text-align:right">${pct(v)}</span></div></div>`).join('')}</div>`).join('');
  builtModels().then(list => { const b = $('#models-built'); if (!b || !list.length) return; b.hidden = false;
    b.innerHTML = `<h3>Roads, traffic and hazards</h3><div class="tablewrap" style="border:0;margin-top:6px"><table><tr><th>What is worked out</th><th>Standing</th><th>How far to trust it</th></tr>${list.map(([m, t]) => `<tr><td><b><a href="#${m[0]}">${m[2]}</a></b><div class="small muted">${m[3]}</div></td><td><span class="pill ${GRADE[t.grade][1]}">${GRADE[t.grade][0]}</span></td><td class="small">${esc(t.why)}</td></tr>`).join('')}</table></div>`; }).catch(e => console.error(e));
}

function renderChecks() {
  const host = $('#checks'); if (!host) return;
  const V = { pass: ['Pass', 'good'], close: ['Close', 'warn'], fail: ['Fails', 'bad'], fixed: ['Corrected', 'info'], na: ['Not yet checked', 'pending'] };
  const rows_ = [['Ward populations add up to the Census total', 'pass'], ['Populations of electoral wards add up, from a separate file', 'pass'], ['Area of the ward map against the Development Plan', 'pass'],
    ['Western Railway weekday services against the published count', 'close'], ['Central Railway weekday services against the published count', 'pass'], ['All suburban services against the railway\'s statement', 'pass'],
    ['Stations on each suburban line', 'pass'], ['Number of bus routes', 'pass'], ['Bus speed in the open timetable against the published average', 'fail'], ['Bus service in the open timetable against what the fleet can run', 'fail'],
    ['Bus service after correction against what the fleet can run', 'fixed'], ['Buses needed at the peak after correction against the fleet', 'close'], ['Metro line lengths against published lengths', 'pass'],
    ['Quick estimates of a new line, on the zones used to tune them', 'close'], ['Quick estimates of a new line, on the zones held back', 'close'],
    ['Population map against an outside estimate', 'na'], ['Travel times against timed journeys', 'na'], ['Bus timetable against live running', 'na']];
  const n = k => rows_.filter(r => r[1] === k).length;
  host.innerHTML = `<div><h2>What was checked, and what failed</h2><p class="lede" style="margin-top:6px">What this app works out is set beside figures published by someone else. What failed is shown as plainly as what passed, because a platform that hides its failures cannot be trusted with a decision.</p></div>
  <div class="card" id="checks-pub" hidden></div>
  <div class="card" id="checks-parts" hidden></div>
  <div class="card" id="checks-none" hidden></div>
  <div><h3>Timetables, maps and population</h3><p class="lede" style="margin-top:6px">What the answers start from. Two checks failed on the open bus timetable, and both are shown with the correction.</p></div>
  <div class="grid g4"><div class="card stat"><div class="v num">${n('pass')}</div><div class="k">pass</div></div><div class="card stat"><div class="v num">${n('close')}</div><div class="k">within 10%</div></div><div class="card stat"><div class="v num">${n('fail')}</div><div class="k">failed, then corrected</div></div><div class="card stat"><div class="v num">${n('na')}</div><div class="k">not yet checked</div></div></div>
  <div class="tablewrap"><table><tr><th>Check</th><th>Verdict</th></tr>${rows_.map(r => `<tr><td>${r[0]}</td><td><span class="pill ${V[r[1]][1]}">${V[r[1]][0]}</span></td></tr>`).join('')}</table></div>
  <div class="card" id="checks-built" hidden></div>
  <p class="small muted" style="max-width:70ch">The figures and references behind the last two tables are part of the full record, which is shared with the agencies that work with the platform.</p>`;
  checkCards();
}
// the app beside published figures: traffic, minutes, riders and how people travel, then what nothing published can settle
function checkCards() {
  const KIND = { road: ['Traffic on roads', 'vehicles a day, both ways'], run: ['Running times of lines', 'end to end'], riders: ['Riders', 'passengers a day'], share: ['How people travel', 'share of trips'] };
  CS.pub('published').then(P => {
    const b = $('#checks-pub'), c = $('#checks-none'), n = P.count, tests = n.near + n.off, thin = matchMedia('(max-width:820px)').matches, bar = k => (k === 'share' ? `${nfi(P.near[k] * 100)} points` : pct(P.near[k])); if (!b || !P.rows.length) return; b.hidden = false;
    b.innerHTML = `<h3>Set beside published figures</h3><p class="lede" style="margin-top:6px"><b>${n.near} of ${tests}</b> published figures that had no part in setting the app are met. The others are shown with how far off they are.</p>` +
      Object.keys(KIND).filter(k => P.rows.some(r => r.kind === k)).map(k => { const R = P.rows.filter(r => r.kind === k), t = R.filter(r => r.verdict === 'near' || r.verdict === 'off'); return `<h4>${KIND[k][0]}, ${KIND[k][1]}</h4><p class="hint">Near means within ${bar(k)}. ${t.filter(r => r.verdict === 'near').length} of ${t.length} are.</p>${CS.beside.table(R, thin)}`; }).join('');
    if (c && P.unchecked.length) { c.hidden = false; c.innerHTML = `<h3>What has not been checked</h3><p class="lede" style="margin-top:6px">No published figure was found to set these beside. Read them as the app's own estimates.</p><div class="tablewrap" style="border:0;margin-top:6px"><table><tr><th>What</th><th>Why</th><th>What would settle it</th></tr>${P.unchecked.map(u => `<tr><td><b>${esc(u.what)}</b></td><td class="small">${esc(u.why)}</td><td class="small">${esc(u.need)}</td></tr>`).join('')}</table></div>`; }
  }).catch(e => console.error(e));
  // how the travel model stands in each part of the area: it is set where figures are published and carried to the rest
  if (CS.area.towns.length) load('demand').then(X => {
    const b = $('#checks-parts'), T = X.parts; if (!b || !T || T.length < 2) return; b.hidden = false; const M = X.modes.filter(m => T.every(p => p.mode_share[m.id] != null));
    b.innerHTML = `<h3>How the travel model was set, part by part</h3><p class="lede" style="margin-top:6px">It was set to the published trip lengths, ways of travelling and road speed of ${esc(T[0].name)}. The same habits are taken to hold in ${esc(CS.area.towns.join(', ').replace(/, ([^,]*)$/, ' and $1'))}, with each place's own homes, jobs, roads, trains and buses. So the first row is what the model was set to, and the others are what it works out.</p>
      <div class="tablewrap" style="border:0;margin-top:6px"><table><tr><th>Part of the area</th><th class="r">People</th><th class="r">Trips a day</th>${M.map(m => `<th class="r">${esc(m.name)}</th>`).join('')}</tr>${T.map((p, i) => `<tr><td><b>${esc(p.name)}</b> <span class="pill ${i ? 'warn' : 'good'}">${i ? 'Worked out' : 'Set to published figures'}</span></td><td class="r num">${CS.people(p.people)}</td><td class="r num">${CS.people(p.trips)}</td>${M.map(m => `<td class="r num">${pct(p.mode_share[m.id])}</td>`).join('')}</tr>`).join('')}</table></div>`;
  }).catch(e => console.error(e));
  builtModels().then(list => { const b = $('#checks-built'), have = list.filter(x => x[1].checks && x[1].checks.total); if (!b || !have.length) return; b.hidden = false;
    b.innerHTML = `<h3>Checks on the road, traffic and hazard models</h3><div class="tablewrap" style="border:0;margin-top:6px"><table><tr><th>Model</th><th class="r">Checks passed</th><th>Standing</th></tr>${have.map(([m, t]) => `<tr><td><a href="#${m[0]}">${m[2]}</a></td><td class="r num">${t.checks.passed} of ${t.checks.total}</td><td><span class="pill ${GRADE[t.grade][1]}">${GRADE[t.grade][0]}</span></td></tr>`).join('')}</table></div>`; }).catch(e => console.error(e));
}

// ------------------------------------------------------------------ live tab
// dots: the dot of each bus on the map, by the bus's id. glide: the dots on the move. bad: when the last fetch failed. z: the zoom the map last settled at
const LV = { buses: null, hist: [], dots: new Map(), glide: new Set(), bad: 0 }, LIVEX = { tiles: [], keys: [] }; let busTimer = null, busFrame = 0;
function renderLive() {
  const host = $('#live'); if (!host || !D.summary) return;
  if (S.live === null) { host.innerHTML = '<p class="muted">Checking whether outside data services can be reached.</p>'; return; }
  if (S.live === false) {
    host.innerHTML = `<div><h2>Live feeds</h2><p class="lede" style="margin-top:6px">These feeds call public data services straight from the browser. They are switched off here.</p></div>
    <div class="notice"><b>This preview cannot reach outside servers.</b> A page shown in a sandboxed preview is blocked from making outside calls. The same files hosted on any ordinary web server, GitHub Pages included, turn the connectors on with no change to the code.</div>
    <div class="card"><h3>What each connector returned from a normal browser, 2 Dec 2026, 00:27 IST</h3><div class="tablewrap" style="margin-top:8px;border:0"><table><tr><th>Connector</th><th>Result</th></tr>
    <tr><td>Live bus positions</td><td>304 buses reporting, 189 matched to a timetabled trip</td></tr>
    <tr><td>Live bus delays</td><td>189 trips with predicted arrivals</td></tr>
    <tr><td>Weather and 48-hour forecast</td><td>Current conditions and hourly rain for 48 hours</td></tr>
    <tr><td>Modelled air quality</td><td>PM2.5 of 80 µg/m³ over south Mumbai</td></tr>
    <tr><td>Sea level and waves</td><td>48 hourly values off Colaba</td></tr>
    <tr><td>CPCB air quality monitors</td><td>168 station-pollutant readings for Mumbai on the public sample key</td></tr>
    <tr><td>OpenStreetMap features</td><td>Answered on the main public server after 25 to 40 seconds</td></tr>
    <tr><td>Earthquake catalogue</td><td>Answered</td></tr>
    <tr><td>Street basemap tiles</td><td>Answered</td></tr>
</table></div></div>
    <div class="card"><h3>What this tab shows once hosted</h3><ul class="small" style="margin:8px 0 0;padding-left:18px;display:flex;flex-direction:column;gap:4px;max-width:70ch"><li>Buses on the road now against the number the calibrated timetable expects, with median delay.</li><li>Rain for the next 48 hours beside the tide, with any hours where heavy rain meets high water.</li><li>PM2.5 at every CPCB monitor, banded on the national index.</li></ul></div>`;
    return;
  }
  host.innerHTML = `<div style="display:flex;justify-content:space-between;gap:12px;align-items:end;flex-wrap:wrap"><div><h2>Live feeds</h2><p class="lede" style="margin-top:6px">Called from your browser just now. Bus data refreshes every 15 seconds while this tab is open.</p></div><button class="btn pri" id="lv-refresh">Refresh all</button></div>
  <div class="grid g2">
    <div class="card tile" id="t-bus"><h3>Buses on the road</h3><div class="body muted">Loading</div></div>
    <div class="card tile" id="t-wx"><h3>Weather and rain</h3><div class="body muted">Loading</div></div>
    <div class="card tile" id="t-air"><h3>Air quality</h3><div class="body muted">Loading</div></div>
    <div class="card tile" id="t-sea"><h3>Tide and flood watch</h3><div class="body muted">Loading</div></div>
    <div class="card tile" id="t-eq"><h3>Earthquakes within 600 km</h3><div class="body muted">Loading</div></div>
    ${LIVEX.tiles.map(t => `<div class="card tile" id="${t.id}"><h3>${esc(t.title)}</h3><div class="body muted"></div></div>`).join('')}
  </div>
  <div class="card"><h3>Your keys</h3><p class="small muted" style="margin:4px 0 10px;max-width:68ch">Keys stay in this browser. The data.gov.in sample key returns ten rows a call, so the app pages through. A free key of your own is faster.</p>
    <div class="grid g2"><label class="f" for="k-datagov">data.gov.in API key<input type="password" id="k-datagov" autocomplete="off" placeholder="Using the public sample key"></label>${LIVEX.keys.map(k => `<label class="f" for="k-${k.id}">${esc(k.label)}<input type="password" id="k-${k.id}" autocomplete="off" placeholder="None set"></label>`).join('')}</div>
    <div style="margin-top:10px"><button class="btn" id="k-save">Save keys and reload feeds</button></div></div>`;
  $('#k-datagov').value = store.get('k_datagov'); LIVEX.keys.forEach(k => { $('#k-' + k.id).value = store.get('k_' + k.id); });
  $('#k-save').onclick = () => { store.set('k_datagov', $('#k-datagov').value.trim()); LIVEX.keys.forEach(k => store.set('k_' + k.id, $('#k-' + k.id).value.trim())); LV.air = null; liveAll(); };
  $('#lv-refresh').onclick = liveAll;
  if (S.tab === 'live') liveAll();
}
const tile = (id, html) => { const b = $(`#${id} .body`); if (b) { b.classList.remove('muted'); b.innerHTML = html; } };
const tileErr = (id, e, what) => tile(id, `<span style="color:var(--bad)">${what} did not answer (${esc(e.message)}).</span> <span class="muted">Use Refresh all to try again.</span>`);
const now = () => new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
function liveAll() { liveBuses(); liveWeatherSea(); liveAir(); liveQuakes(); LIVEX.tiles.forEach(t => t.run()); }

// one call at a time, so that a slow answer cannot land on top of a newer one. LV.bad is when the last call failed, 0 after one that worked
const fetchBuses = () => (LV.busy = LV.busy || getBuses().then(b => { LV.bad = 0; return b; }, e => { LV.bad = Date.now(); throw e; }).finally(() => { LV.busy = null; }));
async function getBuses() {
  const [vp, tu] = await Promise.all([getJSON(srcUrl('rt_vp')), getJSON(srcUrl('rt_tu')).catch(() => ({ entity: [] }))]);
  const ent = (vp.entity || []).filter(e => e.vehicle && e.vehicle.position);
  const ts = +(vp.header && vp.header.timestamp) || Date.now() / 1000;
  const delays = (tu.entity || []).map(e => { const st = ((e.tripUpdate || e.trip_update || {}).stopTimeUpdate || [])[0]; const d = st && (st.arrival || st.departure); return d && d.delay; }).filter(d => d != null && Math.abs(d) < 3600).sort((a, b) => a - b);
  const matched = ent.filter(e => e.vehicle.trip && (e.vehicle.trip.tripId || e.vehicle.trip.trip_id)).length;
  LV.buses = { ent, ts, delays, matched, at: Date.now() }; LV.hist.push([Date.now(), ent.length]); if (LV.hist.length > 120) LV.hist.shift();
  return LV.buses;
}
async function liveBuses() {
  busArm(); if (document.hidden) return;
  try {
    const b = await fetchBuses(), s = D.summary; drawLiveBuses();
    const d = new Date(), mins = d.getHours() * 60 + d.getMinutes(), pi = Math.floor((mins - 240) / 5), exp = pi >= 0 && pi < s.profile.BEST.length ? s.profile.BEST[pi] : null;
    const med = b.delays.length ? b.delays[Math.floor(b.delays.length / 2)] : null, late = b.delays.length ? b.delays.filter(x => x > 300).length / b.delays.length : null;
    const age = Math.max(0, Math.round(Date.now() / 1000 - b.ts));     // the feed's clock can run a little ahead of this one
    tile('t-bus', `<div class="big num">${nfi(b.ent.length)}</div><p class="small">buses reporting a position. ${nfi(b.matched)} are matched to a timetabled trip.</p>
      <dl class="kv" style="margin-top:8px"><dt>Calibrated timetable expects in service now</dt><dd>${exp == null ? 'outside 04:00 to 24:00' : nfi(exp) + ' BEST'}</dd><dt>Median delay against timetable</dt><dd>${med == null ? 'n/a' : (med >= 0 ? '+' : '') + (med / 60).toFixed(1) + ' min'}</dd><dt>More than 5 minutes late</dt><dd>${late == null ? 'n/a' : pct(late)}</dd><dt>Newest position</dt><dd>${age < 5 ? 'just now' : age < 120 ? age + ' s ago' : Math.round(age / 60) + ' min ago'}</dd></dl>
      ${exp ? `<p class="small muted" style="margin-top:8px">${b.ent.length < exp * 0.6 ? 'Fewer buses report than the calibrated timetable expects. Either trackers are missing or service is thinner than the fleet figures imply.' : 'Reporting buses are in line with the calibrated timetable.'}</p>` : ''}
      <div class="src-line">reclaim.city GTFS-Realtime, fetched ${now()}. Tick Live buses on the City map to see them.</div>`);
  } catch (e) { tileErr('t-bus', e, 'The bus feed'); drawLiveBuses(); }
}
// the buses are asked for every 15 seconds while the Live tab is open or the layer is on, never while the page is hidden, and at once when it is seen again
const busArm = () => { clearInterval(busTimer); busTimer = setInterval(busTick, 15000); };
function busTick() { if (document.hidden || S.live === false) return; if (S.tab === 'live') liveBuses(); else if (map && $('#l-live').checked) { busArm(); fetchBuses().then(drawLiveBuses, drawLiveBuses).catch(e => console.error(e)); } else clearInterval(busTimer); }
document.addEventListener('visibilitychange', () => { busTick(); busGlide(); });
const clock = t => new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const busAgo = s => { const m = Math.floor(s / 60); return 'Reported ' + (m < 1 ? 'just now' : m < 120 ? m + ' min ago' : Math.round(m / 60) + ' hours ago'); };
const busHtml = d => `<b>Bus ${esc(d.name)}</b><br>${d.on ? 'On route ' + esc(String(d.on).replace('_', ' ')) : 'Not matched to a trip'}${d.ts ? '<br>' + busAgo(Date.now() / 1000 - d.ts) : ''}`;
const busLook = k => ({ fillColor: k & 1 ? '#0a7d1c' : '#5a6570', fillOpacity: k & 2 ? 0.4 : 1, opacity: k & 2 ? 0.6 : 1 });      // 1: on a route, 2: not heard of for ten minutes, so paler
// One dot for each bus, kept from one refresh to the next under the bus's own id. A bus that has moved glides to its new place (busStep), unless
// that is more than 3 km off or the reader asked for less motion: then it jumps. A new bus appears where it is, and one that has left the feed goes.
function drawLiveBuses() {
  if (!map) return; const b = $('#l-live').checked && LV.buses, seen = new Set(), still = window.matchMedia('(prefers-reduced-motion: reduce)').matches, t = performance.now(), sec = Date.now() / 1000;
  const rest = (d, ll) => { d.m.setLatLng(ll).setRadius(4); d.h.ll = ll; LV.glide.delete(d); };
  if (still) for (const d of LV.glide) rest(d, d.ll);
  for (const e of b ? b.ent : []) { const v = e.vehicle, p = v.position, id = String((v.vehicle && v.vehicle.id) || e.id); if (seen.has(id) || !Number.isFinite(p.latitude) || !Number.isFinite(p.longitude)) continue; seen.add(id);
    const tr = v.trip, on = (tr && (tr.routeId || tr.route_id)) || '', ts = +v.timestamp || 0, k = (on ? 1 : 0) + (ts && sec - ts > 600 ? 2 : 0), ll = L.latLng(p.latitude, p.longitude); let d = LV.dots.get(id);
    if (!d) { d = { id, k, m: L.circleMarker(ll, { renderer: markCanvas, radius: 4, color: '#ffffff', weight: 1.2, interactive: false, ...busLook(k) }).addTo(L_.live) }; d.h = { d, ll, get html() { return busHtml(d); } }; LV.dots.set(id, d); }
    else if (!ll.equals(d.ll)) { const at = d.m.getLatLng(); if (still || at.distanceTo(ll) > 3000) rest(d, ll); else { d.a = at; d.t0 = t; LV.glide.add(d); } }
    if (k !== d.k) d.m.setStyle(busLook(d.k = k));
    d.ll = ll; d.name = (v.vehicle && v.vehicle.label) || e.id; d.on = on; d.ts = ts; }
  for (const [id, d] of LV.dots) if (!seen.has(id)) { L_.live.removeLayer(d.m); LV.dots.delete(id); LV.glide.delete(d); }
  hits.live = [...LV.dots.values()].map(d => d.h);
  if (b) L_.live.addTo(map); else L_.live.remove();
  busTip(1); busNote(); busGlide();
}
// the glide: a straight line over 20 seconds, drawn 12 times a second at most, and only while a dot is moving, the map is in sight and it is not zooming.
// The dot swells as it sets off, for a second and a half, because with the whole city in view the way it goes is only a few pixels long.
function busGlide() { if (!busFrame && LV.glide.size && !document.hidden && S.tab === 'explore') busFrame = setTimeout(() => requestAnimationFrame(busStep), 80); }
function busStep() {
  busFrame = 0; if (map.getZoom() !== LV.z) return;                   // mid-zoom the canvas is stretched: the map's moveend starts the glide again
  const at = performance.now();
  for (const d of LV.glide) { const f = (at - d.t0) / 20000, r = f < 0.075 ? 4 + 4 * Math.sin(Math.PI * Math.max(f, 0) / 0.075) : 4, ll = f < 1 ? L.latLng(d.a.lat + (d.ll.lat - d.a.lat) * f, d.a.lng + (d.ll.lng - d.a.lng) * f) : d.ll; d.m.setLatLng(ll); if (d.m.getRadius() !== r) d.m.setRadius(r); d.h.ll = ll; if (f >= 1) LV.glide.delete(d); }
  busTip(); busGlide();
}
// an open tip or popup stays on its bus while the dot glides, says the bus's latest after a refresh, and goes when the bus leaves the feed
function busTip(fresh) {
  for (const o of [tip, pop]) { const h = o && o.h; if (!h || !h.d || !map.hasLayer(o)) continue;
    if (LV.dots.get(h.d.id) !== h.d) map.removeLayer(o); else { if (o.getLatLng() !== h.ll) o.setLatLng(h.ll); if (fresh) o.setContent(h.html); } }
}
// the lines that show the layer is alive: how many buses and when they were last fetched, or that the last fetch failed and what is shown instead
function busNote() {
  const b = LV.buses, n = LV.dots.size;
  note(!$('#l-live').checked ? '' : `<div>${LV.bad ? `<span style="color:var(--bad)">Not updated at ${clock(LV.bad)}.</span> ${b ? `Showing ${clock(b.at)}.` : 'No buses to show.'}` : b ? `${n === 1 ? '1 bus' : nfi(n) + ' buses'}, updated ${clock(b.at)}` : 'Loading live buses.'}</div>${b ? '<div class="muted">Each bus reports every few minutes, so a dot trails its bus.</div>' : ''}`, 1);
}
async function liveWeatherSea() {
  let wx = null, sea = null;
  try { wx = await getJSON(srcUrl('om_wx')); const c = wx.current, pr = wx.hourly.precipitation.map(v => v || 0), tot = pr.reduce((a, b) => a + b, 0);
    tile('t-wx', `<div class="big num">${nf1(c.temperature_2m)} °C</div><p class="small">Feels like ${nf1(c.apparent_temperature)} °C, humidity ${nfi(c.relative_humidity_2m)}%, wind ${nfi(c.wind_speed_10m)} km/h.</p><h3 style="font-size:13px;margin:10px 0 2px">Rain each hour, next 48 hours, mm</h3><div id="ch-rain"></div><p class="small muted">${tot < 0.1 ? 'No rain forecast.' : nf1(tot) + ' mm in total.'}</p><div class="src-line">Open-Meteo forecast model, fetched ${now()}.</div>`);
    barChart($('#ch-rain'), { vals: pr, labels: wx.hourly.time, unit: 'mm', ymin: 2, short: t => t.slice(8, 10) + ' ' + t.slice(11, 13) + 'h', title: 'Hourly rain' });
  } catch (e) { tileErr('t-wx', e, 'The weather service'); }
  try { sea = await getJSON(srcUrl('om_sea')); const h = sea.hourly.sea_level_height_msl, t = sea.hourly.time; const peaks = []; for (let i = 1; i < h.length - 1; i++) if (h[i] != null && h[i] >= h[i - 1] && h[i] > h[i + 1]) peaks.push(i);
    const nowI = Math.max(0, t.findIndex(x => new Date(x) > new Date()) - 1), next = peaks.find(i => i >= nowI);
    let risk = [];
    if (wx) { const pr = wx.hourly.precipitation; risk = t.map((x, i) => i).filter(i => (pr[i] || 0) >= 10 && peaks.some(p => Math.abs(p - i) <= 2)); }
    tile('t-sea', `<div class="big num">${next != null ? t[next].slice(11, 16) : 'n/a'}</div><p class="small">next high water${next != null ? `, ${nf1(h[next])} m above mean sea level, on ${new Date(t[next]).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}.</p><div id="ch-sea" style="margin-top:8px"></div>
      <p class="small" style="margin-top:6px"><span class="pill ${risk.length ? 'bad' : 'good'}">${risk.length ? risk.length + ' risk hour' + (risk.length > 1 ? 's' : '') : 'Clear'}</span> ${risk.length ? 'Rain of 10 mm an hour or more is forecast within two hours of high water at ' + risk.slice(0, 3).map(i => t[i].slice(11, 16)).join(', ') + '.' : 'No hour in the next 48 has heavy rain within two hours of high water.'}</p><div class="src-line">Open-Meteo marine model off Colaba, fetched ${now()}. A model tide, not the port gauge.</div>`);
    lineChart($('#ch-sea'), { h: 150, title: 'Sea level', series: [{ name: 'Sea level, m', color: cssv('--s1'), pts: h.map((v, i) => [i, v || 0]) }], xticks: [0, 12, 24, 36, 47], xfmt: i => t[Math.round(i)] ? t[Math.round(i)].slice(8, 10) + ' ' + t[Math.round(i)].slice(11, 13) + 'h' : '', yfmt: v => v.toFixed(1), vfmt: v => v.toFixed(2), y0: Math.min(...h) - 0.2, y1: Math.max(...h) + 0.2 });
  } catch (e) { tileErr('t-sea', e, 'The marine service'); }
}
const BANDS = [[30, 'Good', 'good'], [60, 'Satisfactory', 'good'], [90, 'Moderate', 'warn'], [120, 'Poor', 'warn'], [250, 'Very poor', 'bad'], [1e9, 'Severe', 'bad']];
const band = v => BANDS.find(b => v <= b[0]);
async function fetchCPCB() {
  const key = store.get('k_datagov'); let recs = [];
  if (key) { const j = await getJSON(API.cpcb(key, 500, 0), 30000); recs = j.records || []; }
  else { const first = await getJSON(API.cpcb(SAMPLE_KEY, 10, 0), 30000); recs = first.records || []; const total = Math.min(+first.total || 0, 400); const offs = []; for (let o = 10; o < total; o += 10) offs.push(o);
    for (let i = 0; i < offs.length; i += 4) { const part = await Promise.all(offs.slice(i, i + 4).map(o => getJSON(API.cpcb(SAMPLE_KEY, 10, o), 30000).then(j => j.records || []).catch(() => []))); part.forEach(p => recs.push(...p)); } }
  const st = {}; for (const r of recs) { const s = st[r.station] = st[r.station] || { name: r.station, lat: +r.latitude, lon: +r.longitude, at: r.last_update, p: {} }; const v = parseFloat(r.avg_value); if (isFinite(v)) s.p[r.pollutant_id] = v; }
  return Object.values(st);
}
async function liveAir() {
  let html = '', err = null, model = null;
  try { const st = LV.air = LV.air || await fetchCPCB(); const pm = st.filter(s => s.p['PM2.5'] != null).sort((a, b) => b.p['PM2.5'] - a.p['PM2.5']);
    if (!pm.length) throw new Error('no PM2.5 readings returned');
    const med = pm[Math.floor(pm.length / 2)].p['PM2.5'], bm = band(med);
    html += `<div class="big num">${nfi(med)} <span style="font-size:15px;font-weight:500">µg/m³</span></div><p class="small">median PM2.5 across ${pm.length} CPCB monitors. <span class="pill ${bm[2]}">${bm[1]}</span></p>
      <div class="list" style="margin-top:8px;max-height:210px;overflow:auto">${pm.map(s => { const b = band(s.p['PM2.5']); return `<div class="li"><span>${esc(s.name.replace(/, Mumbai.*/, ''))}</span><span class="num">${nfi(s.p['PM2.5'])}</span><span class="pill ${b[2]}">${b[1]}</span></div>`; }).join('')}</div>
      <div class="src-line">CPCB via data.gov.in, readings stamped ${esc(pm[0].at || '')}. Averages as published, banded on the national index for PM2.5.</div>`;
    drawAQ();
  } catch (e) { err = e; LV.air = null; }
  try { const j = await getJSON(srcUrl('om_aq')); model = j[2].current; } catch (e) {}
  // the monitors' service is often slow or busy; the model reading then leads, and the tile says so quietly
  if (err && model && isFinite(model.pm2_5)) { const bm = band(model.pm2_5);
    html += `<div class="big num">${nfi(model.pm2_5)} <span style="font-size:15px;font-weight:500">µg/m³</span></div><p class="small">PM2.5 now in central Mumbai, from the Copernicus air-quality model. <span class="pill ${bm[2]}">${bm[1]}</span></p>`; }
  if (err) html += `<p class="small muted" style="margin-top:8px">The CPCB monitors are not answering just now${model ? ', so the model reading stands in' : ''}. Refresh all asks them again.</p>`;
  if (model) html += `<p class="small muted" style="margin-top:8px">Copernicus model for central Mumbai: PM2.5 ${nfi(model.pm2_5)}, PM10 ${nfi(model.pm10)}, NO₂ ${nfi(model.nitrogen_dioxide)}, ozone ${nfi(model.ozone)} µg/m³.</p>`;
  tile('t-air', html);
}
function drawAQ() {
  if (!map) return; L_.aq.clearLayers(); hits.aq = []; if (!$('#l-aq').checked || !LV.air) return;
  const col = { good: '#0aac23', warn: '#fbb315', bad: '#dc3c3d' };
  for (const s of LV.air) { const v = s.p['PM2.5']; if (v == null || !isFinite(s.lat)) continue; const b = band(v), ll = L.latLng(s.lat, s.lon);
    L.circleMarker(ll, { renderer: markCanvas, radius: 8, color: '#15202b', weight: 1.5, fillColor: col[b[2]], fillOpacity: 1, interactive: false }).addTo(L_.aq);
    hits.aq.push({ ll, html: `<b>${esc(s.name)}</b><br>PM2.5 ${nfi(v)} µg/m³, ${b[1]}${s.p.PM10 != null ? '<br>PM10 ' + nfi(s.p.PM10) : ''}${s.p.NO2 != null ? '<br>NO₂ ' + nfi(s.p.NO2) : ''}<br><span class="muted">${esc(s.at || '')}</span>` }); }
  L_.aq.addTo(map);
}
async function liveQuakes() {
  try { const j = await getJSON(srcUrl('usgs')); const f = j.features || [];
    tile('t-eq', f.length ? `<div class="big num">M ${f[0].properties.mag.toFixed(1)}</div><p class="small">most recent, ${esc(f[0].properties.place || '')}, ${new Date(f[0].properties.time).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}.</p><div class="list" style="margin-top:8px">${f.slice(1, 6).map(q => `<div class="li"><span>${esc(q.properties.place || '')}</span><span class="num">M ${q.properties.mag.toFixed(1)}</span><span class="muted">${new Date(q.properties.time).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</span></div>`).join('')}</div><div class="src-line">USGS catalogue, magnitude 3 and above, fetched ${now()}.</div>` : `<p>No event of magnitude 3 or above on record within 600 km.</p><div class="src-line">USGS catalogue, fetched ${now()}.</div>`);
  } catch (e) { tileErr('t-eq', e, 'The earthquake catalogue'); }
}
// ------------------------------------------------------------------ routing and boot
const TASKS = ['plan', 'rank', 'site', 'gaps', 'metro'], TABS = ['home', 'decide', 'explore', 'city', 'evidence'], VIEW = { home: 'v-home', decide: 'v-dec', explore: 'v-map', city: 'v-city', evidence: 'v-evid' }, SUBS = { city: 'veh', evidence: 'checks' };
const ALIAS = { live: ['city', 'live'], vehicles: ['city', 'veh'], data: ['evidence', 'sources'], sources: ['evidence', 'sources'], checks: ['evidence', 'checks'], models: ['evidence', 'models'], scenarios: ['decide', null] };
function setSub(group, sub) { if (!$(`.subpane[data-group="${group}"][data-sub="${sub}"]`)) sub = group === 'city' ? 'veh' : 'checks'; SUBS[group] = sub; $$(`.subtabs[data-group="${group}"] a`).forEach(x => x.classList.toggle('on', x.dataset.sub === sub)); $$(`.subpane[data-group="${group}"]`).forEach(p => p.classList.toggle('on', p.dataset.sub === sub)); }
function route() {
  let h = location.hash.slice(1) || 'home', task = null, sub = null;
  if (window.Decide && window.Decide.has(h)) { task = h; h = 'decide'; } else if (ALIAS[h]) { [h, sub] = ALIAS[h]; }
  if (!TABS.includes(h)) h = 'home';
  S.tab = h === 'city' && (sub || SUBS.city) === 'live' ? 'live' : h; document.body.dataset.view = h;
  TABS.forEach(k => { $('#' + VIEW[k]).classList.toggle('on', k === h); $$(`[data-tab="${k}"]`).forEach(x => { if (k === h) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); }); });
  $('#main').scrollTop = 0;
  if (h === 'city' || h === 'evidence') setSub(h, sub || SUBS[h]);
  if (h === 'evidence' && SHOWN[SUBS.evidence]) SHOWN[SUBS.evidence]();
  if (h === 'explore' && map) setTimeout(() => { map.invalidateSize(); if (!route.fit) { route.fit = 1; map.fitBounds([[18.893, 72.776], [19.271, 72.981]], { padding: [10, 10], animate: false }); } }, 30);
  if (h === 'home' && window.Decide) window.Decide.leads();
  if (h === 'decide' && window.Decide) window.Decide.show(task);
  if (S.tab === 'live' && S.live) liveAll();
  busGlide();
}
// What the engine's own pages may use when it adds them. A page replaces one of the three pages under How we know, or adds a tab.
// the sign-in box: a name and a password, checked by the engine. The page keeps only the session it gets back, for this tab.
function signInBox() {
  let d = $('#signin');
  if (!d) {
    d = el('dialog', { id: 'signin', class: 'signin', 'aria-labelledby': 'signin-h' }, `<form><h3 id="signin-h">Sign in for the internal view</h3>
      <p class="small muted">Use the name and password you were given for this engine.</p>
      <label class="f">Name<input name="user" autocomplete="username" maxlength="40" required></label>
      <label class="f">Password<input name="pass" type="password" autocomplete="current-password" required></label>
      <p class="si-err small" role="alert" hidden></p>
      <div class="si-b"><button type="button" class="btn" data-x>Cancel</button><button class="btn pri">Sign in</button></div></form>`);
    document.body.appendChild(d);
    const f = $('form', d), err = $('.si-err', d), go = $('button.pri', d);
    $('[data-x]', d).onclick = () => d.close();
    f.onsubmit = async e => { e.preventDefault(); err.hidden = true; go.disabled = true; go.textContent = 'Signing in';
      try { await CS.signIn(f.elements.user.value.trim(), f.elements.pass.value); f.reset(); d.close(); await App.enter(); }
      catch (x) { err.textContent = String(x.message || 'the sign-in failed').replace(/^./, c => c.toUpperCase()).replace(/\.?$/, '.'); err.hidden = false; f.elements.pass.select(); }
      finally { go.disabled = false; go.textContent = 'Sign in'; } };
  }
  if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
  $('input[name="user"]', d).focus();
}
const App = window.App = { $, $$, el, esc, nfi, nf1, pct, hhmm, store, cssv, D, S, HUBS, getJSON, API, SAMPLE_KEY, load, lineChart, barChart, tile, tileErr, now, live: LIVEX, GRADE, checkCards,
  page(sub, render, shown) { PAGES[sub] = render; if (shown) SHOWN[sub] = shown; if (D.summary) render(); },
  addSub(group, sub, label) { const nav = $(`.subtabs[data-group="${group}"]`), last = $$(`.subpane[data-group="${group}"]`).pop(); let pane = $(`.subpane[data-group="${group}"][data-sub="${sub}"]`);
    if (!pane) { nav.appendChild(el('a', { href: '#' + sub, 'data-sub': sub }, esc(label))); pane = el('div', { class: 'wrap subpane', 'data-group': group, 'data-sub': sub, id: sub }); last.after(pane); ALIAS[sub] = [group, sub]; }
    return pane; },
  refresh() { renderLive(); route(); if (window.Decide) window.Decide.rerun(); },
  // ask the engine for its pages; when it wants to know who is asking, the tag in the header opens a sign-in (or, on an
  // engine with a shared key only, takes the key). Once in, the tag names the person and signs them out.
  async enter() { if (!CS.engine || !CS.engine.internal) return false;
    let ok = false; try { ok = await CS.loadInternal(); } catch (e) { console.error(e); }
    const tag = $('#mode-int'); if (tag) { const who = ok ? CS.who : '', act = !ok || !!who;
      tag.hidden = false; tag.className = 'mode ' + (ok ? 'live' : 'snap');
      tag.querySelector('span').textContent = ok ? (who ? 'Internal view · ' + who : 'Internal view') : CS.engine.sign_in ? 'Sign in for the internal view' : 'Enter key for the internal view';
      tag.title = who ? 'Signed in as ' + who + '. Select to sign out.' : ''; tag.style.cursor = act ? 'pointer' : 'default'; tag.tabIndex = act ? 0 : -1;
      if (act) tag.setAttribute('role', 'button'); else tag.removeAttribute('role');
      tag.onclick = !act ? null : who ? () => { if (confirm('Sign out of the internal view?')) CS.signOut().then(() => location.reload()); }
        : CS.engine.sign_in ? signInBox : () => { const k = prompt('Key for the internal view'); if (k) { try { sessionStorage.setItem('cs-api-key', k.trim()); } catch (e) {} App.enter(); } };
      tag.onkeydown = act ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tag.onclick(); } } : null; }
    if (ok) App.refresh(); return ok; } };

async function boot() {
  $('#ind').innerHTML = IND.map(d => `<option value="${d.k}">${d.label}</option>`).join('');
  $('#hub').innerHTML = HUBS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
  window.addEventListener('hashchange', route); route();
  try { [D.summary, D.wards, D.ewards, D.scen, D.base, D.morth, D.access] = await Promise.all([load('summary'), load('wards'), load('ewards'), load('scen'), load('base').catch(() => null), load('morth').catch(() => null), load('access')]); Object.assign(CS.D, D); }
  catch (e) { $('#profile').innerHTML = `<p style="color:var(--bad)">The data files beside this page did not load (${esc(e.message)}). Keep the data folder next to index.html.</p>`; return; }
  { const c = $('#cityc'), wide = CS.area.towns.length > 0; c.textContent = CS.area.name; c.hidden = false; for (const [u, t] of [['ward', `${D.wards.wards.length} wards${wide ? ' and towns' : ''}`], ['ew', `${D.ewards.wards.length} ${wide ? 'zones' : 'electoral wards'}`]]) $(`#unit [data-u="${u}"]`).textContent = t; }
  PAGES.models(); PAGES.checks(); PAGES.sources(); renderLive();
  CS.findEngine().then(() => App.enter()).catch(e => console.error(e));
  try { window.Decide.init({ D, load }); } catch (e) { $('#dc-out').innerHTML = `<p style="color:var(--bad)">The decision engine did not start (${esc(e.message)}).</p>`; console.error(e); }
  try { window.City.init(D.morth); } catch (e) { console.error(e); }
  try { if (window.Ask) window.Ask.init(); } catch (e) { console.error(e); }
  route();
  if (initMap()) {
    drawZones(); toggleRail(); renderProfile(); setupSearch();
    $$('#unit button').forEach(b => b.onclick = () => setUnit(b.dataset.u));
    $('#ind').onchange = async e => { S.ind = e.target.value; if (S.ind === 'from') { await setUnit('ew'); S.from = S.sel; } styleZones(); };
    $('#hub').onchange = e => { S.hub = e.target.value; styleZones(); };
    $('#l-rail').onchange = toggleRail; $('#l-bus').onchange = toggleBus; $('#l-stops').onchange = toggleStops; $('#l-slums').onchange = toggleSlums;
    $('#l-pop').onchange = () => toggleRaster('pop', 'l-pop'); $('#l-bph').onchange = () => toggleRaster('bph', 'l-bph'); $('#l-base').onchange = toggleBase;
    $('#l-live').onchange = () => { drawLiveBuses(); busTick(); };             // what is held is drawn at once, then the feed is asked
    $('#l-aq').onchange = () => { if ($('#l-aq').checked) { note('Loading CPCB monitors.'); (LV.air ? Promise.resolve(LV.air) : fetchCPCB()).then(a => { LV.air = a; note(''); drawAQ(); }).catch(e => note('Air monitors unavailable: ' + e.message)); } else { L_.aq.remove(); hits.aq = []; } };
    setTimeout(() => map.invalidateSize(), 60);
  }
  detectMode().then(() => { if ($('#l-live').checked && S.tab !== 'live') busTick(); });          // a box the browser kept ticked over a reload: the layer is on
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (map) styleZones(); PAGES.models(); window.Decide.repaint(); });
}
boot();
})();
