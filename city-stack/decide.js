/* Decisions: five questions an authority asks, each answered with one finding, the numbers behind it and how far to trust it.
   Bus fleet and speed changes switch between full timetable runs made in the pipeline. New metro lines are added with a
   sketch model whose two parameters were calibrated against full runs (see Evidence). */
window.Decide = (() => {
'use strict';
const { $, $$, esc, nfi, pct, people, hav, icon } = CS;
let H, D, S, Z, pop, tot, map, baseL, canvas, deco, marks, tip, lineLayer, openLayer, xlayer, xsvg, zones = [], hover = null, P = [], TB = [], Tno = null, grid = null, fitted = false, cache = {}, RUN = 0, zonesShown = true, viewKey = 'city';
const ST = { task: 'plan', on: new Set(), fleet: 0, speed: 0, hub: 'BKC', custom: { stations: [], kmh: 33, head: 5 }, drawing: false, sel: null, rankBy: 'reach', rankSel: null, note: null, R: null, x: {} };
const SEQ = ['#cfe3fb', '#8dbdf2', '#3f8fe8', '#1c62bd', '#0d3a78'], NEED = ['#f3f1ec', '#fbd9b5', '#f5a55b', '#d9691a', '#93400a'], GRADE = { A: '#0d6b3a', B: '#4c9a52', C: '#c9a227', D: '#d9691a', E: '#b3261e' }, NONE = '#e4e7ea';
const TASKS = [
  ['plan', 'Test a plan', 'Test a plan before it is built', 'Open a metro line, add buses or speed them up, and see who gains.'],
  ['rank', 'Rank the lines', 'Which line should open first?', 'The planned metro lines, ranked by what each does for residents.'],
  ['site', 'Check a site', 'Is this site well connected?', 'Tap any place for a graded report, today and after committed lines open.'],
  ['gaps', 'Find the gaps', 'Which areas are underserved?', 'Where many people live but service is thin, as a priority list.'],
  ['metro', 'Metro so far', 'What has the metro delivered so far?', 'The city with and without the metro lines open today.']];
// Decisions added from other files with Decide.register(). Each has an id (its address in the page), a group, and a
// run(kit) function that fills the panel and the map with the same pieces the five built-in decisions use.
const GROUPS = [['transit', 'Public transport'], ['roads', 'Roads and signals'], ['growth', 'Travel and growth'], ['monsoon', 'Monsoon']];
const BUILTIN = TASKS.map(t => ({ id: t[0], short: t[1], title: t[2], blurb: t[3], group: 'transit' })), EXTRA = [], HOOK = { zone: null, map: null, leave: null }, EG = {};
const ALL = () => BUILTIN.concat(EXTRA), taskOf = id => ALL().find(t => t.id === id);
// Questions this page will answer in a later release. Home shows each as a card that does not open; a card goes
// once a screen with its id is registered.
const SOON = [{ id: 'sim', group: 'roads', icon: 'sim', title: 'What if the signals responded to traffic?', blurb: 'One corridor played second by second: today\'s signal plans beside retimed plans and signals that respond to the traffic in front of them.' },
  { id: 'demand', group: 'growth', icon: 'demand', title: 'What would a fare, fuel or parking change do?', blurb: 'How many trips would move between car, two-wheeler, bus, train and metro, and what that does to traffic on the roads.' }];
// The engine's own pages can add to a screen: Decide.extend(id, { ... }). A screen reads what was added from k.ext
// and works the same without it.
const EXT = {};
function extend(id, x) { EXT[id] = Object.assign(EXT[id] || {}, x); }
// A question typed on Home lands on a screen with its settings. settingsFor() merges settings into what a screen reads from
// its state; asked() keeps what was typed, to show above the answer until the reader moves to another question.
function settingsFor(id, o) { const t = taskOf(id); if (!t || !o) return; if (BUILTIN.includes(t)) { if (o.hub && S && S.hubs.some(h => h.id === o.hub)) ST.hub = o.hub; } else ST.x[id] = Object.assign(ST.x[id] || {}, o); }
function asked(a) { ST.asked = a || null; ST.fresh = true; }
function register(t) { if (taskOf(t.id)) return; EXTRA.push(t); if (S) { try { home(); } catch (e) { console.error(e); } if (ST.task === t.id) render(); } }
const dec8 = b => { const s = atob(b), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
const planned = () => S.lines.filter(l => l.status !== 'open'), building = () => S.lines.filter(l => l.status === 'building');
const hubIdx = () => S.hubs.findIndex(h => h.id === ST.hub), hubName = () => S.hubs[hubIdx()].name;
const mat = ci => TB[ci] || (TB[ci] = dec8(S.t[ci]));
const lineKm = l => { let c = 0; for (let i = 1; i < l.stations.length; i++) c += hav(l.stations[i - 1][1], l.stations[i - 1][2], l.stations[i][1], l.stations[i][2]) * S.assume.sinuosity; return c; };
const wardName = id => ((D.wards.wards.find(x => x.id === id) || {}).name || '').split(',')[0];
const mins = v => nfi(v) + ' min', cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// ---------------------------------------------------------------- sketch model (mirror of pipeline/build.py sketch())
function sketch(T, lines) {
  const NZ = S.nz, NP = S.np, al = S.sketch.alpha, pen = S.sketch.pen, sin = S.assume.sinuosity, W = km => km * 1.3 / 4.5 * 60;
  const st = [], lof = [], cum = [];
  lines.forEach((L, li) => { let c = 0, prev = null; L.stations.forEach(s => { if (prev) c += hav(prev[0], prev[1], s[1], s[2]) * sin; st.push([s[1], s[2]]); lof.push(li); cum.push(c); prev = [s[1], s[2]]; }); });
  const ns = st.length, Dm = new Float32Array(ns * ns).fill(1e9);
  for (let a = 0; a < ns; a++) for (let b = 0; b < ns; b++) {
    if (a === b) { Dm[a * ns + b] = 0; continue; }
    if (lof[a] === lof[b]) { const L = lines[lof[a]]; Dm[a * ns + b] = (L.head || S.assume.headway_min) / 2 + Math.abs(cum[a] - cum[b]) / (L.kmh || S.assume.kmh) * 60; }
    else { const d = hav(st[a][0], st[a][1], st[b][0], st[b][1]); if (d <= 0.4) Dm[a * ns + b] = W(d) + 1; }
  }
  for (let k = 0; k < ns; k++) for (let a = 0; a < ns; a++) { const ak = Dm[a * ns + k]; if (ak >= 1e9) continue; for (let b = 0; b < ns; b++) { const v = ak + Dm[k * ns + b]; if (v < Dm[a * ns + b]) Dm[a * ns + b] = v; } }
  for (let a = 0; a < ns; a++) Dm[a * ns + a] = 1e9;
  const acc = new Float32Array(NZ * ns), egr = new Float32Array(ns * NP);
  for (let s = 0; s < ns; s++) {
    const dz = new Float32Array(NZ); let near = [];
    for (let j = 0; j < NZ; j++) { dz[j] = hav(st[s][0], st[s][1], P[j][0], P[j][1]); if (dz[j] <= 1.5) near.push(j); }
    if (!near.length) near = [...dz.keys()].sort((a, b) => dz[a] - dz[b]).slice(0, 2);
    const w = near.map(j => W(dz[j]));
    for (let o = 0; o < NZ; o++) { let best = 1e9; for (let i = 0; i < near.length; i++) { const j = near[i], v = o === j ? w[i] : T[o * NP + j] + al * w[i] + pen; if (v < best) best = v; } acc[o * ns + s] = best; }
    for (let d = 0; d < NP; d++) { let best = 1e9; for (let i = 0; i < near.length; i++) { const j = near[i], v = d === j ? w[i] : al * w[i] + T[j * NP + d] + pen; if (v < best) best = v; }
      const dp = hav(st[s][0], st[s][1], P[d][0], P[d][1]); if (dp <= 1.5) best = Math.min(best, W(dp)); egr[s * NP + d] = best; }
  }
  const A = new Float32Array(NZ * ns).fill(1e9), out = new Float32Array(NZ * NP);
  for (let o = 0; o < NZ; o++) for (let a = 0; a < ns; a++) { const x = acc[o * ns + a]; if (x >= 1e8) continue; for (let b = 0; b < ns; b++) { const v = x + Dm[a * ns + b]; if (v < A[o * ns + b]) A[o * ns + b] = v; } }
  for (let o = 0; o < NZ; o++) for (let d = 0; d < NP; d++) { let best = T[o * NP + d]; for (let b = 0; b < ns; b++) { const v = A[o * ns + b] + egr[b * NP + d]; if (v < best) best = v; } out[o * NP + d] = best; }
  return out;
}
// compare two travel-time matrices for trips to one destination and for reach across the city
function measure(T0, T1, hubId) {
  const NZ = S.nz, NP = S.np, hi = NZ + S.hubs.findIndex(h => h.id === (hubId || ST.hub));
  const zone = Z.map((z, o) => { const t0 = T0[o * NP + hi], t1 = T1[o * NP + hi]; let a0 = 0, a1 = 0; for (let d = 0; d < NZ; d++) { if (T0[o * NP + d] <= 45) a0 += pop[d]; if (T1[o * NP + d] <= 45) a1 += pop[d]; } return { t0, t1, saved: t0 - t1, a0: a0 / tot, a1: a1 / tot }; });
  const sum = f => zone.reduce((s, z, o) => s + f(z) * pop[o], 0);
  const R = { zone, hubT0: sum(z => z.t0) / tot, hubT1: sum(z => z.t1) / tot, in45_0: sum(z => z.t0 <= 45 ? 1 : 0), in45_1: sum(z => z.t1 <= 45 ? 1 : 0), save10: sum(z => z.saved >= 10 ? 1 : 0), acc0: sum(z => z.a0) / tot, acc1: sum(z => z.a1) / tot };
  const by = {}; Z.forEach((z, o) => { const w = by[z.ward] = by[z.ward] || { p: 0, s: 0 }; w.p += pop[o]; w.s += zone[o].saved * pop[o]; });
  R.wards = Object.entries(by).map(([id, w]) => ({ id, name: wardName(id), saved: w.s / w.p })).sort((a, b) => b.saved - a.saved);
  return R;
}
async function catchment(lines) {
  try { grid = grid || await H.load('grid'); } catch (e) { return null; }
  if (!grid._pop) { const b = atob(grid.pop16), a = new Uint16Array(b.length / 2); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(2 * i) | (b.charCodeAt(2 * i + 1) << 8); grid._pop = a; grid._near = dec8(grid.near); }
  const [[s, w], [n, e]] = grid.bounds, dlat = (n - s) / grid.ny, dlon = (e - w) / grid.nx, seen = new Uint8Array(grid.nx * grid.ny); let c = 0;
  for (const L of lines) for (const st of L.stations) { const la = st[1], lo = st[2], r0 = Math.max(0, Math.floor((n - (la + 0.0095)) / dlat)), r1 = Math.min(grid.ny - 1, Math.ceil((n - (la - 0.0095)) / dlat)), c0 = Math.max(0, Math.floor((lo - 0.01 - w) / dlon)), c1 = Math.min(grid.nx - 1, Math.ceil((lo + 0.01 - w) / dlon));
    for (let r = r0; r <= r1; r++) for (let q = c0; q <= c1; q++) { const i = r * grid.nx + q; if (seen[i] || grid._near[i]) continue; if (hav(la, lo, n - (r + 0.5) * dlat, w + (q + 0.5) * dlon) <= 1) { seen[i] = 1; c += grid._pop[i]; } } }
  return c;
}
const activeLines = () => { const L = planned().filter(l => ST.on.has(l.id)); if (ST.custom.stations.length >= 2) L.push({ id: 'CUSTOM', short: 'your line', name: 'Your line', stations: ST.custom.stations.map((p, i) => ['Stop ' + (i + 1), p[0], p[1]]), kmh: ST.custom.kmh, head: ST.custom.head, color: '#111827' }); return L; };
const overstate = () => { const k = S.sketch, g = (k.acc45_sketch - k.acc45_nometro) / (k.acc45_exact - k.acc45_nometro) - 1; return Math.round(g * 20) * 5; };

// ---------------------------------------------------------------- shared pieces of an answer
const delta = (a, b, fmt, goodUp = true) => { if (fmt(a) === fmt(b)) return `<b class="num">${fmt(b)}</b>`; const good = goodUp ? b > a : b < a; return `<span class="was num">${fmt(a)}</span><span class="arr" aria-hidden="true">→</span><b class="num ${good ? 'up' : 'down'}">${fmt(b)}</b>`; };
const tiles = list => `<div class="kpis">${list.map(t => `<div class="kpi"><div class="k">${t[0]}</div><div class="v">${t[1]}</div></div>`).join('')}</div>`;
const REL = { high: ['High', 3, 'Use the figures as they stand.'], good: ['Good', 2, 'Read travel times to the nearest five minutes.'], ind: ['Indicative', 1, 'Use it to compare options, not as a forecast.'], demo: ['Demonstration only', 0, 'The method is the real one. The inputs are sample data, so do not act on these numbers until the real source is connected.'] };
const rel = (lv, why, use) => `<div class="rel rel-${lv}" id="dc-rel"><div class="rel-h"><span class="dots" aria-hidden="true">${[1, 2, 3].map(i => `<i class="${i <= REL[lv][1] ? 'on' : ''}"></i>`).join('')}</span><b>Reliability: ${REL[lv][0]}</b></div><p>${why} ${use != null && lv !== 'demo' ? use : REL[lv][2]}</p></div>`;
let FIND = '';
const finding = html => { FIND = `<div class="finding" id="dc-finding"><span class="tag">Finding</span><p>${html}</p></div>`; return ''; };
const actions = () => `<div class="acts"><button class="btn pri" id="dc-note">${icon('note', 16)} Note for the file</button><a class="btn" href="#checks">${icon('evidence', 16)} See the checks</a></div>`;
const bars = (rows, max, unit) => `<div class="hbars">${rows.map(r => `<div class="hb"><span class="n">${esc(r[0])}</span><span class="tr"><i style="width:${Math.max(2, Math.min(100, r[1] / max * 100))}%"></i></span><span class="num v">${r[2] || nfi(r[1])}${unit || ''}</span></div>`).join('')}</div>`;
function out(html, strip, note) { $('#dc-find').innerHTML = FIND; FIND = ''; $('#dc-out').innerHTML = html; $('#dc-strip').innerHTML = strip ? `<b>Finding.</b> ${strip}` : ''; $('#dc-strip').hidden = !strip; ST.note = note; const b = $('#dc-note'); if (b) b.onclick = openNote; }
const plain = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.replace(/→/g, ' to ').replace(/\s+/g, ' ').trim(); };

// ---------------------------------------------------------------- 1. test a plan
const PRESETS = [['today', 'Today'], ['metro', 'Finish the lines under construction'], ['fleet', 'BEST reaches 10,000 buses'], ['lanes', 'Bus lanes citywide'], ['air', 'Airport to airport metro'], ['all', 'All of it']];
function preset(p) {
  if (p !== 'all') { ST.on.clear(); ST.fleet = 0; ST.speed = 0; ST.custom.stations = []; ST.drawing = false; ST.hub = 'BKC'; }
  if (p === 'metro') ST.on = new Set(building().map(l => l.id)); if (p === 'fleet') ST.fleet = 2; if (p === 'lanes') ST.speed = 2; if (p === 'air') { ST.on.add('P8'); ST.hub = 'NMIA'; }
  if (p === 'all') { ST.on = new Set(planned().map(l => l.id)); ST.fleet = 2; ST.speed = 2; }
}
const isToday = () => ST.fleet === 0 && ST.speed === 0 && !activeLines().length;
function planInputs() {
  const fl = [0, 1, 2].map(i => S.combos[i * 3].f), sp = [0, 1, 2].map(i => S.combos[i].v), tag = { building: 'Under construction', proposed: 'Proposed' }, n = ST.custom.stations.length;
  $('#dc-in').innerHTML = `
    <div class="fld"><div class="lbl">Start from a common question</div><div class="chips scroll" id="dc-pre">${PRESETS.map(p => `<button class="chip" data-p="${p[0]}">${p[1]}</button>`).join('')}</div></div>
    <details class="fold" ${ST.planOpen === false ? '' : 'open'} id="dc-fold"><summary>Or build the plan yourself</summary>
    <div class="fld"><div class="lbl">Metro lines to open</div><div class="sc-lines">${planned().map(l => `<button class="sc-line" data-l="${l.id}" aria-pressed="${ST.on.has(l.id)}"><i style="background:${l.color}"></i><span><b>${esc(l.short)}</b><small>${esc(l.name.replace(/^[^,]+,\s*/, ''))} · ${tag[l.status]}</small></span></button>`).join('')}</div></div>
    <div class="fld"><div class="lbl">A line of your own</div><div class="chips"><button class="btn${ST.drawing ? ' pri' : ''}" id="dc-draw">${icon('pen', 15)} ${ST.drawing ? 'Finish drawing' : n ? 'Add more stops' : 'Draw on the map'}</button>${n ? `<button class="btn" id="dc-undo">Undo</button><button class="btn" id="dc-wipe">Remove</button>` : ''}</div>
      <p class="hint">${ST.drawing ? 'Tap the map once for each station, in order. ' + n + ' placed.' : n ? n + ' stations on your line.' : 'Place stations by tapping the map and see who gains.'}</p>
      ${n || ST.drawing ? `<div class="two"><label class="f">Speed, ${ST.custom.kmh} km/h<input type="range" id="dc-kmh" min="15" max="60" step="1" value="${ST.custom.kmh}"></label><label class="f">A train every ${ST.custom.head} min<input type="range" id="dc-head" min="2" max="20" step="1" value="${ST.custom.head}"></label></div>` : ''}</div>
    <div class="fld"><div class="lbl">BEST bus fleet</div><div class="seg" id="dc-fleet">${fl.map((f, i) => `<button data-i="${i}" aria-pressed="${ST.fleet === i}">${nfi(f)}<small>${['today', 'next target', 'long-term plan'][i]}</small></button>`).join('')}</div></div>
    <div class="fld"><div class="lbl">Average bus speed</div><div class="seg" id="dc-speed">${sp.map((v, i) => `<button data-i="${i}" aria-pressed="${ST.speed === i}">${v} km/h<small>${['today', 'some bus lanes', 'lanes citywide'][i]}</small></button>`).join('')}</div></div>
    </details>
    <label class="f fld">Measure trips to<select id="dc-hub">${S.hubs.map(h => `<option value="${h.id}"${h.id === ST.hub ? ' selected' : ''}>${esc(h.name)}</option>`).join('')}</select></label>`;
  $$('#dc-pre .chip').forEach(c => c.onclick = () => { preset(c.dataset.p); render(); });
  $$('.sc-line').forEach(b => b.onclick = () => { const id = b.dataset.l; ST.on.has(id) ? ST.on.delete(id) : ST.on.add(id); render(); });
  $$('#dc-fleet button').forEach(b => b.onclick = () => { ST.fleet = +b.dataset.i; render(); }); $$('#dc-speed button').forEach(b => b.onclick = () => { ST.speed = +b.dataset.i; render(); });
  $('#dc-hub').onchange = e => { ST.hub = e.target.value; render(); }; $('#dc-fold').ontoggle = e => { ST.planOpen = e.target.open; };
  $('#dc-draw').onclick = () => { ST.drawing = !ST.drawing; render(); if (ST.drawing) $('#dc-mapbox').scrollIntoView({ block: 'nearest' }); };
  const u = $('#dc-undo'); if (u) u.onclick = () => { ST.custom.stations.pop(); render(); }; const w = $('#dc-wipe'); if (w) w.onclick = () => { ST.custom.stations = []; ST.drawing = false; render(); };
  const k = $('#dc-kmh'); if (k) k.onchange = e => { ST.custom.kmh = +e.target.value; render(); }; const hd = $('#dc-head'); if (hd) hd.onchange = e => { ST.custom.head = +e.target.value; render(); };
}
function planDescribe() { const p = [], L = activeLines().filter(l => l.id !== 'CUSTOM'); if (L.length) p.push(L.length > 3 ? L.length + ' new metro lines' : L.map(l => l.short).join(', ')); if (ST.custom.stations.length >= 2) p.push('your drawn line'); if (ST.fleet) p.push('a BEST fleet of ' + nfi(S.combos[ST.fleet * 3].f)); if (ST.speed) p.push('buses at ' + S.combos[ST.speed].v + ' km/h'); return p.length > 1 ? p.slice(0, -1).join(', ') + ' and ' + p.slice(-1) : p[0] || ''; }
function plan() {
  planInputs();
  const ci = ST.fleet * 3 + ST.speed, lines = activeLines(), base = mat(ci), Tn = lines.length ? sketch(base, lines) : base, R = measure(mat(0), Tn); ST.R = R;
  const d45 = R.in45_1 - R.in45_0, who = cap(planDescribe()), today = isToday(), hub = esc(hubName());
  const f = today ? `This is the network as it runs today. An average resident reaches the ${hub} area in ${nfi(R.hubT1)} minutes by public transport in the morning peak. Choose a change above.`
    : d45 < 5000 && Math.round(R.hubT0) === Math.round(R.hubT1) ? `<b>${who}</b> would change little for trips to ${hub}. The average stays near ${nfi(R.hubT1)} minutes.`
    : d45 < 5000 ? `<b>${who}</b> would cut the average trip to ${hub} from ${nfi(R.hubT0)} to ${nfi(R.hubT1)} minutes. It brings no one new within 45 minutes.`
    : `<b>${who}</b> would bring <b>${people(d45)} more residents</b> within 45 minutes of ${hub} and cut the average trip there from ${nfi(R.hubT0)} to ${nfi(R.hubT1)} minutes.`;
  const kp = [['Residents within 45 minutes of ' + hub, delta(R.in45_0, R.in45_1, people)], ['Average morning trip to ' + hub, delta(R.hubT0, R.hubT1, mins, false)], ['Share of the city an average resident reaches in 45 minutes', delta(R.acc0, R.acc1, pct)], ['Residents with a bus every 5 minutes within 400 m', delta(S.afreq_city[0], S.afreq_city[ci], pct)]];
  const top = R.wards.filter(w => w.saved >= 0.5).slice(0, 6), custom = lines.some(l => l.id === 'CUSTOM'), lv = today ? 'high' : custom ? 'ind' : lines.length ? 'good' : 'high';
  const why = today ? 'These are full timetable runs, checked against published figures.' : custom ? 'A drawn line has no engineered alignment, stations or timetable.' : lines.length ? `New metro lines use a sketch model. Tested on four open lines it was within 5 minutes for ${pct(S.sketch.test.within5)} of trips, and it overstates the citywide gain by about ${overstate()}%.` : 'Bus changes are full timetable runs: the fleet is put on today\'s routes and every trip is re-timed.';
  const far = ST.hub === 'NMIA' || ST.hub === 'BEL' ? '<p class="hint">Navi Mumbai buses are not in the open timetable, so times to this destination are upper bounds and gains from a new line are overstated.</p>' : '';
  out(finding(f) + tiles(kp) + (today ? '' : `<h4>Where trips to ${hub} get shorter</h4>` + (top.length ? bars(top.map(w => [w.id + ' ' + w.name, w.saved, nfi(w.saved) + ' min']), Math.max(top[0].saved, 1)) : '<p class="hint">No ward gains half a minute or more on the trip to this destination.</p>')) + far + rel(lv, why) + actions(), plain(f),
    { title: today ? 'Public transport in Greater Mumbai today' : 'Plan tested: ' + planDescribe(), finding: plain(f), rows: kp.map(k => [plain(k[0]), plain(k[1])]), list: today ? null : ['Wards that gain most on the trip to ' + hubName(), top.map(w => [w.id + ' ' + w.name, nfi(w.saved) + ' min saved'])], rel: REL[lv][0] + '. ' + plain(why) });
  drawLines(lines);
  if (today) paint({ title: `Minutes to ${hubName()} by public transport, morning peak`, breaks: [30, 45, 60, 90], labels: ['Under 30', '30 to 45', '45 to 60', '60 to 90', '90 and over'], val: i => R.zone[i].t1, cols: SEQ.slice().reverse() });
  else paint({ title: `Minutes saved on the trip to ${hubName()}`, breaks: [2, 5, 10, 20], labels: ['Under 2', '2 to 5', '5 to 10', '10 to 20', '20 and over'], val: i => R.zone[i].saved, cols: SEQ, none: true });
}
// ---------------------------------------------------------------- 2. rank the lines
function rankData() {
  const key = 'rank:' + ST.hub; if (cache[key]) return cache[key];
  const rows = planned().map(l => { const R = measure(mat(0), sketch(mat(0), [l])); return { l, R, km: lineKm(l), reach: R.acc1 - R.acc0, save: R.save10, in45: R.in45_1 - R.in45_0, catch: null }; });
  rows.forEach(r => catchment([r.l]).then(c => { r.catch = c; if (ST.task === 'rank') { const el = $(`[data-catch="${r.l.id}"]`); if (el) el.textContent = c == null ? 'n/a' : people(c); } }));
  return cache[key] = rows;
}
function rank() {
  const rows = rankData().slice(), by = ST.rankBy, val = r => by === 'reach' ? r.reach : by === 'save' ? r.save : by === 'perkm' ? r.save / r.km : (r.catch || 0);
  rows.sort((a, b) => val(b) - val(a)); const best = rows[0], perkm = rows.slice().sort((a, b) => b.save / b.km - a.save / a.km)[0], hub = esc(hubName());
  if (!ST.rankSel || !rows.find(r => r.l.id === ST.rankSel)) ST.rankSel = best.l.id; const sel = rows.find(r => r.l.id === ST.rankSel);
  $('#dc-in').innerHTML = `<div class="two"><label class="f">Rank by<select id="dc-by"><option value="reach">Gain in city reach</option><option value="save">Residents saving 10 minutes</option><option value="catch">New residents near a station</option><option value="perkm">Benefit per kilometre</option></select></label><label class="f">Trips measured to<select id="dc-hub">${S.hubs.map(h => `<option value="${h.id}"${h.id === ST.hub ? ' selected' : ''}>${esc(h.name)}</option>`).join('')}</select></label></div>`;
  $('#dc-by').value = by; $('#dc-by').onchange = e => { ST.rankBy = e.target.value; ST.rankSel = null; render(); }; $('#dc-hub').onchange = e => { ST.hub = e.target.value; ST.rankSel = null; render(); };
  const f = `Opened on its own, <b>${esc(best.l.short)}</b> does most: <b>${people(best.save)} residents</b> would save 10 minutes or more on the trip to ${hub}, and the share of the city an average resident reaches in 45 minutes rises from ${pct(best.R.acc0)} to ${pct(best.R.acc1)}.` + (perkm.l.id !== best.l.id ? ` Per kilometre built, ${esc(perkm.l.short)} gives most.` : '');
  const tb = `<div class="tblwrap"><table class="tbl" id="dc-rank"><thead><tr><th>#</th><th>Line</th><th class="r">Save 10 min to ${esc(S.hubs[hubIdx()].id === 'BKC' ? 'BKC' : hubName().split(' ')[0])}</th><th class="r">City reach</th><th class="r">Newly within 1 km</th></tr></thead><tbody>${rows.map((r, i) => `<tr data-l="${r.l.id}" class="${r.l.id === ST.rankSel ? 'sel' : ''}" tabindex="0"><td class="num">${i + 1}</td><td><i class="dot" style="background:${r.l.color}"></i><b>${esc(r.l.short)}</b><small>${r.km.toFixed(1)} km · ${r.l.status === 'building' ? 'under construction' : 'proposed'}</small></td><td class="r num">${people(r.save)}</td><td class="r num">+${(r.reach * 100).toFixed(1)} pts</td><td class="r num" data-catch="${r.l.id}">${r.catch == null ? '…' : people(r.catch)}</td></tr>`).join('')}</tbody></table></div><p class="hint">Tap a row to see that line on the map. Each line is tested alone, on today's bus and rail network.</p>`;
  const why = `Each line is added with the sketch model, which was within 5 minutes for ${pct(S.sketch.test.within5)} of trips on four open lines. Stations and speeds are as published; the Gold Line route is indicative.`;
  out(finding(f) + tb + rel('good', why) + actions(), plain(f), { title: 'Planned metro lines ranked, trips measured to ' + hubName(), finding: plain(f), table: [['Rank', 'Line', 'Length', 'Residents saving 10 min', 'City reach gain', 'Newly within 1 km'], rows.map((r, i) => [i + 1, r.l.short, r.km.toFixed(1) + ' km', people(r.save), '+' + (r.reach * 100).toFixed(1) + ' points', r.catch == null ? 'n/a' : people(r.catch)])], rel: 'Good. ' + why });
  $$('#dc-rank tbody tr').forEach(tr => tr.onclick = () => { ST.rankSel = tr.dataset.l; render(); });
  ST.R = sel.R; drawLines([sel.l]);
  paint({ title: `${sel.l.short}: minutes saved to ${hubName()}`, breaks: [2, 5, 10, 20], labels: ['Under 2', '2 to 5', '5 to 10', '10 to 20', '20 and over'], val: i => sel.R.zone[i].saved, cols: SEQ, none: true });
}
// ---------------------------------------------------------------- 3. check a site
const JOBS = ['BKC', 'FORT', 'LP', 'SEEPZ'];
function siteData() {
  if (cache.site) return cache.site;
  const T0 = mat(0), T1 = sketch(T0, building()), NP = S.np, NZ = S.nz, hi = JOBS.map(id => NZ + S.hubs.findIndex(h => h.id === id));
  const R = measure(T0, T1, 'BKC'), jt = T => Z.map((z, o) => hi.reduce((s, h) => s + T[o * NP + h], 0) / hi.length), j0 = jt(T0), j1 = jt(T1);
  const pctl = (arr, v, lowGood) => { let n = 0; for (const x of arr) if (lowGood ? x > v : x < v) n++; return n / (arr.length - 1 || 1); };
  const A = { rail: Z.map(z => z.arail), bus: Z.map(z => z.bph), reach: R.zone.map(z => z.a0), jobs: j0 };
  const score = (o, reach, jobs) => { const s = { rail: pctl(A.rail, Z[o].arail), bus: pctl(A.bus, Z[o].bph), reach: pctl(A.reach, reach), jobs: pctl(A.jobs, jobs, true) }; s.all = (s.rail + s.bus + s.reach + s.jobs) / 4; return s; };
  const now = Z.map((z, o) => score(o, R.zone[o].a0, j0[o])), later = Z.map((z, o) => score(o, R.zone[o].a1, j1[o])), all = now.map(s => s.all);
  now.forEach(s => { s.rank = pctl(all, s.all); }); later.forEach(s => { s.rank = pctl(all, s.all); });
  return cache.site = { R, j0, j1, now, later };
}
const grade = p => p >= 0.8 ? 'A' : p >= 0.6 ? 'B' : p >= 0.4 ? 'C' : p >= 0.2 ? 'D' : 'E';
const gbadge = (g, big) => `<span class="grade${big ? ' big' : ''}" style="background:${GRADE[g]}">${g}</span>`;
function site() {
  const X = siteData(), o = ST.sel;
  $('#dc-in').innerHTML = `<p class="hint lead">${icon('site', 16)} Tap the map where the site is. The report covers the electoral ward around it, about ${nfi(Math.round(tot / S.nz / 1000) * 1000)} residents on average.</p>${o == null ? `<div class="chips"><button class="chip" id="dc-ex1">Try Bandra Kurla Complex</button><button class="chip" id="dc-ex2">Try Mankhurd</button></div>` : ''}`;
  const near = (la, lo) => { const inR = r => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > la) !== (b[1] > la) && lo < (b[0] - a[0]) * (la - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    const hit = D.ewards.geom.findIndex(g => g.some(poly => inR(poly[0]))); if (hit >= 0) return hit; let b = 0, bd = 1e9; P.slice(0, S.nz).forEach((p, i) => { const d = hav(la, lo, p[0], p[1]); if (d < bd) { bd = d; b = i; } }); return b; };
  const e1 = $('#dc-ex1'); if (e1) { e1.onclick = () => { ST.sel = near(19.0653, 72.869); render(); }; $('#dc-ex2').onclick = () => { ST.sel = near(19.049, 72.932); render(); }; }
  drawLines([]);
  paint({ title: 'Connectivity grade, today', breaks: [0.2, 0.4, 0.6, 0.8], labels: ['E  least connected fifth', 'D', 'C', 'B', 'A  best connected fifth'], val: i => X.now[i].rank, cols: [GRADE.E, GRADE.D, GRADE.C, GRADE.B, GRADE.A] });
  if (o == null) { out(`<div class="empty">${icon('site', 28)}<p>No site chosen yet. The map shows every electoral ward graded A to E on four tests: rail or metro nearby, buses in the peak hour, how much of the city is within 45 minutes, and the trip to four job centres.</p></div>`, 'Tap the map to grade a site.', null); return; }
  const z = Z[o], n = X.now[o], l = X.later[o], g0 = grade(n.rank), g1 = grade(l.rank), q = X.R.zone[o];
  const f = `This location is better connected than <b>${Math.round(n.rank * 100)}%</b> of the city's ${S.nz} electoral wards: grade <b>${g0}</b>.` + (g1 !== g0 ? ` When the lines under construction open it moves to grade <b>${g1}</b>.` : l.rank - n.rank > 0.03 ? ` The lines under construction lift it within the same grade.` : ` The lines under construction do not change its grade.`);
  const tests = [['Rail or metro within 1 km', pct(z.arail) + ' of residents', n.rail], ['Buses in the peak hour within 400 m', nfi(z.bph) + ' an hour', n.bus], ['City reachable in 45 minutes', delta(q.a0, q.a1, pct), n.reach, l.reach], ['Average trip to BKC, Fort, Lower Parel and SEEPZ', delta(X.j0[o], X.j1[o], mins, false), n.jobs, l.jobs]];
  const card = `<div class="report"><div class="report-h">${gbadge(g0, true)}<div><b>Electoral ward ${esc(z.id)}, ${esc(wardName(z.ward))}</b><small>Ward ${esc(z.ward)} · ${nfi(z.pop)} residents (Census 2011) · ${pct(Math.min(1, z.slumpop / Math.max(z.mpop, 1)))} in slum clusters</small></div></div>
    ${tests.map(t => `<div class="test"><span>${t[0]}</span><b class="num">${t[1]}</b>${gbadge(grade(t[2]))}${t[3] != null && grade(t[3]) !== grade(t[2]) ? `<span class="arr">→</span>${gbadge(grade(t[3]))}` : ''}</div>`).join('')}
    <div class="test tot"><span>Overall, today${g1 !== g0 ? ' and after committed lines' : ''}</span><b></b>${gbadge(g0)}${g1 !== g0 ? `<span class="arr">→</span>${gbadge(g1)}` : ''}</div></div>`;
  const why = 'Grades compare this ward with the other 226 on the same four tests. They describe the ward, not a single plot, and population is from Census 2011.';
  out(finding(f) + card + `<div class="chips"><button class="chip" id="dc-clr">Choose another site</button></div>` + rel('good', why) + actions(), plain(f),
    { title: `Site connectivity: electoral ward ${z.id}, ${wardName(z.ward)} (ward ${z.ward})`, finding: plain(f), rows: tests.map(t => [t[0], plain(t[1]) + ', grade ' + grade(t[2]) + (t[3] != null && grade(t[3]) !== grade(t[2]) ? ' to ' + grade(t[3]) : '')]).concat([['Overall grade', g0 + (g1 !== g0 ? ' to ' + g1 + ' after lines under construction open' : '')]]), rel: 'Good. ' + why });
  $('#dc-clr').onclick = () => { ST.sel = null; render(); };
}
// ---------------------------------------------------------------- 4. find the gaps
function gaps() {
  const X = siteData(), order = Z.map((z, i) => i).sort((a, b) => Z[b].gap - Z[a].gap), top = order.slice(0, 20), cut = Z[order[Math.floor(S.nz * 0.1)]].gap, cut2 = Z[order[Math.floor(S.nz * 0.25)]].gap;
  const helped = top.filter(i => X.R.zone[i].a1 - X.R.zone[i].a0 >= 0.02 || X.j0[i] - X.j1[i] >= 5), res = top.reduce((s, i) => s + Z[i].pop, 0), wards = [...new Set(top.map(i => Z[i].ward))];
  $('#dc-in').innerHTML = `<p class="hint lead">${icon('gaps', 16)} A gap is where many people live but little of the city can be reached in 45 minutes. Each electoral ward's density rank is set against its access rank.</p>`;
  const f = `<b>${people(res)} residents</b> live in the 20 electoral wards where service lags density most, mainly in wards ${wards.slice(0, 4).map(esc).join(', ')}. The lines under construction help <b>${helped.length} of the 20</b>; the other ${20 - helped.length} need buses or a new line.`;
  const tb = `<div class="tblwrap"><table class="tbl" id="dc-gap"><thead><tr><th>#</th><th>Electoral ward</th><th class="r">City in 45 min</th><th class="r">Buses / hr</th><th>Metro</th></tr></thead><tbody>${top.map((i, k) => { const z = Z[i], h = helped.includes(i); return `<tr data-i="${i}" class="${ST.sel === i ? 'sel' : ''}" tabindex="0"><td class="num">${k + 1}</td><td><b>${esc(z.id)}</b> <small>${esc(z.ward)} ${esc(wardName(z.ward))} · ${nfi(z.pop)} residents</small></td><td class="r num">${pct(X.R.zone[i].a0)}</td><td class="r num">${nfi(z.bph)}</td><td>${h ? '<span class="pill good">Helps</span>' : '<span class="pill warn">No help</span>'}</td></tr>`; }).join('')}</tbody></table></div><p class="hint">Tap a row to find it on the map.</p>`;
  const why = 'Density and access are both measured, not assumed. Population is from Census 2011, so fast-growing areas may be understated.';
  out(finding(f) + tb + rel('good', why) + actions(), plain(f), { title: 'Priority list: where service lags density', finding: plain(f), table: [['Rank', 'Electoral ward', 'Ward', 'Residents', 'City within 45 min', 'Peak buses per hour', 'Lines under construction'], top.map((i, k) => [k + 1, Z[i].id, Z[i].ward + ' ' + wardName(Z[i].ward), nfi(Z[i].pop), pct(X.R.zone[i].a0), nfi(Z[i].bph), helped.includes(i) ? 'Help' : 'No help'])], rel: 'Good. ' + why });
  $$('#dc-gap tbody tr').forEach(tr => tr.onclick = () => { ST.sel = +tr.dataset.i; if (map) map.flyTo(P[ST.sel], 13.5, { duration: 0.6 }); render(); });
  drawLines(building());
  paint({ title: 'Service gap: density rank minus access rank', breaks: [0, cut2, cut, Z[order[19]].gap], labels: ['Served in line with density, or better', 'Some gap', 'Top quarter', 'Top tenth', 'The 20 priority wards'], val: i => Z[i].gap, cols: NEED });
}
// ---------------------------------------------------------------- 5. metro so far
function metro() {
  Tno = Tno || dec8(S.t_nometro); const R = measure(Tno, mat(0)); ST.R = R; const c = D.summary.city, m = D.summary.metro, hub = esc(hubName()), d45 = R.in45_1 - R.in45_0;
  $('#dc-in').innerHTML = `<label class="f fld">Measure trips to<select id="dc-hub">${S.hubs.map(h => `<option value="${h.id}"${h.id === ST.hub ? ' selected' : ''}>${esc(h.name)}</option>`).join('')}</select></label>`; $('#dc-hub').onchange = e => { ST.hub = e.target.value; render(); };
  const f = `The ${m.open_lines} metro lines open today put <b>${people(d45)} more residents</b> within 45 minutes of ${hub} and cut the average trip there from ${nfi(R.hubT0)} to ${nfi(R.hubT1)} minutes. Residents within 1 km of rail or metro rose from ${pct(c.arail_railonly)} to ${pct(c.arail)}.`;
  const kp = [['Residents within 45 minutes of ' + hub, delta(R.in45_0, R.in45_1, people)], ['Average morning trip to ' + hub, delta(R.hubT0, R.hubT1, mins, false)], ['Share of the city an average resident reaches in 45 minutes', delta(R.acc0, R.acc1, pct)], ['Residents within 1 km of rail or metro', delta(c.arail_railonly, c.arail, pct)]];
  const top = R.wards.filter(w => w.saved >= 0.5).slice(0, 6), why = `Both sides are full timetable runs. No metro timetable is published, so trains are taken as one every ${m.headway_min} minutes at ${m.kmh} km/h; the published end-to-end time on Line 3 is 54 minutes against 59 here.`;
  out(finding(f) + tiles(kp) + `<h4>Where trips to ${hub} got shorter</h4>` + (top.length ? bars(top.map(w => [w.id + ' ' + w.name, w.saved, nfi(w.saved) + ' min']), Math.max(top[0].saved, 1)) : '<p class="hint">No ward gains half a minute or more to this destination.</p>') + rel('good', why) + actions(), plain(f),
    { title: 'What the metro has delivered so far', finding: plain(f), rows: kp.map(k => [plain(k[0]), plain(k[1])]), list: ['Wards that gained most on the trip to ' + hubName(), top.map(w => [w.id + ' ' + w.name, nfi(w.saved) + ' min saved'])], rel: 'Good. ' + why });
  drawLines([]);
  paint({ title: `Minutes saved to ${hubName()} by the metro open today`, breaks: [2, 5, 10, 20], labels: ['Under 2', '2 to 5', '5 to 10', '10 to 20', '20 and over'], val: i => R.zone[i].saved, cols: SEQ, none: true });
}

// ---------------------------------------------------------------- map
function initMap() {
  if (!window.L) { $('#dmap').innerHTML = '<p style="padding:16px">The map library did not load. Check the connection and reload.</p>'; return false; }
  map = L.map('dmap', { preferCanvas: true, minZoom: 9, maxZoom: 16, zoomSnap: 0.25, zoomControl: false }); L.control.zoom({ position: 'topright' }).addTo(map);
  map.attributionControl.setPrefix('').addAttribution('Urbasense · OpenStreetMap, DataMeet, India_GTFS, MCGM');
  for (const [n, z] of [['ddeco', 410], ['dmarks', 420]]) { const p = map.createPane(n); p.style.zIndex = z; p.style.pointerEvents = 'none'; }
  canvas = L.canvas({ padding: 0.3 }); deco = L.canvas({ pane: 'ddeco', padding: 0.3 }); marks = L.canvas({ pane: 'dmarks', padding: 0.3 });
  tip = L.tooltip({ direction: 'top', offset: [0, -8], opacity: 1 }); lineLayer = L.layerGroup().addTo(map);
  { const px = map.createPane('dx'); px.style.zIndex = 430; xsvg = L.svg({ pane: 'dx', padding: 0.3 }); xlayer = L.layerGroup().addTo(map); }
  map.fitBounds([[18.893, 72.776], [19.271, 72.981]], { padding: [10, 10] }); baseL = CS.addBase(map);
  D.ewards.geom.forEach((g, i) => { const l = L.polygon(g.map(poly => poly.map(ring => ring.map(p => [p[1], p[0]]))), { renderer: canvas, weight: 0.5, color: '#ffffff', fillOpacity: 0.8 });
    l.on('mouseover', () => { hover = i; }); l.on('mouseout', () => { if (hover === i) hover = null; });
    l.on('click', ev => { if (ST.drawing) return; if (HOOK.zone) { HOOK.zone(i, ev.latlng); return; } if (ST.task === 'site' || ST.task === 'gaps') { ST.sel = i; render(); if (ST.task === 'site' && window.matchMedia('(max-width:820px)').matches) $('#dc-out').scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
    l.addTo(map); zones.push(l); });
  map.on('click', e => { if (HOOK.map && !ST.drawing) { HOOK.map(e.latlng); return; } if (!ST.drawing || ST.task !== 'plan') return; ST.custom.stations.push([+e.latlng.lat.toFixed(5), +e.latlng.lng.toFixed(5)]); render(); });
  map.on('mousemove', e => { if (hover == null || !tipText || !zonesShown) { map.closeTooltip(tip); return; } tip.setLatLng(e.latlng).setContent(tipText(hover)); if (!map.hasLayer(tip)) map.openTooltip(tip); });
  map.on('mouseout', () => map.closeTooltip(tip));
  openLayer = L.layerGroup().addTo(map);
  S.lines.filter(l => l.status === 'open').forEach(l => { const pts = l.stations.map(s => [s[1], s[2]]); L.polyline(pts, { renderer: deco, color: '#ffffff', weight: 5, opacity: 0.9, interactive: false }).addTo(openLayer); L.polyline(pts, { renderer: deco, color: l.color, weight: 2.6, opacity: 1, interactive: false }).addTo(openLayer); });
  return true;
}
let tipText = null;
function drawLines(lines) {
  if (!map) return; lineLayer.clearLayers();
  for (const l of lines) { const pts = l.stations.map(s => [s[1], s[2]]);
    L.polyline(pts, { renderer: deco, color: '#ffffff', weight: 8, opacity: 0.95, interactive: false }).addTo(lineLayer);
    L.polyline(pts, { renderer: deco, color: l.color, weight: 4.5, opacity: 1, dashArray: l.status === 'proposed' || l.id === 'CUSTOM' ? '8 6' : null, interactive: false }).addTo(lineLayer);
    pts.forEach(p => L.circleMarker(p, { renderer: marks, radius: l.id === 'CUSTOM' ? 5 : 3, color: l.color, weight: 2, fillColor: '#ffffff', fillOpacity: 1, interactive: false }).addTo(lineLayer)); }
  if (ST.task === 'plan' || ST.task === 'rank' || ST.task === 'metro') { const h = S.hubs[hubIdx()]; L.circleMarker([h.lat, h.lon], { renderer: marks, radius: 8, color: '#f0562b', weight: 3.5, fillColor: '#ffffff', fillOpacity: 1, interactive: false }).addTo(lineLayer); }
  $('#dmap').style.cursor = ST.drawing ? 'crosshair' : '';
  const bar = $('#dc-bar'); bar.hidden = !(ST.drawing && ST.task === 'plan');
  if (!bar.hidden) { bar.innerHTML = `<span>Tap to place stations. ${ST.custom.stations.length} placed.</span><button class="btn" id="dc-bar-undo"${ST.custom.stations.length ? '' : ' disabled'}>Undo</button><button class="btn pri" id="dc-bar-done">Done</button>`;
    $('#dc-bar-undo').onclick = e => { e.stopPropagation(); ST.custom.stations.pop(); render(); }; $('#dc-bar-done').onclick = e => { e.stopPropagation(); ST.drawing = false; render(); }; }
}
function paint(o) {
  if (!map) return; zonesShown = true; $('#dc-legend').hidden = false; const hubMark = ST.task === 'plan' || ST.task === 'rank' || ST.task === 'metro';
  zones.forEach((l, i) => { const v = o.val(i); let c = 0; while (c < o.breaks.length && v >= o.breaks[c]) c++; const sel = ST.sel === i && (ST.task === 'site' || ST.task === 'gaps');
    l.setStyle({ fillColor: o.none && c === 0 ? NONE : o.cols[c], fillOpacity: o.fill != null ? o.fill : o.none && c === 0 ? 0.45 : 0.8, color: sel ? '#0d1b2e' : o.line || '#ffffff', weight: sel ? 3.5 : 0.5, opacity: 1 }); if (sel) l.bringToFront(); });
  $('#dc-legend').innerHTML = `<div class="t">${esc(o.title)}</div>` + o.labels.map((t, i) => `<div class="row"><span class="sw" style="background:${o.none && i === 0 ? NONE : o.cols[i]}"></span>${t}</div>`).join('') + (hubMark ? `<div class="row"><span class="sw hubsw"></span>${esc(hubName())}</div>` : '');
  tipText = o.tip ? i => o.tip(i, Z[i]) : i => { const z = Z[i], v = o.val(i); return `<b>Electoral ward ${esc(z.id)}</b> · ${esc(z.ward)} ${esc(wardName(z.ward))}<br>${esc(o.title.split(':').pop().trim())}: ${ST.task === 'site' ? grade(v) : Math.abs(v) < 1 && v !== 0 ? pct(v) : nfi(v)}`; };
}

function zonesOff() { zonesShown = false; tipText = null; zones.forEach(l => l.setStyle({ fillOpacity: 0, opacity: 0 })); if (map) map.closeTooltip(tip); }
function cityView() { if (!map || viewKey === 'city') return; viewKey = 'city'; const ph = window.matchMedia('(max-width:820px)').matches; map.fitBounds([[18.893, 72.776], [19.271, 72.981]], { paddingTopLeft: ph ? [8, 56] : [16, 16], paddingBottomRight: ph ? [8, 24] : [16, 16], animate: false }); }
function stage(html) { const g = $('#dc-stage'); if (!g) return null; g.hidden = html == null; if (html != null) g.innerHTML = html; return g; }
function views(list, cur, cb) { const v = $('#dc-views'); if (!v) return; v.hidden = !list; if (!list) { v.innerHTML = ''; return; }
  v.innerHTML = list.map(x => `<button data-v="${x[0]}" aria-pressed="${x[0] === cur}">${x[1]}</button>`).join(''); $$('button', v).forEach(b => b.onclick = () => cb(b.dataset.v)); }
// what an answer rests on: one plain line, and a warning when any input is sample data. A stamp carries either a
// plain label for the kind of data, or the id of a source in the list the engine's own pages bring with them.
function basis(provs) {
  const name = x => x.label || ((window.SOURCES || []).find(y => y.id === x.source) || {}).n || x.source, list = (provs || []).filter(Boolean), smp = list.filter(x => x.mode === 'sample'), rest = list.filter(x => x.mode !== 'sample');
  const word = { live: 'called live', supplied: 'supplied file', snapshot: 'kept in the build' }, uniq = a => [...new Map(a.map(x => [name(x), x])).values()];
  const restTxt = uniq(rest).map(x => `${esc(name(x))} (${word[x.mode] || x.mode})`).join(', ');
  if (!smp.length) return restTxt ? `<div class="basis"><b>Rests on:</b> ${restTxt}.</div>` : '';
  return `<div class="basis smp"><b>Sample data in use</b> in place of: ${uniq(smp).map(x => esc(name(x))).join('; ')}. It is generated in the real format, because the real source needs an agreement or a purchase. The numbers show what this screen does, not what is on the ground.${CS.internal ? ' <a href="#sources">What it takes to connect</a>.' : ''}${restTxt ? ` <span class="muted">Real inputs: ${restTxt}.</span>` : ''}</div>`;
}
// a figure from a check or an assumption, written the way a reader expects
const val = v => typeof v !== 'number' ? esc(String(v)) : v > 0 && v < 1 ? pct(v) : Number.isInteger(v) ? nfi(v) : (Math.round(v * 10) / 10).toLocaleString('en-IN');
// checks on an answer: the full list where the engine supplies it, and otherwise the count of how many passed
const checks = (list, title) => list && !Array.isArray(list) ? (list.total ? `<p class="hint chkline">${icon('check', 15)} ${list.passed} of ${list.total} checks on this answer passed.</p>` : '') : !list || !list.length ? '' : `<details class="fold"><summary>${title || 'Checks on this answer'} (${list.filter(c => c.ok).length} of ${list.length} passed)</summary><div class="chk">${list.map(c => `<div><span class="pill ${c.ok ? 'good' : 'warn'}">${c.ok ? 'Passed' : 'Not met'}</span><div><b>${esc(c.name)}</b><small>${esc(c.what)}: ${val(c.value)}. Target: ${esc(String(c.target))}.</small></div></div>`).join('')}</div></details>`;
const assume = (list, title) => !list || !list.length ? '' : `<details class="fold"><summary>${title || 'Assumptions behind this answer'}</summary><div class="chk">${list.map(a => `<div><div><b>${esc(a.name)}</b><small>${val(a.value)} ${esc(a.unit || '')} · ${esc(a.basis)}</small></div></div>`).join('')}</div></details>`;
const gradeOf = (snap, provs) => (provs || (snap && snap.prov) || []).some(x => x && x.mode === 'sample') ? 'demo' : (snap && snap.reliability && snap.reliability.grade) || 'ind';
function kitFor(t, token) {
  const alive = () => token === RUN && ST.task === t.id, st = ST.x[t.id] = ST.x[t.id] || {};
  return { $, $$, esc, nfi, pct, people, icon, hav, mins, cap, plain, D, S, Z, pop, tot, map, L: window.L, layer: xlayer, svg: xsvg, canvas: marks, deco, state: st, alive, REL, SEQ, NEED, GRADE, NONE,
    load: H.load, pub: CS.pub, api: CS.api, get engine() { return CS.engine; }, get internal() { return CS.internal; }, ext: EXT[t.id] || {}, wardName,
    rerender: () => { if (ST.task === t.id) render(); },
    inputs: html => { if (alive()) $('#dc-in').innerHTML = html; },
    finding, tiles, bars, rel, actions, delta, basis, gradeOf, checks, assume, val,
    out: (html, strip, note) => { if (alive()) out(html, strip, note); },
    paint: o => { if (!alive()) return; if (!o.keepView) cityView(); paint(o); }, zonesOff: () => { if (alive()) zonesOff(); }, cityView: () => { if (alive()) cityView(); },
    legend: html => { if (!alive()) return; const g = $('#dc-legend'); g.hidden = !html; g.innerHTML = html || ''; },
    fit: (bounds, key, opt) => { if (!alive() || !map || viewKey === key) return; viewKey = key; map.fitBounds(bounds, Object.assign({ padding: [30, 30], animate: false }, opt || {})); },
    stage: html => alive() ? stage(html) : null, views: (list, cur, cb) => { if (alive()) views(list, cur, cb); },
    onZone: fn => { if (alive()) HOOK.zone = fn; }, onMap: fn => { if (alive()) HOOK.map = fn; }, onLeave: fn => { if (alive()) HOOK.leave = fn; },
    example: text => { EG[t.id] = text; const e = $(`[data-eg="${t.id}"]`); if (e) { e.innerHTML = text; e.hidden = false; } } };
}
function runExtra(t) {
  const token = RUN; $('#dc-in').innerHTML = ''; $('#dc-find').innerHTML = ''; $('#dc-out').innerHTML = '<p class="hint">Working it out.</p>'; $('#dc-strip').hidden = true; drawLines([]);
  Promise.resolve().then(() => t.run(kitFor(t, token))).catch(e => { console.error(e); if (token !== RUN) return; $('#dc-find').innerHTML = ''; $('#dc-out').innerHTML = `<div class="empty">${icon('info', 28)}<p><b>This answer is not in this build yet.</b><br>${esc(e.message || String(e))}</p></div>`; });
}

// ---------------------------------------------------------------- note for the file
function openNote() {
  const N = ST.note; if (!N) return; const img = N.fig !== undefined ? N.fig : map ? CS.snapshot(map, baseL && baseL.labels) : null, d = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const tbl = N.table ? `<table class="ntbl"><thead><tr>${N.table[0].map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${N.table[1].map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '';
  const rows = N.rows ? `<table class="ntbl kv2"><tbody>${N.rows.map(r => `<tr><td>${esc(r[0])}</td><td><b>${esc(r[1])}</b></td></tr>`).join('')}</tbody></table>` : '';
  const list = N.list && N.list[1].length ? `<h3>${esc(N.list[0])}</h3><table class="ntbl kv2"><tbody>${N.list[1].map(r => `<tr><td>${esc(r[0])}</td><td><b>${esc(r[1])}</b></td></tr>`).join('')}</tbody></table>` : '';
  $('#note-page').innerHTML = `<header><div class="nb">${CS.logo(26)}<span class="nbw">${CS.wordmark(19)}<span>City Stack</span></span></div><div class="nd">Greater Mumbai · ${d}</div></header>
    <p class="nk">Note for the file</p><h1>${esc(N.title)}</h1><div class="nf"><b>Finding.</b> ${esc(N.finding)}</div>${N.sample ? `<div class="nsample"><b>Sample data.</b> ${esc(N.sample)}</div>` : ''}
    <div class="ncols"><div>${rows}${tbl ? '' : list}<h3>How far to trust it</h3><p>${esc(N.rel)}</p></div>${img ? `<figure><img src="${img}" alt="Map for this finding"><figcaption>${esc(N.figcap || plain(($('#dc-legend .t') || { outerHTML: '' }).outerHTML))}</figcaption></figure>` : ''}</div>${tbl}
    <h3>Basis</h3><p>${N.basis ? esc(N.basis) : `Door-to-door public transport times in the morning peak (08:00 to 09:00) between ${S.nz} electoral wards, from the BEST, suburban rail and metro timetables, with walking at ${S.assume.walk_kmh} km/h. Residents from Census 2011 placed on a 100 m grid. BEST supply is reconciled to the fleet of ${nfi(S.combos[0].f)} buses at ${S.assume.km_per_bus} km a day and ${S.assume.base_kmh} km/h. Every model and check is listed under Evidence.`}</p>
    <h3>Limits</h3><p>${N.limits ? esc(N.limits) : `The figures describe travel time and reach by public transport. They are not ridership or road-traffic forecasts. Population is from 2011. Zones cover Greater Mumbai only.`}</p>
    <footer>${esc(N.foot || 'Prepared with Urbasense City Stack. Open data: India_GTFS, DataMeet, MCGM, OpenStreetMap.')}</footer>`;
  $('#note').hidden = false; document.body.classList.add('noting'); $('#note-copied').textContent = '';
}
function noteText() { const N = ST.note; let t = `${N.title}\n\nFinding. ${N.finding}\n` + (N.sample ? `\nSample data. ${N.sample}\n` : ''); if (N.rows) t += '\n' + N.rows.map(r => `${r[0]}: ${r[1]}`).join('\n') + '\n'; if (N.table) t += '\n' + [N.table[0]].concat(N.table[1]).map(r => r.join(' | ')).join('\n') + '\n'; if (N.list && N.list[1].length) t += `\n${N.list[0]}\n` + N.list[1].map(r => `${r[0]}: ${r[1]}`).join('\n') + '\n'; return t + `\nHow far to trust it. ${N.rel}\n\nSource: Urbasense City Stack, Greater Mumbai.`; }

// ---------------------------------------------------------------- tour
const TOUR = [['#dc-switch', 'Start with the decision', 'The questions an authority asks, in groups. Pick the one in front of you.'], ['#dc-in', 'Set it up', 'Choose a plan, a place or a destination. Nothing here needs training.'], ['#dc-finding', 'Read the finding', 'One sentence you can repeat in a meeting, with the numbers under it.'], ['#dc-rel', 'Know how far to trust it', 'Each answer says how it was worked out and how firmly to hold it.'], ['#dc-note', 'Take it with you', 'One tap makes a one-page note with the map, the figures and the limits.']];
function tour(i = 0) {
  const T = $('#tour'); if (i >= TOUR.length) { T.hidden = true; return; } if (location.hash.slice(1) !== ST.task) { location.hash = '#' + ST.task; }
  const [sel, h, p] = TOUR[i], el = $(sel); if (!el) return tour(i + 1); el.scrollIntoView({ block: 'center' });
  setTimeout(() => { const r = el.getBoundingClientRect(), W = innerWidth, Hh = innerHeight, sp = $('#tour-spot'), card = $('#tour-card'); T.hidden = false;
    sp.style.cssText = `left:${Math.max(4, r.left - 6)}px;top:${Math.max(4, r.top - 6)}px;width:${Math.min(W - 8, r.width + 12)}px;height:${Math.min(Hh - 8, r.height + 12)}px`;
    card.innerHTML = `<small>${i + 1} of ${TOUR.length}</small><h3>${h}</h3><p>${p}</p><div class="acts"><button class="btn" id="tour-x">Close</button><button class="btn pri" id="tour-n">${i === TOUR.length - 1 ? 'Done' : 'Next'}</button></div>`;
    card.style.cssText = `left:${Math.max(10, Math.min(W - 320, r.left))}px;` + (r.bottom + 190 < Hh ? `top:${r.bottom + 14}px` : r.top - 190 > 0 ? `top:${r.top - 184}px` : 'bottom:12px');
    $('#tour-x').onclick = () => { T.hidden = true; }; $('#tour-n').onclick = () => tour(i + 1); }, 220);
}

// ---------------------------------------------------------------- screen
function render() {
  let t = taskOf(ST.task); if (!t) { ST.task = 'plan'; t = taskOf('plan'); }
  const groups = GROUPS.filter(g => ALL().some(x => x.group === g[0])), first = g => ALL().find(x => x.group === g).id;
  $('#dc-switch').innerHTML = (groups.length > 1 ? `<div class="dc-groups">${groups.map(g => `<a href="#${first(g[0])}" class="${g[0] === t.group ? 'on' : ''}">${g[1]}</a>`).join('')}</div>` : '') +
    `<div class="dc-tasks">${ALL().filter(x => x.group === t.group).map(x => `<a href="#${x.id}" class="${x.id === ST.task ? 'on' : ''}" ${x.id === ST.task ? 'aria-current="true"' : ''}>${icon(x.icon || x.id, 17)}<span>${x.short}</span></a>`).join('')}</div>`;
  if (ST.asked && ST.asked.id !== ST.task) ST.asked = null; const A = ST.asked;
  $('#dc-q').innerHTML = (A ? `<div class="asked"><p><span>You asked</span> “${esc(A.q)}”</p><p class="und">This is the nearest question on this page${A.say ? `, set to ${esc(A.say)}` : ''}.${A.others && A.others.length ? ' Or: ' + A.others.map(o => `<a href="#${o.id}">${esc(o.title)}</a>`).join(' · ') : ''}</p><button id="asked-x" aria-label="Hide this">${icon('x', 15)}</button></div>` : '') + `<h2>${t.title}</h2>`;
  if (A) $('#asked-x').onclick = () => { ST.asked = null; const b = $('#dc-q .asked'); if (b) b.remove(); };
  if (ST.task !== 'plan') ST.drawing = false; if (ST.task !== 'site' && ST.task !== 'gaps') ST.sel = null;
  RUN++; if (HOOK.leave) { try { HOOK.leave(); } catch (e) { console.error(e); } } HOOK.zone = HOOK.map = HOOK.leave = null; if (xlayer) xlayer.clearLayers(); stage(null); views(null); const lg = $('#dc-legend'); if (lg) lg.hidden = false;
  // a decision can ask for the open metro lines to be left off its map (metro: false), where coloured lines would read as part of the answer
  if (map && openLayer) { const want = t.metro !== false; if (want !== map.hasLayer(openLayer)) { if (want) openLayer.addTo(map); else map.removeLayer(openLayer); } }
  FIND = '';
  if (t.run) runExtra(t);
  else { cityView(); try { ({ plan, rank, site, gaps, metro })[ST.task](); } catch (e) { $('#dc-find').innerHTML = ''; $('#dc-out').innerHTML = `<p style="color:var(--bad)">This answer could not be worked out (${esc(e.message)}).</p>`; console.error(e); } }
  const cur = $('#dc-switch .dc-tasks a.on'); if (cur && cur.scrollIntoView && window.matchMedia('(max-width:820px)').matches) cur.scrollIntoView({ block: 'nearest', inline: 'center' });
}
function home() {
  const X = siteData(), Rb = X.R, order = Z.map((z, i) => i).sort((a, b) => Z[b].gap - Z[a].gap).slice(0, 20), res = order.reduce((s, i) => s + Z[i].pop, 0);
  Tno = Tno || dec8(S.t_nometro); const Rm = measure(Tno, mat(0), 'BKC'), rk = planned().map(l => ({ l, R: measure(mat(0), sketch(mat(0), [l]), 'BKC') })).sort((a, b) => b.R.save10 - a.R.save10)[0];
  const eg = { plan: `Finishing the lines under construction brings ${people(Rb.in45_1 - Rb.in45_0)} more residents within 45 minutes of BKC.`, rank: `${rk.l.short} helps most: ${people(rk.R.save10)} residents save 10 minutes or more to BKC.`, site: `Every part of the city graded A to E on four tests, today and after committed lines.`, gaps: `${people(res)} residents live in the 20 areas where service lags density most.`, metro: `The open lines put ${people(Rm.in45_1 - Rm.in45_0)} more residents within 45 minutes of BKC.` };
  Object.assign(EG, eg, Object.fromEntries(Object.entries(EG).filter(([k]) => !(k in eg))));
  const soon = SOON.filter(x => !taskOf(x.id)), groups = GROUPS.filter(g => ALL().some(x => x.group === g[0]) || soon.some(x => x.group === g[0]));
  const later = g => soon.filter(x => x.group === g).map(t => `<div class="job soon"><span class="ji">${icon(t.icon, 22)}</span><b>${t.title}</b><p>${t.blurb}</p><span class="go">Coming soon</span></div>`).join('');
  $('#jobs').innerHTML = groups.map(g => `${groups.length > 1 ? `<h3 class="jobs-h">${g[1]}</h3>` : ''}<div class="jobs">${ALL().filter(x => x.group === g[0]).map(t => `<a class="job" href="#${t.id}"><span class="ji">${icon(t.icon || t.id, 22)}</span><b>${t.title}</b><p>${t.blurb}</p><span class="eg" data-eg="${t.id}"${EG[t.id] ? '' : ' hidden'}>${EG[t.id] || ''}</span><span class="go">Open ${icon('arrow', 16)}</span></a>`).join('')}${later(g[0])}</div>`).join('');
  const c = D.summary.city;
  $('#trust').innerHTML = [[people(D.summary.pop), 'residents covered, Census 2011'], [nfi(D.summary.csa.connections), 'timetabled connections in the morning peak'], [String(S.nz), 'zones with door-to-door travel times'], [pct(S.sketch.test.within5), 'of test trips within 5 minutes on held-out metro lines']].map(x => `<div><b>${x[0]}</b><span>${x[1]}</span></div>`).join('');
}
function init(helpers) {
  H = helpers; D = H.D; S = D.scen; Z = D.ewards.wards; pop = Z.map(z => z.mpop); tot = pop.reduce((a, b) => a + b, 0);
  P = Z.map(z => [z.pt[0], z.pt[1]]).concat(S.hubs.map(h => [h.lat, h.lon])); mat(0); ST.planOpen = !window.matchMedia('(max-width:820px)').matches;
  $('#note-x').onclick = () => { $('#note').hidden = true; document.body.classList.remove('noting'); };
  $('#note-copy').onclick = () => { const done = m => { $('#note-copied').textContent = m; }; try { navigator.clipboard.writeText(noteText()).then(() => done('Copied'), () => done('Copy is blocked here. Select the text instead.')); } catch (e) { done('Copy is blocked here. Select the text instead.'); } };
  const pr = $('#note-print'); if (/claude|anthropic/i.test(location.hostname)) pr.hidden = true; pr.onclick = () => { try { window.print(); } catch (e) {} };
  $$('[data-tour]').forEach(b => b.onclick = e => { e.preventDefault(); if (!BUILTIN.some(t => t.id === location.hash.slice(1))) location.hash = '#plan'; setTimeout(() => tour(0), 350); });
  try { home(); } catch (e) { console.error(e); }
  const ok = initMap(); render(); return ok;
}
function show(task) {
  if (task && (task !== ST.task || ST.fresh)) { ST.task = task; ST.fresh = false; if (S) render(); const p = $('#dc-panel'); if (p) p.scrollTop = 0; }
  if (!map) return; setTimeout(() => { map.invalidateSize(); if (!fitted && $('#dmap').offsetWidth > 0) { fitted = true; const ph = window.matchMedia('(max-width:820px)').matches; if (ph && window.IntersectionObserver) new IntersectionObserver(es => document.body.classList.toggle('findhid', !es[0].isIntersecting), { root: $('#main'), rootMargin: `-${$('#dc-mapbox').offsetHeight}px 0px 0px 0px` }).observe($('#dc-q')); map.fitBounds([[18.893, 72.776], [19.271, 72.981]], { paddingTopLeft: ph ? [8, 56] : [16, 16], paddingBottomRight: ph ? [8, 24] : [16, 16], animate: false }); } }, 60);
}
return { init, show, register, extend, preset: settingsFor, asked, list: () => ALL().map(t => ({ id: t.id, title: t.title, short: t.short, group: t.group })), rerun: () => { cache = {}; if (map && S && ST.task) render(); }, has: id => !!taskOf(id), groupOf: id => (taskOf(id) || {}).group, repaint: () => { if (map && S) render(); }, tasks: () => ALL().map(t => t.id) };
})();
