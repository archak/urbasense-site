/* Decision: where should road-safety work start? Two views of one question.
   Police report: the corridors and junctions the Traffic Police report names, placed on the road map. Published figures.
   Every stretch screened: crash records tested against the Ministry's black-spot definition and ranked by how far each
   stretch exceeds roads of its kind. Runs on supplied records, and on sample records fitted to the published totals until then. */
Decide.register({
  id: 'safety', group: 'roads', icon: 'safety', short: 'Road safety', metro: false,
  title: 'Where should road-safety work start?',
  blurb: 'The corridors and junctions with most road deaths, and a check of every stretch of main road.',
  lead: { file: 'safety', say(k, S) { const P = S.published, n = P.junctions.filter(j => j.meets).length;
    return [`<b>${k.nfi(P.deaths)} people</b> were killed on the city's roads from ${P.years[0]} to ${P.years[P.years.length - 1]}${n ? `, and ${n} junction${n > 1 ? 's' : ''} had ${S.rule.deaths} or more deaths${n > 1 ? ' each' : ''}` : ''}.`, k.gradeOf(P)]; },
    show(k, S) { const P = S.published, all = P.junctions.filter(j => j.meets).sort((a, b) => b.deaths - a.deaths), J = all.filter(j => j.lat != null), lost = all.length - J.length; if (!J.length) return null;
      return { title: `Junctions with ${S.rule.deaths} or more deaths, ${P.years[0]} to ${P.years[P.years.length - 1]}`, key: lost ? [['', `${lost} more not found on the map`]] : [], dots: J.map(j => ({ at: [j.lat, j.lon], r: 6, color: '#b3261e' })), names: J.map(j => ({ at: [j.lat, j.lon], r: 6, html: `${k.esc(j.name)}<br><b>${j.deaths} killed</b>` })) }; } },
  async run(k) {
    const { esc, nfi, pct, state: st, L } = k;
    const S = await k.load('safety'); if (!k.alive()) return;
    const P = S.published, C = S.screen, yrs = `${P.years[0]} to ${P.years[P.years.length - 1]}`, smp = k.gradeOf(C, C.prov) === 'demo';
    st.view = st.view || 'pub';
    k.inputs(`<div class="seg" id="sf-view"><button data-v="pub" aria-pressed="${st.view === 'pub'}">Police report<small>published figures</small></button><button data-v="scr" aria-pressed="${st.view === 'scr'}">Every stretch screened<small>${smp ? 'sample crash records' : 'crash records supplied'}</small></button></div>`);
    k.$$('#sf-view button').forEach(b => b.onclick = () => { st.view = b.dataset.v; k.rerender(); });

    // ---- shared drawing: shapes go on canvas so the note's map carries them; clear shapes on top take the pointer
    const RAMP = ['#f2b36b', '#e07a1f', '#b8371b', '#6e1410'], NAVY = '#0d1b2e', RED = '#b3261e', GREY = '#8794a5';
    const ph = window.matchMedia('(max-width:820px)').matches, zf = ph ? 0.62 : 1;   // a phone's map is small: smaller marks, no number tags at city scale
    const cls = (v, br) => { let c = 0; while (c < br.length && v >= br[c]) c++; return c; };
    const fx = v => (Math.round(v * 10) / 10).toLocaleString('en-IN'), f1 = v => v.toFixed(1);
    const tipOpt = { sticky: true, direction: 'top', opacity: 1, offset: [0, -6] };
    const dot = (ll, r, fill, o) => L.circleMarker(ll, Object.assign({ renderer: k.canvas, radius: r, color: '#ffffff', weight: 1.2, fillColor: fill, fillOpacity: 0.95, interactive: false }, o || {})).addTo(k.layer);
    const hit = (ll, r, html, fn) => { const m = L.circleMarker(ll, { renderer: k.svg, radius: r, stroke: false, fillOpacity: 0 }).bindTooltip(html, tipOpt).addTo(k.layer); if (fn) m.on('click', fn); };
    const road = (lines, color, w) => { L.polyline(lines, { renderer: k.deco, color: '#ffffff', weight: w + 3, opacity: 0.9, interactive: false }).addTo(k.layer); L.polyline(lines, { renderer: k.deco, color, weight: w, opacity: 1, interactive: false }).addTo(k.layer); };
    const tag = (ll, text) => L.marker(ll, { interactive: false, keyboard: false, icon: L.divIcon({ className: '', html: `<span class="xlbl">${text}</span>`, iconSize: [0, 0], iconAnchor: [-9, 22] }) }).addTo(k.layer);
    const sw = (c, kind) => `<span class="sw" style="background:${c};${kind === 'line' ? 'height:4px;border:0;' : kind === 'dot' ? 'width:11px;border-radius:50%;' : kind === 'ring' ? `width:11px;border-radius:50%;box-shadow:0 0 0 2px ${RED};margin:0 3px 0 2px;` : ''}"></span>`;
    const rows = (sel, fn) => k.$$(sel + ' tbody tr[tabindex]').forEach(tr => { const go = () => fn(+tr.dataset.i); tr.onclick = go; tr.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }; });
    const tile = T => T.map(t => [t[0], `<b class="num">${t[1]}</b>${t[2] ? ` <small>${t[2]}</small>` : ''}`]), nrow = T => T.map(t => [t[0], t[1] + (t[2] ? ` (${t[2]})` : '')]);
    const back = id => `<div class="chips"><button class="chip" id="${id}">Back to the whole city</button></div>`;
    k.zonesOff();

    if (st.view === 'pub') {
      // ------------------------------------------------------------ what the police report shows
      const J = P.junctions, big = J.filter(j => j.meets), corr = P.corridors.slice().sort((a, b) => b.per_km - a.per_km);
      const cd = P.corridors.reduce((s, c) => s + c.deaths, 0), ckm = P.corridors.reduce((s, c) => s + c.km, 0), ry = P.report_year, kr = P.killed[ry], kprev = P.killed[ry - 1];
      const vul = P.users.filter(u => /Pedestrian|Two-wheeler|Cyclist/.test(u[0])).reduce((s, u) => s + u[1], 0), heavy = P.struck_by.filter(x => /heavy/i.test(x[0])).reduce((s, x) => s + x[1], 0), bus = (P.struck_by.find(x => x[0] === 'Bus') || [0, 0])[1];
      if (st.j != null && (!J[st.j] || J[st.j].lat == null)) st.j = null;
      const f = `<b>${nfi(P.deaths)} people</b> were killed on the city's roads from ${yrs}. The ${P.corridors.length} corridors the Traffic Police report names saw <b>${nfi(cd)} of those deaths (${pct(cd / P.deaths)})</b> on about ${nfi(ckm)} km of road. ` +
        (big.length ? `<b>${big.length} junction${big.length > 1 ? 's' : ''}</b> had ${S.rule.deaths} or more deaths each, the Ministry's threshold for a black spot.` : `No junction reached ${S.rule.deaths} deaths, the Ministry's threshold for a black spot.`);
      const T = [[`Killed on the roads, ${yrs}`, nfi(P.deaths)], [`Killed in ${ry}`, nfi(kr), `${nfi(kprev)} in ${ry - 1}`],
        [`On foot, on a two-wheeler or cycling, of those killed in ${ry}`, pct(vul / kr)], [`Junctions with ${S.rule.deaths} or more deaths`, String(big.length), `of ${J.length} named`]], kp = tile(T);
      const cb = k.bars(corr.slice(0, 8).map(c => [`${c.name} · ${c.deaths} deaths${c.match === 'none' ? ' · not drawn' : ''}`, c.per_km, `${f1(c.per_km)} per km`]), corr[0].per_km).replace('class="hbars"', 'class="hbars warm stack"');
      const off = P.corridors.filter(c => c.match === 'none').map(c => c.name);
      const ctab = `<details class="fold"><summary>All ${P.corridors.length} corridors</summary><div class="tblwrap" style="margin-top:8px"><table class="tbl"><thead><tr><th>Corridor</th><th class="r">km</th><th class="r">Deaths</th><th class="r">Per km</th></tr></thead><tbody>${P.corridors.map(c => `<tr><td><b>${esc(c.name)}</b>${c.match === 'none' ? '<small>not drawn: the report\'s wording does not pin the road down on the map</small>' : c.match === 'partial' ? '<small>drawn in part</small>' : ''}${c.note ? `<small>${esc(c.note)}</small>` : ''}</td><td class="r num">${c.km}</td><td class="r num">${c.deaths}</td><td class="r num">${f1(c.per_km)}</td></tr>`).join('')}</tbody></table></div></details>`;
      const nj = st.all ? J.length : Math.min(8, J.length);
      const jt = `<div class="tblwrap"><table class="tbl" id="sf-j"><thead><tr><th>#</th><th>Junction</th><th class="r">Deaths</th></tr></thead><tbody>${J.slice(0, nj).map((j, i) => `<tr data-i="${i}" class="${st.j === i ? 'sel' : ''}"${j.lat != null ? ' tabindex="0"' : ''}><td class="num">${i + 1}</td><td><b>${esc(j.name)}</b>${j.meets ? ' <span class="pill bad">black spot</span>' : ''}${j.lat == null ? '<small>not found on the map</small>' : j.approx ? '<small>placed from the neighbourhood\'s name, so the marker can be a block off</small>' : ''}</td><td class="r num">${j.deaths}</td></tr>`).join('')}</tbody></table></div>
        <div class="chips">${J.length > 8 ? `<button class="chip" id="sf-all">${st.all ? 'Show the first 8' : `Show all ${J.length}`}</button>` : ''}${st.j != null ? '<button class="chip" id="sf-clr">Back to the whole city</button>' : ''}</div>`;
      const ub = k.bars(P.users.filter(u => u[1] > 0).map(u => [u[0], u[1], `${nfi(u[1])} · ${pct(u[1] / kr)}`]), Math.max(...P.users.map(u => u[1]), 1)).replace('class="hbars"', 'class="hbars alt stack"');
      const why = P.reliability.why, use = 'The counts can be quoted as they stand. Confirm a junction\'s position on site before work is ordered.';
      const note = { title: `Road deaths by corridor and junction, ${yrs}`, finding: k.plain(f),
        rows: nrow(T).concat(big.length ? [['They are', big.map(j => `${j.name} (${j.deaths})`).join('; ')]] : []),
        table: [['Corridor', 'Length, km', `Deaths, ${yrs}`, 'Deaths per km'], P.corridors.map(c => [c.name, c.km, c.deaths, f1(c.per_km)])], rel: k.REL.good[0] + '. ' + why + ' ' + use,
        basis: `Deaths by corridor and by junction are from the Mumbai Road Safety Annual Report ${ry} of the Mumbai Traffic Police, for ${yrs} together. Deaths by year are from Road Accidents in India (Ministry of Road Transport and Highways), with the report's own count for ${ry}. Corridors are drawn by matching the report's road names to OpenStreetMap. Junctions are placed where the two named roads meet, or by a place search. ${S.rule.text}`,
        limits: `The report names only the corridors and junctions with most deaths; the other ${nfi(P.deaths - cd)} deaths were elsewhere. Deaths per km use the corridor lengths given in the report.${off.length ? ` Not drawn on the map: ${off.join(', ')}.` : ''} Junction deaths are part of the corridor totals where the junction lies on a corridor.`,
        foot: `Prepared with City Stack. Sources: Mumbai Road Safety Annual Report ${ry}; Road Accidents in India; OpenStreetMap.` };
      k.out(k.finding(f) + k.tiles(kp) + `<h4>Corridors with most deaths per kilometre, ${yrs}</h4>` + cb + ctab + `<h4>Junctions with most deaths, ${yrs}</h4>` + jt +
        `<h4>Who was killed in ${ry}</h4>` + ub + `<p class="hint">Heavy and medium-heavy vehicles struck ${nfi(heavy)} of the ${nfi(kr)} people killed in ${ry} (${pct(heavy / kr)}), and buses ${nfi(bus)}.</p>` +
        k.basis(P.prov) + k.checks(P.checks, 'Checks on placing the report on the map') + k.rel('good', why, use) + k.actions(), k.plain(f), note);
      rows('#sf-j', i => { st.j = st.j === i ? null : i; k.rerender(); });
      const ba = k.$('#sf-all'); if (ba) ba.onclick = () => { st.all = !st.all; if (!st.all && st.j >= 8) st.j = null; k.rerender(); };
      const bc = k.$('#sf-clr'); if (bc) bc.onclick = () => { st.j = null; k.rerender(); };
      k.lead(S);

      P.corridors.forEach(c => { if (!c.lines.length) return; road(c.lines, RAMP[cls(c.per_km, [1, 2, 3])], ph ? 3 : 4);
        L.polyline(c.lines, { renderer: k.svg, color: '#000000', weight: 14, opacity: 0 }).bindTooltip(`<b>${esc(c.name)}</b><br>${c.deaths} deaths in ${yrs} · ${f1(c.per_km)} per km`, tipOpt).addTo(k.layer); });
      J.forEach((j, i) => { if (j.lat == null) return; const r = (3.5 + Math.sqrt(j.deaths) * 1.9) * zf, ll = [j.lat, j.lon];
        if (j.meets) dot(ll, r + 3.5 * zf, RED, { weight: 0, fillOpacity: 1 });
        dot(ll, r, NAVY, { weight: j.meets ? 2 * zf : 1.2 }); if (j.meets && (!ph || st.j != null)) tag(ll, i + 1);
        if (st.j === i) L.circleMarker(ll, { renderer: k.canvas, radius: r + 8, color: NAVY, weight: 2.5, fill: false, interactive: false }).addTo(k.layer);
        hit(ll, r + 5, `<b>${esc(j.name)}</b><br>${j.deaths} deaths in ${yrs}${j.meets ? ' · a black spot by the Ministry\'s threshold' : ''}`, () => { st.j = i; if (i >= 8) st.all = true; k.rerender(); }); });
      if (st.j != null) k.fit(L.latLng(J[st.j].lat, J[st.j].lon).toBounds(5000), 'sf-j' + st.j); else k.cityView();
      k.legend(`<div class="t">Road deaths, ${yrs}</div><div class="row muted">Corridor, deaths per km</div>` + ['Under 1', '1 to 2', '2 to 3', '3 and over'].map((t, i) => `<div class="row">${sw(RAMP[i], 'line')}${t}</div>`).join('') +
        `<div class="row">${sw(NAVY, 'dot')}Junction, sized by deaths</div><div class="row">${sw(NAVY, 'ring')}${S.rule.deaths} or more deaths</div>`);
      return;
    }

    // -------------------------------------------------------------- every stretch screened
    const M = C.summary, dots = C.dots, top = C.spots, fg = C.fatal_or_grievous, grade = smp ? 'demo' : C.reliability.grade, CUT = 5;
    const clear = dots.filter(d => d[4] >= CUT).length, n = st.more ? top.length : Math.min(12, top.length), s0 = top[0];
    if (st.s != null && !top[st.s]) st.s = null;
    const sel = st.s != null ? top[st.s] : null, nm = s => s.report_junction || s.name;
    const f = `${smp ? 'On the sample crash records, ' : ''}<b>${nfi(M.spots)} stretches</b> of main road meet the Ministry's black-spot definition and hold <b>${pct(M.share_in_spots)}</b> of the fatal and grievous crashes of ${yrs}. ` +
      `That is more than can be treated at once. Set against roads of the same kind, <b>${nfi(clear)}</b> stand ${CUT} or more crashes above the usual` + (s0 ? `, led by ${esc(nm(s0))} (${s0.crashes} against a usual ${fx(s0.expected)}).` : '.');
    const T = [['Stretches that meet the definition', nfi(M.spots), `${nfi(M.by_deaths)} with ${S.rule.deaths}+ deaths`], ['Fatal and grievous crashes on them', pct(M.share_in_spots), `${nfi(M.crashes_in_spots)} of ${nfi(fg)}`],
      ['Clearly worse than roads of their kind', nfi(clear), `${CUT} or more above usual`], ['Away from the places the police report names', nfi(M.elsewhere), `of ${nfi(M.spots)}`]], kp = tile(T);
    const where = s => s.report_junction ? `The police report names this junction: ${esc(s.report_junction)}.` : s.report_corridor ? `On a corridor the police report names: ${esc(s.report_corridor)}.` : 'Not among the places the police report names.';
    const card = sel ? `<div class="report" id="sf-card"><div class="report-h"><span class="pill bad">Rank ${sel.rank}</span><div><b>${esc(nm(sel))}</b><small>${sel.report_junction ? esc(sel.name) + ' · ' : ''}${esc(sel.ward || '')}</small></div></div>
      <div class="test"><span>Crashes with a death or a grievous injury, ${yrs}</span><b class="num">${sel.crashes}</b></div>
      <div class="test"><span>Usual for this length and kind of road</span><b class="num">${fx(sel.expected)}</b></div>
      <div class="test"><span>People killed</span><b class="num">${sel.deaths}</b></div>
      <div class="test"><span>Crashes by year, ${C.years.join(', ')}</span><b class="num">${sel.by_year.join(' · ')}</b></div>
      <div class="test"><span>Victims on foot · on two-wheelers</span><b class="num">${pct(sel.on_foot)} · ${pct(sel.riders)}</b></div>
      <div class="test"><span>At night · with a heavy vehicle</span><b class="num">${pct(sel.night)} · ${pct(sel.heavy)}</b></div>
      <div class="test"><span>Minor-injury crashes within ${S.rule.radius_m} m</span><b class="num">${nfi(sel.minor_nearby)}</b></div>
      <div class="test tot"><span>${where(sel)}</span></div></div>
      <h4>What to look at first on site</h4><ul class="pts">${sel.pointers.map(p => `<li>${esc(p)}</li>`).join('')}</ul>${back('sf-clr')}` : '';
    const tb = `<div class="tblwrap"><table class="tbl" id="sf-s"><thead><tr><th>#</th><th>Stretch</th><th class="r">Crashes</th><th class="r">Killed</th><th class="r">Usual</th></tr></thead><tbody>${top.slice(0, n).map((s, i) => `<tr data-i="${i}" class="${st.s === i ? 'sel' : ''}" tabindex="0"><td class="num">${s.rank}</td><td><b>${esc(nm(s))}</b><small>${esc(s.ward || '')}${s.where === 0 ? ' · not in the police report' : ''}</small></td><td class="r num">${s.crashes}</td><td class="r num">${s.deaths}</td><td class="r num">${fx(s.expected)}</td></tr>`).join('')}</tbody></table></div>
      <p class="hint">Crashes are those with a death or a grievous injury in ${yrs}. Usual is what the same length and kind of road sees across the city. Tap a row to see the stretch.</p>
      ${top.length > 12 ? `<div class="chips"><button class="chip" id="sf-more">${st.more ? 'Show the first 12' : `Show the first ${top.length}`}</button></div>` : ''}`;
    const X = k.ext, more = X.detail ? X.detail(k, S, { smp, fg }) : {};
    const why = C.reliability.why, use = 'Use the ranking to decide where to inspect first, not as proof of a defect.';
    const note = { title: `Black-spot screening of main roads, ${yrs}`, finding: k.plain(f), rows: nrow(T),
      table: [['Rank', 'Stretch', 'Ward', 'Fatal and grievous crashes', 'Killed', 'Usual for such a road'], top.slice(0, 15).map(s => [s.rank, nm(s), s.ward || '', s.crashes, s.deaths, fx(s.expected)])],
      rel: k.REL[grade][0] + '. ' + why + ' ' + (grade === 'demo' ? k.REL.demo[2] : use),
      sample: smp ? 'The crash records are sample records fitted to the published totals. The stretches listed are not findings.' : null,
      basis: more.basis || `${S.rule.text} Every stretch of main road is tested against that definition on the ${nfi(fg)} crashes with a death or a grievous injury, and set against what is usual for roads of its kind across the city.`,
      limits: 'A crash is placed where its record puts it. The list says where to inspect first; the cause and the remedy come from a site audit.' + (smp ? ' Sample records stand in for the police crash register.' : ''),
      foot: `Prepared with City Stack. Sources: ${smp ? 'sample crash records fitted to published totals' : 'police crash records'}; Mumbai Road Safety Annual Report ${P.report_year}; OpenStreetMap.` };
    k.out(k.finding(f) + k.tiles(kp) + card + `<h4>Stretches to inspect first</h4>` + tb + k.basis(C.prov) + (more.html || '') + k.checks(C.checks, 'Checks on the screening') + k.rel(grade, why, use) + k.actions(), k.plain(f), note);
    rows('#sf-s', i => { st.s = st.s === i ? null : i; k.rerender(); });
    const bm = k.$('#sf-more'); if (bm) bm.onclick = () => { st.more = !st.more; if (!st.more && st.s >= 12) st.s = null; k.rerender(); };
    const bc = k.$('#sf-clr'); if (bc) bc.onclick = () => { st.s = null; k.rerender(); };
    if (sel && st.jump) { const c = k.$('#sf-card'); if (c && window.matchMedia('(max-width:820px)').matches) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); } st.jump = false;

    const COL = [GREY, RAMP[0], RAMP[1], RAMP[3]], BR = [0.005, 2, CUT], rad = c => (3 + Math.sqrt(c) * 1.15) * (sel ? 1 : zf);
    P.corridors.forEach(c => { if (c.lines.length) L.polyline(c.lines, { renderer: k.deco, color: '#5b6b80', weight: 2, opacity: 0.7, interactive: false }).addTo(k.layer); });
    for (let i = dots.length - 1; i >= 0; i--) { const d = dots[i], ll = [d[0], d[1]], r = rad(d[2]), s = top[i];
      dot(ll, r, COL[cls(d[4], BR)]); if (i < 5 && (!ph || sel)) tag(ll, i + 1);
      hit(ll, r + 3, s ? `<b>${s.rank}. ${esc(nm(s))}</b><br>${s.crashes} crashes with a death or a grievous injury · ${s.deaths} killed<br>Usual for such a road: ${fx(s.expected)}` : `<b>Rank ${i + 1}</b><br>${d[2]} crashes with a death or a grievous injury · ${d[3]} killed`,
        s ? () => { st.s = i; if (i >= 12) st.more = true; st.jump = true; k.rerender(); } : null); }
    if (sel) { const ll = [sel.lat, sel.lon]; L.circle(ll, { radius: S.rule.radius_m, renderer: k.deco, color: NAVY, weight: 1.6, dashArray: '5 5', fill: false, interactive: false }).addTo(k.layer);
      L.circleMarker(ll, { renderer: k.canvas, radius: rad(sel.crashes) + 5, color: NAVY, weight: 2.5, fill: false, interactive: false }).addTo(k.layer); k.fit(L.latLng(ll).toBounds(4500), 'sf-s' + st.s); } else k.cityView();
    k.legend(`<div class="t">Stretches that meet the black-spot definition${smp ? ' (sample records)' : ''}</div>` + ['No worse than roads of their kind', 'Up to 2 crashes above usual', `2 to ${CUT} above usual`, `${CUT} or more above usual`].map((t, i) => `<div class="row">${sw(COL[i], 'dot')}${t}</div>`).join('') +
      `<div class="row muted">A larger circle has more crashes</div><div class="row">${sw('#5b6b80', 'line')}Corridors the police report names</div>`);
  }
});
