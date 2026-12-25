/* Decisions: five questions an authority asks, each answered with one finding, the numbers behind it and how far to trust it.
   Bus fleet and speed changes switch between full timetable runs made in the pipeline. New metro lines are added with a
   sketch model whose two parameters were calibrated against full runs (see How we know). */
window.Decide = (() => {
'use strict';
const { $, $$, esc, nfi, pct, people, hav, icon } = CS;
let H, D, S, ANS, Z, pop, tot, map, baseL, canvas, deco, marks, tip, lineLayer, openLayer, xlayer, xsvg, zones = [], hover = null, P = [], grid = null, fitted = false, cache = {}, RUN = 0, zonesShown = true, viewKey = 'city', lastFit = null;
const ST = { task: 'plan', on: new Set(), fleet: 0, speed: 0, hub: 'BKC', mine: 'BKC', roads: new Set(), widen: new Set(), grow: new Set(), keep: [], view: null, part: 'roads', open: null, custom: { stations: [], kmh: 33, head: 5 }, drawing: false, sel: null, rankBy: 'reach', rankSel: null, note: null, R: null, x: {} };
const SEQ = ['#cfe3fb', '#8dbdf2', '#3f8fe8', '#1c62bd', '#0d3a78'], NEED = ['#f3f1ec', '#fbd9b5', '#f5a55b', '#d9691a', '#93400a'], GRADE = { A: '#0d6b3a', B: '#4c9a52', C: '#c9a227', D: '#d9691a', E: '#b3261e' }, NONE = '#e4e7ea', VOID = '#9aa3ad', GAIN = '#12a06a';
const TASKS = [
  ['plan', 'Test a plan', 'Test a plan before it is built', 'Switch on a metro line, a tunnel, a bridge, more buses or a large development, and read the whole effect on one sheet.'],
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
const SOON = [{ id: 'sim', group: 'roads', icon: 'sim', title: 'What if the signals responded to traffic?', blurb: 'One corridor played second by second: today\'s signal plans beside retimed plans, signals that respond to the traffic in front of them, and a learning controller.' },
  { id: 'demand', group: 'growth', icon: 'demand', title: 'What would a fare, fuel or parking change do?', blurb: 'How many trips would move between car, two-wheeler, bus, train and metro, and what that does to traffic on the roads.' }];
// The engine's own pages can add to a screen: Decide.extend(id, { ... }). A screen reads what was added from k.ext
// and works the same without it.
const EXT = {};
function extend(id, x) { EXT[id] = Object.assign(EXT[id] || {}, x); }
// A question typed on Home lands on a screen with its settings. settingsFor() merges settings into what a screen reads from
// its state; asked() keeps what was typed, to show above the answer until the reader moves to another question.
function settingsFor(id, o) { const t = taskOf(id); if (!t || !o) return; if (BUILTIN.includes(t)) { if (o.hub && S && S.hubs.some(h => h.id === o.hub)) ST.hub = ST.mine = o.hub; if (id === 'plan' && o.on && S) { take({ ...o.on, bus: S.combos[0] }); const w = o.on.lines.length ? 'lines' : o.on.roads.length ? 'roads' : (o.on.plans || []).length ? 'grow' : 'widen'; ST.part = { lines: 'transit', grow: 'plans' }[w] || 'roads'; ST.open = w; } } else ST.x[id] = Object.assign(ST.x[id] || {}, o); }
// the answer is in the side panel, so asking for one opens a panel that was folded away
const unfold = () => { if (CS.side.dec.folded) CS.side.dec.open(true); };
function asked(a) { ST.asked = a || null; ST.fresh = true; if (a) unfold(); }
function register(t) { if (taskOf(t.id)) return; EXTRA.push(t); if (S) { try { home(); } catch (e) { console.error(e); } if (ST.task === t.id) render(); } }
const dec8 = b => { const s = atob(b), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
const planned = () => S.lines.filter(l => l.status !== 'open'), building = () => S.lines.filter(l => l.status === 'building');
const hubIdx = () => S.hubs.findIndex(h => h.id === ST.hub), hubName = () => S.hubs[hubIdx()].name, hubNamed = id => (S.hubs.find(h => h.id === id) || {}).name || id;
// Where trips are measured to: one control under the question, the same on every screen that has it. It is left standing
// while an answer is worked out again, so a reader changing it from the keyboard keeps their place.
function pickHub(id, list, cur, cb) {
  const box = $('#dc-to'); if (!box) return; box.dataset.task = ST.task;
  if (!$('#' + id, box)) box.innerHTML = `<label class="to"><span>${icon('site', 18)} Measure trips to</span><select id="${id}">${list.map(h => `<option value="${h.id}">${esc(h.name)}</option>`).join('')}</select></label>`;
  const s = $('#' + id, box); s.value = cur; s.onchange = () => cb(s.value);
}
// the three built-in screens share one choice. ST.mine is the reader's own, kept when a ready-made plan sets another
const pickTo = then => pickHub('dc-hub', S.hubs, ST.hub, v => { ST.hub = ST.mine = v; if (then) then(); render(); });
const lineKm = l => ANS.rank.km[l.id];
const wardName = id => ((D.wards.wards.find(x => x.id === id) || {}).name || '').split(',')[0], partName = id => CS.area.part(id), wide = () => CS.area.towns.length > 0, Wards = () => (wide() ? 'Wards and towns' : 'Wards');
const mins = v => nfi(v) + ' min', cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// ---------------------------------------------------------------- the answers: worked out in the engine for every choice these screens offer
const u8s = {}, bytes = b => u8s[b] || (u8s[b] = dec8(b));
const maskOf = lines => lines.reduce((m, l) => { const i = ANS.planned.indexOf(l.id); return i < 0 ? m : m | 1 << i; }, 0);
// the set of answers that holds these lines: most are worked out in every mix, and a few only alone, with the others of the
// same authority, and with every other line
function setOf(lines) { const few = ANS.alone || [], n = lines.filter(l => few.includes(l.id)).length, mix = lines.map(l => l.id).sort().join('_'); return !n ? String(maskOf(lines)) : lines.length === 1 ? lines[0].id : lines.length === ANS.planned.length + few.length ? 'all' : (ANS.mixes || []).includes(mix) ? mix : null; }
const parts = {}, part = m => parts[m] || (parts[m] = CS.pub('plan/' + m).catch(e => { delete parts[m]; throw e; }));
const tops = w => w.map(x => ({ id: x[0], name: partName(x[0]), saved: x[1] }));
// one set of lines with one bus fleet: the trip to a destination and reach across the city, today against the change
function answer(C, hub) {
  const b = ANS.base.h[hub], h = C.h[hub], z = bytes(h.z), t = bytes(ANS.today[hub]);
  return { hubT0: b.T, hubT1: h.T, in45_0: b.in45, in45_1: h.in45, acc0: ANS.base.acc, acc1: C.acc, save10: h.s10, top: tops(h.w), saved: i => z[i] * ANS.step, today: i => t[i] };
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

// ---------------------------------------------------------------- shared pieces of an answer
const delta = (a, b, fmt, goodUp = true) => { if (fmt(a) === fmt(b)) return `<b class="num">${fmt(b)}</b>`; const good = goodUp ? b > a : b < a; return `<span class="was num">${fmt(a)}</span><span class="arr" aria-hidden="true">→</span><b class="num ${good ? 'up' : 'down'}">${fmt(b)}</b>`; };
const tiles = list => `<div class="kpis">${list.map(t => `<div class="kpi"><div class="k">${t[0]}</div><div class="v">${t[1]}</div></div>`).join('')}</div>`;
const REL = { high: ['High', 3, 'Use the figures as they stand.'], good: ['Good', 2, 'Read travel times to the nearest five minutes.'], ind: ['Indicative', 1, 'Use it to compare options, not as a forecast.'], demo: ['Demonstration only', 0, 'The method is the real one. The inputs are sample data, so do not act on these numbers until the real source is connected.'] };
const dots = lv => `<span class="dots" aria-hidden="true">${[1, 2, 3].map(i => `<i class="${i <= REL[lv][1] ? 'on' : ''}"></i>`).join('')}</span>`;
const rel = (lv, why, use) => `<div class="rel rel-${lv}" id="dc-rel"><div class="rel-h">${dots(lv)}<b>Reliability: ${REL[lv][0]}</b></div><p>${why} ${use != null && lv !== 'demo' ? use : REL[lv][2]}</p></div>`;
let FIND = '';
const finding = html => { FIND = `<div class="finding" id="dc-finding"><span class="tag">Finding</span><p>${html}</p></div>`; return ''; };
const actions = () => `<div class="acts"><button class="btn pri" id="dc-note">${icon('note', 16)} Note for the file</button><a class="btn" href="#checks">${icon('evidence', 16)} See the checks</a></div>`;
const bars = (rows, max, unit) => `<div class="hbars">${rows.map(r => `<div class="hb"><span class="n">${esc(r[0])}</span><span class="tr"><i style="width:${Math.max(2, Math.min(100, r[1] / max * 100))}%"></i></span><span class="num v">${r[2] || nfi(r[1])}${unit || ''}</span></div>`).join('')}</div>`;
function out(html, strip, note) { const f = FIND; FIND = ''; $('#dc-find').innerHTML = f; $('#dc-out').innerHTML = html; $('#dc-strip').innerHTML = strip ? `<p>${f ? '<b>Finding.</b> ' : ''}${strip}</p>` : ''; $('#dc-strip').hidden = !strip; ST.note = note; const b = $('#dc-note'); if (b) b.onclick = openNote; }
const plain = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.replace(/→/g, ' to ').replace(/\s+/g, ' ').trim(); };

// ---------------------------------------------------------------- 1. test a plan
const PRESETS = [['today', 'Today'], ['metro', 'Finish the lines under construction'], ['fleet', 'BEST reaches 10,000 buses'], ['lanes', 'Bus lanes citywide'], ['air', 'Airport to airport metro'], ['roads', 'Every road project'], ['grow', 'Every large development'], ['grown', 'Those with every line and road'], ['all', 'All of it']];
// the road projects that can be switched on: the ones that have been worked out
const switchable = () => (Whole.data ? Whole.data.roads.filter(r => r.case).map(r => r.id) : []), growable = () => (Whole.data ? (Whole.data.plans || []).filter(r => r.case).map(r => r.id) : []);
// what each of them sets: the lines opened, the bus fleet, the bus speed, the road projects, for the airport where trips are measured to, and the large developments
const plans = () => ({ today: [[], 0, 0], metro: [building().map(l => l.id), 0, 0], fleet: [[], 2, 0], lanes: [[], 0, 2], air: [['P8'], 0, 0, [], 'NMIA'], roads: [[], 0, 0, switchable()], grow: [[], 0, 0, [], null, growable()], grown: [planned().map(l => l.id), 0, 0, switchable(), null, growable()], all: [planned().map(l => l.id), 2, 2, switchable(), null, growable()] });
function preset(p) {
  const [on, fleet, speed, roads, hub, grow] = plans()[p]; ST.on = new Set(on); ST.fleet = fleet; ST.speed = speed; ST.roads = new Set(roads); ST.widen = new Set(); ST.grow = new Set(grow);
  if (p !== 'all') { ST.custom.stations = []; ST.drawing = false; ST.hub = hub || ST.mine; }
}
// which one is on now, so a plan that is already set can be seen to be set
const only = (set, ids) => set.size === ids.length && ids.every(id => set.has(id));
const isPreset = p => { const [on, fleet, speed, roads, hub, grow] = plans()[p]; return !ST.custom.stations.length && ST.fleet === fleet && ST.speed === speed && only(ST.on, on) && only(ST.roads, roads || []) && only(ST.grow, grow || []) && !ST.widen.size && (!hub || ST.hub === hub); };
const isToday = () => ST.fleet === 0 && ST.speed === 0 && !activeLines().length && !ST.roads.size && !ST.widen.size && !ST.grow.size;
// what the switches of this screen and of Projects by date say, as one choice
const inList = (kind, set) => (Whole.data ? (Whole.data[kind] || []).filter(r => set.has(r.id)).map(r => r.id) : [...set]);
const choice = () => ({ lines: planned().filter(l => ST.on.has(l.id)).map(l => l.id), roads: inList('roads', ST.roads), widen: inList('widen', ST.widen), plans: inList('plans', ST.grow), bus: S.combos[ST.fleet * 3 + ST.speed] });
// set the switches of one kind to what a worked-out case holds, or all of them to a choice that was kept
function take(c, part) {
  const all = !part || part === 'both'; if (all || part === 'plans') ST.grow = new Set(c.plans || []);
  if (all || part === 'roads') { ST.roads = new Set(c.roads); ST.widen = new Set(c.widen); }
  if (all || part === 'transit') { const b = c.bus || { f: c.fleet, v: c.kmh }, i = Math.max(0, S.combos.findIndex(x => x.f === b.f && x.v === b.v)); ST.on = new Set(c.lines); ST.fleet = Math.floor(i / 3); ST.speed = i % 3; ST.custom.stations = []; ST.drawing = false; }
}
function planInputs() {
  const draw = !!(EXT.plan && EXT.plan.work), fl = [0, 1, 2].map(i => S.combos[i * 3].f), sp = [0, 1, 2].map(i => S.combos[i].v), tag = { building: 'Under construction', proposed: 'Proposed' }, n = ST.custom.stations.length, X = Whole.data, phone = matchMedia('(max-width:820px)').matches;
  // the switches, in groups that open and close; a closed one says what is on in it
  if (ST.open == null) ST.open = phone ? '' : ST.roads.size && !ST.on.size ? 'roads' : 'lines';
  const group = (id, title, on, body, of) => `<details class="fold sw-grp" name="dc-sw" data-g="${id}"${ST.open === id ? ' open' : ''}><summary>${title}${on ? `<span class="cnt">${on}</span>` : of ? `<span class="of">${of}</span>` : ''}</summary>${body}</details>`;
  const flip = (kind, id, on, color, name, small) => `<button class="sc-line" data-k="${kind}" data-l="${esc(id)}" aria-pressed="${on}"><i style="background:${color}"></i><span><b>${esc(name)}</b><small>${small}</small></span></button>`;
  const due = r => [cap(r.kind), { building: 'being built', planned: 'planned' }[r.status], r.opens ? 'due ' + Timeline.words(r.opens) : 'no date yet'].join(' · ');
  const none = X ? X.roads.concat(X.transit, X.plans || []).filter(r => !r.case) : [], grow = X ? (X.plans || []).filter(r => r.case) : [], who = X && !ST.custom.stations.length ? Whole.whose(choice(), S.combos[0]) : null, prog = X ? X.programmes || [] : [];
  $('#dc-in').innerHTML = `
    <div class="fld"><div class="lbl">Start from a common question</div><div class="chips scroll" id="dc-pre">${PRESETS.filter(p => (X || p[0] !== 'roads') && (grow.length || !p[0].startsWith('grow'))).map(p => `<button class="chip" data-p="${p[0]}" aria-pressed="${isPreset(p[0])}">${p[1]}</button>`).join('')}</div></div>
    ${prog.length ? `<div class="fld"><div class="lbl">Or everything one authority plans</div><div class="chips" id="dc-who">${prog.map((p, i) => `<button class="chip" data-i="${i}" aria-pressed="${p === who}">${esc(p.agency)}</button>`).join('')}</div>${who && who.beside.length ? `<p class="hint">Not in it, because too little is published to work ${who.beside.length > 1 ? 'them' : 'it'} out: ${esc(Whole.list(who.beside))}.</p>` : ''}</div>` : ''}
    <div class="lbl sw-h">Or switch on what you want to test</div>
    ${group('lines', 'Metro and rail lines', ST.on.size ? ST.on.size + ' on' : '', `<div class="sc-lines">${planned().map(l => flip('lines', l.id, ST.on.has(l.id), l.color, l.short, `${esc(l.name.replace(/^[^,]+,\s*/, ''))} · ${tag[l.status]}`)).join('')}</div>`, planned().length + ' to choose from')}
    ${group('roads', 'Road projects', ST.roads.size ? ST.roads.size + ' on' : '', X ? `<div class="sc-lines">${X.roads.filter(r => r.case).map(r => flip('roads', r.id, ST.roads.has(r.id), Whole.INK, r.name, due(r))).join('')}</div>` : '<p class="hint"><b>Data not available.</b> The road projects of this city have not been worked out yet.</p>', X ? switchable().length + ' to choose from' : '')}
    ${X && X.widen.length ? group('widen', 'One more lane each way on', ST.widen.size ? ST.widen.size + ' on' : '', `<div class="sc-lines">${X.widen.map(w => flip('widen', w.id, ST.widen.has(w.id), Whole.INK, w.name, `${nfi(w.km)} km of main road, both ways`)).join('')}</div>`, X.widen.length + ' roads') : ''}
    ${group('bus', 'Buses', ST.fleet || ST.speed ? `${nfi(fl[ST.fleet])} at ${sp[ST.speed]} km/h` : '', `
    <div class="fld"><div class="lbl">BEST bus fleet</div><div class="seg" id="dc-fleet">${fl.map((f, i) => `<button data-i="${i}" aria-pressed="${ST.fleet === i}">${nfi(f)}<small>${['today', 'next target', 'long-term plan'][i]}</small></button>`).join('')}</div></div>
    <div class="fld"><div class="lbl">Average bus speed</div><div class="seg" id="dc-speed">${sp.map((v, i) => `<button data-i="${i}" aria-pressed="${ST.speed === i}">${v} km/h<small>${['today', 'some bus lanes', 'lanes citywide'][i]}</small></button>`).join('')}</div></div>`, 'Fleet and speed')}
    ${grow.length ? group('grow', 'Large developments', ST.grow.size ? ST.grow.size + ' on' : '', `<div class="sc-lines">${grow.map(r => flip('grow', r.id, ST.grow.has(r.id), Whole.INK, r.name, `Would bring ${Whole.more(r)}`)).join('')}</div>`, grow.length + ' to choose from') : ''}
    ${none.length ? group('none', `Upcoming projects without a switch (${none.length})`, '', `<ul class="pts">${none.map(r => `<li><b>${esc(r.name)}:</b> ${esc(r.why_not)}.</li>`).join('')}</ul>`) : ''}
    ${draw ? `<div class="fld"><div class="lbl">A line of your own</div><div class="chips"><button class="btn${ST.drawing ? ' pri' : ''}" id="dc-draw">${icon('pen', 15)} ${ST.drawing ? 'Finish drawing' : n ? 'Add more stops' : 'Draw on the map'}</button>${n ? `<button class="btn" id="dc-undo">Undo</button><button class="btn" id="dc-wipe">Remove</button>` : ''}</div>
      <p class="hint">${ST.drawing ? 'Tap the map once for each station, in order. ' + n + ' placed.' : n ? n + ' stations on your line.' : 'Place stations by tapping the map and see who gains.'}</p>
      ${n || ST.drawing ? `<div class="two"><label class="f">Speed, ${ST.custom.kmh} km/h<input type="range" id="dc-kmh" min="15" max="60" step="1" value="${ST.custom.kmh}"></label><label class="f">A train every ${ST.custom.head} min<input type="range" id="dc-head" min="2" max="20" step="1" value="${ST.custom.head}"></label></div>` : ''}</div>` : ''}
    <div class="sw-go" id="dc-go" hidden></div>`;
  $$('#dc-pre .chip').forEach(c => c.onclick = () => { preset(c.dataset.p); render(); });
  $$('#dc-who .chip').forEach(c => c.onclick = () => { const p = prog[+c.dataset.i]; if (p === who) preset('today'); else take(Whole.plansOf(p.agency)); render(); });
  $$('#dc-in .sc-line').forEach(b => b.onclick = () => { const id = b.dataset.l, k = b.dataset.k, set = ST[k === 'lines' ? 'on' : k]; set.has(id) ? set.delete(id) : set.add(id); ST.part = { lines: 'transit', grow: 'plans' }[k] || 'roads'; HOLD = { at: `.sc-line[data-k="${k}"][data-l="${id}"]`, y: b.getBoundingClientRect().top }; render(); });
  $$('#dc-fleet button').forEach(b => b.onclick = () => { ST.fleet = +b.dataset.i; ST.part = 'transit'; render(); }); $$('#dc-speed button').forEach(b => b.onclick = () => { ST.speed = +b.dataset.i; ST.part = 'transit'; render(); });
  pickTo(); $$('#dc-in .sw-grp').forEach(d => { d.ontoggle = () => { if (d.open) ST.open = d.dataset.g; else if (ST.open === d.dataset.g) ST.open = ''; }; });
  const dr = $('#dc-draw'); if (dr) dr.onclick = () => { ST.drawing = !ST.drawing; render(); if (ST.drawing) $('#dc-mapbox').scrollIntoView({ block: 'nearest' }); };
  const u = $('#dc-undo'); if (u) u.onclick = () => { ST.custom.stations.pop(); render(); }; const w = $('#dc-wipe'); if (w) w.onclick = () => { ST.custom.stations = []; ST.drawing = false; render(); };
  const k = $('#dc-kmh'); if (k) k.onchange = e => { ST.custom.kmh = +e.target.value; render(); }; const hd = $('#dc-head'); if (hd) hd.onchange = e => { ST.custom.head = +e.target.value; render(); };
}
// Bring a piece of the panel to the top, clear of what stays there (the map on a phone, the list of questions on a wide screen);
// with 'only', move it no more than that needs
function clear(el, only) { const ph = getComputedStyle($('#dc-mapbox')).position === 'sticky', p = $(ph ? '#main' : '#dc-panel'), q = $(ph ? '#dc-mapbox' : '#dc-switch'), over = p.getBoundingClientRect().top + (parseFloat(getComputedStyle(q).top) || 0) + q.offsetHeight + (only ? 12 : 3) - el.getBoundingClientRect().top; if (!only || over > 0) p.scrollTop -= over; }
// The switch that was just moved stays under the pointer, and keeps the keyboard's place, while the panel around it is drawn again
let HOLD = null;
function stay(last) { if (!HOLD) return; const e = $('#dc-in ' + HOLD.at), p = matchMedia('(max-width:820px)').matches ? $('#main') : $('#dc-panel'); if (e) { p.scrollTop += e.getBoundingClientRect().top - HOLD.y; e.focus({ preventScroll: true }); } if (last) HOLD = null; }
// what is switched on, in words: all of it, or one kind only ('roads', 'transit' or 'plans')
function describe(which) {
  const on = k => !which || which === k, whole = !which && Whole.data && !ST.custom.stations.length && Whole.whose(choice(), S.combos[0]); if (whole) return `everything ${whole.agency} plans`;
  const p = [], L = on('transit') ? activeLines().filter(l => l.id !== 'CUSTOM') : [], R = on('roads') ? inList('roads', ST.roads) : [], W = on('roads') ? inList('widen', ST.widen) : [], G = on('plans') ? inList('plans', ST.grow) : [], name = (kind, id) => (Whole.caseOf(kind, id) || {}).name || id;
  if (L.length > 3) p.push(L.length === planned().length ? 'every planned metro and rail line' : L.length + ' new metro and rail lines'); else p.push(...L.map(l => l.short));
  if (on('transit')) { if (ST.custom.stations.length >= 2) p.push('your drawn line'); if (ST.fleet) p.push('a BEST fleet of ' + nfi(S.combos[ST.fleet * 3].f)); if (ST.speed) p.push('buses at ' + S.combos[ST.speed].v + ' km/h'); }
  if (R.length > 3) p.push(R.length === switchable().length ? 'every road project' : R.length + ' road projects'); else p.push(...R.map(i => name('roads', i)));
  if (W.length) p.push('one more lane each way on ' + Whole.list(W.map(i => name('widen', i))));
  if (G.length > 1 && G.length === growable().length) p.push('every large development'); else p.push(...G.map(i => name('plans', i)));
  return Whole.list(p);
}
// how a choice does on every count: reach by public transport, and the worked-out case for each kind of change in it
async function judge(ch, lines, custom) {
  const ci = S.combos.indexOf(ch.bus), set = custom ? null : setOf(lines), R = custom ? await EXT.plan.work({ Z, pop, tot, P, hav, wardName, lines, ci, hub: ST.hub }) : set == null ? null : answer((await part(set)).c[ci], ST.hub);
  const F = Whole.data ? Whole.find(ch, S.combos[0]) : { both: null, parts: {} }, C = {};
  for (const [p, c] of F.both ? [['both', F.both]] : Object.entries(F.parts).map(([p, q]) => [p, q.c])) if (c) C[p] = await Whole.load(c);
  return { R, F, C };
}
// the plans kept side by side, on the figures of the sheet
const KEEP = 3, stamp = ch => JSON.stringify([ch.lines.slice().sort(), ch.roads.slice().sort(), ch.widen.slice().sort(), ch.plans.slice().sort(), ch.bus.f, ch.bus.v]);
async function compared(now) {
  const L = ch => planned().filter(l => ch.lines.includes(l.id)), all = ST.keep.concat(ST.keep.some(q => stamp(q.ch) === stamp(now)) || isToday() ? [] : [{ ch: now, name: cap(describe()), now: true }]), J = await Promise.all(all.map(q => judge(q.ch, L(q.ch), false))), hub = esc(hubName()), T = Whole.data && Whole.data.today;
  const of = f => J.map(j => { const v = Object.entries(j.C).map(([p, c]) => [p, f(c)]).filter(x => x[1] != null); return !v.length ? '<span class="muted">not worked out</span>' : v.length === 1 ? v[0][1] : v.map(x => `<small>${{ roads: 'Roads', transit: 'Lines and buses', plans: 'Developments' }[x[0]]}</small>${x[1]}`).join(''); }), reach = f => J.map(j => (j.R ? f(j.R) : '<span class="muted">not worked out</span>'));
  const rows = [[`Residents within 45 minutes of ${hub} by public transport`, reach(r => people(r.in45_1))], [`Average trip there by public transport`, reach(r => mins(r.hubT1))], [`Average peak drive there`, of(c => (c.drive[ST.hub] ? Whole.min1(c.drive[ST.hub].car[1]) : null))],
    ...(J.some(j => Object.values(j.C).some(c => c.reach)) ? [['pt', 'public transport'], ['car', 'car']].map(([w, n]) => [`Residents with one job in ten within reach by ${n}`, of(c => (c.reach ? Whole.change(c.reach.all[w][0][1] - c.reach.all[w][0][0]) : null))]) : []),
    ['Residents whose drive to a job centre gets 10 minutes shorter', of(c => people(c.any.car))], ['Public transport trips a day', of(c => Whole.change(c.trips.pt - T.trips.pt))], ['Hours saved in the morning peak hour, door to door', of(c => Whole.hrs(c.gains.all.minutes_peak / 60))], ['Carbon dioxide a day from cars, two-wheelers, autos and taxis', of(c => (Math.abs(c.co2_t - T.co2_t) < 0.5 ? 'no change' : (c.co2_t < T.co2_t ? '−' : '+') + nfi(Math.abs(c.co2_t - T.co2_t)) + ' t'))]];
  if (J.some(j => Object.values(j.C).some(c => Whole.busMore(c)))) rows.push(['Carbon dioxide a day from the buses themselves, if all ran on gas', of(c => { const b = Whole.busMore(c); return b ? (b.t < 0 ? '−' : '+') + nfi(Math.abs(b.t)) + ' t' : 'no change'; })]);
  return `<h4>Side by side</h4><div class="tblwrap"><table class="tbl cmp" id="dc-cmp"><thead><tr><th></th>${all.map((q, i) => `<th class="r">${esc(q.name)}${q.now ? '<small>this plan</small>' : `<button data-i="${i}" aria-label="Stop comparing ${esc(q.name)}">${icon('x', 13)}</button>`}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><td>${r[0]}</td>${r[1].map(c => `<td class="r num">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
async function plan() {
  planInputs(); stay(); const tk = RUN, had = Whole.data; await Whole.read(); if (tk !== RUN) return; if (!had && Whole.data) planInputs();
  const ch = choice(), lines = activeLines(), custom = lines.some(l => l.id === 'CUSTOM'), { R, F, C } = await judge(ch, lines, custom), today = isToday(), hub = esc(hubName());
  if (tk !== RUN) return; ST.R = R;
  const kinds = Object.keys(F.parts), part_ = F.both ? 'both' : kinds.includes(ST.part) ? ST.part : kinds[0], W = C[part_] || null, moves = !!(lines.length || ST.fleet || ST.speed), roads = !!(ch.roads.length || ch.widen.length), GC = ch.plans.length ? C.plans || C.both : null;
  const side = ST.keep.length ? await compared(ch) : ''; if (tk !== RUN) return;
  const ci = ST.fleet * 3 + ST.speed, who = cap(describe('transit')), d45 = R ? R.in45_1 - R.in45_0 : 0, t0 = R && nfi(R.hubT0), t1 = R && nfi(R.hubT1);
  const reach = !R ? '' : today ? `This is the network as it runs today. An average resident reaches the ${hub} area in ${nfi(R.hubT1)} minutes by public transport in the morning peak. Choose a change below.`
    : !moves ? '' : d45 < 5000 && t0 === t1 ? `<b>${who}</b> would change little for trips to ${hub}. The average stays near ${t1} minutes.`
    : d45 < 5000 ? `<b>${who}</b> would cut the average trip to ${hub} from ${t0} to ${t1} minutes. It brings no one new within 45 minutes.`
    : `<b>${who}</b> would bring <b>${people(d45)} more residents</b> within 45 minutes of ${hub}${t0 === t1 ? `. The average trip there stays near ${t1} minutes.` : ` and cut the average trip there from ${t0} to ${t1} minutes.`}`;
  const RC = C.roads || (roads && C.both), says = [GC && GC.brings ? Whole.settled(GC, cap(describe(C.both ? '' : 'plans'))) : '', reach, moves && !roads && C.transit ? Whole.ease(C.transit) : '', RC ? Whole.finding(RC, cap(describe(C.both ? '' : 'roads')), ST.hub, hubNamed) : '', W && !GC ? Whole.jobs(W) : ''].filter(Boolean);
  const f = says.join(' ') || `<b>${cap(describe())}</b> ${ch.lines.length + ch.roads.length + ch.widen.length + ch.plans.length > 1 ? 'have' : 'has'} not been worked out together. The nearest choices that have are below.`;
  const kp = !R ? [] : [['Residents within 45 minutes of ' + hub, delta(R.in45_0, R.in45_1, people)], ['Average morning trip to ' + hub, delta(R.hubT0, R.hubT1, mins, false)], ['Share of the city an average resident reaches in 45 minutes', delta(R.acc0, R.acc1, pct)], ['Residents with a bus every 5 minutes within 400 m', delta(S.afreq_city[0], S.afreq_city[ci], pct)]];
  const top = R ? R.top : [], lv = !today && moves && custom ? 'ind' : 'good';
  const routed = Object.entries(D.summary.agency || {}).filter(q => q[1].worked_out).map(q => q[0]).join(' and ');
  const why = today || !moves ? `These are full timetable runs.${routed ? ` The buses of ${routed} are worked out from their published list of routes, because no timetable of theirs is open.` : ''} No journey has been timed on the ground against them yet.` : custom ? 'A drawn line has no engineered alignment, stations or timetable.' : lines.length ? `New metro lines use a sketch model. Tested on four open lines it was within 5 minutes for ${pct(ANS.rel.within5)} of trips, and it overstates the citywide gain by about ${ANS.rel.overstate}%.` : 'Bus changes are full timetable runs: the fleet is put on today\'s routes and every trip is re-timed.';
  // ---- the sheet, always in this order: reach, drives, roads, how people travel and who gains, traffic, carbon dioxide, trust
  const named = !today && Whole.data, first = !R ? '' : today ? tiles(kp) : `<h4>Reach by public transport</h4>` + (moves ? tiles(kp) + `<div class="lbl">Where trips to ${hub} get shorter</div>` + (top.length ? bars(top.map(w => [w.name, w.saved, nfi(w.saved) + ' min']), Math.max(top[0].saved, 1)) : `<p class="hint">No ward${wide() ? ' or town' : ''} gains half a minute or more on the trip to this destination.</p>`)
    : `<p class="hint">It stays as it is today: an average resident reaches the ${hub} area in ${t1} minutes in the morning peak. Nothing that is switched on changes a train, metro or bus time.</p>`);
  const said = { roads: 'the road projects', transit: 'the lines and buses', plans: 'the large developments' }, apart = Whole.list(kinds.map(p => said[p]));
  const both = named && kinds.length > 1 && !F.both ? `<div class="fld"><div class="lbl">The effect on roads, travel and carbon dioxide of</div><div class="seg" id="dc-part">${kinds.map(p => `<button data-p="${p}" aria-pressed="${p === part_}">${Whole.PART[p]}</button>`).join('')}</div><p class="hint">${cap(apart)} were worked out separately, each against today.${moves ? ' Reach by public transport, above, answers the lines and buses.' : ''}</p></div>` : '';
  const near = named && part_ && !W ? F.parts[part_].near : [], blank = !named || W || !part_ ? '' : `<div class="nocase"><p><b>This mix has not been worked out together${kinds.length > 1 ? ` for ${said[part_]}` : ''}.</b>${near.length ? ` The nearest that ${near.length > 1 ? 'have' : 'has'}:</p><div class="chips">${near.map((c, i) => `<button class="chip" data-near="${i}">${esc(c.name)}</button>`).join('')}</div>` : ' Switch on one at a time to see each.</p>'}</div>`;
  const O = { hub: ST.hub, names: hubNamed, tiles, line: id => (S.lines.find(l => l.id === id) || {}).short || id, roads: part_ === 'transit' || part_ === 'plans' ? [] : ch.roads.map(i => Whole.caseOf('roads', i)).filter(Boolean) }, notes = O.roads.concat(part_ === 'plans' || part_ === 'both' ? ch.plans.map(i => Whole.caseOf('plans', i)).filter(Boolean) : []).filter(r => r.note).map(r => `<li><b>${esc(r.name)}:</b> ${esc(r.note)}</li>`);
  const drawn = custom ? '<p class="hint">Your own line is worked out for reach and trip times. Its effect on the roads is not worked out yet.</p>' : '', limits = W ? Whole.data.limits : [], own = W ? Whole.data.reliability : null, smp = W ? [...new Set(Whole.data.prov.filter(p => p.mode === 'sample').map(p => p.label))] : [];
  const trust = !W ? rel(lv, why) : `<h4>How far to trust it</h4>` + (moves ? rel(lv, '<b>Reach by public transport.</b> ' + why) : '') + rel(own.grade, `<b>Roads, travel and carbon dioxide.</b> ${esc(own.why)}`).replace(' id="dc-rel"', moves ? '' : ' id="dc-rel"') + basis(Whole.data.prov) + (notes.length ? `<ul class="pts">${notes.join('')}</ul>` : '') + `${checks(Whole.data.checks)}<div class="lbl">Limits</div><ul class="pts">${limits.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
  const kept = ST.keep.some(q => stamp(q.ch) === stamp(ch)), keeper = today || custom || !Whole.data ? '' : `<div class="acts"><button class="btn" id="dc-keep"${kept || ST.keep.length >= KEEP ? ' disabled' : ''}>${icon(kept ? 'check' : 'plus', 15)} ${kept ? 'Kept to compare' : ST.keep.length >= KEEP ? 'Three plans kept' : 'Keep to compare'}</button></div>`;
  out(finding(f) + keeper + side + first + both + blank + drawn + (W ? Whole.sheet(W, O) : '') + trust + actions(), plain(f),
    { title: today ? `Public transport in ${CS.area.name} today` : 'Plan tested: ' + describe(), finding: plain(f), rows: (today || moves ? kp.map(k => [plain(k[0]), plain(k[1])]) : []).concat(W ? Whole.rows(W, O) : []), table: W ? Whole.roadTable(W) : null, list: today || !moves ? null : [`${Wards()} that gain most on the trip to ${hubName()}`, top.map(w => [w.name, nfi(w.saved) + ' min saved'])],
      rel: (today || moves ? (W ? 'Reach by public transport: ' : '') + REL[lv][0] + '. ' + plain(why) : '') + (W ? ` Roads, travel and carbon dioxide: ${REL[own.grade][0]}. ${own.why}` : '') + (both ? ` ${cap(apart)} were worked out separately; the figures for roads, travel and carbon dioxide are for ${said[part_]}.` : ''), limits: W ? limits.join(' ') : null,
      sample: W && smp.length ? `${Whole.list(smp)}: sample figures, standing in for the real source. The result compares one plan with another. It is not the traffic on a road.` : null, basis: W ? `${Whole.data.basis} It rests on: ${Whole.list([...new Set(Whole.data.prov.map(p => p.label))])}.${moves ? ' ' + S.basis : ''}` : null });
  // beside the switches, the answer in one line each, and the way down to the sheet
  const go = $('#dc-go'), hrsMore = GC ? -GC.gains.all.minutes_peak / 60 : 0, far_ = RC && (RC.drive[ST.hub] ? ST.hub : Object.entries(RC.drive).sort((a, b) => (b[1].car[0] - b[1].car[1]) - (a[1].car[0] - a[1].car[1]))[0][0]), says_ = [GC && GC.brings ? `Brings <b>${Whole.more(GC.brings)}</b>` : '', GC && Math.abs(hrsMore) >= 1 ? `Trips made today: <b>${Whole.hrs(Math.abs(hrsMore))} hours ${hrsMore > 0 ? 'more' : 'less'}</b> in the peak hour` : '', moves && R ? `Public transport to ${hub}: ${t0 === t1 ? t1 : `${t0} to <b>${t1}</b>`} min` : '', RC ? `Drive to ${esc(hubNamed(far_))}: ${Whole.one(RC.drive[far_].car[0])} to <b>${Whole.one(RC.drive[far_].car[1])}</b> min` : ''].filter(Boolean);
  go.hidden = today; go.innerHTML = today ? '' : `<div>${says_.map(s => `<p>${s}</p>`).join('') || '<p>Not worked out together yet</p>'}</div><button class="btn pri" type="button">See the whole effect</button>`;
  if (!today) $('button', go).onclick = () => clear($('#dc-out'));
  stay(true);
  const press = (sel, fn) => $$(sel).forEach(b => { b.onclick = () => { fn(b.dataset); render(); }; });
  press('#dc-part button', d => { ST.part = d.p; }); press('.nocase .chip', d => take(near[+d.near], part_)); press('#dc-cmp button', d => { ST.keep.splice(+d.i, 1); }); press('#dc-keep', () => { ST.keep.push({ ch, name: cap(describe()) }); });

  // ---- the map: time saved, or the roads that change, or the carbon dioxide that changes with them
  const M = W ? [['saved', 'Time saved'], ['pcu_h', 'Traffic'], ['co2_kg_km', 'Carbon dioxide']] : null, by = part_ === 'transit' ? 'saved' : 'pcu_h', at = !W ? 'saved' : M.some(v => v[0] === ST.view) ? ST.view : by;
  views(M, at, v => { ST.view = v === by ? null : v; render(); }); drawLines(lines);
  const u = { L: window.L, layer: xlayer, svg: xsvg, canvas: marks, deco }, flat = l => (Array.isArray(l[0][0]) ? l : [l]);
  if (map && ch.plans.length && (part_ === 'plans' || part_ === 'both')) for (const i of ch.plans) { const r = Whole.caseOf('plans', i); for (const id of (r && r.zones) || []) { const z = Z.findIndex(q => String(q.id) === id); if (z >= 0) D.ewards.geom[z].forEach(q => u.L.polygon(q.map(g => g.map(p => [p[1], p[0]])), { renderer: u.canvas, color: Whole.INK, weight: 2.2, dashArray: '6 5', fill: false, interactive: false }).addTo(u.layer)); } }
  let own_ = ''; if (map && roads) { const reg = await CS.pub('register').catch(() => null); if (tk !== RUN) return; const at_ = O.roads.map(r => reg && reg.rows.find(q => q.id === r.id)).filter(q => q && q.line).map(q => ({ lines: flat(q.line), rough: q.rough }));
    const wide = ch.widen.map(i => Whole.caseOf('widen', i)).filter(w => w && w.line).map(w => ({ lines: w.line.map(Whole.unpack) })); if (at !== 'saved') Whole.draw(u, W, at); const mine = part_ === 'plans' ? [] : at_.concat(part_ === 'transit' ? [] : wide); own_ = Whole.own(u, mine);
    const box = mine.flatMap(q => q.lines.flat()); if (box.length) fitTo(window.L.latLngBounds(box).pad(0.6), 'plan ' + ch.roads.concat(ch.widen).sort().join(), { maxZoom: 13.5 }); else cityView(); } else if (map) { cityView(); if (at !== 'saved') Whole.draw(u, W, at); }
  if (at !== 'saved') { if (map && openLayer && map.hasLayer(openLayer)) map.removeLayer(openLayer); zonesOff(); const g = $('#dc-legend'); g.hidden = false; const any = W.map[at].some(v => Math.abs(v) >= 2); g.innerHTML = Whole.legend(at, any, own_); if (ST.note) ST.note.figcap = Whole.caption(at, any, own_); return; }
  if (W && part_ !== 'transit') {
    const to = Whole.saved(W, ST.hub) ? ST.hub : Object.keys(W.saved)[0], v = Whole.saved(W, to);
    paint({ title: `Minutes saved on the peak drive to ${hubNamed(to)}`, breaks: [-1, 1, 3, 5, 10], labels: ['Longer by 1 or more', 'Within 1 minute', '1 to 3', '3 to 5', '5 to 10', '10 and over'], cols: ['#f5a55b', NONE].concat(SEQ.slice(1)), val: v });
  } else if (!R) zonesOff();
  else if (today) paint({ title: `Minutes to ${hubName()} by public transport, morning peak`, breaks: [30, 45, 60, 90], labels: ['Under 30', '30 to 45', '45 to 60', '60 to 90', '90 and over'], val: i => R.today(i), cols: SEQ.slice().reverse() });
  else paint({ title: `Minutes saved on the trip to ${hubName()}`, breaks: [2, 5, 10, 20], labels: ['Under 2', '2 to 5', '5 to 10', '10 to 20', '20 and over'], val: i => R.saved(i), cols: SEQ, none: true });
}
// ---------------------------------------------------------------- 2. rank the lines
function rankData() {
  const key = 'rank:' + ST.hub; if (cache[key]) return cache[key];
  const e = ANS.rank.h[ST.hub], rows = planned().map(l => { const R = { acc0: ANS.base.acc, acc1: e[l.id].acc1 }; return { l, R, km: lineKm(l), reach: R.acc1 - R.acc0, save: e[l.id].s10, catch: null }; });
  rows.forEach(r => catchment([r.l]).then(c => { r.catch = c; if (ST.task === 'rank') { const el = $(`[data-catch="${r.l.id}"]`); if (el) el.textContent = c == null ? 'n/a' : people(c); } }));
  return cache[key] = rows;
}
const p1 = v => (100 * v).toFixed(1) + '%', k1 = s => s.replace(/^(<b>)?(.)/, (m, a, b) => (a || '') + b.toUpperCase());
async function rank() {
  const tk = RUN;
  const rows = rankData().slice(), by = ST.rankBy, val = r => by === 'reach' ? r.reach : by === 'save' ? r.save : by === 'perkm' ? r.save / r.km : (r.catch || 0);
  rows.sort((a, b) => val(b) - val(a)); const best = rows[0], perkm = rows.slice().sort((a, b) => b.save / b.km - a.save / a.km)[0], hub = esc(hubName());
  if (!ST.rankSel || !rows.find(r => r.l.id === ST.rankSel)) ST.rankSel = best.l.id; const sel = rows.find(r => r.l.id === ST.rankSel);
  $('#dc-in').innerHTML = `<label class="f">Rank by<select id="dc-by"><option value="reach">Gain in city reach</option><option value="save">Residents saving 10 minutes</option><option value="catch">New residents near a station</option><option value="perkm">Benefit per kilometre</option></select></label>`;
  $('#dc-by').value = by; $('#dc-by').onchange = e => { ST.rankBy = e.target.value; ST.rankSel = null; render(); }; pickTo(() => { ST.rankSel = null; });
  // each way of ranking has its own "most"; where another line does most for the trip to the place chosen, that is said too
  const top = rows.reduce((a, b) => (b.save > a.save ? b : a)), nm = r => `<b>${esc(r.l.short)}</b>`, saves = r => `<b>${people(r.save)} residents</b> would save 10 minutes or more on the trip to ${hub}`, reaches = r => `the share of the city an average resident reaches in 45 minutes would rise from ${p1(r.R.acc0)} to ${p1(r.R.acc1)}`;
  const f = `Opened on its own, ${nm(best)} ` + (by === 'reach' ? `does most for where people can get to: ${reaches(best)}.` + (best.save >= 100 ? ` ${k1(saves(best))}.` : '') : by === 'save' ? `does most for the trip to ${hub}: ${saves(best)}.` : by === 'perkm' ? `does most for each kilometre built: ${saves(best)}, over ${best.km.toFixed(1)} km.` : `brings a station nearest to the most people: <b>${people(best.catch || 0)} residents</b> would newly live within 1 km of one.`) +
    (top.l.id !== best.l.id && top.save > best.save ? ` For the trip to ${hub} itself ${nm(top)} does most: ${people(top.save)}.` : '') + (by !== 'perkm' && perkm.l.id !== best.l.id && perkm.l.id !== top.l.id ? ` Per kilometre built, ${esc(perkm.l.short)} gives most.` : '');
  const tb = `<div class="tblwrap"><table class="tbl" id="dc-rank"><thead><tr><th>#</th><th>Line</th><th class="r">Save 10 min to ${esc(S.hubs[hubIdx()].id === 'BKC' ? 'BKC' : hubName().split(' ')[0])}</th><th class="r">City reach</th><th class="r">Newly within 1 km</th></tr></thead><tbody>${rows.map((r, i) => `<tr data-l="${r.l.id}" class="${r.l.id === ST.rankSel ? 'sel' : ''}" tabindex="0"><td class="num">${i + 1}</td><td><i class="dot" style="background:${r.l.color}"></i><b>${esc(r.l.short)}</b><small>${r.km.toFixed(1)} km · ${r.l.status === 'building' ? 'under construction' : 'proposed'}</small></td><td class="r num">${people(r.save)}</td><td class="r num">+${(r.reach * 100).toFixed(1)} pts</td><td class="r num" data-catch="${r.l.id}">${r.catch == null ? '…' : people(r.catch)}</td></tr>`).join('')}</tbody></table></div><p class="hint">Tap a row to see that line on the map. Each line is tested alone, on today's bus and rail network.</p>`;
  const why = `Each line is added with the sketch model, which was within 5 minutes for ${pct(ANS.rel.within5)} of trips on four open lines. Stations and speeds are as published where they are; the others run at the speed of the lines open today.`;
  out(finding(f) + tb + rel('good', why) + actions(), plain(f), { title: 'Planned metro lines ranked, trips measured to ' + hubName(), finding: plain(f), table: [['Rank', 'Line', 'Length', 'Residents saving 10 min', 'City reach gain', 'Newly within 1 km'], rows.map((r, i) => [i + 1, r.l.short, r.km.toFixed(1) + ' km', people(r.save), '+' + (r.reach * 100).toFixed(1) + ' points', r.catch == null ? 'n/a' : people(r.catch)])], rel: 'Good. ' + why });
  $$('#dc-rank tbody tr').forEach(tr => tr.onclick = () => { ST.rankSel = tr.dataset.l; render(); });
  ST.R = sel.R; drawLines([sel.l]);
  const z = bytes((await part(setOf([sel.l]))).c[0].h[ST.hub].z); if (tk !== RUN) return;
  paint({ title: `${sel.l.short}: minutes saved to ${hubName()}`, breaks: [2, 5, 10, 20], labels: ['Under 2', '2 to 5', '5 to 10', '10 to 20', '20 and over'], val: i => z[i] * ANS.step, cols: SEQ, none: true });
}
// ---------------------------------------------------------------- 3. check a site
function siteData() {
  if (cache.site) return cache.site;
  const s = ANS.site, R = { zone: Z.map((z, o) => ({ a0: s.a0[o], a1: s.a1[o] })) }, j0 = s.j0, j1 = s.j1;
  const pctl = (arr, v, lowGood) => { let n = 0; for (const x of arr) if (lowGood ? x > v : x < v) n++; return n / (arr.length - 1 || 1); };
  const A = { rail: Z.map(z => z.arail), bus: Z.map(z => z.bph), reach: R.zone.map(z => z.a0), jobs: j0 };
  const score = (o, reach, jobs) => { const s = { rail: pctl(A.rail, Z[o].arail), bus: pctl(A.bus, Z[o].bph), reach: pctl(A.reach, reach), jobs: pctl(A.jobs, jobs, true) }; s.all = (s.rail + s.bus + s.reach + s.jobs) / 4; return s; };
  const now = Z.map((z, o) => score(o, R.zone[o].a0, j0[o])), later = Z.map((z, o) => score(o, R.zone[o].a1, j1[o])), all = now.map(s => s.all);
  now.forEach(s => { s.rank = pctl(all, s.all); }); later.forEach(s => { s.rank = pctl(all, s.all); });
  return cache.site = { R, j0, j1, now, later };
}
const grade = p => p >= 0.8 ? 'A' : p >= 0.6 ? 'B' : p >= 0.4 ? 'C' : p >= 0.2 ? 'D' : 'E';
// the job centres a site is graded on, by name; and a zone with the ward or town it is in
const centres = () => Whole.list((ANS.jobs || []).map(i => (S.hubs.find(h => h.id === i) || { name: i }).name.replace(/ and /g, ' & ')));
const place = z => (z.name ? `${z.name}, ${partName(z.ward)}` : `Electoral ward ${z.id}, ${wardName(z.ward)}`);
const gbadge = (g, big) => `<span class="grade${big ? ' big' : ''}" style="background:${GRADE[g]}">${g}</span>`;
function site() {
  const X = siteData(), o = ST.sel;
  $('#dc-in').innerHTML = `<p class="hint lead">${icon('site', 16)} Tap the map where the site is. The report covers the ${wide() ? 'zone' : 'electoral ward'} around it, about ${nfi(Math.round(tot / S.nz / 1000) * 1000)} residents on average.</p>${o == null ? `<div class="chips"><button class="chip" id="dc-ex1">Try ${esc(S.hubs[0].name)}</button><button class="chip" id="dc-ex2">Try the zone with the widest gap</button></div>` : ''}`;
  const near = (la, lo) => { const inR = r => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > la) !== (b[1] > la) && lo < (b[0] - a[0]) * (la - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    const hit = D.ewards.geom.findIndex(g => g.some(poly => inR(poly[0]))); if (hit >= 0) return hit; let b = 0, bd = 1e9; P.slice(0, S.nz).forEach((p, i) => { const d = hav(la, lo, p[0], p[1]); if (d < bd) { bd = d; b = i; } }); return b; };
  const e1 = $('#dc-ex1'); if (e1) { e1.onclick = () => { ST.sel = near(S.hubs[0].lat, S.hubs[0].lon); render(); }; $('#dc-ex2').onclick = () => { ST.sel = Z.reduce((a, z, i) => (z.gap > Z[a].gap ? i : a), 0); render(); }; }
  drawLines([]);
  paint({ title: 'Connectivity grade, today', breaks: [0.2, 0.4, 0.6, 0.8], labels: ['E  least connected fifth', 'D', 'C', 'B', 'A  best connected fifth'], val: i => X.now[i].rank, cols: [GRADE.E, GRADE.D, GRADE.C, GRADE.B, GRADE.A] });
  if (o == null) { out(`<div class="empty">${icon('site', 28)}<p>No site chosen yet. The map shows every ${wide() ? 'zone' : 'electoral ward'} graded A to E on four tests: rail or metro nearby, buses in the peak hour, how much of the city is within 45 minutes, and the trip to ${centres()}.</p></div>`, 'Tap the map to grade a site.', null); return; }
  const z = Z[o], n = X.now[o], l = X.later[o], g0 = grade(n.rank), g1 = grade(l.rank), q = X.R.zone[o];
  const f = `This location is better connected than <b>${Math.round(n.rank * 100)}%</b> of the area's ${S.nz} ${wide() ? 'zones' : 'electoral wards'}: grade <b>${g0}</b>.` + (g1 !== g0 ? ` When the lines under construction open it moves to grade <b>${g1}</b>.` : l.rank - n.rank > 0.03 ? ` The lines under construction lift it within the same grade.` : ` The lines under construction do not change its grade.`);
  const tests = [['Rail or metro within 1 km', pct(z.arail) + ' of residents', n.rail], ['Buses in the peak hour within 400 m', nfi(z.bph) + ' an hour', n.bus], ['City reachable in 45 minutes', delta(q.a0, q.a1, pct), n.reach, l.reach], [`Average trip to ${centres()}`, delta(X.j0[o], X.j1[o], mins, false), n.jobs, l.jobs]];
  const card = `<div class="report"><div class="report-h">${gbadge(g0, true)}<div><b>${esc(place(z))}</b><small>${z.est ? '' : `Ward ${esc(z.ward)} · `}${nfi(z.pop)} residents (Census 2011${z.est ? ', an estimate within the town' : ''})${z.slumpop == null ? '' : ` · ${pct(Math.min(1, z.slumpop / Math.max(z.mpop, 1)))} in slum clusters`}</small></div></div>
    ${tests.map(t => `<div class="test"><span>${t[0]}</span><b class="num">${t[1]}</b>${gbadge(grade(t[2]))}${t[3] != null && grade(t[3]) !== grade(t[2]) ? `<span class="arr">→</span>${gbadge(grade(t[3]))}` : ''}</div>`).join('')}
    <div class="test tot"><span>Overall, today${g1 !== g0 ? ' and after committed lines' : ''}</span><b></b>${gbadge(g0)}${g1 !== g0 ? `<span class="arr">→</span>${gbadge(g1)}` : ''}</div></div>`;
  const zn = wide() ? 'zone' : 'ward', why = `Grades compare this ${zn} with the other ${S.nz - 1} on the same four tests. They describe the ${zn}, not a single plot, and population is from Census 2011.`;
  out(finding(f) + card + `<div class="chips"><button class="chip" id="dc-clr">Choose another site</button></div>` + rel('good', why) + actions(), plain(f),
    { title: `Site connectivity: ${place(z)}${z.est ? '' : ` (ward ${z.ward})`}`, finding: plain(f), rows: tests.map(t => [t[0], plain(t[1]) + ', grade ' + grade(t[2]) + (t[3] != null && grade(t[3]) !== grade(t[2]) ? ' to ' + grade(t[3]) : '')]).concat([['Overall grade', g0 + (g1 !== g0 ? ' to ' + g1 + ' after lines under construction open' : '')]]), rel: 'Good. ' + why });
  $('#dc-clr').onclick = () => { ST.sel = null; render(); };
}
// ---------------------------------------------------------------- 4. find the gaps
function gaps() {
  const X = siteData(), order = Z.map((z, i) => i).sort((a, b) => Z[b].gap - Z[a].gap), top = order.slice(0, 20), cut = Z[order[Math.floor(S.nz * 0.1)]].gap, cut2 = Z[order[Math.floor(S.nz * 0.25)]].gap;
  const helped = top.filter(i => X.R.zone[i].a1 - X.R.zone[i].a0 >= 0.02 || X.j0[i] - X.j1[i] >= 5), res = top.reduce((s, i) => s + Z[i].pop, 0), wards = [...new Set(top.map(i => Z[i].ward))];
  $('#dc-in').innerHTML = `<p class="hint lead">${icon('gaps', 16)} A gap is where many people live but little of the city can be reached in 45 minutes. Each ${wide() ? 'zone' : 'electoral ward'}'s density rank is set against its access rank.</p>`;
  const f = `<b>${people(res)} residents</b> live in the 20 ${wide() ? 'zones' : 'electoral wards'} where service lags density most, mainly in ${esc(CS.area.within(wards.slice(0, 4)))}. The lines under construction help <b>${helped.length} of the 20</b>; the other ${20 - helped.length} need buses or a new line.`;
  const tb = `<div class="tblwrap"><table class="tbl" id="dc-gap"><thead><tr><th>#</th><th>${wide() ? 'Zone' : 'Electoral ward'}</th><th class="r">City in 45 min</th><th class="r">Buses / hr</th><th>Metro</th></tr></thead><tbody>${top.map((i, k) => { const z = Z[i], h = helped.includes(i); return `<tr data-i="${i}" class="${ST.sel === i ? 'sel' : ''}" tabindex="0"><td class="num">${k + 1}</td><td><b>${esc(z.name || z.id)}</b> <small>${esc(partName(z.ward))} · ${nfi(z.pop)} residents</small></td><td class="r num">${pct(X.R.zone[i].a0)}</td><td class="r num">${nfi(z.bph)}</td><td>${h ? '<span class="pill good">Helps</span>' : '<span class="pill warn">No help</span>'}</td></tr>`; }).join('')}</tbody></table></div><p class="hint">Tap a row to find it on the map.</p>`;
  const why = 'Density and access are both measured, not assumed. Population is from Census 2011, so fast-growing areas may be understated.';
  out(finding(f) + tb + rel('good', why) + actions(), plain(f), { title: 'Priority list: where service lags density', finding: plain(f), table: [['Rank', wide() ? 'Zone' : 'Electoral ward', wide() ? 'Ward or town' : 'Ward', 'Residents', 'City within 45 min', 'Peak buses per hour', 'Lines under construction'], top.map((i, k) => [k + 1, Z[i].name || Z[i].id, partName(Z[i].ward), nfi(Z[i].pop), pct(X.R.zone[i].a0), nfi(Z[i].bph), helped.includes(i) ? 'Help' : 'No help'])], rel: 'Good. ' + why });
  $$('#dc-gap tbody tr').forEach(tr => tr.onclick = () => { ST.sel = +tr.dataset.i; if (map) map.flyTo(P[ST.sel], 13.5, { duration: 0.6 }); render(); });
  drawLines(building());
  paint({ title: 'Service gap: density rank minus access rank', breaks: [0, cut2, cut, Z[order[19]].gap], labels: ['Served in line with density, or better', 'Some gap', 'Top quarter', 'Top tenth', 'The 20 to start with'], val: i => Z[i].gap, cols: NEED });
}
// ---------------------------------------------------------------- 5. metro so far
function metro() {
  const e = ANS.metro.h[ST.hub], t0 = bytes(ANS.nometro[ST.hub]), t1 = bytes(ANS.today[ST.hub]), R = { hubT0: e.T0, hubT1: e.T1, in45_0: e.in45_0, in45_1: e.in45_1, acc0: ANS.metro.acc0, acc1: ANS.base.acc, top: tops(e.w), saved: i => t0[i] - t1[i] }; ST.R = R; const c = D.summary.city, m = D.summary.metro, hub = esc(hubName()), d45 = R.in45_1 - R.in45_0;
  $('#dc-in').innerHTML = ''; pickTo();
  const f = `The ${m.open_lines} metro lines open today put <b>${people(d45)} more residents</b> within 45 minutes of ${hub} and cut the average trip there from ${nfi(R.hubT0)} to ${nfi(R.hubT1)} minutes. Residents within 1 km of rail or metro rose from ${pct(c.arail_railonly)} to ${pct(c.arail)}.`;
  const kp = [['Residents within 45 minutes of ' + hub, delta(R.in45_0, R.in45_1, people)], ['Average morning trip to ' + hub, delta(R.hubT0, R.hubT1, mins, false)], ['Share of the city an average resident reaches in 45 minutes', delta(R.acc0, R.acc1, pct)], ['Residents within 1 km of rail or metro', delta(c.arail_railonly, c.arail, pct)]];
  const top = R.top, waits = Object.values(m.published_waits || {}), why = `Both sides are full timetable runs. No metro timetable is published. ${waits.length ? `Trains come as often as each operator says, every ${Math.min(...waits)} to ${Math.max(...waits)} minutes in the peak, and run at about ${m.kmh} km/h with their stops.` : `Trains are taken as one every ${m.headway_min} minutes at ${m.kmh} km/h.`} How near that comes to the published running times is under How we know.`;
  out(finding(f) + tiles(kp) + `<h4>Where trips to ${hub} got shorter</h4>` + (top.length ? bars(top.map(w => [w.name, w.saved, nfi(w.saved) + ' min']), Math.max(top[0].saved, 1)) : `<p class="hint">No ward${wide() ? ' or town' : ''} gains half a minute or more to this destination.</p>`) + rel('good', why) + actions(), plain(f),
    { title: 'What the metro has delivered so far', finding: plain(f), rows: kp.map(k => [plain(k[0]), plain(k[1])]), list: [`${Wards()} that gained most on the trip to ${hubName()}`, top.map(w => [w.name, nfi(w.saved) + ' min saved'])], rel: 'Good. ' + why });
  drawLines([]);
  paint({ title: `Minutes saved to ${hubName()} by the metro open today`, breaks: [2, 5, 10, 20], labels: ['Under 2', '2 to 5', '5 to 10', '10 to 20', '20 and over'], val: i => R.saved(i), cols: SEQ, none: true });
}

// ---------------------------------------------------------------- map
function initMap() {
  if (!window.L) { $('#dmap').innerHTML = '<p style="padding:16px">The map library did not load. Check the connection and reload.</p>'; return false; }
  map = L.map('dmap', { preferCanvas: true, minZoom: 9, maxZoom: 16, zoomSnap: 0.25, zoomControl: false }); L.control.zoom({ position: 'topright' }).addTo(map);
  map.attributionControl.setPrefix('').addAttribution(CS.MAP_CREDIT);
  for (const [n, z] of [['ddeco', 410], ['dmarks', 420]]) { const p = map.createPane(n); p.style.zIndex = z; p.style.pointerEvents = 'none'; }
  canvas = L.canvas({ padding: 0.3 }); deco = L.canvas({ pane: 'ddeco', padding: 0.3 }); marks = L.canvas({ pane: 'dmarks', padding: 0.3 });
  tip = L.tooltip({ direction: 'top', offset: [0, -8], opacity: 1 }); lineLayer = L.layerGroup().addTo(map);
  { const px = map.createPane('dx'); px.style.zIndex = 430; xsvg = L.svg({ pane: 'dx', padding: 0.3 }); xlayer = L.layerGroup().addTo(map); }
  map.fitBounds(CS.area.box(), { padding: [10, 10] }); baseL = CS.addBase(map);
  D.ewards.geom.forEach((g, i) => { const l = L.polygon(g.map(poly => poly.map(ring => ring.map(p => [p[1], p[0]]))), { renderer: canvas, weight: 0.5, color: '#ffffff', fillOpacity: 0.8 });
    l.on('mouseover', () => { hover = i; }); l.on('mouseout', () => { if (hover === i) hover = null; });
    l.on('click', ev => { if (ST.drawing) return; if (HOOK.zone) { HOOK.zone(i, ev.latlng); return; } if (ST.task === 'site' || ST.task === 'gaps') { ST.sel = i; render(); } });
    l.addTo(map); zones.push(l); });
  map.on('click', e => { if (HOOK.map && !ST.drawing) { HOOK.map(e.latlng); return; } if (!ST.drawing || ST.task !== 'plan') return; ST.custom.stations.push([+e.latlng.lat.toFixed(5), +e.latlng.lng.toFixed(5)]); render(); });
  map.on('mousemove', e => { if (hover == null || !tipText || !zonesShown) { map.closeTooltip(tip); return; } tip.setLatLng(e.latlng).setContent(tipText(hover)); if (!map.hasLayer(tip)) map.openTooltip(tip); });
  map.on('mouseout', () => map.closeTooltip(tip));
  openLayer = L.layerGroup().addTo(map);
  // the side panel was dragged or folded. If the question changed while it was folded, it opens at the top
  $('#v-dec').addEventListener('cs-side', () => { if (UP && !CS.side.dec.folded) { UP = false; $('#dc-panel').scrollTop = 0; } map.invalidateSize({ animate: false }); });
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
  let blank = false;
  zones.forEach((l, i) => { const v = o.val(i), no = v == null || Number.isNaN(v); let c = 0; while (c < o.breaks.length && v >= o.breaks[c]) c++; const sel = ST.sel === i && (ST.task === 'site' || ST.task === 'gaps'); blank = blank || no;
    l.setStyle({ fillColor: no ? VOID : o.none && c === 0 ? NONE : o.cols[c], fillOpacity: no ? 0.35 : o.fill != null ? o.fill : o.none && c === 0 ? 0.45 : 0.8, color: sel ? '#0d1b2e' : o.line || '#ffffff', weight: sel ? 3.5 : 0.5, opacity: 1 }); if (sel) l.bringToFront(); });
  $('#dc-legend').innerHTML = `<div class="t">${esc(o.title)}</div>` + o.labels.map((t, i) => `<div class="row"><span class="sw" style="background:${o.none && i === 0 ? NONE : o.cols[i]}"></span>${t}</div>`).join('') + (blank ? `<div class="row"><span class="sw" style="background:${VOID}"></span>Data not available</div>` : '') + (hubMark ? `<div class="row"><span class="sw hubsw"></span>${esc(hubName())}</div>` : '') + (o.credit ? `<div class="row"><span>${o.credit}</span></div>` : '');
  const none = i => { const v = o.val(i); return v == null || Number.isNaN(v) ? CS.area.tip(Z[i]) + 'Data not available' : null; };
  tipText = o.tip ? i => none(i) || o.tip(i, Z[i]) : i => { const z = Z[i], v = o.val(i); return none(i) || `${CS.area.tip(z)}${esc(o.title.split(':').pop().trim())}: ${ST.task === 'site' ? grade(v) : Math.abs(v) < 1 && v !== 0 ? pct(v) : nfi(v)}`; };
}

function zonesOff() { zonesShown = false; tipText = null; zones.forEach(l => l.setStyle({ fillOpacity: 0, opacity: 0 })); if (map) map.closeTooltip(tip); }
function cityView() { if (!map || viewKey === 'city') return; viewKey = 'city'; lastFit = null; const ph = window.matchMedia('(max-width:820px)').matches; map.fitBounds(CS.area.box(), { paddingTopLeft: ph ? [8, 56] : [16, 16], paddingBottomRight: ph ? [8, 24] : [16, 16], animate: false }); }
function fitTo(bounds, key, opt) { if (!map || viewKey === key) return; viewKey = key; lastFit = [bounds, Object.assign({ padding: [30, 30], animate: false }, opt || {})]; map.fitBounds(lastFit[0], lastFit[1]); }
function stage(html) { const g = $('#dc-stage'); if (!g) return null; g.hidden = html == null; if (html != null) g.innerHTML = html; return g; }
function views(list, cur, cb) { const v = $('#dc-views'); if (!v) return; v.hidden = !list; if (!list) { v.innerHTML = ''; return; }
  v.innerHTML = list.map(x => `<button data-v="${x[0]}" aria-pressed="${x[0] === cur}">${x[1]}</button>`).join(''); $$('button', v).forEach(b => b.onclick = () => cb(b.dataset.v)); }
// The timeline bar (timeline.js) along the foot of the map: the map ends where the bar begins, and what stands at its foot
// moves up with it. It stays while its question is on the screen, and goes when the reader moves to another.
let TIME = null;
function timeline(o) {
  const b = $('#dc-time'), m = $('#dc-mapbox'); if (!b) return null; if (TIME) { TIME.bar.end(); TIME.eye.disconnect(); TIME = null; }
  b.hidden = !o; const fit = () => { m.style.setProperty('--foot', (o ? b.offsetHeight : 0) + 'px'); if (map) map.invalidateSize({ animate: false, pan: false }); };
  if (o) { const bar = window.Timeline.make(b, o), eye = new ResizeObserver(fit); eye.observe(b); TIME = { bar, eye, task: ST.task }; } fit(); return o ? TIME.bar : null;
}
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
// The switches of Test a plan, for a screen that lists the same projects: which kind a project is, whether it is on, and what it does
const SETS = { roads: 'roads', transit: 'on', plans: 'grow' }, SHARE = {
  read: () => Whole.read(),
  of: id => { const X = Whole.data; if (!X) return null; for (const kind of ['roads', 'transit', 'plans']) { const r = (X[kind] || []).find(q => q.id === id); if (r) return { kind, r }; } return null; },
  bus: r => { const c = Whole.data.cases.find(q => q.key === r.case); return c && !c.lines.length ? S.combos.findIndex(x => x.f === c.fleet && x.v === c.kmh) : -1; },
  on(id) { const q = this.of(id); if (!q || !q.r.case) return false; if (q.kind !== 'transit') return ST[SETS[q.kind]].has(id); const b = this.bus(q.r); return b < 0 ? ST.on.has(id) : ST.fleet === Math.floor(b / 3); },
  set(id, v) { const q = this.of(id); if (!q || !q.r.case) return; const b = q.kind === 'transit' ? this.bus(q.r) : -1; if (b >= 0) ST.fleet = v ? Math.floor(b / 3) : 0; else ST[SETS[q.kind]][v ? 'add' : 'delete'](id); ST.part = q.kind; },
  say(id) { const q = this.of(id); return q && q.r.case ? Whole.brief(q.kind, q.r, hubNamed) : ''; },
  get words() { return describe(); }
};
const gradeOf = (snap, provs) => (provs || (snap && snap.prov) || []).some(x => x && x.mode === 'sample') ? 'demo' : (snap && snap.reliability && snap.reliability.grade) || 'ind';
function kitFor(t, token) {
  const alive = () => token === RUN && ST.task === t.id, st = ST.x[t.id] = ST.x[t.id] || {};
  return { $, $$, esc, nfi, pct, people, icon, hav, mins, cap, plain, D, S, Z, pop, tot, map, L: window.L, layer: xlayer, svg: xsvg, canvas: marks, deco, state: st, alive, REL, SEQ, NEED, GRADE, NONE,
    load: H.load, pub: CS.pub, api: CS.api, get engine() { return CS.engine; }, get internal() { return CS.internal; }, ext: EXT[t.id] || {}, wardName,
    rerender: () => { if (ST.task === t.id) render(); },
    inputs: html => { if (alive()) $('#dc-in').innerHTML = html; }, pickHub: (id, list, cur, cb) => { if (alive()) pickHub(id, list, cur, cb); },
    finding, tiles, bars, rel, actions, delta, basis, gradeOf, checks, assume, val,
    out: (html, strip, note) => { if (alive()) out(html, strip, note); },
    paint: o => { if (!alive()) return; if (!o.keepView) cityView(); paint(o); }, zonesOff: () => { if (alive()) zonesOff(); }, cityView: () => { if (alive()) cityView(); },
    legend: html => { if (!alive()) return; const g = $('#dc-legend'); g.hidden = !html; g.innerHTML = html || ''; },
    fit: (bounds, key, opt) => { if (alive()) fitTo(bounds, key, opt); },
    stage: html => alive() ? stage(html) : null, views: (list, cur, cb) => { if (alive()) views(list, cur, cb); }, timeline: o => alive() ? timeline(o) : null, plan: SHARE,
    onZone: fn => { if (alive()) HOOK.zone = fn; }, onMap: fn => { if (alive()) HOOK.map = fn; }, onLeave: fn => { if (alive()) HOOK.leave = fn; },
    lead: d => say(t, d) };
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
  $('#note-page').innerHTML = `<header><div class="nb">City Stack</div><div class="nd">${esc(CS.area.name)} · ${d}</div></header>
    <p class="nk">Note for the file</p><h1>${esc(N.title)}</h1><div class="nf"><b>Finding.</b> ${esc(N.finding)}</div>${N.sample ? `<div class="nsample"><b>Sample data.</b> ${esc(N.sample)}</div>` : ''}
    <div class="ncols"><div>${rows}${tbl ? '' : list}<h3>How far to trust it</h3><p>${esc(N.rel)}</p></div>${img ? `<figure><img src="${img}" alt="Map for this finding"><figcaption>${esc(N.figcap || plain(($('#dc-legend .t') || { outerHTML: '' }).outerHTML))}</figcaption></figure>` : ''}</div>${tbl}
    <h3>Basis</h3><p>${esc(N.basis || S.basis || '')}</p>
    <h3>Limits</h3><p>${N.limits ? esc(N.limits) : `The figures describe travel time and reach by public transport. They are not ridership or road-traffic forecasts. Population is from 2011. Zones cover ${esc(CS.area.name)} only.`}</p>
    <footer>${esc(N.foot || 'Prepared with City Stack. Open data: India_GTFS, DataMeet, MCGM, OpenStreetMap.')}</footer>`;
  $('#note').hidden = false; document.body.classList.add('noting'); $('#note-copied').textContent = '';
}
// One printed page. Just before printing, the note takes its printed form (class np), is measured at the narrower of A4
// and Letter, and is scaled to fit the shorter of the two; after printing it goes back to the screen form.
const PRINT_W = 703, PRINT_H = 955;          // CSS px inside 12 mm margins: the width of A4, the height of Letter
function fitNote() { const pg = $('#note-page'); if (!pg || $('#note').hidden) return; pg.classList.add('np'); pg.style.removeProperty('--fit');
  const w = pg.style.width; pg.style.width = PRINT_W + 'px'; const h = pg.scrollHeight; pg.style.width = w; if (h > PRINT_H) pg.style.setProperty('--fit', (PRINT_H / h).toFixed(3)); }
function unfitNote() { const pg = $('#note-page'); if (pg) { pg.classList.remove('np'); pg.style.removeProperty('--fit'); } }
addEventListener('beforeprint', fitNote); addEventListener('afterprint', unfitNote);
function noteText() { const N = ST.note; let t = `${N.title}\n\nFinding. ${N.finding}\n` + (N.sample ? `\nSample data. ${N.sample}\n` : ''); if (N.rows) t += '\n' + N.rows.map(r => `${r[0]}: ${r[1]}`).join('\n') + '\n'; if (N.table) t += '\n' + [N.table[0]].concat(N.table[1]).map(r => r.join(' | ')).join('\n') + '\n'; if (N.list && N.list[1].length) t += `\n${N.list[0]}\n` + N.list[1].map(r => `${r[0]}: ${r[1]}`).join('\n') + '\n'; return t + `\nHow far to trust it. ${N.rel}\n\nSource: City Stack, ${CS.area.name}.`; }

// ---------------------------------------------------------------- tour
const TOUR = [['#dc-switch', 'Start with the question', 'Every question is here, in groups. Pick the one in front of you.'], ['#dc-to', 'Set the destination', 'Trip times on this screen are measured to this place. Pick another, and the finding, the figures and the map change with it.'], ['#dc-finding', 'Read the finding', 'It comes first on every screen: the answer in a sentence or two you can repeat in a meeting.'], ['#dc-in', 'Change the settings', 'Choose a plan or a place. The finding, the figures and the map change with it.'], ['#dc-rel', 'Know how far to trust it', 'Each answer says how it was worked out and how firmly to hold it.'], ['#dc-note', 'Take it with you', 'One tap makes a one-page note with the map, the figures and the limits.']];
// a screen with no destination, or with no settings of its own, leaves that step out
const stops = () => TOUR.filter(s => !['#dc-to', '#dc-in'].includes(s[0]) || ($(s[0]) || {}).childElementCount);
function tour(i = 0) {
  const T = $('#tour'), all = stops(); if (i >= all.length) { T.hidden = true; return; } unfold();
  if (location.hash.slice(1) !== ST.task) { location.hash = '#' + ST.task; }
  const [sel, h, p] = all[i], el = $(sel); if (!el) return tour(i + 1); el.scrollIntoView({ block: el.offsetHeight > innerHeight * 0.6 ? 'start' : 'center' });
  // the map on a phone, and the list of questions on a wide screen, stay at the top: bring a part that slid under them back
  if (!['#dc-switch', '#dc-to', '#dc-finding'].includes(sel)) clear(el, true);
  setTimeout(() => { const r = el.getBoundingClientRect(), W = innerWidth, Hh = innerHeight, sp = $('#tour-spot'), card = $('#tour-card'); T.hidden = false;
    const top = Math.max(4, r.top - 6); sp.style.cssText = `left:${Math.max(4, r.left - 6)}px;top:${top}px;width:${Math.min(W - 8, r.width + 12)}px;height:${Math.min(Hh - 4, r.bottom + 6) - top}px`;
    card.innerHTML = `<small>${i + 1} of ${all.length}</small><h3>${h}</h3><p>${p}</p><div class="acts"><button class="btn" id="tour-x">Close</button><button class="btn pri" id="tour-n">${i === all.length - 1 ? 'Done' : 'Next'}</button></div>`;
    // below what it points at, else beside it, else above it, else at the foot of the window
    const ch = card.offsetHeight + 20, below = r.bottom + ch < Hh, beside = !below && r.right + 330 < W, above = r.top - ch > 0;
    card.style.cssText = `left:${beside ? r.right + 20 : Math.max(10, Math.min(W - 320, r.left))}px;` + (below ? `top:${r.bottom + 14}px` : beside ? `top:${Math.max(12, Math.min(Hh - ch, r.top - 6))}px` : above ? `top:${r.top - ch + 4}px` : 'bottom:12px');
    $('#tour-x').onclick = () => { T.hidden = true; }; $('#tour-n').onclick = () => tour(i + 1); }, 220);
}

// ---------------------------------------------------------------- screen
function render() {
  let t = taskOf(ST.task); if (!t) { ST.task = 'plan'; t = taskOf('plan'); }
  const groups = GROUPS.filter(g => ALL().some(x => x.group === g[0])), first = g => ALL().find(x => x.group === g).id;
  $('#dc-switch').innerHTML = (groups.length > 1 ? `<div class="dc-groups">${groups.map(g => `<a href="#${first(g[0])}" class="${g[0] === t.group ? 'on' : ''}">${g[1]}</a>`).join('')}</div>` : '') +
    `<div class="dc-tasks">${ALL().filter(x => x.group === t.group).map(x => `<a href="#${x.id}" class="${x.id === ST.task ? 'on' : ''}" ${x.id === ST.task ? 'aria-current="true"' : ''}>${icon(x.icon || x.id, 17)}<span>${x.short}</span></a>`).join('')}</div>` +
    // a phone shows one row in place of the two above: the group you are in, and every question behind one tap
    `<details class="dc-pick"><summary><span>${(groups.find(g => g[0] === t.group) || ['', ''])[1]}</span><b>Change question</b></summary>${groups.map(g => `<h3>${g[1]}</h3>${ALL().filter(x => x.group === g[0]).map(x => `<a href="#${x.id}"${x.id === ST.task ? ' class="on" aria-current="true"' : ''}>${icon(x.icon || x.id, 18)}<span>${x.title}</span></a>`).join('')}`).join('')}</details>`;
  $$('#dc-switch .dc-pick a').forEach(a => a.onclick = () => { $('#dc-switch .dc-pick').open = false; });
  if (ST.asked && ST.asked.id !== ST.task) ST.asked = null; const A = ST.asked;
  $('#dc-q').innerHTML = (A ? `<div class="asked"><p><span>You asked</span> “${esc(A.q)}”</p><p class="und">This is the nearest question on this page${A.say ? `, set to ${esc(A.say)}` : ''}.${A.others && A.others.length ? ' Or: ' + A.others.map(o => `<a href="#${o.id}">${esc(o.title)}</a>`).join(' · ') : ''}</p><button id="asked-x" aria-label="Hide this">${icon('x', 15)}</button></div>` : '') + `<h2>${t.title}</h2>`;
  if (A) $('#asked-x').onclick = () => { ST.asked = null; const b = $('#dc-q .asked'); if (b) b.remove(); };
  if (ST.task !== 'plan') ST.drawing = false; if (ST.task !== 'site' && ST.task !== 'gaps') ST.sel = null;
  RUN++; if (HOOK.leave) { try { HOOK.leave(); } catch (e) { console.error(e); } } HOOK.zone = HOOK.map = HOOK.leave = null; if (xlayer) xlayer.clearLayers(); stage(null); views(null); if (TIME && TIME.task !== ST.task) timeline(null); const lg = $('#dc-legend'); if (lg) lg.hidden = false;
  // a decision can ask for the open metro lines to be left off its map (metro: false), where coloured lines would read as part of the answer
  if (map && openLayer) { const want = t.metro !== false; if (want !== map.hasLayer(openLayer)) { if (want) openLayer.addTo(map); else map.removeLayer(openLayer); } }
  FIND = ''; const to = $('#dc-to'); if (to && to.dataset.task !== ST.task) to.innerHTML = '';
  if (t.run) runExtra(t);
  else { if (ST.task !== 'plan') cityView(); const tk = RUN, fail = e => { if (tk !== RUN) return; $('#dc-find').innerHTML = ''; $('#dc-out').innerHTML = `<p style="color:var(--bad)">This answer could not be worked out (${esc(e.message)}).</p>`; console.error(e); }; try { Promise.resolve(({ plan, rank, site, gaps, metro })[ST.task]()).catch(fail); } catch (e) { fail(e); } }
}
// ---------------------------------------------------------------- home
// What Home says about a question: its finding and how far to trust it. The built-in questions take theirs from data the
// page has already read. A question in another file names the data file and the words, lead: { file, say(k, data) }, where
// say() returns [finding, grade], the ones its own screen opens with. Home reads those files the first time it is shown.
// A finding Home opens with is also drawn on its map, one at a time: lead.show(k, data) returns what to draw (home-map.js).
const HEAD = ['metro', 'plan', 'projects', 'buses', 'monsoon', 'rank', 'gaps'], MISSING = new Set(), READ = new Set(); let LIT = null, DRAWN = null, UP = false;
// Home opens with the first four of these that are in this build and do not rest on sample data. Good news stands first:
// what the metro has done, then what finishing it would do, then the roads and tunnels due to open.
const heads = () => HEAD.filter(id => taskOf(id) && !MISSING.has(id) && (EG[id] || {}).grade !== 'demo').slice(0, 4);
// a number stays on the line with its unit
const tie = s => s.replace(/(\d) (km\/h|cm|mm|min|minutes|s|lakh|crore)\b/g, '$1\u00a0$2').replace(/min (\d\d)/g, 'min\u00a0$1');
// a ward by its id: its name, its outline, and the middle of where its people live
const ward = id => { const i = D.wards.wards.findIndex(w => w.id === id), q = Z.filter(z => z.ward === id), n = q.reduce((s, z) => s + z.mpop, 0); return i < 0 || !n ? null : { name: wardName(id), town: CS.area.town(id), geom: D.wards.geom[i], at: [0, 1].map(c => q.reduce((s, z) => s + z.pt[c] * z.mpop, 0) / n) }; };
function say(t, d) {
  if (!t.lead) return; const k = { esc, nfi, pct, people, Z, pop, tot, gradeOf, pub: CS.pub, ward }; let r = null; try { r = t.lead.say(k, d); } catch (e) { console.error(e); }
  const was = EG[t.id]; if (was && was.data !== d && DRAWN === t.id && JSON.stringify(was.data) !== JSON.stringify(d)) DRAWN = null;          // new figures for the finding that is lit: its layer is drawn again
  if (r) { EG[t.id] = { text: tie(r[0]), grade: r[1], data: d, show: t.lead.show && (() => t.lead.show(k, d)) }; MISSING.delete(t.id); } else if (!EG[t.id]) MISSING.add(t.id);
  drawHome();
}
function leads(again) { if (!S) return; EXTRA.filter(t => t.lead && (again ? READ.has(t.id) : !EG[t.id] && !READ.has(t.id))).forEach(t => { READ.add(t.id); (t.lead.pub ? CS.pub : H.load)(t.lead.file).then(d => say(t, d)).catch(e => { console.error(e); MISSING.add(t.id); drawHome(); }); }); }
CS.onEnter(() => leads(true));
// the parts of Home that fill in as findings arrive; what has not changed is left alone, so a reader's focus stays put
const put = (e, html) => { if (e && e._html !== html) { e.innerHTML = html; e._html = html; } };
function drawHome() {
  const top = heads(), box = $('#heads'); if (!box) return;
  if (box.dataset.ids !== top.join()) { box.dataset.ids = top.join(); box.innerHTML = top.map(id => `<div class="hd" data-head="${id}"><button type="button" aria-describedby="hd-${id}">${taskOf(id).short}</button><p id="hd-${id}"></p><span class="r"></span><a href="#${id}">${taskOf(id).title} ${icon('arrow', 15)}</a></div>`).join(''); }
  if (!top.includes(LIT)) LIT = top[0];
  top.forEach(id => { const c = $(`[data-head="${id}"]`), e = EG[id]; put($('p', c), e ? e.text : '<span class="muted">Working it out.</span>'); put($('.r', c), e ? `<span class="rel-${e.grade}">${dots(e.grade)}</span> Reliability: ${REL[e.grade][0]}` : ''); c.classList.toggle('lit', id === LIT); $('button', c).setAttribute('aria-pressed', id === LIT); });
  // until the lit finding has its data the map shows the city alone; a layer that could not be read is asked for again next time
  const want = EG[LIT] ? LIT : ''; if (DRAWN !== want) { DRAWN = want; HomeMap.light(EG[LIT] && EG[LIT].show).then(ok => { if (!ok && DRAWN === want) DRAWN = null; }); }
  // a question already answered above says what its screen shows; the others give their finding
  ALL().forEach(t => { const e = !top.includes(t.id) && EG[t.id]; put($(`[data-line="${t.id}"]`), e ? e.text + (e.grade === 'demo' ? ' <span class="pill warn">Sample data</span>' : '') : t.blurb); });
}
function home() {
  const order = Z.map((z, i) => i).sort((a, b) => Z[b].gap - Z[a].gap).slice(0, 20), res = order.reduce((s, i) => s + Z[i].pop, 0);
  const Rm = ANS.metro.h.BKC, rk = planned().map(l => ({ l, acc: ANS.rank.h.BKC[l.id].acc1 })).sort((a, b) => b.acc - a.acc)[0];
  const built = (id, text, show) => { EG[id] = { text: tie(text), grade: 'good', show }; MISSING.delete(id); };
  const stop = s => [s[1], s[2]], track = l => ({ at: l.stations.map(stop), color: l.color }), halts = L => L.flatMap(l => l.stations.map(s => ({ at: stop(s), r: 1.5, color: '#fff', edge: 'none' })));
  // the place these findings measure trips to, marked the same way in each
  const b = S.hubs.find(h => h.id === 'BKC'), to = [b.lat, b.lon], hub = { dot: { at: to, r: 6, color: '#fff', edge: '#f0562b' }, name: { at: to, r: 8, html: `<b>${esc(b.name)}</b>` }, key: ['#fff', `${b.name} (${b.id})`, 'hubsw'] };
  // some lines, with the areas they bring within 45 minutes: the very areas whose residents the finding counts
  const brings = (title, L, before, after) => { const near = Z.map((z, i) => i).filter(i => before(i) > 45 && after(i) <= 45);
    return { title, key: [[GAIN, 'Newly within 45 minutes of BKC'], hub.key], areas: near.map(i => ({ geom: D.ewards.geom[i], color: GAIN })), lines: L.map(track), dots: [hub.dot].concat(halts(L)), names: [hub.name].concat(L.map(l => ({ at: stop(l.stations[l.stations.length >> 1]), r: 5, html: esc(l.short) }))) }; };
  const open = S.lines.filter(l => l.status === 'open'), t0 = bytes(ANS.nometro.BKC), t1 = bytes(ANS.today.BKC);
  built('metro', `The ${open.length} metro lines open today have brought <b>${people(Rm.in45_1 - Rm.in45_0)} more residents</b> within 45 minutes of BKC.`, () => brings('Metro lines open today', open, i => t0[i], i => t1[i]));
  if (!EG.plan) part(maskOf(building())).then(F => { const R = answer(F.c[0], 'BKC'), L = building();
    built('plan', `Finishing the ${L.length} metro lines under construction would bring <b>${people(R.in45_1 - R.in45_0)} more residents</b> within 45 minutes of BKC.`, () => brings('Metro lines under construction', L, R.today, i => R.today(i) - R.saved(i))); drawHome(); }).catch(e => { console.error(e); MISSING.add('plan'); drawHome(); });
  built('rank', `Of the planned lines, ${esc(rk.l.short)} does most on its own: an average resident would reach <b>${p1(rk.acc)} of the city</b> in 45 minutes, against ${p1(ANS.base.acc)} today.`, () => { const l = rk.l, ends = [l.stations[0], l.stations[l.stations.length - 1]];
    return { title: `${l.short}, ${{ building: 'under construction', proposed: 'proposed' }[l.status]}`, key: [[l.color, l.name, 'line'], hub.key], lines: [track(l)], dots: [hub.dot].concat(halts([l])), names: ends.map(s => ({ at: stop(s), r: 5, html: esc(s[0]) })).concat(hub.name) }; });
  built('gaps', `<b>${people(res)} residents</b> live in the 20 areas where service lags density most.`, () => ({ title: 'The 20 areas where service lags density most', areas: order.map(i => ({ geom: D.ewards.geom[i], color: NEED[3] })) }));
  // every question, in its groups, set in two columns of about the same length
  const soon = SOON.filter(x => !taskOf(x.id)), rows = GROUPS.map(g => [g[1], ALL().filter(x => x.group === g[0]), soon.filter(x => x.group === g[0])]).filter(g => g[1].length + g[2].length);
  const len = l => l.reduce((n, g) => n + g[1].length + g[2].length, 0); let cut = rows.length;
  for (let i = 1; i < rows.length; i++) if (Math.max(len(rows.slice(0, i)), len(rows.slice(i))) < Math.max(len(rows.slice(0, cut)), len(rows.slice(cut)))) cut = i;
  const group = g => `<div class="qg"><h3>${g[0]}</h3>${g[1].map(t => `<a href="#${t.id}"><span class="ji">${icon(t.icon || t.id, 20)}</span><span><b>${t.title}</b><span class="ln" data-line="${t.id}"></span></span>${icon('arrow', 16)}</a>`).join('')}${g[2].map(t => `<div class="soon"><span class="ji">${icon(t.icon, 20)}</span><span><b>${t.title}</b><span class="ln">${t.blurb} <span class="pill pending">Coming soon</span></span></span></div>`).join('')}</div>`;
  $('#qs-n').textContent = ALL().length; $('#qs').innerHTML = [rows.slice(0, cut), rows.slice(cut)].filter(c => c.length).map(c => `<div>${c.map(group).join('')}</div>`).join('');
  drawHome(); if (document.body.dataset.view === 'home') leads();
  $('#trust').innerHTML = [[people(D.summary.pop), 'residents covered, Census 2011'], [nfi(D.summary.csa.connections), 'timetabled connections in the morning peak'], [String(S.nz), `${wide() ? 'zones' : 'electoral wards'} with door-to-door travel times`], [pct(ANS.rel.within5), 'of trip times came within 5 minutes in a test on open metro lines']].map(x => `<div><b>${x[0]}</b><span>${x[1]}</span></div>`).join('');
}
function init(helpers) {
  H = helpers; D = H.D; S = D.scen; ANS = D.access; Z = D.ewards.wards; pop = Z.map(z => z.mpop); tot = pop.reduce((a, b) => a + b, 0);
  P = Z.map(z => [z.pt[0], z.pt[1]]).concat(S.hubs.map(h => [h.lat, h.lon])); if (!S.basis) CS.pub('scen').then(p => { S.basis = p.basis; }).catch(() => {}); Whole.read();
  $('#note-x').onclick = () => { $('#note').hidden = true; document.body.classList.remove('noting'); };
  $('#note-copy').onclick = () => { const done = m => { $('#note-copied').textContent = m; }; try { navigator.clipboard.writeText(noteText()).then(() => done('Copied'), () => done('Copy is blocked here. Select the text instead.')); } catch (e) { done('Copy is blocked here. Select the text instead.'); } };
  const pr = $('#note-print'); if (/claude|anthropic/i.test(location.hostname)) pr.hidden = true; pr.onclick = () => { try { fitNote(); window.print(); } catch (e) {} };
  // a plan nobody has set yet opens on the one Home speaks of, so that Home's line and the tour both lead to a finding
  const showPlan = () => { if (isToday()) { ST.mine = 'BKC'; preset('metro'); ST.fresh = true; } };
  $('#v-home').onclick = e => { const b = e.target.closest('#heads button'); if (e.target.closest('#heads a, #qs a')) unfold();
    if (b) { LIT = b.parentNode.dataset.head; drawHome(); } else if (e.target.closest('[data-head="plan"] a, #qs a[href="#plan"]')) showPlan(); };
  $$('[data-tour]').forEach(b => b.onclick = e => { e.preventDefault(); const at = location.hash.slice(1), here = BUILTIN.some(t => t.id === at); if (!here || at === 'plan') showPlan(); if (!here) location.hash = '#plan'; else if (ST.fresh) show(at); setTimeout(() => tour(0), 350); });
  try { home(); } catch (e) { console.error(e); }
  const ok = initMap(); render(); return ok;
}
function show(task) {
  if (task && (task !== ST.task || ST.fresh)) { ST.task = task; ST.fresh = false; if (S) render(); const p = $('#dc-panel'); if (p) p.scrollTop = 0; UP = CS.side.dec.folded; }
  if (!map) return; setTimeout(() => { map.invalidateSize(); if (!fitted && $('#dmap').offsetWidth > 0) { fitted = true; const ph = window.matchMedia('(max-width:820px)').matches; if (ph && window.IntersectionObserver) new IntersectionObserver(es => document.body.classList.toggle('findhid', es[es.length - 1].intersectionRatio < 0.5), { root: $('#main'), threshold: [0, 0.5] }).observe($('#dc-find')); if (lastFit) map.fitBounds(lastFit[0], lastFit[1]); else map.fitBounds(CS.area.box(), { paddingTopLeft: ph ? [8, 56] : [16, 16], paddingBottomRight: ph ? [8, 24] : [16, 16], animate: false }); } }, 60);
}
return { init, show, leads, register, extend, preset: settingsFor, asked, list: () => ALL().map(t => ({ id: t.id, title: t.title, short: t.short, group: t.group })), rerun: () => { cache = {}; if (map && S && ST.task) render(); }, has: id => !!taskOf(id), groupOf: id => (taskOf(id) || {}).group, repaint: () => { if (map && S) render(); }, tasks: () => ALL().map(t => t.id) };
})();
