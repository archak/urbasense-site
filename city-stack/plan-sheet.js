/* The whole effect of a plan. Test a plan and Projects by date share one choice of road projects, metro and rail lines,
   buses and large developments. This file finds the case that answers a choice, and draws its sheet and its map: how many
   people can reach jobs, the drive to the job centres, the roads that get lighter and busier, how people travel and who
   gains, traffic, and carbon dioxide and fuel. Each case was worked out beforehand and is a small file of its own, read when
   its switch is moved. */
window.Whole = (() => {
'use strict';
const { esc, nfi, people } = CS;
const LIGHT = '#1c62bd', BUSY = '#d9691a', INK = '#0f1c2e';
const PART = { roads: 'Road projects', transit: 'Metro, rail and buses', plans: 'Large developments' }, KINDS = Object.keys(PART);
let X = null, asked = null;
// the projects, lines and buses there are, and the cases that answer them; null for a city that has none yet
const read = () => asked || (asked = CS.pub('road_cases').then(d => (X = d)).catch(() => { asked = null; return null; }));
const load = c => CS.pub('roadplan/' + c.file);
CS.onEnter(() => { asked = null; });

// ---------------------------------------------------------------- from a choice to its case
// a choice is { roads, widen, lines, plans, bus } and a case is the same with the bus fleet and speed spelled out
const items = (c, now) => ({ roads: c.roads.map(i => 'r ' + i).concat(c.widen.map(i => 'w ' + i)), transit: c.lines.map(i => 'l ' + i).concat(c.bus.f === now.f && c.bus.v === now.v ? [] : [`b ${c.bus.f} ${c.bus.v}`]), plans: (c.plans || []).map(i => 'g ' + i) });
const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
function find(ch, now) {
  const want = items(ch, now), on = KINDS.filter(p => want[p].length), all = X.cases.map(c => { const i = items({ ...c, bus: { f: c.fleet, v: c.kmh } }, now), of = KINDS.filter(p => i[p].length); return { c, of: of.length === 1 ? of[0] : '', i: KINDS.flatMap(p => i[p]) }; });
  const exact = w => (all.find(q => same(q.i, w)) || {}).c || null;
  // of one kind alone, so that taking the nearest leads to an answer
  const near = p => all.filter(q => q.of === p).map(q => { const n = q.i.filter(x => want[p].includes(x)).length; return [n / (q.i.length + want[p].length - n), q.c]; }).filter(q => q[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 2).map(q => q[1]);
  const out = { both: on.length > 1 ? exact(on.flatMap(p => want[p])) : null, parts: {} };
  for (const p of on) { const c = exact(want[p]); out.parts[p] = { c, near: c ? [] : near(p) }; }
  return out;
}
const caseOf = (kind, id) => X && (X[kind] || []).find(r => r.id === id);
// everything one authority plans, as one choice; and the authority whose plans a choice is, where it is one's
const plansOf = who => { const p = X && (X.programmes || []).find(q => q.agency === who), c = p && X.cases.find(q => q.key === p.case); return c ? { ...c, bus: { f: c.fleet, v: c.kmh } } : null; };
const whose = (ch, now) => { const all = q => { const i = items(q, now); return KINDS.flatMap(p => i[p]); }; return ((X && X.programmes) || []).find(p => { const c = plansOf(p.agency); return c && same(all(c), all(ch)); }) || null; };

// ---------------------------------------------------------------- words and figures
const one = v => (Math.round(v * 10) / 10).toFixed(1), min1 = v => one(v) + ' min', sign = v => (v > 0 ? '+' : v < 0 ? '−' : '±');
const change = v => { const a = Math.abs(v); return Math.round(a) < 100 && Math.round(a) ? sign(v) + nfi(a) : a < 50 ? 'no change' : sign(v) + people(a); };
const hrs = h => (Math.round(h) < 0 ? '−' : '') + (Math.abs(h) >= 1000 ? people(Math.abs(h)) : nfi(Math.abs(h)));
const share = (a, b) => (a ? 100 * (b - a) / a : 0), byPct = (a, b) => { const p = share(a, b); return a < 50 && b - a >= 50 ? '+' + nfi(b - a) : a > 0 && b / a >= 3 ? Math.round(b / a) + ' times' : Math.abs(p) < 0.05 ? 'no change' : sign(p) + Math.abs(p).toFixed(Math.abs(p) < 1 ? 1 : 0) + '%'; };
const list = a => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '');

/* The answer in two sentences: the drive to the chosen job centre, and what else stands out. */
function finding(C, who, hub, names) {
  const d = C.drive[hub], far = Object.entries(C.drive).sort((a, b) => (b[1].car[0] - b[1].car[1]) - (a[1].car[0] - a[1].car[1]))[0], gain = q => q.car[0] - q.car[1], to = i => esc(names(i)), out = [];
  if (d && gain(d) >= 0.5) out.push(`<b>${who}:</b> the average peak drive to ${to(hub)} would go from ${one(d.car[0])} to <b>${one(d.car[1])} minutes</b>.`);
  else if (gain(far[1]) >= 0.5) out.push(`<b>${who}:</b> the drive to ${to(far[0])} gains most. Its peak average would go from ${one(far[1].car[0])} to <b>${one(far[1].car[1])} minutes</b>${d ? `, while the drive to ${to(hub)} stays near ${one(d.car[1])}` : ''}.`);
  else if (!C.brings) { const h = C.gains.all.minutes_peak / 60; out.push(h >= 1 ? `<b>${who}</b> would save people about <b>${hrs(h)} hours</b> in the morning peak hour, counted door to door.` : `<b>${who}:</b> the drive to the job centres would stay about the same.`); }
  const L = C.lighter[0]; if (C.any.car >= 100) out.push(`<b>${people(C.any.car)} residents</b> would get a drive 10 minutes or more shorter to at least one job centre.`);
  else if (L && !C.brings && share(L[1], L[2]) <= -3) out.push(`Traffic falls most on ${esc(L[0])}, by ${Math.round(-share(L[1], L[2]))}%.`);
  return out.join(' ');
}
// what a large development brings: people, places of work, visitors a day
const more = b => list([b.people ? people(b.people) + ' people' : '', b.jobs ? people(b.jobs) + ' jobs' : '', b.visitors_day ? people(b.visitors_day) + ' visitors a day' : ''].filter(Boolean));
const WAYS = [['pt', 'public transport'], ['tw', 'two-wheeler'], ['car', 'car']], way = n => n[0].toUpperCase() + n.slice(1), many = v => (Math.abs(v) >= 100 ? 'about ' + people(v) : 'almost nobody');
/* What a large development does: who it brings and whether they are within reach of work, and what it costs or saves the trips made today. */
function settled(C, who) {
  const B = C.brings, N = C.reach && C.reach.new, h = C.gains.all.minutes_peak / 60, out = [`<b>${who}</b> would bring <b>${more(B)}</b>.`];
  if (N) { const w = WAYS.map(([k, n]) => [n, N[k]]).sort((a, b) => b[1] - a[1]), none = w.filter(q => q[1] < 100), some = w.filter(q => q[1] >= 100);
    out.push(!some.length ? `None of them could reach one job in ten of the area's within ${C.reach.within_min} minutes, by any way of travelling.` : `Of the new residents, ${list(some.map(q => `${many(q[1])} by ${q[0]}`))} could reach one job in ten of the area's within ${C.reach.within_min} minutes${none.length ? `, and almost nobody by ${list(none.map(q => q[0]))}` : ''}.`); }
  if (Math.abs(h) >= 1) out.push(h < 0 ? `The trips people make today would take about <b>${hrs(-h)} hours more</b> in the morning peak hour, all together.` : `The trips people make today would take about <b>${hrs(h)} hours less</b> in the morning peak hour, all together.`);
  const T = (C.busier || [])[0], up = T ? share(T[1], T[2]) : 0; if (up >= 3) out.push(`Traffic rises most on ${esc(T[0])}, ${up >= 200 ? `to ${Math.round(T[2] / T[1])} times today's` : `by ${Math.round(up)}%`}.`);
  return out.join(' ');
}
/* How many more of today's residents, or fewer, could reach work in time: a sentence, or nothing where few would. */
function jobs(C) {
  if (!C.reach) return ''; const [n, d] = WAYS.map(([k, w]) => [w, C.reach.all[k][0][1] - C.reach.all[k][0][0]]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  return Math.abs(d) >= 5000 ? `About <b>${people(Math.abs(d))} ${d > 0 ? 'more' : 'fewer'} residents</b> could reach one job in ten of the area's within ${C.reach.within_min} minutes by ${n}.` : '';
}
/* What the buses themselves would add when a plan changes the fleet: it is not in the day's carbon dioxide. */
const busMore = C => { const a = X.today.buses, b = C.buses; return a && b && Math.abs(b.km - a.km) >= 1000 ? { km: [a.km, b.km], t: b.co2_t_on_gas - a.co2_t_on_gas } : null; };
/* What a line or a bus service does on the roads, for the end of a finding about reach. */
function ease(C) {
  const T = X.today, less = (T.trips.car || 0) + (T.trips.tw || 0) - (C.trips.car || 0) - (C.trips.tw || 0), co2 = T.co2_t - C.co2_t, B = busMore(C);
  return less >= 500 ? `About ${people(less)} car and two-wheeler trips a day would move off the roads${co2 >= 1 ? `, and the carbon dioxide from private vehicles, autos and taxis would fall by ${nfi(co2)} tonnes a day` : ''}.` +
    (B && B.t >= 1 ? ` The added buses would give off about ${nfi(B.t)} tonnes a day if they ran on gas.` : '') : '';
}
// before and after: a unit both share is written once
const unit = s => s.replace(/^[\d.,−+]+/, '');
const cell = (a, b, fmt, goodUp) => { const A = fmt(a), B = fmt(b); return A === B ? `<b class="num">${B}</b>` : `<span class="was num">${unit(A) === unit(B) ? A.slice(0, A.length - unit(A).length) : A}</span><span class="arr" aria-hidden="true">→</span><b class="num${goodUp == null ? '' : (goodUp ? b > a : b < a) ? ' up' : ' down'}">${B}</b>`; };
const table = (head, rows, id) => `<div class="tblwrap"><table class="tbl"${id ? ` id="${id}"` : ''}><thead><tr>${head.map((h, i) => `<th${i ? ' class="r"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const row = (cells, cls) => `<tr${cls ? ` class="${cls}"` : ''}>${cells.map((c, i) => `<td${i ? ' class="r num"' : ''}>${c}</td>`).join('')}</tr>`;

/* How many people can reach jobs, today and with it: everyone by each way of travelling, then each part of the area. */
function reach(C, o) {
  const Q = C.reach; if (!Q) return ''; const A = Q.all, P = Q.parts, side = v => cell(v[0], v[1], people, Math.abs(share(v[0], v[1])) < 1 ? null : true), N = Q.new, gone = C.brings && C.brings.people, one_ = v => people(v[0]) === people(v[1]);
  const flat = WAYS.every(([k]) => one_(A[k][0]) && one_(A[k][1])), of = v => row([v[0], people(v[1][0]), `<b>${people(v[1][1])}</b>`, `<b>${change(v[1][1] - v[1][0])}</b>`]);
  return `<h4>How many people can reach jobs</h4>` + (flat ? `<p class="hint">It stays as it is today: about ${list(WAYS.map(([k, n]) => `${people(A[k][0][1])} residents by ${n}`))} can reach one job in ten of the area's within ${Q.within_min} minutes.</p>`
    : table(['Travelling by', 'Today', 'With it', 'Change'], [`<tr><td colspan="4" class="grp">Residents who can reach one job in ten within ${Q.within_min} minutes</td></tr>`].concat(WAYS.map(([k, n]) => of([way(n), A[k][0]])), `<tr><td colspan="4" class="grp">Jobs the average resident can reach in that time</td></tr>`, WAYS.map(([k, n]) => of([way(n), A[k][1]]))))) +
    (N ? `<h4>The people it brings</h4><p class="hint">Of ${people(N.people)} new residents, those who can reach one job in ten within ${Q.within_min} minutes.</p>${table(['Travelling by', 'People', 'Share'], WAYS.map(([k, n]) => row([way(n), N[k] >= 100 ? people(N[k]) : 'almost nobody', Math.round(100 * N[k] / N.people) + '%'])))}` : '') +
    o.tiles([['Average trip to work, door to door' + (gone ? ', new residents included' : ''), cell(A.work_min[0], A.work_min[1], min1, false)]]) +
    (P.length > 1 ? `<details class="fold"><summary>Each part of the area</summary>${table(['Average trip to work', 'Today', 'With it'], P.map(e => row([esc(e.name), min1(e.work_min[0]), `<b>${min1(e.work_min[1])}</b>`])))}${table(['Jobs in reach', 'Public transport', 'Car'], P.map(e => row([esc(e.name), side(e.pt[1]), side(e.car[1])])))}</details>` : '') +
    `<p class="hint">One job in ten is about ${people(Q.many)} jobs. Times are door to door in the morning peak. A whole zone counts as soon as its middle is within the time, so read the numbers of people as about.</p>`;
}
/* Sections 2 to 7 of the sheet, for one case against today. */
function sheet(C, o) {
  const T = X.today, d = C.drive[o.hub], name = i => esc(o.names(i)), mode = Object.fromEntries(X.modes.map(m => [m.id, m.name])), g = C.gains, hours = v => hrs(v / 60);
  const shut = (o.roads || []).filter(r => (r.closed_to || []).length), two = d && Math.abs((d.two_wheeler[0] - d.two_wheeler[1]) - (d.car[0] - d.car[1])) >= 0.2;
  const drive = `<h4>Drive times in the morning peak</h4>` + (d ? o.tiles([[`Average drive to ${name(o.hub)}`, cell(d.car[0], d.car[1], min1, false)], ['Residents whose drive there gets 10 minutes or more shorter', `<b class="num">${people(d.car[2])}</b>`]])
    : `<p class="hint">The roads in this model do not reach ${name(o.hub)}. These are the job centres they cover.</p>`) +
    (shut.length || two ? `<p class="hint">By two-wheeler${d ? ` or auto-rickshaw the average drive there goes from ${one(d.two_wheeler[0])} to ${one(d.two_wheeler[1])} minutes` : ' or auto-rickshaw'}${shut.length ? `${d ? ', because ' : ': '}${list(shut.map(r => esc(r.name)))} ${shut.length > 1 ? 'are' : 'is'} taken as closed to them` : ''}.</p>` : '') +
    `<details class="fold"${d ? '' : ' open'}><summary>The drive to each job centre</summary>${table(['To', 'Today', 'With it', '10 min or more shorter for'], Object.entries(C.drive).map(([i, v]) => row([name(i), min1(v.car[0]), `<b>${min1(v.car[1])}</b>`, v.car[2] >= 50 ? people(v.car[2]) : 'nobody'])))}</details>`;
  const road = (r, c) => row([`<i class="dot" style="background:${c}"></i>${esc(r[0])}${r[3] ? '' : '<small>within the noise</small>'}`, nfi(r[1]), nfi(r[2]), `<b>${byPct(r[1], r[2])}</b>`]);
  const head = (t, n) => `<tr><td colspan="${n}" class="grp">${t}</td></tr>`;
  const wide = C.wider.map(w => `<p class="hint">On ${esc(w.name)} itself, ${nfi(w.km)} km counting both ways: ${nfi(w.before[0])} to ${nfi(w.after[0])} vehicles an hour, at ${one(w.before[2])} to ${one(w.after[2])} km/h.</p>`).join('');
  const own = [...new Set(C.new.map(n => n.project))].map(p => C.new.filter(n => n.project === p).reduce((a, n) => (n.pcu_h > a.pcu_h ? n : a))), called = p => esc((X.roads.find(r => r.id === p) || {}).name || p);
  const self = own.length ? `<details class="fold"${own.length === 1 ? ' open' : ''}><summary>Traffic on ${own.length > 1 ? 'the new roads themselves' : called(own[0].project) + ' itself'}</summary>${table([own.length > 1 ? 'Project, busiest stretch' : 'Busiest stretch', 'Vehicles an hour', 'Full', 'Speed'],
    own.map(n => row([(own.length > 1 ? `<b>${called(n.project)}</b><small>` : '') + `${esc(n.from)} to ${esc(n.to)}` + (own.length > 1 ? '</small>' : ''), nfi(n.pcu_h), Math.round(n.full * 100) + '%', nfi(n.kmh) + ' km/h'])))}</details>` : '';
  const side = C.beside.filter(b => Math.abs(b.pct) >= 0.05).map(b => `${esc(o.line(b.id))} ${byPct(100, 100 + b.pct)}`);
  const roads = `<h4>Roads that get lighter and busier</h4>` + (C.lighter.length + C.busier.length ? table(['Road', 'Today', 'With it', 'Change'], [].concat(C.lighter.length ? head('Lighter', 4) : [], C.lighter.map(r => road(r, LIGHT)), C.busier.length ? head('Busier', 4) : [], C.busier.map(r => road(r, BUSY))))
    + `<p class="hint">Vehicles an hour in the morning peak, averaged along the road and counted in car units: a two-wheeler counts as less than a car and a bus as more.</p>` : '<p class="hint">No main road changes by more than the model can tell apart.</p>') + self + wide +
    (side.length ? `<p class="hint">Traffic on the main roads within a kilometre of the line: ${side.join(', ')}.</p>` : '');
  const modes = `<h4>How people travel</h4>${table(['Trips a day', 'Today', 'With it', 'Change'], X.modes.map(m => row([esc(m.name), people(T.trips[m.id] || 0), people(C.trips[m.id] || 0), `<b>${change((C.trips[m.id] || 0) - (T.trips[m.id] || 0))}</b>`])))}`;
  const who = q => row([esc(q.name) + `<small>${people(q.people)} people</small>`, hours(q.minutes_peak), hours(q.minutes_day), `<b>${q.per_person < 0 ? '−' : ''}${Math.abs(q.per_person * 60) < 90 ? Math.round(Math.abs(q.per_person * 60)) + ' s' : one(Math.abs(q.per_person)) + ' min'}</b>`]);
  const gains = `<h4>Who gains</h4>${table(['Hours saved', 'Peak hour', 'Day', 'Per person'], [who(g.all)].concat(head('By vehicle in the household', 4), g.groups.map(who), head('By home', 4), g.homes.map(who)))}<p class="hint">Time saved from door to door. The peak hour is the busiest hour of the morning. The figures for the day, and for each person a day, give every trip what that hour saves, so they are on the high side.</p>`;
  const traffic = `<h4>Traffic on main roads, morning peak hour</h4>${o.tiles([['Average speed', cell(T.kmh, C.kmh, v => v.toFixed(2) + ' km/h', true)], ['Kilometres driven', cell(T.veh_km, C.veh_km, people)], ['Hours spent driving', cell(T.veh_hours, C.veh_hours, people, false)]])}`;
  const fuels = [['petrol_l', 'Petrol', 'litres'], ['diesel_l', 'Diesel', 'litres'], ['gas_kg', 'Gas', 'kg']].filter(f => T.fuel[f[0]] || C.fuel[f[0]]);
  const B = busMore(C), co2 = `<h4>Carbon dioxide and fuel</h4>${o.tiles([['Carbon dioxide a day from cars, two-wheelers, autos and taxis', cell(T.co2_t, C.co2_t, v => nfi(v) + ' t', false)], ['Change', `<b class="num">${Math.abs(C.co2_t - T.co2_t) < 0.05 ? 'none' : sign(C.co2_t - T.co2_t) + one(Math.abs(C.co2_t - T.co2_t)) + ' t a day'}</b>`]].concat(
    B ? [['The buses themselves, if all ran on gas', `<b class="num">${sign(B.t)}${nfi(Math.abs(B.t))} t a day</b>`]] : []))}
    ${B ? `<p class="hint">The fleet would run ${people(B.km[1])} km a day, against ${people(B.km[0])} today. Electric buses give off nothing on the road. The carbon dioxide of the electricity they use is not counted here.</p>` : ''}
    <p class="hint">${fuels.map(f => `${f[1]}: ${nfi(T.fuel[f[0]])} to ${nfi(C.fuel[f[0]])} ${f[2]} a day`).join('. ')}.</p>`;
  return reach(C, o) + drive + roads + modes + gains + traffic + co2;
}
/* The same figures for the note, each with its value as plain text. */
function rows(C, o) {
  const T = X.today, d = C.drive[o.hub], to = (a, b, f) => (f(a) === f(b) ? f(b) : f(a) + ' to ' + f(b)), t = v => nfi(v) + ' t';
  const Q = C.reach, B = C.brings, N = Q && Q.new, by = k => WAYS.find(w => w[0] === k)[1];
  return [].concat(B ? [['It would bring', more(B)]] : [], N ? [[`Of the people it brings, with one job in ten of the area's within ${Q.within_min} minutes`, list(WAYS.map(([k, n]) => `${N[k] >= 100 ? people(N[k]) : 'almost nobody'} by ${n}`))]] : [],
    Q ? ['pt', 'car'].map(k => [`Residents with one job in ten of the area's within ${Q.within_min} minutes by ${by(k)}`, to(Q.all[k][0][0], Q.all[k][0][1], people)]) : [], d ? [[`Average peak drive to ${o.names(o.hub)}`, to(d.car[0], d.car[1], min1)]] : [], [['Residents whose drive to a job centre gets 10 minutes or more shorter', people(C.any.car)]],
    X.modes.filter(m => ['pt', 'car', 'tw'].includes(m.id)).map(m => [`Trips a day, ${m.name.toLowerCase()}`, to(T.trips[m.id], C.trips[m.id], people) + ` (${change(C.trips[m.id] - T.trips[m.id])})`]),
    [['Door-to-door time saved in the morning peak hour, all residents', hrs(C.gains.all.minutes_peak / 60) + ' hours'], ['Average speed on main roads, morning peak', to(T.kmh, C.kmh, v => v.toFixed(2) + ' km/h')],
      ['Carbon dioxide a day from cars, two-wheelers, autos and taxis', to(T.co2_t, C.co2_t, t)]], busMore(C) ? [['Carbon dioxide a day from the buses themselves, if all ran on gas', sign(busMore(C).t) + nfi(Math.abs(busMore(C).t)) + ' t']] : []);
}
const roadTable = C => [['Road', 'Vehicles an hour today', 'With it', 'Change'], C.lighter.concat(C.busier).map(r => [r[0], nfi(r[1]), nfi(r[2]), byPct(r[1], r[2])])];

/* One line on a project for the list of projects by date. */
function brief(kind, r, names) {
  const c = X.cases.find(q => q.key === r.case); if (!c) return '';
  if (c.beyond) return "It opens beyond the zones of this tool, where no trips are counted, so its gain is not shown here.";
  if (kind === 'plans') return `It would bring ${more(r)}.${Math.abs(c.hours) >= 1 ? ` The trips people make today would take about ${hrs(Math.abs(c.hours))} hours ${c.hours < 0 ? 'more' : 'less'} in the morning peak hour, all together.` : ''}`;
  if (kind === 'transit') return `${c.pt_trips >= 100 ? `About ${people(c.pt_trips)} more trips a day would go by public transport` : 'Trips by public transport would stay about the same'}${c.co2_t <= -1 ? `, and the carbon dioxide from private vehicles, autos and taxis would fall by ${nfi(-c.co2_t)} tonnes a day` : ''}.`;
  const [h, a, b] = c.most; return a - b >= 0.5 ? `The average peak drive to ${esc(names(h))} would go from ${one(a)} to ${one(b)} minutes.` : c.hours >= 1 ? `It would save people about ${hrs(c.hours)} hours in the morning peak hour, counted door to door.` : 'The drive to the job centres would stay about the same.';
}

// ---------------------------------------------------------------- the map
// a line sent as steps between its points, to five decimals
const lines = {};
function unpack(s) {
  if (lines[s]) return lines[s]; const p = [], at = [0, 0]; let i = 0;
  while (i < s.length) { for (const k of [0, 1]) { let v = 0, n = 0, b; do { b = s.charCodeAt(i++) - 63; v |= (b & 31) << n; n += 5; } while (b >= 32); at[k] += v & 1 ? ~(v >> 1) : v >> 1; } p.push([at[0] / 1e5, at[1] / 1e5]); }
  return lines[s] = p;
}
const bytes = b => Int8Array.from(atob(b), c => c.charCodeAt(0));
const saved = (C, hub, kind) => { const s = C.saved[hub]; if (!s) return null; const v = bytes(s[kind || 'car']); return i => v[i] / C.per_minute; };
/* The roads that change, wide where the change is large: what is 'pcu_h' (traffic) or 'co2_kg_km'. */
function draw(k, C, what) {
  const v = C.map[what], top = Math.max(...v.map(Math.abs), 1), unit = what === 'pcu_h' ? 'vehicles an hour' : 'kg of carbon dioxide an hour for each km', least = what === 'pcu_h' ? Math.max(25, C.noise) : 2;
  const on = v.map((x, i) => i).filter(i => Math.abs(v[i]) >= least).sort((a, b) => Math.abs(v[a]) - Math.abs(v[b]));
  for (const i of on) {
    const at = unpack(C.map.line[i]), w = 1.6 + 6 * Math.sqrt(Math.abs(v[i]) / top);
    k.L.polyline(at, { renderer: k.deco, color: '#ffffff', weight: w + 1.8, opacity: 0.85, interactive: false }).addTo(k.layer);
    k.L.polyline(at, { renderer: k.deco, color: v[i] > 0 ? BUSY : LIGHT, weight: w, opacity: 0.95, interactive: false }).addTo(k.layer);
    k.L.polyline(at, { renderer: k.svg, weight: Math.max(12, w + 6), opacity: 0 }).addTo(k.layer).bindTooltip(`<b>${esc(C.map.name[i] || 'Unnamed road')}</b><br>${sign(v[i])}${nfi(Math.abs(v[i]))} ${unit}`, { sticky: true });
  }
  return on.length;
}
// the same in words, for the printed note
const caption = (what, any, own) => (what === 'pcu_h' ? 'Change in morning-peak traffic' : 'Change in carbon dioxide from traffic') + (any ? `. Blue: ${what === 'pcu_h' ? 'lighter' : 'less'}. Orange: ${what === 'pcu_h' ? 'busier' : 'more'}.` : '. No road changes enough to draw.') + (own ? ' Black: what is switched on.' : '');
const legend = (what, any, own) => `<div class="t">${what === 'pcu_h' ? 'Change in morning-peak traffic' : 'Change in carbon dioxide from traffic'}</div>` + (any ? `<div class="row"><span class="sw" style="background:${LIGHT}"></span>${what === 'pcu_h' ? 'Lighter' : 'Less'}</div><div class="row"><span class="sw" style="background:${BUSY}"></span>${what === 'pcu_h' ? 'Busier' : 'More'}</div><div class="row muted">The wider the line, the larger the change</div>` : '<div class="row muted">No road changes enough to draw</div>') +
  (own ? `<div class="row"><svg width="22" height="8" aria-hidden="true"><path d="M2 4h18" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" fill="none"${own === 'sketch' ? ' stroke-dasharray="6 4"' : ''}/></svg>What is switched on</div>` : '');
/* The projects that are switched on, in ink: dashed where the line is only roughly drawn. */
function own(k, rows_) {
  let sketch = false, n = 0;
  for (const r of rows_) for (const at of r.lines) {
    n++; sketch = sketch || r.rough;
    k.L.polyline(at, { renderer: k.canvas, color: '#ffffff', weight: 7, opacity: 0.9, interactive: false }).addTo(k.layer);
    k.L.polyline(at, { renderer: k.canvas, color: INK, weight: 3.6, opacity: 1, dashArray: r.rough ? '8 6' : null, interactive: false }).addTo(k.layer);
  }
  return n ? (sketch ? 'sketch' : 'map') : '';
}
return { read, load, find, finding, settled, jobs, ease, busMore, sheet, rows, roadTable, brief, more, saved, draw, own, legend, caption, unpack, caseOf, plansOf, whose, list, one, min1, hrs, change, cell, PART, LIGHT, BUSY, INK, get data() { return X; } };
})();
