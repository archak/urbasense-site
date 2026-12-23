/* The map Home opens with: the app's own base map and, over it, the finding that is lit.
   A question draws its finding by returning a scene, which is plain data. Every part but the title may be left out:
     title    what the map shows, for the key and for a screen reader
     key      [[colour, words, shape], ...]        shape 'dot' or 'line', a square without one; no colour, a line of words
     areas    [{ geom, color }, ...]               geom as in the ward files
     lines    [{ at: [[lat, lon], ...], color }, ...]
     dots     [{ at: [lat, lon], r, color, edge, text }, ...]
     picture  { grid, layer }                      one layer of a grid of water depths
     names    [{ at: [lat, lon], r, html }, ...]   words to stand by a place; r is the size of what is drawn there, 0 for an area
   The map stands still, so the page scrolls past it and a finger is never caught on it. Its foot is kept clear of words. */
window.HomeMap = (() => {
'use strict';
const { $, esc } = CS, FOOT = 64, EDGE = 12, FAR = [4, 15, 30, 50, 76, 106];
const WAYS = [[1, 0], [-1, 0], [1, -0.4], [1, 0.4], [-1, -0.4], [-1, 0.4], [1, -0.8], [1, 0.8], [-1, -0.8], [-1, 0.8], [0, -1], [0, 1], [0.5, -1], [0.5, 1], [-0.5, -1], [-0.5, 1]];
const box = $('#hmap'), over = $('#hmap-over'), key = $('#hmap-key'), ask = $('.hero-ask');
let map = null, scene = null, turn = 0, opened = false, fitted = '', drawn = '';
const ready = Promise.race([document.fonts ? document.fonts.ready : null, new Promise(r => setTimeout(r, 1200))]);

// a box on the map, in pixels from its top left corner
const rect = e => { const o = box.getBoundingClientRect(), q = e.getBoundingClientRect(); return [q.left - o.left, q.top - o.top, q.right - o.left, q.bottom - o.top]; };
const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
// how much of the map's left side the question box stands on: nothing where it stands below the map
const left = () => { const q = rect(ask); return hit(q, [0, 0, box.clientWidth, box.clientHeight]) ? q[2] : 0; };
// whether the straight line from a to b passes through the box q
const cuts = ([a, b], q) => { let from = 0, to = 1; for (const [d, r] of [[a[0] - b[0], a[0] - q[0]], [b[0] - a[0], q[2] - a[0]], [a[1] - b[1], a[1] - q[1]], [b[1] - a[1], q[3] - a[1]]]) { if (!d) { if (r < 0) return false; } else if (d < 0) from = Math.max(from, r / d); else to = Math.min(to, r / d); } return from < to; };

function fit() {
  const l = left(), now = [box.clientWidth, box.clientHeight, l].join(); if (now === fitted) return; fitted = now;
  map.invalidateSize({ animate: false, pan: false });
  // the whole city: the box that holds the middle of every ward, in the part of the map that nothing stands on
  map.fitBounds(CS.D.ewards.wards.map(z => z.pt), { animate: false, paddingTopLeft: [l + EDGE, EDGE + 6], paddingBottomRight: [EDGE, FOOT] });
}
function make() {
  if (!box || !box.clientWidth || !window.L || !CS.D.base) return false;
  if (map) return true;
  map = L.map(box, { zoomSnap: 0, zoomControl: false, attributionControl: false, dragging: false, touchZoom: false, doubleClickZoom: false, scrollWheelZoom: false, boxZoom: false, keyboard: false, zoomAnimation: false });
  L.control.attribution({ position: 'topright', prefix: false }).addAttribution(CS.MAP_CREDIT).addTo(map);
  fit(); CS.addBase(map); map.setMaxBounds(null); fitted = ''; fit();
  // the city's wards in outline, under the roads, so that it stands out from the towns around it
  map.createPane('hm-wards').style.zIndex = 350; const wards = L.canvas({ pane: 'hm-wards', padding: 0.1 });
  CS.D.wards.geom.forEach(g => L.polygon(g.map(p => p.map(r => r.map(q => [q[1], q[0]]))), { renderer: wards, color: '#8a9db3', weight: 0.9, opacity: 0.8, fill: false, interactive: false }).addTo(map));
  return true;
}

// draw what is lit. enter: this is the first of it, and it draws itself in
function draw(enter) {
  const s = scene, W = box.clientWidth, H = box.clientHeight, at = p => { const q = map.latLngToContainerPoint(p); return [+q.x.toFixed(1), +q.y.toFixed(1)]; }, path = l => 'M' + l.map(p => at(p).join(' ')).join('L');
  const step = (i, l) => `style="--i:${(i / l.length).toFixed(2)}"`, dots = s.dots || [], names = s.names || [], areas = s.areas || [];
  over.classList.toggle('in', !!enter); over.innerHTML = '';
  if (s.picture) { const G = s.picture.grid, cv = s.canvas || (s.canvas = CS.depthPicture(G, s.picture.layer)), [sw, ne] = G.bounds, a = at([ne[0], sw[1]]), b = at([sw[0], ne[1]]); cv.style.cssText = `left:${a[0]}px;top:${a[1]}px;width:${b[0] - a[0]}px;height:${b[1] - a[1]}px`; over.append(cv); }
  over.insertAdjacentHTML('beforeend', `<svg width="${W}" height="${H}">` +
    areas.map((a, i) => `<path class="area" ${step(i, areas)} fill="${a.color}" stroke="${a.color}" d="${a.geom.map(g => g.map(r => path(r.map(p => [p[1], p[0]])) + 'Z').join('')).join('')}"/>`).join('') +
    (s.lines || []).map(l => `<path class="line under" pathLength="1" d="${path(l.at)}"/><path class="line" pathLength="1" stroke="${l.color}" d="${path(l.at)}"/>`).join('') +
    dots.map((d, i) => { const [x, y] = at(d.at); return `<g class="dot" ${step(i, dots)}><circle cx="${x}" cy="${y}" r="${d.r}" fill="${d.color}" stroke="${d.edge || '#fff'}"/>${d.text == null ? '' : `<text x="${x}" y="${y}" dy=".36em">${esc(d.text)}</text>`}</g>`; }).reverse().join('') + '</svg>');          // the first dot is drawn last, on top
  key.hidden = !s.title;
  key.innerHTML = s.title ? `<div class="t">${esc(s.title)}</div>` + (s.key || []).map(k => `<div class="row${k[0] ? '' : ' muted'}">${k[0] ? `<span class="sw ${k[2] || ''}" style="background:${k[0]}"></span>` : ''}${esc(k[1])}</div>`).join('') : '';

  // Each name stands by its place where it covers nothing else: close to it if it can, else further off with a thin line
  // back. A name with no room is left out; the place is still marked, and the finding's own screen names it. Which name is
  // placed first matters, so a few orders are tried and the one that places most of them, closest in, is kept.
  const svg = over.querySelector('svg'), taken = [ask, key].concat([...box.querySelectorAll('.leaflet-control')]).filter(e => e.offsetWidth).map(rect);
  dots.forEach(d => { const [x, y] = at(d.at); taken.push([x - d.r, y - d.r, x + d.r, y + d.r]); });
  const P = names.map(n => at(n.at)), mid = [0, 1].map(c => P.reduce((t, p) => t + p[c], 0) / (P.length || 1));
  over.insertAdjacentHTML('beforeend', names.map((n, i) => `<span class="nm" ${step(i, names)}>${n.html}</span>`).join(''));
  const els = [...over.querySelectorAll('.nm')], every = names.map((n, i) => {
    const [x, y] = P[i], r = n.r, w = els[i].offsetWidth, h = els[i].offsetHeight, out = d => d[0] * (x - mid[0]) + d[1] * (y - mid[1]), ways = WAYS.slice().sort((a, b) => out(b) - out(a)), spots = r ? [] : [[0, 0, 0]];
    FAR.forEach(f => ways.forEach(d => spots.push([d[0], d[1], r + f])));
    return spots.map(([dx, dy, g]) => { const cx = x + dx * (g + w / 2), cy = y + dy * (g + h / 2), q = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], nx = Math.max(q[0] - 2, Math.min(q[2] + 2, x)), ny = Math.max(q[1], Math.min(q[3], y)), far = Math.hypot(nx - x, ny - y);
      return { q, far: g, line: far > r + 9 ? [[x + (nx - x) * r / far, y + (ny - y) * r / far], [nx, ny]] : null }; })
      .filter(({ q, line }) => q[0] >= 6 && q[1] >= 4 && q[2] <= W - 6 && q[3] <= H - FOOT && !taken.some(t => hit(t, q) || (line && !hit(t, [x, y, x, y]) && cuts(line, t)))); });
  const place = order => { const got = [], full = []; let cost = 0; for (const i of order) {
    const at = [...P[i], ...P[i]], fits = under => every[i].find(({ q, line }) => !full.some(f => hit(f.box, q) || (f.line && cuts(f.line, q)) || (line && cuts(line, f.box) && !(under && hit(f.box, at))))); let c = fits(false); if (!c) { c = fits(true); cost += 200; }          // as a last resort the line starts under the name of the place next door
    if (c) { got[i] = c; full.push({ box: [c.q[0] - 3, c.q[1] - 2, c.q[2] + 3, c.q[3] + 2], line: c.line }); cost += c.far; } else cost += 1e4; } return { got, full, cost }; };
  const first = names.map((n, i) => i), best = first.flatMap(i => { const o = first.slice(i).concat(first.slice(0, i)); return [o, o.slice().reverse()]; }).map(place).reduce((a, b) => (b.cost < a.cost ? b : a), { got: [], full: [], cost: Infinity });
  els.forEach((e, i) => { const c = best.got[i]; if (!c) { e.remove(); return; } const { q, line } = c, x = P[i][0];
    e.style.left = Math.round(q[0]) + 'px'; e.style.top = Math.round(q[1]) + 'px'; e.classList.add(q[2] < x ? 'west' : q[0] > x ? 'east' : 'mid');
    if (line) svg.insertAdjacentHTML('beforeend', `<path class="lead" ${step(i, names)} d="M${line[0].join(' ')}L${line[1].join(' ')}"/>`); });
  taken.push(...best.full.map(f => f.box));
  // the base map's own labels give way to all of it
  const lab = map.getPane('cs-label'); if (lab) [...lab.children].forEach(e => { e.style.visibility = taken.some(t => hit(t, rect(e))) ? 'hidden' : ''; });
  box.setAttribute('aria-label', 'Map of the city' + (s.title ? '. ' + [s.title].concat(names.map(n => n.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())).join('. ') : ''));
  drawn = size();
}
const size = () => [box.clientWidth, box.clientHeight].concat(rect(ask).map(Math.round)).join();
function put(s) { scene = s; if (!make()) return; fit(); draw(!opened && s.title); opened = opened || !!s.title; }

// light a finding. give: a function that returns its scene, or the promise of one; nothing when it has no layer
async function light(give) {
  const me = ++turn; let s = null; if (opened) put({});
  try { s = give ? await give() : null; await ready; } catch (e) { console.error(e); }
  if (me === turn) put(s || {});
}
if (box && window.ResizeObserver) { const o = new ResizeObserver(() => { if (scene && make() && size() !== drawn) { fit(); draw(); } }); o.observe(box); o.observe(ask); }
return { light };
})();
