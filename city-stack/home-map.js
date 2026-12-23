/* The map Home opens with: the app's own base map and, over it, the finding that is lit.
   A question draws its finding by returning a scene, which is plain data. Every part but the title may be left out:
     title    what the map shows, for the key and for a screen reader
     key      [[colour, words, shape], ...]        shape 'dot', 'line' or 'hubsw', a square without one; no colour, a line of words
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
let map = null, scene = null, turn = 0, opened = false, fitted = '', drawn = '', played = 0;
const ready = Promise.race([document.fonts ? document.fonts.ready : null, new Promise(r => setTimeout(r, 1200))]);

// Boxes [left, top, right, bottom], places [x, y] and lines [place, place], all in pixels from the map's top left corner.
const rect = e => { const o = box.getBoundingClientRect(), q = e.getBoundingClientRect(); return [q.left - o.left, q.top - o.top, q.right - o.left, q.bottom - o.top]; };
const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
// how far a place is from a box, 0 inside it
const gap = (p, q) => Math.hypot(Math.max(q[0] - p[0], 0, p[0] - q[2]), Math.max(q[1] - p[1], 0, p[1] - q[3]));
// whether a line passes through a box, and whether two lines cross
const cuts = ([a, b], q) => { let from = 0, to = 1; for (const [d, r] of [[a[0] - b[0], a[0] - q[0]], [b[0] - a[0], q[2] - a[0]], [a[1] - b[1], a[1] - q[1]], [b[1] - a[1], q[3] - a[1]]]) { if (!d) { if (r < 0) return false; } else if (d < 0) from = Math.max(from, r / d); else to = Math.min(to, r / d); } return from < to; };
const cross = ([a, b], [c, d]) => { const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b); };
// how much of the map's left side the question box stands on: nothing where it stands below the map
const left = () => { const q = rect(ask); return hit(q, [0, 0, box.clientWidth, box.clientHeight - 2]) ? q[2] : 0; };

function fit() {
  const l = left(), W = box.clientWidth, H = box.clientHeight, now = [W, H, l].join(); if (now === fitted) return; fitted = now;
  map.invalidateSize({ animate: false, pan: false });
  // the whole city: the box that holds the middle of every ward, in the part of the map that nothing stands on
  const all = CS.D.ewards.wards.map(z => z.pt); map.fitBounds(all, { animate: false, paddingTopLeft: [l + EDGE, EDGE + 6], paddingBottomRight: [EDGE, FOOT] });
  // where the key would stand on the city the map moves over, as far as there is room; the same for every finding
  const c = getComputedStyle(key), P = all.map(p => map.latLngToContainerPoint(p)), low = P.filter(p => p.y > H - FOOT - 142).map(p => p.x);
  const by = Math.min(Math.max(...low) + EDGE - (W - parseFloat(c.maxWidth) - parseFloat(c.right)), Math.min(...P.map(p => p.x)) - l - (l ? 70 : EDGE)); if (by > 0) map.panBy([by, 0], { animate: false });
}
function make() {
  if (!box || !box.clientWidth) return false;
  if (map) return true;
  if (!window.L || !CS.D.base) { const t = 'The map did not load. Check the connection and reload.'; box.innerHTML = `<p style="padding:16px 16px 0 ${left() + 16}px">${t}</p>`; box.setAttribute('aria-label', t); return false; }
  map = L.map(box, { zoomSnap: 0, zoomControl: false, attributionControl: false, dragging: false, touchZoom: false, doubleClickZoom: false, scrollWheelZoom: false, boxZoom: false, keyboard: false, zoomAnimation: false });
  L.control.attribution({ position: 'topright', prefix: false }).addAttribution(CS.MAP_CREDIT).addTo(map);
  fit(); CS.addBase(map); map.setMaxBounds(null); fitted = ''; fit();
  // the city's wards in outline, under the roads, so that it stands out from the towns around it
  map.createPane('hm-wards').style.zIndex = 350; const wards = L.canvas({ pane: 'hm-wards', padding: 0.1 });
  CS.D.wards.geom.forEach(g => L.polygon(g.map(p => p.map(r => r.map(q => [q[1], q[0]]))), { renderer: wards, color: '#8a8376', weight: 0.9, opacity: 0.75, fill: false, interactive: false }).addTo(map));
  return true;
}

// draw what is lit. enter: it draws itself in, which only the first of it does
function draw(enter) {
  const s = scene, W = box.clientWidth, H = box.clientHeight, at = p => { const q = map.latLngToContainerPoint(p); return [+q.x.toFixed(1), +q.y.toFixed(1)]; }, path = l => 'M' + l.map(p => at(p).join(' ')).join('L');
  const step = (i, l) => `style="--i:${(i / l.length).toFixed(2)}"`, dots = s.dots || [], names = s.names || [], areas = s.areas || [];
  clearTimeout(played); over.classList.toggle('in', !!enter); if (enter) played = setTimeout(() => over.classList.remove('in'), 1800);          // so that coming back to Home does not start it again
  over.innerHTML = '';
  if (s.picture) { const G = s.picture.grid, cv = s.canvas || (s.canvas = CS.depthPicture(G, s.picture.layer)), [sw, ne] = G.bounds, a = at([ne[0], sw[1]]), b = at([sw[0], ne[1]]); cv.style.cssText = `left:${a[0]}px;top:${a[1]}px;width:${b[0] - a[0]}px;height:${b[1] - a[1]}px`; over.append(cv); }
  over.insertAdjacentHTML('beforeend', `<svg width="${W}" height="${H}">` +
    areas.map((a, i) => `<path class="area" ${step(i, areas)} fill="${a.color}" stroke="${a.color}" d="${a.geom.map(g => g.map(r => path(r.map(p => [p[1], p[0]])) + 'Z').join('')).join('')}"/>`).join('') +
    (s.lines || []).map(l => `<path class="line under" pathLength="1" d="${path(l.at)}"/><path class="line" pathLength="1" stroke="${l.color}" d="${path(l.at)}"/>`).join('') +
    dots.map((d, i) => { const [x, y] = at(d.at); return `<g class="dot" ${step(i, dots)}><circle cx="${x}" cy="${y}" r="${d.r}" fill="${d.color}" stroke="${d.edge || '#fff'}"/>${d.text == null ? '' : `<text x="${x}" y="${y}" dy=".36em">${esc(d.text)}</text>`}</g>`; }).reverse().join('') + '</svg>');          // the first dot is drawn last, on top
  key.hidden = !s.title;
  key.innerHTML = s.title ? `<div class="t">${esc(s.title)}</div>` + (s.key || []).map(k => `<div class="row${k[0] ? '' : ' muted'}">${k[0] ? `<span class="sw ${k[2] || ''}" style="background:${k[0]}"></span>` : ''}${esc(k[1])}</div>`).join('') : '';

  // Each name stands by its place where it covers nothing else and is nearer to it than to any other place named here:
  // close to it if it can, else further off with a thin line back. A name with no room is left out; the place is still
  // marked, and the finding's own screen names it. Which name is placed first matters, so a few orders are tried and the
  // one that places most of them, with least doubt and closest in, is kept.
  const svg = over.querySelector('svg'), taken = [ask, key].concat([...box.querySelectorAll('.leaflet-control')]).filter(e => e.offsetWidth).map(rect);
  dots.forEach(d => { const [x, y] = at(d.at); taken.push([x - d.r, y - d.r, x + d.r, y + d.r]); });
  const P = names.map(n => at(n.at)), mid = [0, 1].map(c => P.reduce((t, p) => t + p[c], 0) / (P.length || 1));
  over.insertAdjacentHTML('beforeend', names.map((n, i) => `<span class="nm" ${step(i, names)}>${n.html}</span>`).join(''));
  const els = [...over.querySelectorAll('.nm')], words = els.map(e => e.innerText.replace(/\s+/g, ' ').trim());
  els.forEach(e => { const g = document.createRange(); g.selectNodeContents(e); e.style.width = Math.ceil(g.getBoundingClientRect().width) + 1 + 'px'; });          // as wide as its longest line
  const every = names.map((n, i) => {
    const [x, y] = P[i], r = n.r, w = els[i].offsetWidth, h = els[i].offsetHeight, out = d => d[0] * (x - mid[0]) + d[1] * (y - mid[1]), ways = WAYS.slice().sort((a, b) => out(b) - out(a)), spots = r ? [] : [[0, 0, 0]];
    FAR.forEach(f => ways.forEach(d => spots.push([d[0], d[1], r + f])));
    return spots.map(([dx, dy, g]) => {
      const cx = x + dx * (g + w / 2), cy = y + dy * (g + h / 2), q = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], nx = Math.max(q[0] - 2, Math.min(q[2] + 2, x)), ny = Math.max(q[1], Math.min(q[3], y)), far = Math.hypot(nx - x, ny - y);
      const line = far > r + 9 ? [[x + (nx - x) * r / far, y + (ny - y) * r / far], [nx, ny]] : null, own = gap(P[i], q), next = Math.min(...P.map((p, j) => (j === i ? Infinity : gap(p, q))));
      return { q, far: g, line, doubt: next >= own + 8 ? 0 : line ? 1 : next > own ? 2 : 3 };          // 3: nearer to another place, and nothing to say so
    }).filter(({ q, line, doubt }) => doubt < 3 && q[0] >= 6 && q[1] >= 4 && q[2] <= W - 6 && q[3] <= H - FOOT && !taken.some(t => hit(t, q) || (line && !hit(t, [x, y, x, y]) && cuts(line, t)))).sort((a, b) => a.doubt - b.doubt); });
  const place = order => { const got = [], full = []; let cost = 0; for (const i of order) {
    // as a last resort a line may start under the name of the place next door
    const own = [...P[i], ...P[i]], fits = under => every[i].find(({ q, line }) => !full.some(f => hit(f.box, q) || (f.line && cuts(f.line, q)) || (line && ((f.line && cross(line, f.line)) || (cuts(line, f.box) && !(under && hit(f.box, own)))))));
    let c = fits(false); if (!c) { c = fits(true); cost += 200; }
    if (c) { got[i] = c; full.push({ box: [c.q[0] - 3, c.q[1] - 2, c.q[2] + 3, c.q[3] + 2], line: c.line }); cost += c.far + 500 * c.doubt; } else cost += 1e4; } return { got, full, cost }; };
  const first = names.map((n, i) => i), best = first.flatMap(i => { const o = first.slice(i).concat(first.slice(0, i)); return [o, o.slice().reverse()]; }).map(place).reduce((a, b) => (b.cost < a.cost ? b : a), { got: [], full: [], cost: Infinity });
  els.forEach((e, i) => { const c = best.got[i]; if (!c) { e.remove(); return; } const { q, line } = c, x = P[i][0];
    e.style.left = Math.round(q[0]) + 'px'; e.style.top = Math.round(q[1]) + 'px'; e.classList.add(q[2] < x ? 'west' : q[0] > x ? 'east' : 'mid');
    if (line) svg.insertAdjacentHTML('beforeend', `<path class="lead" ${step(i, names)} d="M${line[0].join(' ')}L${line[1].join(' ')}"/>`); });
  taken.push(...best.full.map(f => f.box));
  // the base map's own labels give way to all of it, and none is left cut by the map's edge or lying under a lit area
  const lab = map.getPane('cs-label'), lit = [...svg.querySelectorAll('.area')], pt = svg.createSVGPoint(), under = (x, y) => { pt.x = x; pt.y = y; return lit.some(a => a.isPointInFill(pt)); };
  if (lab) [...lab.children].forEach(e => { const q = rect(e), y = (q[1] + q[3]) / 2; e.style.visibility = q[0] < 0 || q[1] < 0 || q[2] > W || q[3] > H || taken.some(t => hit(t, q)) || [q[0], (q[0] + q[2]) / 2, q[2]].some(x => under(x, y)) ? 'hidden' : ''; });
  box.setAttribute('aria-label', 'Map of the city' + (s.title ? '. ' + [s.title].concat(words).join('. ') : ''));
  drawn = size();
}
const size = () => [box.clientWidth, box.clientHeight].concat(rect(ask).map(Math.round)).join();
function put(s) {
  scene = s; if (!make()) { drawn = ''; return; }          // Home is not on the screen: it is drawn when it is
  // the page can still be settling while the first finding draws itself in: it then goes on from where it was
  const run = over.classList.contains('in') ? over.getAnimations({ subtree: true }) : [], t = run.length ? run[0].currentTime : 0, enter = !!s.title && (!opened || run.length > 0);
  fit(); draw(enter); if (enter && t) over.getAnimations({ subtree: true }).forEach(a => { a.currentTime = t; });
  opened = opened || !!s.title;
}

// Light a finding. give: a function that returns its scene, or the promise of one; nothing when it has no layer, and the
// map then shows the city alone. The answer says whether the layer could be read.
async function light(give) {
  const me = ++turn; let s = null, ok = true; if (opened) put({});
  try { s = give ? await give() : null; } catch (e) { ok = false; console.error(e); }
  if (s) await ready;
  if (me === turn) put(s || {}); return ok;
}
if (box && window.ResizeObserver) { const o = new ResizeObserver(() => { if (scene && box.clientWidth && size() !== drawn) put(scene); }); o.observe(box); o.observe(ask); }
return { light };
})();
