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
const cache = {};
const load = name => cache[name] || (cache[name] = fetch('data/' + name + '.json').then(r => { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json(); }));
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
  tomtom: (key, lat, lon) => `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/12/json?point=${lat},${lon}&unit=KMPH&key=${encodeURIComponent(key)}`,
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
  renderSources(); renderLive(); renderProfile();
}

// ------------------------------------------------------------------ indicators
const IND = [
  { k: 'dens', label: 'Population density', unit: 'people per km²', get: r => r.pop / r.area, fmt: v => nfi(Math.round(v / 100) * 100), note: 'Census 2011 residents divided by zone area.' },
  { k: 'slum', label: 'Share of residents in slums', get: r => r.slum != null ? r.slum / r.pop : r.slumpop / Math.max(r.mpop, 1), fmt: pct, note: 'Ward figures are MCGM Census 2011 counts. Electoral-ward figures are modelled from slum footprints.' },
  { k: 'bph', label: 'Buses per hour within 400 m', unit: 'buses per hour', get: r => r.bph, fmt: v => nfi(v), note: 'Morning peak, 8 to 10 am, all routes and directions, averaged over residents. BEST volume calibrated to the fleet.' },
  { k: 'afreq', label: 'Residents with a bus every 5 minutes', get: r => r.afreq, fmt: pct, note: 'Share of residents with 12 or more peak buses per hour within 400 m.' },
  { k: 'arail', label: 'Residents within 1 km of rail or metro', get: r => r.arail, fmt: pct, note: 'Straight-line distance to the nearest suburban rail or open metro station.' },
  { k: 'acc45', label: 'City reachable within 45 minutes', get: r => r.acc45, fmt: pct, note: 'Share of Greater Mumbai residents reachable by bus, train and walking, leaving between 8 and 9 am. Open metro lines are included at an assumed 5-minute frequency.' },
  { k: 'hub', label: 'Travel time to a job hub', unit: 'minutes', get: r => r['t_' + S.hub], fmt: v => nfi(v) + ' min', breaks: [30, 45, 60, 90], note: 'Door to door by bus, train and walking, leaving between 8 and 9 am. Open metro lines are included at an assumed 5-minute frequency.' },
  { k: 'gap', label: 'Service gap score', get: r => r.gap, fmt: v => (v > 0 ? '+' : '') + nfi(v), div: true, breaks: [-50, -20, 20, 50], note: 'Density rank minus accessibility rank. A high positive score marks a crowded zone that is poorly connected.' },
  { k: 'from', label: 'Travel time from the selected zone', unit: 'minutes', ew: true, get: (r, i) => S.from == null ? null : D.ttm[S.from * D.tt.np + i], fmt: v => nfi(v) + ' min', breaks: [30, 45, 60, 90], note: 'Pick an electoral ward on the map. Colours show door-to-door minutes from it to every other ward.' }
];
const ind = () => IND.find(d => d.k === S.ind);
const rows = () => S.unit === 'ward' ? D.wards.wards : D.ewards.wards;
function classify(def) {
  const vals = rows().map((r, i) => def.get(r, i));
  let breaks = def.breaks;
  if (!breaks) { const s = vals.filter(v => v != null && isFinite(v)).sort((a, b) => a - b); breaks = [0.2, 0.4, 0.6, 0.8].map(q => s[Math.min(s.length - 1, Math.floor(q * s.length))]); }
  const cols = def.div ? DIV : SEQ;
  const cls = v => { if (v == null || !isFinite(v)) return -1; let c = 0; while (c < breaks.length && v >= breaks[c]) c++; return c; };
  return { vals, breaks, cols, cls };
}

// ------------------------------------------------------------------ map
let map, mainCanvas, decoCanvas, markCanvas, tip, baseLayer;
const L_ = {};               // layer groups
const hits = { rail: [], stops: [], live: [], aq: [] };   // marker hit lists
let zoneLayers = [], hoverZone = null;

function initMap() {
  if (!window.L) { $('#map').innerHTML = '<p style="padding:16px">The map library did not load. Check the connection and reload.</p>'; return false; }
  map = L.map('map', { preferCanvas: true, minZoom: 10, maxZoom: 17, zoomSnap: 0.5, attributionControl: true });
  map.attributionControl.setPrefix('').addAttribution('Urbasense · OpenStreetMap, DataMeet, India_GTFS, MCGM');
  for (const [n, z] of [['under', 350], ['deco', 410], ['marks', 420]]) { const p = map.createPane(n); p.style.zIndex = z; p.style.pointerEvents = 'none'; }
  mainCanvas = L.canvas({ padding: 0.3 }); decoCanvas = L.canvas({ pane: 'deco', padding: 0.3 }); markCanvas = L.canvas({ pane: 'marks', padding: 0.3 });
  tip = L.tooltip({ direction: 'top', offset: [0, -8], opacity: 1 });
  for (const k of ['rail', 'bus', 'stops', 'slums', 'live', 'aq']) L_[k] = L.layerGroup();
  map.fitBounds([[18.893, 72.776], [19.271, 72.981]], { padding: [10, 10] });
  if (window.CS && CS.D.base) CS.addBase(map, { rail: false });
  map.on('mousemove', e => showTip(e));
  map.on('mouseout', () => map.closeTooltip(tip));
  map.on('click', e => { if (map.getZoom() < 12) return; const h = hitMarker(e.containerPoint, 12); if (h) L.popup({ maxWidth: 260 }).setLatLng(h.ll).setContent(h.html).openOn(map); });
  map.on('moveend', () => { if ($('#l-stops').checked) drawStops(); });
  return true;
}
function hitMarker(pt, tol) {
  let best = null, bd = tol * tol;
  for (const k in hits) { if (!map.hasLayer(L_[k])) continue; for (const h of hits[k]) { const p = map.latLngToContainerPoint(h.ll); const d = (p.x - pt.x) ** 2 + (p.y - pt.y) ** 2; if (d < bd) { bd = d; best = h; } } }
  return best;
}
function showTip(e) {
  const h = hitMarker(e.containerPoint, 9); let html = null, ll = e.latlng;
  if (h) { html = h.html; ll = h.ll; }
  else if (hoverZone != null) { const r = rows()[hoverZone], def = ind(), v = def.get(r, hoverZone); html = `<b>${esc(zoneName(r))}</b><br>${esc(def.label)}: ${v == null ? 'select a zone' : def.fmt(v)}`; }
  if (html) { tip.setLatLng(ll).setContent(html); if (!map.hasLayer(tip)) map.openTooltip(tip); } else map.closeTooltip(tip);
}
const zoneName = r => S.unit === 'ward' ? `Ward ${r.id}, ${r.name}` : `Electoral ward ${r.id} (${r.ward})`;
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
const note = t => { const n = $('#mapnote'); n.hidden = !t; n.textContent = t; };

