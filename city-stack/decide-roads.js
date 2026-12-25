/* Decision: car or public transport, which is faster to the job centres? Distances come from the open road map.
   Driving times come from the service the data file credits (R.credit), whose name is shown beside them; a time of day without
   an answer from it uses sample figures in its format. With no credit in the file, no name is shown. */
Decide.register({
  id: 'roads', group: 'roads', icon: 'roads', short: 'Car or transit',
  title: 'Car or public transport: which is faster?',
  blurb: 'Door-to-door times to each job centre by car, beside the same trip by bus, train and metro.',
  lead: { file: 'roads', say(k, R) { const h = R.hubs.findIndex(x => x.id === 'BKC'), P = R.periods.find(p => p.id === 'am'); if (h < 0 || !P) return null;
    const grade = k.gradeOf(R, P.prov || R.prov), on = k.Z.map((z, i) => i).filter(i => P.car_min[i] && R.pt_min[i]), all = on.reduce((s, i) => s + k.pop[i], 0), avg = M => k.nfi(on.reduce((s, i) => s + M[i][h] * k.pop[i], 0) / all);
    return [`In the morning peak a car${on.length < k.Z.length ? ` from ${k.esc(CS.area.core)}` : ''} takes <b>${avg(P.car_min)} minutes</b> to BKC against ${avg(R.pt_min)} by public transport${R.credit && grade !== 'demo' ? ` (driving time: <span class="credit-name" translate="no">${k.esc(R.credit)}</span>)` : ''}.`, grade]; } },
  async run(k) {
    const { esc, nfi, pct, people, state: st, pop } = k;
    const R = await k.load('roads'); if (!k.alive()) return;
    // the drives are known for one part of the area: the zones without one are left out of every figure
    const on = k.Z.map((z, i) => i).filter(i => R.free_min[i] && R.pt_min[i]), Z = on.map(i => k.Z[i]), sum = f => on.reduce((s, i) => s + f(i), 0), tot = sum(i => pop[i]);
    st.hub = st.hub || 'BKC'; st.per = st.per || 'am'; st.map = st.map || 'gap';
    const h = Math.max(0, R.hubs.findIndex(x => x.id === st.hub)), P = R.periods.find(p => p.id === st.per) || R.periods[0], hub = esc(R.hubs[h].name);
    k.pickHub('rd-hub', R.hubs, st.hub, v => { st.hub = v; k.rerender(); });
    k.inputs(`<label class="f">Time of day<select id="rd-per">${R.periods.map(p => `<option value="${p.id}"${p.id === st.per ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label>
      <div class="fld"><div class="lbl">Colour the map by</div><div class="seg" id="rd-map"><button data-m="gap" aria-pressed="${st.map === 'gap'}">Transit against car</button><button data-m="lost" aria-pressed="${st.map === 'lost'}">Minutes lost to traffic</button></div></div>`);
    k.$('#rd-per').onchange = e => { st.per = e.target.value; k.rerender(); };
    k.$$('#rd-map button').forEach(b => b.onclick = () => { st.map = b.dataset.m; k.rerender(); });

    const at = M => k.Z.map((z, i) => (M[i] ? M[i][h] : null)), free = at(R.free_min), car = at(P.car_min), pt = at(R.pt_min), less = (a, b) => a.map((v, i) => (v == null || b[i] == null ? null : v - b[i]));
    const avg = a => sum(i => a[i] * pop[i]) / tot, lost = less(car, free), gap = less(pt, car);
    const ptWins = sum(i => (gap[i] <= 0 ? pop[i] : 0)), close = sum(i => (gap[i] > 0 && gap[i] <= 10 ? pop[i] : 0));
    const by = {};
    on.forEach(i => { const z = k.Z[i], w = by[z.ward] = by[z.ward] || { p: 0, l: 0, g: 0 }; w.p += pop[i]; w.l += lost[i] * pop[i]; w.g += gap[i] * pop[i]; });
    const wards = Object.entries(by).map(([id, w]) => ({ id, name: CS.area.part(id), lost: w.l / w.p, gap: w.g / w.p }));
    const topLost = wards.slice().sort((a, b) => b.lost - a.lost).slice(0, 6), per = esc(P.label.toLowerCase());
    const f = `In the ${per} the average car trip ${Z.length < k.Z.length ? `from ${esc(CS.area.core)} ` : ''}to ${hub} takes <b>${nfi(avg(car))} minutes</b> door to door, ${nfi(avg(lost))} minutes more than on empty roads. Public transport takes <b>${nfi(avg(pt))} minutes</b>. ` +
      (ptWins > 5000 ? `It is already the faster way for <b>${people(ptWins)} residents</b> (${pct(ptWins / tot)})` : `It is not yet faster than the car from any part of the city`) +
      (close > 5000 ? `, and within 10 minutes of the car for another ${people(close)}.` : '.');
    const kp = [['By car on empty roads', `<b class="num">${nfi(avg(free))}</b> <small>min</small>`], ['By car, ' + per, `<b class="num">${nfi(avg(car))}</b> <small>min</small>`],
      ['By public transport, morning peak', `<b class="num">${nfi(avg(pt))}</b> <small>min</small>`], ['Residents for whom transit is faster', `<b class="num">${people(ptWins)}</b> <small>${pct(ptWins / tot)}</small>`]];
    const far = Z.length < k.Z.length ? CS.area.only() : '';
    const X = k.ext, provs = X.provs ? X.provs(k, R, P) : P.prov || R.prov;
    const credit = R.credit ? `<span class="credit-name" translate="no">${esc(R.credit)}</span>` : '';
    const grade = k.gradeOf(R, provs), smp = grade === 'demo', why = R.reliability.why, more = X.detail ? X.detail(k, R, { smp, Z }) : {};
    const note = { title: `Car and public transport to ${R.hubs[h].name}, ${P.label.toLowerCase()}`, finding: k.plain(f), rows: kp.map(x => [k.plain(x[0]), k.plain(x[1])]),
      list: ['Wards that lose most time to traffic on this trip', topLost.map(w => [w.name, nfi(w.lost) + ' min'])], rel: k.REL[grade][0] + '. ' + why,
      sample: smp ? 'Road times with traffic are sample figures in the format of a traffic data service. Distances are real.' : null,
      basis: more.basis || `Road distance from the centre of each of ${Z.length} electoral wards to the job centre, on the open road map. ${smp ? `Times with traffic are sample figures by hour of day.${R.credit ? ` Times on empty roads are from ${R.credit}.` : ''}` : `Times with traffic are from ${R.credit || 'a traffic data service'} for a typical working day.`} Time to park and walk is added to every car trip. Public transport times are door to door from the bus, rail and metro timetables.`,
      limits: 'Car times do not include the cost of the trip or the chance of finding parking. Public transport times are for the morning peak whatever period is chosen for the car. Population is from Census 2011.' };
    k.out(k.finding(f) + k.tiles(kp) + (credit ? `<p class="hint">Driving times${smp ? ' on empty roads' : ''}: ${credit}</p>` : '') + `<h4>Wards that lose most time to traffic on this trip</h4>` +
      k.bars(topLost.map(w => [w.name, w.lost, nfi(w.lost) + ' min']), Math.max(topLost[0].lost, 1)).replace('class="hbars"', 'class="hbars warm"') +
      far + k.basis(provs) + (more.html || '') + k.checks(R.checks) + k.rel(grade, why) + k.actions(), k.plain(f), note);
    k.lead(R);
    const tip = (i, z) => `${CS.area.tip(z)}Car ${car[i]} min (${free[i]} on empty roads) · transit ${pt[i]} min`;
    if (st.map === 'gap') k.paint({ title: `To ${R.hubs[h].name}, ${P.label.toLowerCase()}: transit minus car, minutes`, breaks: [-10, 0, 10, 20],
      labels: ['Transit faster by 10 or more', 'Transit faster', 'Car faster by up to 10', 'Car faster by 10 to 20', 'Car faster by 20 or more'],
      cols: ['#1c62bd', '#8dbdf2', '#fbd9b5', '#f5a55b', '#93400a'], val: i => gap[i] == null ? null : gap[i] <= -10 ? -11 : gap[i] <= 0 ? -5 : gap[i], tip, credit: credit && !smp ? `Driving times: ${credit}` : '' });
    else k.paint({ title: `Minutes lost to traffic on the drive to ${R.hubs[h].name}`, breaks: [5, 10, 20, 30], labels: ['Under 5', '5 to 10', '10 to 20', '20 to 30', '30 and over'], cols: k.NEED, val: i => lost[i], tip, credit: credit && !smp ? `Driving times: ${credit}` : '' });
  }
});
