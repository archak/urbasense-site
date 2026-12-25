/* Decision: how fast are the buses really running? Measured from live bus positions the engine collects. */
Decide.register({
  id: 'buses', group: 'transit', icon: 'buses', short: 'Bus speeds',
  title: 'How fast are the buses really running?',
  blurb: 'Speeds measured from live bus positions, by time of day, ward and route.',
  lead: { file: 'busspeed', say(k, B) { const slow = (B.slots || []).slice().sort((a, b) => a.kmh - b.kmh)[0];
    return [`From ${k.esc(B.from)} to ${k.esc(B.to)} on ${k.esc(B.day.split(' ').slice(1, 3).join(' '))}, buses averaged <b>${B.city.kmh} km/h</b>, stops included${slow && B.slots.length > 2 ? `, and ${slow.kmh} km/h in the slowest half hour` : ''}.`, k.gradeOf(B)]; },
    show(k, B) { const all = (B.wards || []).filter(w => w.kmh != null).sort((a, b) => a.kmh - b.kmh), slow = all.slice(0, 5).map(w => [k.ward(w.id), w.kmh]); if (all.length < 6 || slow.some(w => !w[0])) return null;
      return { title: `The ${slow.length} wards with the slowest buses`, key: [['', 'Figures: average speed, stops included']], areas: slow.map(([w]) => ({ geom: w.geom, color: '#d9691a' })), names: slow.map(([w, v]) => ({ at: w.at, r: 0, html: `${k.esc(w.name)}<br><b>${v} km/h</b>` })) }; } },
  async run(k) {
    const { esc, nfi, pct, state: st } = k;
    const B = st.live || await k.load('busspeed');
    if (!k.alive()) return;
    const C = B.city, slots = B.slots || [], worst = slots.slice().sort((a, b) => a.kmh - b.kmh)[0], best = slots.slice().sort((a, b) => b.kmh - a.kmh)[0];
    const wards = (B.wards || []).filter(w => w.kmh != null), slowW = wards.slice(0, 6);
    st.tab = st.tab || 'time';
    const X = k.ext, more = X.detail ? X.detail(k, B) : {};
    k.inputs(`<p class="hint lead">${k.icon('buses', 16)} Each bus reports where it is every few minutes. Two reports from the same bus give a distance and a time, so a speed that already includes stops, signals and queues.</p>
      <div class="seg" id="bs-tab">${[['time', 'By time of day'], ['ward', 'By ward'], ['route', 'By route']].map(t => `<button data-t="${t[0]}" aria-pressed="${st.tab === t[0]}">${t[1]}</button>`).join('')}</div>${X.inputs ? X.inputs(k, B) : ''}`);
    k.$$('#bs-tab button').forEach(b => b.onclick = () => { st.tab = b.dataset.t; k.rerender(); });
    if (X.wire) X.wire(k, B);

    const span = `${esc(B.day)}, ${esc(B.from)} to ${esc(B.to)}`;
    const f = `On ${span}, buses in ${esc(CS.area.core)} ran at <b>${C.kmh} km/h</b> on average, stops included.` +
      (worst && best && slots.length > 2 ? ` They were slowest in the half hour from ${esc(worst.from)} at <b>${worst.kmh} km/h</b> and fastest from ${esc(best.from)} at ${best.kmh} km/h.` : '') +
      (slowW.length ? ` The slowest running is in ward${slowW.length > 1 ? 's' : ''} ${slowW.slice(0, 3).map(w => esc(w.id + ' ' + w.name)).join(', ')}.` : '');
    const kp = [['Average bus speed, stops included', `<b class="num">${C.kmh}</b> <small>km/h</small>`], ['Half of all running is between', `<b class="num">${C.q25} and ${C.q75}</b> <small>km/h</small>`],
      ['Running slower than 8 km/h', `<b class="num">${pct(C.share_under_8)}</b> <small>of readings</small>`], ['Buses seen, and speed readings', `<b class="num">${nfi(B.buses)}</b> <small>buses, ${nfi(B.pairs_city)} readings</small>`]];
    let body = '';
    if (st.tab === 'time') {
      body = slots.length ? `<h4>Bus speed through the day</h4>${CS.chart.bars({ title: 'Bus speed by half hour', labels: slots.map(s => s.from), vals: slots.map(s => s.kmh), lo: slots.map(s => s.q25), hi: slots.map(s => s.q75), unit: ' km/h', hot: i => slots[i] === worst, ref: [C.assumed_in_model, 'published average: ' + C.assumed_in_model + ' km/h'], tip: i => `(${nfi(slots[i].pairs)} readings from ${nfi(slots[i].buses)} buses)` })}
        <p class="hint">Bars show the average for each half hour. The thin line on each bar runs from the slower quarter to the faster quarter of readings.</p>` : '<p class="hint">Not enough readings yet to split by time of day.</p>';
    } else if (st.tab === 'ward') {
      body = `<h4>Wards where buses run slowest</h4>` + k.bars(wards.slice(0, 10).map(w => [w.id + ' ' + w.name, w.kmh, w.kmh + ' km/h']), Math.max(...wards.map(w => w.kmh), 1)).replace('class="hbars"', 'class="hbars warm"') +
        `<p class="hint">${wards.length} of ${(B.wards || []).length} wards had enough readings. The map colours each electoral ward by the speed measured inside it.</p>`;
    } else {
      const rows = B.routes_slowest || [];
      body = `<h4>Slowest routes</h4><div class="tblwrap"><table class="tbl"><thead><tr><th>Route</th><th>Seen between</th><th class="r">km/h</th><th class="r">Readings</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${esc(r.route.replace('_', ' '))}</b></td><td>${esc(r.seen_between || '')}</td><td class="r">${r.kmh}</td><td class="r">${nfi(r.pairs)}</td></tr>`).join('')}</tbody></table></div>
        <p class="hint">${nfi(B.routes_measured)} routes had ${25} readings or more. Route numbers are the feed's own identifiers; the public route number is not in the open feed.</p>`;
    }
    const grade = k.gradeOf(B), why = B.reliability.why + (more.why || '');
    const checks = k.checks(B.checks, 'Checks on this measurement');
    const note = { title: 'Bus speeds measured from the live feed, ' + B.day, finding: k.plain(f), rows: kp.map(x => [k.plain(x[0]), k.plain(x[1])]),
      list: ['Wards where buses run slowest', slowW.map(w => [w.id + ' ' + w.name, w.kmh + ' km/h'])], rel: k.REL[grade][0] + '. ' + why,
      basis: more.basis || `Positions of ${nfi(B.buses)} buses collected from the open live feed on ${B.day} between ${B.from} and ${B.to} (${nfi(B.fixes)} positions). A speed reading comes from two successive positions of one bus. Buses waiting at a terminus are left out.`,
      limits: 'One day of readings from an unofficial feed. Speeds are running speeds including stops, not timetable speeds. Wards and routes with few readings are not shown. The feed carries BEST and neighbouring operators; only readings inside ' + CS.area.core + ' are counted.' };
    k.out(k.finding(f) + k.tiles(kp) + body + CS.area.only() + k.basis(B.prov) + (more.html || '') + checks + k.rel(grade, why) + k.actions(), k.plain(f), note);
    k.lead(B);
    k.paint({ title: 'Measured bus speed, km/h, ' + B.from + ' to ' + B.to, breaks: [0, 8, 11, 14, 18], none: true,
      labels: ['Too few readings', 'Under 8', '8 to 11', '11 to 14', '14 to 18', '18 and over'], cols: [k.NONE, '#93400a', '#d9691a', '#f5a55b', '#bcd9f6', '#3f8fe8'],
      val: i => !B.zones[i] ? null : B.zones[i][0] == null ? -1 : B.zones[i][0],
      tip: (i, z) => `${CS.area.tip(z)}${B.zones[i][0] == null ? 'Too few readings (' + B.zones[i][1] + ')' : B.zones[i][0] + ' km/h from ' + nfi(B.zones[i][1]) + ' readings'}` });
  }
});