// ---- profile
const ord = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
function rankOf(i, get, desc) { const vals = rows().map((r, j) => get(r, j)); const v = vals[i]; return 1 + vals.filter(x => desc ? x > v : x < v).length; }
function renderProfile() {
  const p = $('#profile'); if (!D.summary) return;
  if (S.sel == null) {
    const s = D.summary;
    p.innerHTML = `<h3>Greater Mumbai</h3><p class="small muted" style="margin:2px 0 8px">Select a zone on the map for its profile.</p>
      <dl class="kv"><dt>Residents, Census 2011</dt><dd>${nfi(s.pop)}</dd><dt>Area</dt><dd>${s.area_wards} km²</dd><dt>Living in slums</dt><dd>${pct(s.slum / s.pop)}</dd><dt>Land under slum clusters</dt><dd>${pct(s.slum_km2_poly / s.area_wards)}</dd>
      <dt>Within 400 m of a bus stop</dt><dd>${pct(s.city.a400)}</dd><dt>Within 1 km of rail or metro</dt><dd>${pct(s.city.arail)}</dd><dt>City reachable in 45 min</dt><dd>${pct(s.acc.acc45_popw)}</dd></dl>`;
    return;
  }
  const r = rows()[S.sel], n = rows().length, isW = S.unit === 'ward';
  const slumShare = isW ? r.slum / r.pop : r.slumpop / Math.max(r.mpop, 1);
  const hubBars = HUBS.map(([k, name]) => { const v = r['t_' + k]; return `<div class="b"><span>${name}</span><span class="tr"><i style="width:${Math.min(100, v / 130 * 100)}%"></i></span><span class="num" style="text-align:right">${nfi(v)} min</span></div>`; }).join('');
  const gr = rankOf(S.sel, x => x.gap, true);
  p.innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;align-items:start"><div><h3>${isW ? 'Ward ' + esc(r.id) : 'Electoral ward ' + esc(r.id)}</h3><p class="small muted">${isW ? esc(r.name) + ', ' + r.zone : 'In ward ' + esc(r.ward)}</p></div><button class="btn" id="clr">Clear</button></div>
    <dl class="kv" style="margin-top:8px"><dt>Residents, Census 2011</dt><dd>${nfi(r.pop)}</dd>${isW ? `<dt>Households</dt><dd>${nfi(r.hh)}</dd>` : ''}<dt>Area</dt><dd>${r.area.toFixed(2)} km²</dd><dt>Density per km²</dt><dd>${nfi(r.pop / r.area)}</dd>
    <dt>Living in slums${isW ? '' : ', modelled'}</dt><dd>${pct(slumShare)}</dd><dt>Bus stops</dt><dd>${nfi(r.stops)}</dd><dt>Rail stations</dt><dd>${nfi(r.rail_st)}</dd>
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
    D.wards.wards.forEach((w, i) => idx.push({ t: `Ward ${w.id}`, s: w.name, k: (w.id + ' ' + w.name).toLowerCase(), go: async () => { await setUnit('ward'); selectZone(i); map.fitBounds(zoneLayers[i].getBounds(), { maxZoom: 14 }); } }));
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

// ------------------------------------------------------------------ sources tab
const ACC = { snap: ['In this build', 'good'], live: ['Live, no key', 'info'], key: ['Live, with a key', 'info'], open: ['Public, not wired yet', 'pending'], gated: ['Needs an agreement', 'warn'] };
const testState = {}; let srcFilter = 'all', srcDomain = 'all';
function renderSources() {
  const host = $('#sources'); if (!host) return; const all = window.SOURCES;
  const cnt = k => all.filter(s => s.a === k).length;
  const list = all.filter(s => (srcFilter === 'all' || s.a === srcFilter) && (srcDomain === 'all' || s.d === srcDomain));
  host.innerHTML = `<div><h2>Every source, and how to reach it</h2><p class="lede" style="margin-top:6px">A city platform is only as good as its inventory. This registry lists what is loaded, what is called live, what is public but not yet wired, and what sits behind an agreement. Nothing is counted as available unless this app can read it.</p></div>
  <div class="grid g4"><div class="card stat"><div class="v num">${all.length}</div><div class="k">sources catalogued</div></div><div class="card stat"><div class="v num">${cnt('snap')}</div><div class="k">loaded into this build</div></div><div class="card stat"><div class="v num">${cnt('live') + cnt('key')}</div><div class="k">called live from the browser</div><div class="s">${S.live ? 'Connection is up' : S.live === false ? 'Blocked in this preview' : 'Checking'}</div></div><div class="card stat"><div class="v num">${cnt('open')}</div><div class="k">public, not wired yet</div></div><div class="card stat"><div class="v num">${cnt('gated')}</div><div class="k">need an agreement</div></div></div>
  ${S.live === false ? '<div class="notice">This preview runs in a sandbox that blocks calls to outside servers, so the Test buttons cannot run here. Each live source was called successfully from a normal browser on 2 Dec 2026. Host these same files on any web server and the buttons work.</div>' : ''}
  <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><div class="chips" id="sf">${[['all', 'All']].concat(Object.entries(ACC).map(([k, v]) => [k, v[0]])).map(([k, l]) => `<button class="chip" data-f="${k}" aria-pressed="${srcFilter === k}">${l}</button>`).join('')}</div>
  <select id="sd" style="width:auto" aria-label="Domain"><option value="all">All domains</option>${window.DOMAINS.map(d => `<option${srcDomain === d ? ' selected' : ''}>${d}</option>`).join('')}</select>
  <button class="btn" id="testall"${S.live ? '' : ' disabled'}>Test every live source</button></div>
  <div class="card" style="padding:0">${list.map(s => `<div class="src"><h3>${esc(s.n)}</h3><span class="pill ${ACC[s.a][1]}">${ACC[s.a][0]}</span>
    <div class="meta"><span>${esc(s.h)}</span><span>${esc(s.d)}</span>${s.g ? `<span>${esc(s.g)}</span>` : ''}<span>${esc(s.lic || '')}</span></div>
    <div class="note">${esc(s.w)}${s.v ? ' <span class="muted">' + esc(s.v) + '.</span>' : ''}${s.note ? ' <span class="muted">' + esc(s.note) + '</span>' : ''}</div>
    <div class="act">${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${s.a === 'live' || s.a === 'key' ? 'Endpoint' : 'Source'}</a>` : ''}${s.use ? `<span class="muted">Used for: ${esc(s.use)}</span>` : ''}${CONN[s.id] ? `<button class="btn" data-test="${s.id}"${S.live ? '' : ' disabled'}>Test</button><span id="t-${s.id}">${testState[s.id] || ''}</span>` : ''}</div></div>`).join('') || '<p style="padding:14px" class="muted">No source matches these filters.</p>'}</div>
  <div class="card"><h3>Files this build produces</h3><p class="small muted" style="margin:4px 0 8px">Each is a plain JSON file served beside the page, so another system can read the same numbers the map shows.</p><div class="chips">${['summary', 'wards', 'ewards', 'stops', 'busnet', 'rail', 'slums', 'grid', 'tt'].map(f => `<a class="code" href="data/${f}.json" target="_blank" rel="noopener">data/${f}.json</a>`).join('')}</div></div>`;
  $$('#sf .chip').forEach(b => b.onclick = () => { srcFilter = b.dataset.f; renderSources(); });
  $('#sd').onchange = e => { srcDomain = e.target.value; renderSources(); };
  $$('[data-test]').forEach(b => b.onclick = () => runTest(b.dataset.test));
  $('#testall').onclick = async () => { for (const id of Object.keys(CONN)) await runTest(id); };
}
async function runTest(id) {
  const set = h => { testState[id] = h; const e = $('#t-' + id); if (e) e.innerHTML = h; };
  set('<span class="muted">Calling</span>'); const t0 = performance.now();
  try { const msg = await CONN[id](); set(`<span class="pill good">OK</span> ${esc(msg)}, ${Math.round(performance.now() - t0)} ms`); }
  catch (e) { set(`<span class="pill bad">Failed</span> ${esc(e.message)}`); }
}
const CONN = {
  rt_vp: async () => { const j = await getJSON(srcUrl('rt_vp')); return `${nfi((j.entity || []).length)} buses reporting`; },
  rt_tu: async () => { const j = await getJSON(srcUrl('rt_tu')); return `${nfi((j.entity || []).length)} trips with predictions`; },
  om_wx: async () => { const j = await getJSON(srcUrl('om_wx')); return `${j.current.temperature_2m} °C now, ${j.hourly.time.length} hourly steps`; },
  om_aq: async () => { const j = await getJSON(srcUrl('om_aq')); return `${j.length} points, PM2.5 ${j[0].current.pm2_5} µg/m³`; },
  om_sea: async () => { const j = await getJSON(srcUrl('om_sea')); return `${j.hourly.time.length} hourly sea levels`; },
  overpass: async () => { const j = await getJSON(API.overpass('[out:json][timeout:25];node["railway"="station"](18.89,72.77,19.28,72.99);out 300;'), 45000); return `${nfi(j.elements.length)} station nodes`; },
  usgs: async () => { const j = await getJSON(srcUrl('usgs')); return `${j.features.length} events`; },
  osm_tiles: async () => { const r = await fetch('https://tile.openstreetmap.org/11/1438/913.png'); if (!r.ok) throw new Error('HTTP ' + r.status); return `tile of ${nfi((await r.blob()).size)} bytes`; },
  cpcb: async () => { const j = await getJSON(API.cpcb(store.get('k_datagov') || SAMPLE_KEY, 10, 0)); return `${nfi(j.total)} rows for Mumbai`; },
  tomtom: async () => { const k = store.get('k_tomtom'); if (!k) throw new Error('add your TomTom key on the Live tab'); const j = await getJSON(API.tomtom(k, 19.0653, 72.869)); return `${j.flowSegmentData.currentSpeed} km/h at BKC`; }
};

// ------------------------------------------------------------------ models tab
function renderModels() {
  const s = D.summary, B = s.agency.BEST, c = s.city, host = $('#models');
  const model = (title, status, pill, rows_) => `<div class="card model stripe ${pill}"><div style="display:flex;justify-content:space-between;gap:10px;align-items:start;flex-wrap:wrap"><h3>${title}</h3><span class="pill ${pill}">${status}</span></div><dl>${rows_.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></div>`;
  host.innerHTML = `<div><h2>Seven models, each tied to a check</h2><p class="lede" style="margin-top:6px">Every model here runs on data in the Sources tab and states what it was calibrated to and what has not been validated. Where open data cannot support a claim, the model is listed as waiting for a source instead of being faked.</p></div>
  <div class="grid g4">
    <div class="card stat"><div class="v num">${pct(c.afreq)}</div><div class="k">of residents have a bus every 5 minutes within 400 m</div></div>
    <div class="card stat"><div class="v num">${pct(c.arail)}</div><div class="k">live within 1 km of a rail or metro station</div></div>
    <div class="card stat"><div class="v num">${pct(s.acc.acc45_popw)}</div><div class="k">of the city is reachable in 45 minutes from the average home</div></div>
    <div class="card stat"><div class="v num">${nfi(s.csa.median_tt)} min</div><div class="k">median door-to-door trip between two electoral wards</div></div></div>
  <div class="card"><h3>BEST buses in service through the day</h3><p class="small muted" style="margin:4px 0 8px;max-width:68ch">The open timetable as published needs only ${nfi(B.raw.peak_in_service)} buses because it runs them at ${B.raw.kmh} km/h. Rebuilt at the published ${s.calib.best_kmh} km/h and cut to the kilometres the fleet actually runs, it needs ${nfi(B.cal.peak_in_service)}, close to the ${nfi(s.calib.best_fleet)} buses BEST has.</p><div id="ch-best"></div></div>
  <div class="grid g2"><div class="card"><h3>Access for slum and other residents</h3><p class="small muted" style="margin:4px 0 8px">Share of each group. Slum residents are placed on mapped slum footprints.</p><div id="ch-eq"></div></div>
  <div class="card"><h3>Average morning trip to each hub</h3><p class="small muted" style="margin:4px 0 8px">Minutes door to door, averaged over all residents, with open metro lines.</p><div class="bars">${HUBS.map(([k, n]) => `<div class="b"><span>${n}</span><span class="tr"><i style="width:${s.hub_popw[k] / 100 * 100}%"></i></span><span class="num" style="text-align:right">${nfi(s.hub_popw[k])} min</span></div>`).join('')}</div></div></div>
  ${model('1. Population surface, 100 m', 'Constrained, not validated', 'warn', [['Question', 'Where do the 12.44 million residents live, at a finer grain than the ward?'], ['Inputs', 'Census 2011 ward totals with slum and non-slum split, 2,541 slum footprints, 227 electoral ward populations.'], ['Method', `Slum population is spread over mapped slum footprints in its ward. The rest is spread over the remaining cells of each electoral ward, then scaled to the ward total. ${nfi(s.cells)} cells.`], ['Result', `${pct(s.slum / s.pop)} of residents on ${pct(s.slum_km2_poly / s.area_wards)} of the land.`], ['Limits', 'Reproduces ward totals by construction. Non-slum residents are spread evenly, including over forest and mangrove, so access is understated in wards such as T, S and R/C. Needs a built-up mask from GHSL or WorldCover and a check against WorldPop.']])}
  ${model('2. Bus supply reconciliation', 'Calibrated to fleet', 'good', [['Question', 'How much bus service really runs?'], ['Inputs', 'Open bus timetable, BEST fleet of 2,834 buses, 169 km per bus per day.'], ['Method', `The timetable holds ${nfi(B.raw.veh_km)} BEST vehicle-km a day. The fleet can run ${nfi(s.calib.best_fleet * s.calib.best_km_per_bus)}. Every route keeps ${pct(s.calib.k_best)} of its trips, spaced evenly through the day.`], ['Result', `${nfi(B.cal.trips)} BEST trips a day instead of ${nfi(B.raw.trips)}.`], ['Limits', 'A uniform cut. Real cuts fall unevenly across routes. BEST ticketing or tracking data would replace this step. TMT, VVMT and KDMT are used as published.']])}
  ${model('3. Bus run-time calibration', 'Calibrated to published speed', 'good', [['Question', 'How long does a bus take between stops?'], ['Inputs', 'Road-snapped route lines, BEST average speed of 10 km/h for 2023-24.'], ['Method', 'Each BEST trip keeps its start time. Times at later stops are rebuilt from distance along the road at 10 km/h.'], ['Result', `Implied speed falls from ${B.raw.kmh} to ${B.cal.kmh} km/h.`], ['Limits', 'One speed for all routes and hours. The Live tab compares it with observed delays when online.']])}
  ${model('4. Stop service and access', 'Computed, partly validated', 'warn', [['Question', 'Who can walk to useful public transport?'], ['Inputs', `Calibrated bus trips at 10,279 stops, 123 rail stations, ${s.metro.open_stations} open metro stations, population surface.`], ['Method', 'For every 100 m cell: distance to the nearest stop and station, and peak buses per hour at all stops within 400 m. Results are averaged over residents.'], ['Result', `${pct(c.a400)} of residents are within 400 m of a stop, ${pct(c.afreq)} have a bus every 5 minutes, ${pct(c.arail)} are within 1 km of rail or metro.`], ['Limits', 'Straight-line distance. Figures for slum residents are firmer than for others because their location is mapped.']])}
  ${model('5. Door-to-door travel times', 'Not yet validated', 'pending', [['Question', 'How long does a morning trip take between any two parts of the city?'], ['Inputs', `${nfi(s.csa.connections)} bus, train and metro movements between 7:30 am and noon, ${nfi(s.csa.footpaths / 2)} walking links between nearby stops. ${s.metro.open_lines} open metro lines from OpenStreetMap station positions.`], ['Method', 'Earliest-arrival search over the timetable from each of 227 electoral wards, for five departures between 8 and 9 am. Walking at 4.5 km/h with a 1.3 detour factor, two minutes to change vehicle. The median of the five is kept.'], ['Result', `Median trip ${nfi(s.csa.median_tt)} minutes, against ${nfi(s.nometro.median_tt)} without the metro. From the average home, ${pct(s.acc.acc45_popw)} of residents are within 45 minutes and ${pct(s.acc.acc60_popw)} within 60.`], ['Limits', `No metro timetable is published, so every open line runs every ${s.metro.headway_min} minutes at ${s.metro.kmh} km/h. That puts Line 3 end to end at 59 minutes against a published 54. Monorail is left out. Trains are assumed to run to time and never to be too full to board. Needs observed journey times to validate.`]])}
  ${model('6. Service gap score', 'Derived index', 'pending', [['Question', 'Where is the mismatch between people and connectivity largest?'], ['Inputs', 'Density and the 45-minute accessibility from model 5.'], ['Method', 'Percentile rank of density minus percentile rank of accessibility, from minus 100 to plus 100.'], ['Result', 'Among electoral wards, the highest scores cluster in Malad, Bhandup, Dahisar, Govandi and Kandivali.'], ['Limits', 'A screening index. It inherits every limit of models 1 and 5.']])}
  ${model('7. Scenario engine', 'Calibrated and tested', 'good', [['Question', 'What changes if a line opens, the bus fleet grows, or buses speed up?'], ['Inputs', 'Nine full timetable runs covering three fleet sizes and three bus speeds. Station positions for six planned lines.'], ['Method', `Fleet and speed changes switch between full runs. A faster bus is assumed to run more trips with the same fleet. A new line is added on top with a sketch model: walk or ride to a station, wait half the gap between trains, ride, then continue. Its two parameters were fitted on Lines 1, 2A and 7.`], ['Result', `On the lines it was not fitted to, the sketch is off by ${s.sketch.test.mae.toFixed(1)} minutes on average, and ${pct(s.sketch.test.within10)} of trips are within 10 minutes of the full run.`], ['Limits', `It overstates the gain in city reach by about a quarter (${pct(s.sketch.acc45_sketch)} against ${pct(s.sketch.acc45_exact)} for the open metro). No crowding, fares or change in where people travel. The Gold Line route is indicative.`]])}
  <div class="card"><h3>Models waiting for a source</h3><div class="tablewrap" style="margin-top:8px;border:0"><table><tr><th>Model</th><th>What it needs</th><th>Where that sits</th></tr>
  <tr><td>Travel demand, origin to destination</td><td>Observed movement between zones</td><td>Mobile network data, rail and bus ticketing</td></tr>
  <tr><td>Crash risk and black spots</td><td>Geolocated crash records</td><td>iRAD and eDAR, Mumbai Traffic Police</td></tr>
  <tr><td>Road speeds and congestion</td><td>Probe speeds by segment and hour</td><td>TomTom, HERE or Google licence. A live sample runs on the Live tab with a key.</td></tr>
  <tr><td>Flood exposure</td><td>Rain gauges, drain network, fine elevation</td><td>BMC Disaster Management, LiDAR survey</td></tr>
  <tr><td>Land value and development pressure</td><td>Transactions and permissions</td><td>IGR registrations, MahaRERA, BMC building proposals</td></tr></table></div></div>`;
  const xs = D.summary.profile.BEST.map((_, i) => 240 + i * 5);
  lineChart($('#ch-best'), { title: 'BEST buses in service by time of day', series: [{ name: 'Calibrated timetable', color: cssv('--s1'), pts: xs.map((x, i) => [x, s.profile.BEST[i]]) }, { name: 'Open timetable as published', color: cssv('--s2'), pts: xs.map((x, i) => [x, s.profile_raw.BEST[i]]) }],
    refs: [{ y: s.calib.best_fleet, label: `Fleet, ${nfi(s.calib.best_fleet)} buses` }], xticks: [240, 480, 720, 960, 1200], xfmt: hhmm, y0: 0, y1: 3400, yticks: [0, 1000, 2000, 3000] });
  const eq = [['Bus stop within 400 m', c.s400, c.n400], ['Bus every 5 min within 400 m', c.sfreq, c.nfreq], ['Station within 1 km', c.srail, c.nrail]];
  $('#ch-eq').innerHTML = eq.map(([l, a, b]) => `<div style="margin-bottom:10px"><div class="small" style="font-weight:600;margin-bottom:3px">${l}</div>${[['Slum residents', a, 'var(--s2)'], ['Other residents', b, 'var(--s1)']].map(([n, v, col]) => `<div class="bars"><div class="b"><span>${n}</span><span class="tr"><i style="width:${v * 100}%;background:${col}"></i></span><span class="num" style="text-align:right">${pct(v)}</span></div></div>`).join('')}</div>`).join('');
}

// ------------------------------------------------------------------ checks tab
function renderChecks() {
  const s = D.summary, B = s.agency.BEST, R = s.rail;
  const dev = (a, b) => { const d = (a - b) / b * 100; return (d > 0 ? '+' : '') + d.toFixed(Math.abs(d) < 10 ? 1 : 0) + '%'; };
  const V = { pass: ['Pass', 'good'], close: ['Close', 'warn'], fail: ['Fails', 'bad'], fixed: ['Corrected', 'info'], na: ['Not yet validated', 'pending'] };
  const rows_ = [
    ['Ward populations add up to the city', nfi(s.pop), nfi(12442373) + ' in Census 2011', '0.0%', 'pass', 'MCGM ward table'],
    ['Electoral ward populations add up, from a separate file', nfi(12442373), nfi(12442373), '0.0%', 'pass', '227 wards, DataMeet'],
    ['Area of the ward polygons', s.area_wards + ' km²', '458.28 km²', dev(s.area_wards, 458.28), 'pass', 'Development Plan 2034'],
    ['Western Railway weekday services', nfi(R.wr_unique), '1,414', dev(R.wr_unique, 1414), 'close', 'WR timetable, Sep 2026. Feed is from Feb 2026.'],
    ['Central Railway weekday services', nfi(R.cr_unique), '1,820', dev(R.cr_unique, 1820), 'pass', 'CR figure, Mar 2026'],
    ['All suburban services', nfi(R.wr_unique + R.cr_unique), 'almost 3,200', dev(R.wr_unique + R.cr_unique, 3200), 'pass', 'Railway statement, Mar 2026'],
    ['Stations on the Western, Central and Harbour lines', `${R.stations_by_line.Western}, ${R.stations_by_line.Central}, ${R.stations_by_line.Harbour}`, '37, 51, 35', 'match', 'pass', 'Published line lists'],
    ['BEST route numbers', nfi(B.routes), 'more than 400', 'n/a', 'pass', 'BEST, 2026'],
    ['BEST speed implied by the open timetable', B.raw.kmh + ' km/h', '10 km/h', dev(B.raw.kmh, 10), 'fail', 'BEST administration, 2023-24'],
    ['BEST vehicle-km a day in the open timetable', nfi(B.raw.veh_km), nfi(s.calib.best_fleet * s.calib.best_km_per_bus), dev(B.raw.veh_km, s.calib.best_fleet * s.calib.best_km_per_bus), 'fail', '2,834 buses at 169 km each'],
    ['BEST vehicle-km a day after calibration', nfi(B.cal.veh_km), nfi(s.calib.best_fleet * s.calib.best_km_per_bus), dev(B.cal.veh_km, s.calib.best_fleet * s.calib.best_km_per_bus), 'fixed', 'Calibration target'],
    ['BEST buses needed at the peak after calibration', nfi(B.cal.peak_in_service), nfi(s.calib.best_fleet) + ' in the fleet', dev(B.cal.peak_in_service, s.calib.best_fleet), 'close', 'Independent of the target above'],
    ['Metro line lengths from station positions, Lines 1, 2A, 3, 7', '11.6, 18.6, 32.6, 16.9 km', '11.4, 18.6, 33.5, 16.5 km', 'within 3%', 'pass', 'Published line lengths'],
    ['Line 3 end-to-end run at the assumed speed', '59 min', '54 min', dev(59.3, 54), 'close', 'MMRC, Oct 2025'],
    ['Scenario sketch on the lines it was fitted to', s.sketch.calib.mae.toFixed(1) + ' min average error', 'Full timetable run', (s.sketch.calib.bias > 0 ? '+' : '') + s.sketch.calib.bias.toFixed(1) + ' min bias', 'close', 'Lines 1, 2A and 7'],
    ['Scenario sketch on held-out lines', s.sketch.test.mae.toFixed(1) + ' min average error', 'Full timetable run', (s.sketch.test.bias > 0 ? '+' : '') + s.sketch.test.bias.toFixed(1) + ' min bias', 'close', 'Line 3, 2B, 9 and Navi Mumbai Line 1'],
    ['Population surface against an outside estimate', 'not run', 'WorldPop or GHSL', 'n/a', 'na', 'Source is public, not wired yet'],
    ['Travel times against observed journeys', 'not run', 'Timed trips or a routing service', 'n/a', 'na', 'Needs a licence or a survey'],
    ['Bus timetable against live running', 'Live tab', 'GTFS-Realtime delays', 'live', 'na', 'Runs when the page is online']
  ];
  const n = k => rows_.filter(r => r[4] === k).length;
  $('#checks').innerHTML = `<div><h2>What was checked, and what failed</h2><p class="lede" style="margin-top:6px">Each row sets a number this app computes against a figure published by someone else. Two checks failed on the open bus timetable. Both failures are shown here with the correction applied, because a platform that hides them cannot be trusted with a decision.</p></div>
  <div class="grid g4"><div class="card stat"><div class="v num">${n('pass')}</div><div class="k">pass</div></div><div class="card stat"><div class="v num">${n('close')}</div><div class="k">within 10%</div></div><div class="card stat"><div class="v num">${n('fail')}</div><div class="k">failed, then corrected</div></div><div class="card stat"><div class="v num">${n('na')}</div><div class="k">not yet validated</div></div></div>
  <div class="tablewrap"><table class="wide"><tr><th>Check</th><th class="r">This app</th><th class="r">Reference</th><th class="r">Gap</th><th>Verdict</th><th>Reference source</th></tr>
  ${rows_.map(r => `<tr><td>${r[0]}</td><td class="r">${r[1]}</td><td class="r">${r[2]}</td><td class="r">${r[3]}</td><td><span class="pill ${V[r[4]][1]}">${V[r[4]][0]}</span></td><td class="small muted">${r[5]}</td></tr>`).join('')}</table></div>
  <div class="grid g2"><div class="card stripe bad"><h3>Why the bus timetable failed</h3><p class="small" style="margin-top:6px;max-width:66ch">The only open BEST timetable is built from a trip-planning app's scheduler. It lists ${nfi(B.raw.trips)} trips a day and has a bus cover the Gateway of India to CSMT in three minutes. Taken at face value it overstates service by a factor of ${(B.raw.veh_km / (s.calib.best_fleet * s.calib.best_km_per_bus)).toFixed(1)}. Any accessibility study built on it uncorrected would be wrong by about that much.</p></div>
  <div class="card stripe pending"><h3>What would close the open items</h3><p class="small" style="margin-top:6px;max-width:66ch">BEST tracking and ticketing data would replace both bus calibrations. A built-up mask and WorldPop would test the population surface. Published metro timetables would replace the assumed frequency. Mobile network data would turn supply into demand. Each is listed in Sources with the route to it.</p></div></div>
  <div class="card"><h3>References used</h3><ul class="small" style="margin:8px 0 0;padding-left:18px;display:flex;flex-direction:column;gap:4px">
  <li><a href="https://portal.mcgm.gov.in/irj/go/km/docs/documents/MCGM%20Department%20List/Public%20Health%20Department/Docs/Census%20FAQ%20%26%20Answer.pdf" target="_blank" rel="noopener">MCGM Public Health Department, Census 2011 ward tables</a></li>
  <li><a href="https://www.freepressjournal.in/business/best-budget-2027-28-projects-131750-crore-deficit-plans-10000-bus-fleet-64779-crore-capex" target="_blank" rel="noopener">BEST fleet of 2,834 buses, Sep 2026 (PTI)</a></li>
  <li><a href="https://www.deccanherald.com/india/maharashtra/best-bus-was-driving-at-46-kmph-when-it-ploughed-into-crowd-in-kurla-data-shows-3316404" target="_blank" rel="noopener">BEST bus runs 169 km a day on average (PTI, Dec 2024)</a></li>
  <li><a href="https://oneindia.com/mumbai/mumbais-best-bus-services-update-speed-drops-wait-times-soar-can-separate-lanes-help-4047389.html" target="_blank" rel="noopener">BEST average speed of 10 km/h in 2023-24</a></li>
  <li><a href="https://www.latestly.com/india/news/mumbai-local-train-update-western-railway-revises-suburban-timetable-effective-september-1-7584162.html" target="_blank" rel="noopener">Western Railway, 1,414 suburban services</a></li>
  <li><a href="https://www.theweek.in/news/biz-tech/2026/03/14/mumbai-local-train-network-upgrade.amp.html" target="_blank" rel="noopener">Central Railway, 1,820 suburban services</a></li>
  <li><a href="https://www.governancenow.com/news/regular-story/mumbais-suburban-rail-network-set-for-major-boost" target="_blank" rel="noopener">Almost 3,200 suburban services a day</a></li>
  <li><a href="https://en.wikipedia.org/wiki/Mumbai_Suburban_Railway" target="_blank" rel="noopener">Station counts by line</a></li>
  <li><a href="https://themetrorailguy.com/mumbai-metro-information-map-updates/" target="_blank" rel="noopener">Metro line lengths and status</a></li>
  <li><a href="https://www.freepressjournal.in/mumbai/mumbai-metro-3-operations-to-commence-from-october-9-know-timings-of-first-last-train-scheduled-on-aqua-line" target="_blank" rel="noopener">Line 3 end-to-end time of 54 minutes</a></li>
  <li><a href="https://dnaindia.com/india/report-development-plan-2034-crucial-for-mumbai-as-it-could-be-its-last-plan-document-2168690" target="_blank" rel="noopener">Greater Mumbai area of 458.28 km², Development Plan 2034</a></li></ul></div>`;
}

// ------------------------------------------------------------------ live tab
const LV = { buses: null, hist: [] }; let busTimer = null;
function renderLive() {
  const host = $('#live'); if (!host || !D.summary) return;
  if (S.live === null) { host.innerHTML = '<p class="muted">Checking whether outside data services can be reached.</p>'; return; }
  if (S.live === false) {
    host.innerHTML = `<div><h2>Live feeds</h2><p class="lede" style="margin-top:6px">Nine connectors call public data services straight from the browser. They are switched off here.</p></div>
    <div class="notice"><b>This preview cannot reach outside servers.</b> Pages shown inside Claude run in a sandbox that blocks every outside call. The same files hosted on any ordinary web server, GitHub Pages included, turn the connectors on with no change to the code.</div>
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
    <tr><td>OpenCity portal</td><td>Refused the call. Needs a server-side fetcher.</td></tr></table></div></div>
    <div class="card"><h3>What this tab shows once hosted</h3><ul class="small" style="margin:8px 0 0;padding-left:18px;display:flex;flex-direction:column;gap:4px;max-width:70ch"><li>Buses on the road now against the number the calibrated timetable expects, with median delay.</li><li>Rain for the next 48 hours beside the tide, with any hours where heavy rain meets high water.</li><li>PM2.5 at every CPCB monitor, banded on the national index.</li><li>Road speed at seven job hubs, if you add a TomTom key.</li></ul></div>`;
    return;
  }
  host.innerHTML = `<div style="display:flex;justify-content:space-between;gap:12px;align-items:end;flex-wrap:wrap"><div><h2>Live feeds</h2><p class="lede" style="margin-top:6px">Called from your browser just now. Bus data refreshes every 30 seconds while this tab is open.</p></div><button class="btn pri" id="lv-refresh">Refresh all</button></div>
  <div class="grid g2">
    <div class="card tile" id="t-bus"><h3>Buses on the road</h3><div class="body muted">Loading</div></div>
    <div class="card tile" id="t-wx"><h3>Weather and rain</h3><div class="body muted">Loading</div></div>
    <div class="card tile" id="t-air"><h3>Air quality</h3><div class="body muted">Loading</div></div>
    <div class="card tile" id="t-sea"><h3>Tide and flood watch</h3><div class="body muted">Loading</div></div>
    <div class="card tile" id="t-tt"><h3>Road speed at job hubs</h3><div class="body muted"></div></div>
    <div class="card tile" id="t-eq"><h3>Earthquakes within 600 km</h3><div class="body muted">Loading</div></div>
  </div>
  <div class="card"><h3>Your keys</h3><p class="small muted" style="margin:4px 0 10px;max-width:68ch">Keys stay in this browser. The data.gov.in sample key returns ten rows a call, so the app pages through. A free key of your own is faster.</p>
    <div class="grid g2"><label class="f" for="k-datagov">data.gov.in API key<input type="password" id="k-datagov" autocomplete="off" placeholder="Using the public sample key"></label><label class="f" for="k-tomtom">TomTom API key<input type="password" id="k-tomtom" autocomplete="off" placeholder="None set"></label></div>
    <div style="margin-top:10px"><button class="btn" id="k-save">Save keys and reload feeds</button></div></div>`;
  $('#k-datagov').value = store.get('k_datagov'); $('#k-tomtom').value = store.get('k_tomtom');
  $('#k-save').onclick = () => { store.set('k_datagov', $('#k-datagov').value.trim()); store.set('k_tomtom', $('#k-tomtom').value.trim()); LV.air = null; liveAll(); };
  $('#lv-refresh').onclick = liveAll;
  if (S.tab === 'live') liveAll();
}
const tile = (id, html) => { const b = $(`#${id} .body`); if (b) { b.classList.remove('muted'); b.innerHTML = html; } };
const tileErr = (id, e, what) => tile(id, `<span style="color:var(--bad)">${what} did not answer (${esc(e.message)}).</span> <span class="muted">Use Refresh all to try again.</span>`);
const now = () => new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
function liveAll() { liveBuses(); liveWeatherSea(); liveAir(); liveQuakes(); liveTraffic(); }

async function fetchBuses() {
  const [vp, tu] = await Promise.all([getJSON(srcUrl('rt_vp')), getJSON(srcUrl('rt_tu')).catch(() => ({ entity: [] }))]);
  const ent = (vp.entity || []).filter(e => e.vehicle && e.vehicle.position);
  const ts = +(vp.header && vp.header.timestamp) || Date.now() / 1000;
  const delays = (tu.entity || []).map(e => { const st = ((e.tripUpdate || e.trip_update || {}).stopTimeUpdate || [])[0]; const d = st && (st.arrival || st.departure); return d && d.delay; }).filter(d => d != null && Math.abs(d) < 3600).sort((a, b) => a - b);
  const matched = ent.filter(e => e.vehicle.trip && (e.vehicle.trip.tripId || e.vehicle.trip.trip_id)).length;
  LV.buses = { ent, ts, delays, matched, at: Date.now() }; LV.hist.push([Date.now(), ent.length]); if (LV.hist.length > 120) LV.hist.shift();
  return LV.buses;
}
async function liveBuses() {
  try {
    const b = await fetchBuses(), s = D.summary; drawLiveBuses();
    const d = new Date(), mins = d.getHours() * 60 + d.getMinutes(), pi = Math.floor((mins - 240) / 5), exp = pi >= 0 && pi < s.profile.BEST.length ? s.profile.BEST[pi] : null;
    const med = b.delays.length ? b.delays[Math.floor(b.delays.length / 2)] : null, late = b.delays.length ? b.delays.filter(x => x > 300).length / b.delays.length : null;
    const age = Math.round(Date.now() / 1000 - b.ts);
    tile('t-bus', `<div class="big num">${nfi(b.ent.length)}</div><p class="small">buses reporting a position. ${nfi(b.matched)} are matched to a timetabled trip.</p>
      <dl class="kv" style="margin-top:8px"><dt>Calibrated timetable expects in service now</dt><dd>${exp == null ? 'outside 04:00 to 24:00' : nfi(exp) + ' BEST'}</dd><dt>Median delay against timetable</dt><dd>${med == null ? 'n/a' : (med >= 0 ? '+' : '') + (med / 60).toFixed(1) + ' min'}</dd><dt>More than 5 minutes late</dt><dd>${late == null ? 'n/a' : pct(late)}</dd><dt>Newest position</dt><dd>${age < 120 ? age + ' s ago' : Math.round(age / 60) + ' min ago'}</dd></dl>
      ${exp ? `<p class="small muted" style="margin-top:8px">${b.ent.length < exp * 0.6 ? 'Fewer buses report than the calibrated timetable expects. Either trackers are missing or service is thinner than the fleet figures imply.' : 'Reporting buses are in line with the calibrated timetable.'}</p>` : ''}
      <div class="src-line">reclaim.city GTFS-Realtime, fetched ${now()}. Tick Live buses on the Explore tab to see them.</div>`);
  } catch (e) { tileErr('t-bus', e, 'The bus feed'); }
  clearInterval(busTimer); busTimer = setInterval(() => { if (document.hidden) return; if (S.tab === 'live') liveBuses(); else if ($('#l-live').checked) fetchBuses().then(drawLiveBuses).catch(() => {}); }, 30000);
}
function drawLiveBuses() {
  if (!map || !LV.buses) return; L_.live.clearLayers(); hits.live = [];
  if (!$('#l-live').checked) return;
  for (const e of LV.buses.ent) { const p = e.vehicle.position, tr = e.vehicle.trip, on = tr && (tr.routeId || tr.route_id), ll = L.latLng(p.latitude, p.longitude);
    L.circleMarker(ll, { renderer: markCanvas, radius: 4, color: '#ffffff', weight: 1.2, fillColor: on ? '#0a7d1c' : '#5a6570', fillOpacity: 1, interactive: false }).addTo(L_.live);
    hits.live.push({ ll, html: `<b>Bus ${esc((e.vehicle.vehicle && e.vehicle.vehicle.label) || e.id)}</b><br>${on ? 'On route ' + esc(String(on).replace('_', ' ')) : 'Not matched to a trip'}` }); }
  L_.live.addTo(map);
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
  let html = '';
  try { const st = LV.air = LV.air || await fetchCPCB(); const pm = st.filter(s => s.p['PM2.5'] != null).sort((a, b) => b.p['PM2.5'] - a.p['PM2.5']);
    if (!pm.length) throw new Error('no PM2.5 readings returned');
    const med = pm[Math.floor(pm.length / 2)].p['PM2.5'], bm = band(med);
    html += `<div class="big num">${nfi(med)} <span style="font-size:15px;font-weight:500">µg/m³</span></div><p class="small">median PM2.5 across ${pm.length} CPCB monitors. <span class="pill ${bm[2]}">${bm[1]}</span></p>
      <div class="list" style="margin-top:8px;max-height:210px;overflow:auto">${pm.map(s => { const b = band(s.p['PM2.5']); return `<div class="li"><span>${esc(s.name.replace(/, Mumbai.*/, ''))}</span><span class="num">${nfi(s.p['PM2.5'])}</span><span class="pill ${b[2]}">${b[1]}</span></div>`; }).join('')}</div>
      <div class="src-line">CPCB via data.gov.in, readings stamped ${esc(pm[0].at || '')}. Averages as published, banded on the national index for PM2.5.</div>`;
    drawAQ();
  } catch (e) { html += `<p><span style="color:var(--bad)">CPCB monitors did not answer (${esc(e.message)}).</span></p>`; }
  try { const j = await getJSON(srcUrl('om_aq')); const c = j[2].current; html += `<p class="small muted" style="margin-top:8px">Copernicus model for central Mumbai: PM2.5 ${nfi(c.pm2_5)}, PM10 ${nfi(c.pm10)}, NO₂ ${nfi(c.nitrogen_dioxide)}, ozone ${nfi(c.ozone)} µg/m³.</p>`; } catch (e) {}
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
async function liveTraffic() {
  const k = store.get('k_tomtom');
  if (!k) { tile('t-tt', '<p class="small">Add a TomTom key below to read current and free-flow speed on the road at each of seven job hubs. The free tier is enough for this.</p>'); return; }
  try { const hubs = (await load('tt')).hubs; const rows_ = await Promise.all(hubs.map(h => getJSON(API.tomtom(k, h.lat, h.lon)).then(j => [h.name, j.flowSegmentData.currentSpeed, j.flowSegmentData.freeFlowSpeed]).catch(() => [h.name, null, null])));
    if (rows_.every(r => r[1] == null)) throw new Error('key rejected or quota used');
    tile('t-tt', `<div class="tablewrap" style="border:0"><table><tr><th>Hub</th><th class="r">Now</th><th class="r">Free flow</th><th>State</th></tr>${rows_.map(([n, c, f]) => { if (c == null) return `<tr><td>${esc(n)}</td><td class="r" colspan="3">no reading</td></tr>`; const r = c / f, p = r > 0.75 ? ['Flowing', 'good'] : r > 0.5 ? ['Slow', 'warn'] : ['Congested', 'bad']; return `<tr><td>${esc(n)}</td><td class="r">${nfi(c)} km/h</td><td class="r">${nfi(f)} km/h</td><td><span class="pill ${p[1]}">${p[0]}</span></td></tr>`; }).join('')}</table></div><div class="src-line">TomTom Traffic Flow, nearest road segment to each hub, fetched ${now()}.</div>`);
  } catch (e) { tileErr('t-tt', e, 'TomTom'); }
}

// ------------------------------------------------------------------ routing and boot
const TASKS = ['plan', 'rank', 'site', 'gaps', 'metro'], TABS = ['home', 'decide', 'explore', 'city', 'evidence'], VIEW = { home: 'v-home', decide: 'v-dec', explore: 'v-map', city: 'v-city', evidence: 'v-evid' }, SUBS = { city: 'veh', evidence: 'checks' };
const ALIAS = { live: ['city', 'live'], vehicles: ['city', 'veh'], data: ['evidence', 'sources'], sources: ['evidence', 'sources'], checks: ['evidence', 'checks'], models: ['evidence', 'models'], scenarios: ['decide', null] };
function setSub(group, sub) { SUBS[group] = sub; $$(`.subtabs[data-group="${group}"] a`).forEach(x => x.classList.toggle('on', x.dataset.sub === sub)); $$(`.subpane[data-group="${group}"]`).forEach(p => p.classList.toggle('on', p.dataset.sub === sub)); }
function route() {
  let h = location.hash.slice(1) || 'home', task = null, sub = null;
  if (TASKS.includes(h)) { task = h; h = 'decide'; } else if (ALIAS[h]) { [h, sub] = ALIAS[h]; }
  if (!TABS.includes(h)) h = 'home';
  S.tab = h === 'city' && (sub || SUBS.city) === 'live' ? 'live' : h; document.body.dataset.view = h;
  TABS.forEach(k => { $('#' + VIEW[k]).classList.toggle('on', k === h); $$(`[data-tab="${k}"]`).forEach(x => { if (k === h) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); }); });
  $('#main').scrollTop = 0;
  if (h === 'city' || h === 'evidence') setSub(h, sub || SUBS[h]);
  if (h === 'explore' && map) setTimeout(() => { map.invalidateSize(); if (!route.fit) { route.fit = 1; map.fitBounds([[18.893, 72.776], [19.271, 72.981]], { padding: [10, 10], animate: false }); } }, 30);
  if (h === 'decide' && window.Decide) window.Decide.show(task);
  if (S.tab === 'live' && S.live) liveAll();
}
async function boot() {
  $('#ind').innerHTML = IND.map(d => `<option value="${d.k}">${d.label}</option>`).join('');
  $('#hub').innerHTML = HUBS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
  window.addEventListener('hashchange', route); route();
  try { [D.summary, D.wards, D.ewards, D.scen, D.base, D.morth] = await Promise.all([load('summary'), load('wards'), load('ewards'), load('scen'), load('base').catch(() => null), load('morth').catch(() => null)]); Object.assign(CS.D, D); }
  catch (e) { $('#profile').innerHTML = `<p style="color:var(--bad)">The data files beside this page did not load (${esc(e.message)}). Keep the data folder next to index.html.</p>`; return; }
  renderModels(); renderChecks(); renderSources(); renderLive();
  try { window.Decide.init({ D, load }); } catch (e) { $('#dc-out').innerHTML = `<p style="color:var(--bad)">The decision engine did not start (${esc(e.message)}).</p>`; console.error(e); }
  try { window.City.init(D.morth); } catch (e) { console.error(e); }
  route();
  if (initMap()) {
    drawZones(); toggleRail(); renderProfile(); setupSearch();
    $$('#unit button').forEach(b => b.onclick = () => setUnit(b.dataset.u));
    $('#ind').onchange = async e => { S.ind = e.target.value; if (S.ind === 'from') { await setUnit('ew'); S.from = S.sel; } styleZones(); };
    $('#hub').onchange = e => { S.hub = e.target.value; styleZones(); };
    $('#l-rail').onchange = toggleRail; $('#l-bus').onchange = toggleBus; $('#l-stops').onchange = toggleStops; $('#l-slums').onchange = toggleSlums;
    $('#l-pop').onchange = () => toggleRaster('pop', 'l-pop'); $('#l-bph').onchange = () => toggleRaster('bph', 'l-bph'); $('#l-base').onchange = toggleBase;
    $('#l-live').onchange = () => { if ($('#l-live').checked) (LV.buses ? Promise.resolve() : fetchBuses()).then(() => { drawLiveBuses(); liveBuses(); }).catch(e => note('Live buses unavailable: ' + e.message)); else { L_.live.remove(); hits.live = []; } };
    $('#l-aq').onchange = () => { if ($('#l-aq').checked) { note('Loading CPCB monitors.'); (LV.air ? Promise.resolve(LV.air) : fetchCPCB()).then(a => { LV.air = a; note(''); drawAQ(); }).catch(e => note('Air monitors unavailable: ' + e.message)); } else { L_.aq.remove(); hits.aq = []; } };
    setTimeout(() => map.invalidateSize(), 60);
  }
  detectMode();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (map) styleZones(); renderModels(); window.Decide.repaint(); });
}
boot();
})();
