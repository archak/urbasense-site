/* Decision: how many people ride each line? Riders a day on every train and metro line and every bus operator, worked out
   from the trips people make and the way that costs each trip least, and set beside what the operators publish. */
Decide.register({
  id: 'riders', group: 'transit', icon: 'riders', short: 'Riders',
  title: 'How many people ride each line?',
  blurb: 'Riders a day on each train and metro line and each bus operator, beside what the operators publish.',
  lead: { file: 'ridership', pub: true, say(k, R) { return [`On a working day people here make about <b>${k.people(R.rides_day)} rides</b> by train, metro and bus, ${R.rides_a_trip.toFixed(1)} for each trip.`, k.gradeOf(R)]; } },
  async run(k) {
    const { esc, nfi, people, L, D } = k, load = f => k.pub(f).catch(() => null);
    const [R, P, rail] = await Promise.all([k.pub('ridership'), load('published'), D.rail ? D.rail : k.load('rail').catch(() => null)]); if (!k.alive()) return;
    const NAME = { rail: 'suburban train', metro: 'metro', bus: 'bus' }, COL = { rail: '#24589f', metro: '#f0562b', bus: '#12a06a' }, kinds = Object.keys(NAME).filter(q => R.by_kind[q] > 0);
    const tests = P ? P.rows.filter(r => r.kind === 'riders') : [], judged = tests.filter(r => r.verdict === 'near' || r.verdict === 'off'), near = judged.filter(r => r.verdict === 'near').length;
    const miss = judged.filter(r => r.verdict === 'off').sort((a, b) => Math.abs(b.off) - Math.abs(a.off)), all = miss.length && (miss.every(r => r.off > 0) ? 'too high' : miss.every(r => r.off < 0) ? 'too low' : ''), list = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '';
    const f = `On a working day people of ${esc(CS.area.name)} make about <b>${people(R.rides_day)} rides</b>: ${list(kinds.map(q => `${people(R.by_kind[q])} by ${NAME[q]}`))}.` +
      (judged.length ? ` <b>${near} of ${judged.length}</b> of the operators' own figures are met${all ? `; the other ${miss.length} come out ${all} here` : ''}. Use this to compare lines, not to quote a line's riders.` : '');
    const kp = kinds.map(q => [`Rides by ${NAME[q]}, a day`, `<b class="num">${people(R.by_kind[q])}</b> <small>(${Math.round(100 * R.by_kind[q] / R.rides_day)}% of all)</small>`]).concat([['Rides for each trip', `<b class="num">${R.rides_a_trip.toFixed(2)}</b>`]]);
    const busy = e => (e.busiest ? `${esc(e.busiest.from)} to ${esc(e.busiest.to)}, ${people(e.busiest.people_h)} an hour` : '');
    const lines = R.lines.filter(e => e.rides_day >= 1000).sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || b.rides_day - a.rides_day), most = Math.max(...lines.map(e => e.rides_day));
    const table = `<h4>By line and operator</h4><div class="tblwrap"><table class="tbl"><thead><tr><th>Line, and its busiest stretch in the morning peak hour</th><th class="r">Rides a day</th></tr></thead><tbody>${kinds.map(q => `<tr><td colspan="2" class="grp">${esc(k.cap(NAME[q]))}</td></tr>` + lines.filter(e => e.kind === q).map(e =>
      `<tr><td><b>${esc(e.name)}</b>${busy(e) ? `<small>${busy(e)}</small>` : ''}<i class="ri" style="width:${Math.max(2, 100 * e.rides_day / most).toFixed(1)}%;background:${COL[q]}"></i></td><td class="r"><b class="num">${people(e.rides_day)}</b></td></tr>`).join('')).join('')}</tbody></table></div><p class="hint">Bus riders are counted for each operator as a whole.</p>`;
    const S = R.stations.slice(0, 10), stations = S.length ? `<h4>Busiest stations</h4><p class="hint">People who get on there in a day, changes between lines included.</p>` + k.bars(S.map(s => [s.name, s.on_day, people(s.on_day)]), S[0].on_day) : '';
    const beside = tests.length ? `<h4>Beside the operators' own figures</h4><p class="hint">Near means within ${k.pct(P.near.riders)}. Nothing here was set by these figures.</p>${CS.beside.table(tests, true)}` : '';
    const ahead = R.planned_held ? `<h4>Planned lines</h4><div class="nocase"><p>${esc(R.planned_held)}</p><p style="margin:0">What each planned line does to travel time and to the jobs people can reach is under <a href="#plan">Test a plan</a>.</p></div>`
      : R.planned.length ? `<h4>Planned lines, each on today's network</h4><div class="tblwrap"><table class="tbl"><thead><tr><th>Line</th><th class="r">Rides a day</th><th>Busiest stretch</th></tr></thead><tbody>${R.planned.map(e => `<tr><td><b>${esc(e.name)}</b></td><td class="r"><b class="num">${e.rides_day == null ? '' : people(e.rides_day)}</b></td><td>${e.why_not ? esc(e.why_not) : busy(e)}</td></tr>`).join('')}</tbody></table></div>` : '';
    const lim = `<details class="fold"><summary>What the count leaves out</summary><ul class="pts">${R.limits.map(t => `<li>${esc(t)}</li>`).join('')}</ul></details>`, grade = k.gradeOf(R), why = R.reliability.why;
    const note = { title: 'Riders by line', finding: k.plain(f), rows: kp.map(x => [k.plain(x[0]), k.plain(x[1])]),
      table: [['Line or operator', 'Rides a day', 'Published'], lines.map(e => [e.name, people(e.rides_day), '']).concat(tests.map(r => [r.what, CS.beside.tool(r), `${CS.beside.say(r)} (${r.by}): ${CS.beside.word(r).toLowerCase()}`]))],
      rel: k.REL[grade][0] + '. ' + why, basis: 'Trips by public transport on a working day, each put on the way by train, metro and bus that costs least in time and fare together, from today\'s timetables.', limits: R.limits.join(' ') };
    k.out(k.finding(f) + k.tiles(kp) + (beside || '') + table + stations + ahead + k.basis(R.prov) + lim + k.checks(R.checks) + k.rel(grade, why) + k.actions(), k.plain(f), note);
    k.lead(R);

    // the map: the railways and the open metro lines, and the busiest stations by how many people get on
    k.zonesOff(); k.cityView(); if (!k.map) return;
    if (rail) for (const id in rail.lines) for (const c of rail.lines[id]) { L.polyline(c, { renderer: k.deco, color: '#ffffff', weight: 6, opacity: 0.9, interactive: false }).addTo(k.layer); L.polyline(c, { renderer: k.deco, color: (rail.colors || {})[id] || COL.rail, weight: 3.4, interactive: false }).addTo(k.layer); }
    const phone = matchMedia('(max-width:820px)').matches, size = v => (phone ? 1.5 + 9.5 * Math.sqrt(v / R.stations[0].on_day) : 3 + 17 * Math.sqrt(v / R.stations[0].on_day)), tip = { direction: 'top', opacity: 1, offset: [0, -4], sticky: true };
    R.stations.slice().sort((a, b) => b.on_day - a.on_day).forEach(s => L.circleMarker([s.lat, s.lon], { renderer: k.svg, radius: size(s.on_day), color: '#0f1c2e', weight: phone ? 1.3 : 1.8, fillColor: '#0f1c2e', fillOpacity: 0.2 }).bindTooltip(`<b>${esc(s.name)}</b><br>${people(s.on_day)} people get on in a day`, tip).addTo(k.layer));
    const dot = v => `<span class="sw" style="width:${2 * size(v)}px;height:${2 * size(v)}px;border-radius:50%;background:rgba(15,28,46,.2);box-shadow:inset 0 0 0 1.8px #0f1c2e"></span>`, big = R.stations[0].on_day, step = big >= 2e5 ? [2e5, 5e4] : [big, big / 4];
    k.legend(`<div class="t">Busiest ${R.stations.length} stations</div>${step.map(v => `<div class="row">${dot(v)}${people(v)} get on in a day</div>`).join('')}${rail ? Object.keys(rail.lines).map(id => `<div class="row"><span class="sw" style="height:4px;background:${(rail.colors || {})[id] || COL.rail}"></span>${esc(id)} line</div>`).join('') : ''}<div class="row muted">Other lines: open metro</div>`);
  }
});
