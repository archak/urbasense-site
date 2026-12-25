/* Decision: what would a change of fares, fuel prices, parking charges, bus service or the metro do to the way people travel? Each case was worked through the engine's travel model beforehand. */
Decide.register({
  id: 'demand', group: 'growth', icon: 'demand', short: 'Fares, fuel, parking',
  title: 'What would a fare, fuel or parking change do?',
  blurb: 'How many trips would move between car, two-wheeler, bus, train and metro.',
  lead: { file: 'demand', say(k, D) { const s = D.scenarios.find(x => x.id === 'fare_down_25'); if (!s) return null;
    return [`Bus and rail fares 25% lower would bring about <b>${k.people(Math.round(s.pt_trips_change))} more trips a day</b> by public transport.`, k.gradeOf(D)]; } },
  async run(k) {
    const { esc, nfi, people, state: st } = k;
    const D = await k.load('demand');
    if (!k.alive()) return;
    const S = D.scenarios, base = S.find(s => s.id === 'base') || S[0], others = S.filter(s => s !== base);
    if (!S.some(s => s.id === st.sc)) st.sc = (S.find(s => s.id === 'fare_down_25') || others[0] || base).id;
    const C = st.live || S.find(s => s.id === st.sc), v = C.vs_base || {};
    const X = k.ext, more = X.detail ? X.detail(k, D, C) : {};
    const sh = x => (100 * x).toFixed(1) + '%', sg = (x, d = 1) => (x > 0 ? '+' : x < 0 ? '−' : '±') + Math.abs(x).toFixed(d);
    const n = x => (x < 0 ? '−' : '+') + people(Math.abs(Math.round(x)));
    const moved = p => p == null || Math.abs(p) < 0.05 ? 'stay about the same' : (p < 0 ? 'fall ' : 'rise ') + Math.abs(p).toFixed(1) + '%';
    const L0 = base.levers || {};
    const kinds = [[`Bus service (today ${nfi(L0.bus_fleet || 0)} buses at ${L0.bus_kmh || 0} km/h)`, s => /^bus_\d/.test(s.id)], ['Fares and fuel', s => /^(fare|fuel)_/.test(s.id)],
      ['Parking', s => /parking/.test(s.id)], ['Metro', s => /metro/.test(s.id)]];
    const grouped = kinds.map(([g, f]) => [g, others.filter(f)]), rest = others.filter(s => !grouped.some(g => g[1].includes(s)));
    if (rest.length) grouped.push(['Other changes', rest]);
    k.inputs(`<p class="hint lead">${k.icon('demand', 16)} Pick a change. Each one was worked through the city's travel model beforehand: how many trips people make, where to, by which mode, and on which roads.</p>
      <label class="f">The change<select id="dm-sc">${st.live ? `<option value="" selected>${esc(C.name || 'Your own run')}</option>` : ''}${grouped.filter(g => g[1].length).map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(s => `<option value="${esc(s.id)}"${!st.live && s.id === st.sc ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>${X.inputs ? X.inputs(k, D) : ''}`);
    const sel = k.$('#dm-sc');
    if (sel) sel.onchange = () => { if (!sel.value) return; st.sc = sel.value; st.live = null; k.rerender(); };
    if (X.wire) X.wire(k, D);

    const dT = C.pt_trips_change || 0, ptB = base.trips_by_mode.pt || 1, sp0 = base.peak_hour.mean_speed_kmh, sp1 = C.peak_hour.mean_speed_kmh;
    const f = `${esc(C.name)}: public transport would carry <b>${people(Math.abs(Math.round(dT)))} ${dT < 0 ? 'fewer' : 'more'} trips a day</b>, ${sg(100 * dT / ptB)}% on today, and its share of all trips would go from ${sh(base.mode_share.pt)} to <b>${sh(C.mode_share.pt)}</b>. ` +
      `Car kilometres would ${moved(v.car_veh_km_pct)} and two-wheeler kilometres would ${moved(v.tw_veh_km_pct)}. The average road speed in the morning peak hour would go from ${sp0} to <b>${sp1} km/h</b>.`;
    const kp = [['Trips by public transport, change a day', `<b class="num">${n(dT)}</b> <small>${sg(100 * dT / ptB)}%</small>`],
      ['Public transport\'s share of trips', `<b class="num">${sh(C.mode_share.pt)}</b> <small>today ${sh(base.mode_share.pt)}</small>`],
      ['Car and two-wheeler kilometres a day', `<b class="num">${sg(v.car_veh_km_pct || 0)}%</b> <small>car, ${sg(v.tw_veh_km_pct || 0)}% two-wheeler</small>`],
      ['Average road speed, morning peak hour', `<b class="num">${sp1}</b> <small>km/h, today ${sp0}</small>`]];
    const rows = D.modes.map(m => { const a = base.trips_by_mode[m.id] || 0, b = C.trips_by_mode[m.id] || 0; return { name: m.name, a, b, d: b - a, sa: base.mode_share[m.id] || 0, sb: C.mode_share[m.id] || 0 }; });
    const modes = `<h4>Trips a day by mode</h4><div class="tblwrap"><table class="tbl"><thead><tr><th>Mode</th><th class="r">Today</th><th class="r">With the change</th><th class="r">Change</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.name)}</td><td class="r">${people(r.a)}<small>${sh(r.sa)}</small></td><td class="r">${people(r.b)}<small>${sh(r.sb)}</small></td><td class="r"><b>${n(r.d)}</b></td></tr>`).join('')}</tbody></table></div>`;
    const links = (C.top_links || []).filter(t => t.name);
    const roads = links.length ? `<h4>Main roads where morning-peak traffic changes most</h4><div class="tblwrap"><table class="tbl"><thead><tr><th>Road</th><th class="r">Today</th><th class="r">Change</th></tr></thead><tbody>${links.map(t => `<tr><td>${esc(t.name)}<small>${t.km} km, one direction${t.firm ? '' : ', within the noise'}</small></td><td class="r">${nfi(t.base_vol)}</td><td class="r"><b>${t.change < 0 ? '−' : '+'}${nfi(Math.abs(t.change))}</b></td></tr>`).join('')}</tbody></table></div>
      <p class="hint">Vehicles an hour in the morning peak, counted in car units: a two-wheeler counts as less than a car and a bus as more. A change smaller than about ${nfi(C.noise_pcu || 0)} an hour is within the model's noise.</p>` : '';
    const ownBus = s => s.buses || ((s.emissions || {}).day || {}).buses, busMore = ownBus(C) && ownBus(base) ? ownBus(C).co2_t_on_gas - ownBus(base).co2_t_on_gas : 0;
    const co2 = C.co2_t_day != null && v.co2_t_day != null ? `<p class="hint">Carbon dioxide from cars, two-wheelers, auto-rickshaws and taxis: ${nfi(Math.round(C.co2_t_day))} tonnes a day, ${sg(v.co2_t_day, 0)} tonnes (${sg(v.co2_pct || 0)}%) on today.${busMore >= 1 ? ` The added buses themselves would give off about ${nfi(Math.round(busMore))} tonnes a day if they ran on gas, and nothing on the road if electric.` : ''}</p>` : '';
    const T = D.parts && D.parts.length > 1 ? D.parts : null, Q = D.reach, tr = c => `<tr>${c.map((x, i) => `<td${i ? ' class="r"' : ''}>${x}</td>`).join('')}</tr>`, tab = (h, r) => `<div class="tblwrap"><table class="tbl"><thead><tr>${h.map((x, i) => `<th${i ? ' class="r"' : ''}>${x}</th>`).join('')}</tr></thead><tbody>${r.join('')}</tbody></table></div>`;
    const some = v => (v >= 100 ? people(v) : 'almost nobody'), WAYS = [['pt', 'By public transport'], ['tw', 'By two-wheeler'], ['car', 'By car']];
    const today = (Q ? `<h4>Who can reach jobs today</h4><p class="hint">Residents with one job in ten of the area's, about ${people(Q.many)}, within ${Q.within_min} minutes from door to door in the morning peak.</p>${tab(['Part of the area'].concat(WAYS.map(w => w[1])), [Q.all].concat(Q.parts.length > 1 ? Q.parts : []).map((e, i) => tr([`<b>${esc(i ? e.name : 'All')}</b><small>${people(e.residents)} people</small>`].concat(WAYS.map(w => some(e[w[0]][0]))))))}<p class="hint">A whole zone counts as soon as its middle is within the time, so read these as about.</p>` : '') +
      (T ? `<details class="fold"><summary>How people travel today in each part of the area</summary>${tab(['Part of the area', 'Trips a day'].concat(D.modes.map(m => esc(m.name))), T.map(p => tr([`<b>${esc(p.name)}</b>`, people(p.trips)].concat(D.modes.map(m => sh(p.mode_share[m.id] || 0))))))}<p class="hint">The model is set to published figures for ${esc(T[0].name)}. The other rows are what it works out from the same habits. <a href="#checks">See the checks</a>.</p></details>` : '');
    const lim = (D.limits || []).length ? `<details class="fold"><summary>What the model leaves out</summary><ul class="pts">${D.limits.map(t => `<li>${esc(t)}</li>`).join('')}</ul></details>` : '';
    const grade = k.gradeOf(D), why = D.reliability.why + (more.why || '');
    const basisText = `Trips that residents make on a working day between the ${D.zones.id.length} zones of ${CS.area.name}, on foot, by two-wheeler, car, auto-rickshaw or taxi, and by public transport, worked out for today and for each change. Population from the 2011 Census, public transport times from today's timetables, main roads from OpenStreetMap.`;
    const note = { title: 'Travel demand: ' + C.name, finding: k.plain(f), rows: kp.map(x => [k.plain(x[0]), k.plain(x[1])]),
      table: [['Mode', 'Today', 'With the change', 'Change'], rows.map(r => [r.name, people(r.a), people(r.b), n(r.d)])],
      rel: k.REL[grade][0] + '. ' + why, basis: more.basis || basisText, limits: (D.limits || []).join(' ') };
    k.out(k.finding(f) + k.tiles(kp) + modes + roads + co2 + today + k.basis(D.prov) + lim + (more.html || '') + k.checks(D.checks, 'Checks on this model') + k.rel(grade, why) + k.actions(), k.plain(f), note);
    k.lead(D);
    const at = new Map(D.zones.id.map((id, j) => [String(id), j]));
    const dz = i => { const j = at.get(String(k.Z[i].id)); return j == null ? null : 100 * (C.zones.pt_share[j] - base.zones.pt_share[j]); };
    k.paint({ title: 'Change in public transport\'s share of trips, points', breaks: [-2, -0.5, 0.5, 2, 5],
      labels: ['Falls 2 or more', 'Falls 0.5 to 2', 'Within 0.5 either way', 'Rises 0.5 to 2', 'Rises 2 to 5', 'Rises 5 or more'],
      cols: ['#93400a', '#f5a55b', '#e9edf2', '#bcd9f6', '#6aa8ee', '#1f5fb8'], val: dz,
      tip: (i, z) => { const j = at.get(String(z.id)); return CS.area.tip(z) + (j == null ? 'Not in the travel model' : `Public transport: ${sh(base.zones.pt_share[j])} of trips today, ${sh(C.zones.pt_share[j])} with the change`); } });
  }
});
