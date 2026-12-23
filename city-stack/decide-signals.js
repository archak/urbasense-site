/* Decision: what would retiming the signals on a corridor do? This page draws a published before-and-after: the drive
   end to end, the wait at each junction and the wait to cross on foot, with today's plans and with retimed plans. */
Decide.register({
  id: 'signals', group: 'roads', icon: 'signals', short: 'Retime signals', metro: false,
  title: 'What would retiming the signals do on this road?',
  blurb: 'One corridor, junction by junction: the drive, the waits and the time to cross on foot.',
  lead: { file: 'signals', pub: true, say(k, R) { const P = R.periods[0], t = P.travel_s[Object.keys(P.travel_s)[0]], ms = s => { s = Math.round(s); return Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s'; };
    return [`Retimed signals on ${k.esc(R.corridor.short)} would cut the ${k.esc(P.name.toLowerCase())} drive from ${ms(t[0])} to <b>${ms(t[1])}</b>.`, k.gradeOf(R)]; } },
  async run(k) {
    const { esc, nfi, L, state: st } = k;
    const R = await k.pub('signals'); if (!k.alive()) return;
    const C = R.corridor, J = C.junctions;
    st.per = st.per || R.periods[0].id; st.show = st.show || 'after';
    const X = k.ext, P0 = R.periods.find(p => p.id === st.per) || R.periods[0], P = X.period ? X.period(k, P0) : P0, full = X.full ? await X.full(k) : null; if (!k.alive()) return;
    const ms = s => { s = Math.round(s); return Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s'; }, clock = s => { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }, sec = v => nfi(v) + ' s';
    const dirs = Object.keys(P.travel_s), dirName = d => d.charAt(0).toUpperCase() + d.slice(1);
    k.inputs(`<p class="hint lead">${k.icon('signals', 16)} ${esc(C.name)}, ${esc(C.area)}: ${J.length} signals over ${(C.length_m / 1000).toFixed(1)} km. On an empty road the drive takes ${ms(C.free_drive_s)}.</p>
      <div class="fld"><div class="lbl">Time of day</div><div class="seg" id="sg-per">${R.periods.map(p => `<button data-p="${p.id}" aria-pressed="${p.id === P.id}">${esc(p.name)}<small>${esc(p.hour[0])} to ${esc(p.hour[1])}</small></button>`).join('')}</div></div>
      <div class="fld"><div class="lbl">Show on the map</div><div class="seg" id="sg-show"><button data-s="today" aria-pressed="${st.show === 'today'}">Today's signals</button><button data-s="after" aria-pressed="${st.show === 'after'}">Retimed signals</button></div></div>${X.inputs ? X.inputs(k, R, full) : ''}`);
    k.$$('#sg-per button').forEach(b => b.onclick = () => { st.per = b.dataset.p; k.rerender(); });
    k.$$('#sg-show button').forEach(b => b.onclick = () => { st.show = b.dataset.s; k.rerender(); });
    if (X.wire) X.wire(k, R, full);

    const provs = full ? X.provs(k, full) : R.prov, grade = k.gradeOf(full || R, provs), smp = grade === 'demo', why = (full || R).reliability.why;
    const saved = P.delay_person_h[0] - P.delay_person_h[1], per = esc(P.name.toLowerCase());
    const f = `In the ${per}, retimed signals would cut the drive along ${esc(C.short)} from ` + dirs.map(d => `<b>${ms(P.travel_s[d][0])} to ${ms(P.travel_s[d][1])}</b> ${d}`).join(' and from ') +
      `. The average wait at a signal would fall from ${sec(P.delay_s[0])} to <b>${sec(P.delay_s[1])}</b>` +
      (P.on_foot_wait_s[1] < P.on_foot_wait_s[0] ? `, and people crossing on foot would wait ${sec(P.on_foot_wait_s[1])} in place of ${sec(P.on_foot_wait_s[0])}.` : '.') +
      (smp ? ' The traffic counts are sample figures, so this shows what retiming does, not what this road would gain.' : '');
    const kp = dirs.map(d => [`Drive end to end, ${d}`, k.delta(P.travel_s[d][0], P.travel_s[d][1], clock, false) + ' <small>min</small>']).concat([
      ['Average wait at a signal', k.delta(P.delay_s[0], P.delay_s[1], sec, false)], ['Wait to cross on foot', k.delta(P.on_foot_wait_s[0], P.on_foot_wait_s[1], sec, false)],
      ['Longest queue', k.delta(P.queue95_max_m[0], P.queue95_max_m[1], v => nfi(v) + ' m', false)], ['Time saved by everyone on the road', `<b class="num">${nfi(saved)}</b> <small>person-hours each hour</small>`]]);
    const name = id => (J.find(j => j.id === id) || {}).name || id, max = Math.max(...P.junctions.map(j => j.delay_s[0]), 1);
    const GR = Object.assign({ F: '#6e1410' }, k.GRADE), pill = g => `<span class="grade" style="background:${GR[g] || k.NONE}">${esc(g)}</span>`;
    const rows = P.junctions.map(j => `<div class="hb2"><span class="n">${esc(name(j.id))}</span><span class="tr2"><i class="a" style="width:${Math.max(2, j.delay_s[0] / max * 100)}%"></i><i class="b" style="width:${Math.max(2, j.delay_s[1] / max * 100)}%"></i></span><span class="v num">${nfi(j.delay_s[0])} → <b>${nfi(j.delay_s[1])} s</b></span><span class="g">${pill(j.grade[0])}${pill(j.grade[1])}</span></div>`).join('');
    const worse = P.junctions.filter(j => j.delay_s[1] > j.delay_s[0] + 0.5), foot = P.junctions.filter(j => !j.foot_ok[1]);
    const more = X.detail ? X.detail(k, R, full, { P, smp }) : {};
    const note = { title: `Retiming the signals on ${C.name}, ${P.name.toLowerCase()}`, finding: k.plain(f), rows: kp.map(x => [k.plain(x[0]), k.plain(x[1])]),
      table: [['Junction', 'Wait today', 'Wait retimed', 'Grade today', 'Grade retimed'], P.junctions.map(j => [name(j.id), sec(j.delay_s[0]), sec(j.delay_s[1]), j.grade[0], j.grade[1]])],
      rel: k.REL[grade][0] + '. ' + why, sample: smp ? 'The traffic counts and today\'s signal timings are sample figures. The road and its junctions are real.' : null,
      basis: more.basis || `${J.length} signalled junctions on ${C.name} over ${(C.length_m / 1000).toFixed(1)} km, with the traffic of one hour in the ${P.name.toLowerCase()} (${P.hour[0]} to ${P.hour[1]}). The same traffic is put through today's signal plans and through retimed plans, and the waits are compared. Grades run from A (little wait) to F.`,
      limits: more.limits || 'The comparison holds the traffic fixed: it does not count drivers who would change route or time once the road runs faster. Retimed plans keep enough green for people to cross on foot. A gain on paper has to be confirmed by a trial on the road.' };
    k.out(k.finding(f) + k.tiles(kp) + `<h4>Wait at each junction, south to north</h4><div class="hbars2">${rows}</div>
      <p class="hint"><span class="key2 a"></span> today <span class="key2 b"></span> retimed. The two letters grade each junction today and retimed, from A (little wait) to F.${worse.length ? ` ${worse.length === 1 ? 'One junction waits' : worse.length + ' junctions wait'} a little longer so that the road as a whole moves better.` : ''}${foot.length ? ` At ${foot.length} junction${foot.length > 1 ? 's' : ''} the time to cross on foot is still too short.` : ' Every junction keeps enough time to cross on foot.'}</p>` +
      k.basis(provs) + (more.html || '') + k.checks(full ? full.checks : R.checks, 'Checks on this answer') + k.rel(grade, why) + k.actions(), k.plain(f), note);
    k.lead(R);

    // the map: the corridor and its junctions, coloured by grade
    k.zonesOff(); const w = st.show === 'today' ? 0 : 1, tipOpt = { sticky: true, direction: 'top', opacity: 1, offset: [0, -8] };
    L.polyline(C.path, { renderer: k.deco, color: '#ffffff', weight: 9, opacity: 0.95, interactive: false }).addTo(k.layer);
    L.polyline(C.path, { renderer: k.deco, color: '#0f1c2e', weight: 4.5, opacity: 1, interactive: false }).addTo(k.layer);
    J.forEach((j, i) => { const q = P.junctions.find(x => x.id === j.id); if (!q) return; const ll = [j.lat, j.lon];
      L.circleMarker(ll, { renderer: k.canvas, radius: 11, color: '#ffffff', weight: 2, fillColor: GR[q.grade[w]] || k.NONE, fillOpacity: 1, interactive: false }).addTo(k.layer);
      L.marker(ll, { interactive: false, keyboard: false, icon: L.divIcon({ className: '', html: `<span class="xgr">${esc(q.grade[w])}</span>`, iconSize: [0, 0], iconAnchor: [0, 0] }) }).addTo(k.layer);
      L.marker(ll, { interactive: false, keyboard: false, icon: L.divIcon({ className: '', html: `<span class="xlbl">${esc(j.name)}</span>`, iconSize: [0, 0], iconAnchor: i % 2 ? [-16, 8] : [-16, 22] }) }).addTo(k.layer);
      L.circleMarker(ll, { renderer: k.svg, radius: 14, stroke: false, fillOpacity: 0 }).bindTooltip(`<b>${esc(j.name)}</b><br>Wait ${sec(q.delay_s[0])} today, ${sec(q.delay_s[1])} retimed<br>Grade ${esc(q.grade[0])} today, ${esc(q.grade[1])} retimed<br>Longest queue ${nfi(q.queue_m[0])} m today, ${nfi(q.queue_m[1])} m retimed`, tipOpt).addTo(k.layer); });
    k.fit(L.latLngBounds(C.path).pad(0.35), 'sg-' + C.short);
    k.legend(`<div class="t">${esc(C.short)}, ${per}: ${w ? 'retimed signals' : 'today\'s signals'}${smp ? ' (sample counts)' : ''}</div><div class="row muted">Grade by average wait at the junction</div>` +
      ['A', 'B', 'C', 'D', 'E', 'F'].map((g, i) => `<div class="row"><span class="sw" style="background:${GR[g]};width:11px;border-radius:50%"></span>${g}${i === 0 ? '  little wait' : i === 5 ? '  longest wait' : ''}</div>`).join(''));
  }
});
