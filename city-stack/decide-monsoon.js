/* Decision: if it rains this hard, where does the water stand? This page draws published results for a set of stated
   storms: who and what would stand in water, ward by ward, with the tide, the week ahead and past rain for context. */
Decide.register({
  id: 'monsoon', group: 'monsoon', icon: 'monsoon', short: 'Heavy rain', metro: false,
  title: 'If it rains this hard, where does the water stand?',
  blurb: 'Pick the rain and the tide. See the people, stations and roads in standing water, ward by ward.',
  lead: { file: 'flood', pub: true, say(k, F) { const m = F.cases.find(c => c.id === F.main_case) || F.cases[0];
    return [`${m.rain_mm} mm of rain in a day at ${m.tide} tide would leave ${Math.round(F.depths_m[0] * 100)} cm of water or more where <b>${k.people(m.ind.people_015)} people</b> live.`, k.gradeOf(F)]; },
    async show(k, F) { const G = await k.pub('flood_grid'), m = F.cases.find(c => c.id === F.main_case) || F.cases[0], b = G.bands_m.map(v => Math.round(v * 100)), W = CS.WATER; if (!G.depth[m.id]) return null;
      const most = F.ward_ids.map((id, i) => [k.ward(id), m.ward_people_015[i]]).filter(w => w[0] && w[1] > 0).sort((x, y) => y[1] - x[1]).slice(0, 4);
      return { title: `Standing water: ${m.label}`, key: [[W[0], `${b[0]} to ${b[1]} cm`], [W[1], `${b[1]} to ${b[2]} cm`], [W[2], `${b[2]} cm and over`], ['#0f1c2e', `${most.length} wards with most people in water`, 'dot']], picture: { grid: G, layer: G.depth[m.id] },
        dots: most.map(([w]) => ({ at: w.at, r: 3.5, color: '#0f1c2e' })), names: most.map(([w, n]) => ({ at: w.at, r: 3.5, html: `${k.esc(w.name)}<br><b>${k.people(n)} people</b>` })) }; } },
  async run(k) {
    const { esc, nfi, pct, people, L, Z, state: st } = k;
    const F = await k.pub('flood'); let G = null; try { G = await k.pub('flood_grid'); } catch (e) { G = null; }
    if (!k.alive()) return;
    const X = k.ext, full = X.full ? await X.full(k) : null; if (!k.alive()) return;
    const main = F.cases.find(c => c.id === F.main_case) || F.cases[0], rains = [...new Set(F.cases.map(c => c.rain_mm))].sort((a, b) => a - b);
    const baseDrain = Math.min(...F.cases.map(c => c.drain_mm_h));
    // a setting may arrive from the question box on Home: a rain amount is moved to the nearest storm worked out here
    if (st.rain == null) st.rain = main.rain_mm; else if (st.rain && !rains.includes(st.rain)) st.rain = rains.reduce((a, r) => Math.abs(r - st.rain) < Math.abs(a - st.rain) ? r : a);
    if (st.tide !== 'low' && st.tide !== 'high') st.tide = main.tide; if (st.drain == null) st.drain = st.rain === main.rain_mm && st.tide === main.tide ? main.drain_mm_h : baseDrain; st.view = st.view || 'depth';
    const pick = (rain, tide, drain) => F.cases.find(c => c.rain_mm === rain && c.tide === tide && c.drain_mm_h === drain);
    const tideOnly = st.rain === 0; if (tideOnly) st.tide = 'high';
    let C = tideOnly ? null : pick(st.rain, st.tide, st.drain); if (!tideOnly && !C) { st.drain = baseDrain; C = pick(st.rain, st.tide, st.drain) || main; }
    const drains = tideOnly ? [] : [...new Set(F.cases.filter(c => c.rain_mm === st.rain && c.tide === st.tide).map(c => c.drain_mm_h))].sort((a, b) => a - b);
    const word = { 50: 'rather heavy', 100: 'heavy', 200: 'very heavy', 300: 'extremely heavy' }, hw = main.high_water_m_cd;
    k.inputs(`<div class="fld"><div class="lbl">Rain in one day</div><div class="seg" id="mn-rain"><button data-r="0" aria-pressed="${tideOnly}">None<small>tide alone</small></button>${rains.map(r => `<button data-r="${r}" aria-pressed="${st.rain === r}">${r} mm<small>${word[r] || ''}</small></button>`).join('')}</div></div>
      <div class="two"><div class="fld"><div class="lbl">Tide at the heaviest hour</div><div class="seg" id="mn-tide"><button data-t="low" aria-pressed="${st.tide === 'low'}"${tideOnly ? ' disabled' : ''}>Low</button><button data-t="high" aria-pressed="${st.tide === 'high'}">High, ${hw} m</button></div></div>
      <div class="fld"><div class="lbl">Drains carry</div><div class="seg" id="mn-drain">${(drains.length ? drains : [baseDrain]).map(d => `<button data-d="${d}" aria-pressed="${st.drain === d}"${drains.length > 1 ? '' : ' disabled'}>${d} mm an hour</button>`).join('')}</div></div></div>
      ${!tideOnly && drains.length < 2 ? `<p class="hint">Drains at 50 mm an hour are worked out for the ${main.rain_mm} mm storm at high tide.</p>` : ''}${X.inputs ? X.inputs(k, F, full) : ''}`);
    k.$$('#mn-rain button').forEach(b => b.onclick = () => { st.rain = +b.dataset.r; if (st.rain && !pick(st.rain, st.tide, st.drain)) st.drain = baseDrain; k.rerender(); });
    k.$$('#mn-tide button').forEach(b => b.onclick = () => { st.tide = b.dataset.t; if (!pick(st.rain, st.tide, st.drain)) st.drain = baseDrain; k.rerender(); });
    k.$$('#mn-drain button').forEach(b => b.onclick = () => { st.drain = +b.dataset.d; k.rerender(); });
    if (X.wire) X.wire(k, F, full);

    const T = F.tide, I = tideOnly ? T.ind : C.ind, city = F.city, d0 = Math.round(F.depths_m[0] * 100), d1 = Math.round(F.depths_m[1] * 100);
    const zix = {}; F.zone_ids.forEach((id, i) => { zix[String(id)] = i; });
    const zp = tideOnly ? T.zone_people_015 : C.zone_people_015, wp = tideOnly ? T.ward_people_015 : C.ward_people_015;
    const wards = F.ward_ids.map((id, i) => ({ id, name: CS.area.part(id), p: wp[i] })).filter(w => w.p > 0).sort((a, b) => b.p - a.p), top = wards.slice(0, 8);
    const st30 = I.station_names || [], stTxt = st30.length ? `${st30.map(esc).join(' and ')} station${st30.length > 1 ? 's' : ''}, ` : 'No station, but ';
    const storm = tideOnly ? '' : `${C.rain_mm} mm of rain in a day ${C.tide === 'high' ? `with a ${C.high_water_m_cd} m high tide at the heaviest hour` : 'at low tide'}${C.drain_mm_h !== baseDrain ? `, with drains carrying ${C.drain_mm_h} mm an hour` : ''}`;
    let f;
    if (tideOnly) f = `With no rain at all, a ${T.level_m_cd} m high tide could reach land where <b>${people(I.people_015)} people</b> live, if no sea wall or gate held it back. At the ${T.alert.level_m_cd} m alert level the count is ${people(T.alert.ind.people_015)}. Sea walls and gates are not in the terrain data, so this is the ground to watch, not a forecast of flooding.`;
    else { const other = pick(C.rain_mm, C.tide, drains.find(d => d !== C.drain_mm_h)), low = pick(C.rain_mm, C.tide === 'high' ? 'low' : 'high', C.drain_mm_h);
      f = `With ${storm}, water would stand ${d0} cm deep or more where <b>${people(I.people_015)} people</b> live${I.share_people_015 >= 0.001 ? ` (${pct(I.share_people_015, 1)} of ${esc(CS.area.core)}'s residents)` : ''}, and ${d1} cm or more where <b>${people(I.people_030)}</b> live. ` +
        `${stTxt}${nfi(I.bus_stops_030)} bus stops and ${nfi(I.road_km_030)} km of main road would be in ${d1} cm or more.` +
        (other ? ` With drains carrying ${other.drain_mm_h} mm an hour the first count ${other.ind.people_015 < I.people_015 ? 'falls' : 'rises'} to ${people(other.ind.people_015)}.` : low && Math.abs(low.ind.people_015 - I.people_015) > 0.15 * Math.max(I.people_015, 1) ? ` At ${low.tide} tide it would be ${people(low.ind.people_015)}.` : ''); }
    const kp = [[`People where water stands ${d0} cm or more`, `<b class="num">${people(I.people_015)}</b>${I.share_people_015 ? ` <small>${pct(I.share_people_015, 1)} of ${esc(CS.area.core)}'s residents</small>` : ''}`],
      [`People where it stands ${d1} cm or more`, `<b class="num">${people(I.people_030)}</b>`],
      [`Of them in slum areas, at ${d0} cm`, `<b class="num">${people(I.slum_people_015)}</b>`],
      [`Stations in ${d1} cm or more`, `<b class="num">${st30.length}</b> <small>of ${city.stations}${st30.length ? ': ' + st30.map(esc).join(', ') : ''}</small>`],
      [`Main road in ${d1} cm or more`, `<b class="num">${nfi(I.road_km_030)}</b> <small>km of ${nfi(city.main_road_km)}</small>`],
      [`Bus stops in ${d1} cm or more`, `<b class="num">${nfi(I.bus_stops_030)}</b> <small>of ${nfi(city.bus_stops)}</small>`]];
    const bars = top.length ? `<h4>Wards with most people in ${d0} cm of water or more</h4>` + k.bars(top.map(w => [w.name, w.p, people(w.p)]), Math.max(top[0].p, 1)) : '';

    // the week ahead, when this build's forecast is still fresh
    const O = F.outlook, age = (Date.now() - Date.parse(O.at)) / 36e5, day = s => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });
    let week;
    if (!O.rain_mm.length) week = '<h4>The week ahead</h4><p class="hint">Data not available: the weather service did not answer when this was worked out. <a href="#live">See City data for the weather now.</a></p>';
    else if (age <= 36) { const hot = new Set(O.heavy_rain_near_high_water.map(r => r[0].slice(0, 10))), S = O.summary, topHW = O.high_waters.slice().sort((a, b) => b[1] - a[1])[0];
      week = `<h4>The week ahead</h4><div class="wk">${O.days.map((d, i) => { const mm = Math.max(...O.rain_mm.map(p => p[i])), tide = Math.max(...O.high_waters.filter(h => h[0].slice(0, 10) === d).map(h => h[1]), 0); return `<div class="${hot.has(d) || mm >= 100 ? 'hot' : ''}"><small>${day(d)}</small><b>${mm < 1 ? '0' : nfi(mm)}</b><small>mm rain</small><small>${tide ? 'tide ' + tide.toFixed(1) + ' m' : ''}</small></div>`; }).join('')}</div>
        <p class="hint">Wettest of ${O.places.length} places each day (${O.places.map(esc).join(', ')}). ${S.high_waters_at_or_above_alert ? `${S.high_waters_at_or_above_alert} high tide${S.high_waters_at_or_above_alert > 1 ? 's' : ''} this week reach the ${O.alert_level_m_cd} m alert level` : `No high tide this week reaches the ${O.alert_level_m_cd} m alert level`}${topHW ? `; the highest is ${topHW[1].toFixed(2)} m on ${day(topHW[0].slice(0, 10))} at ${topHW[0].slice(11)}` : ''}. ${S.hours_heavy_rain_near_high_water ? `<b>Heavy rain is forecast near a high tide in ${S.hours_heavy_rain_near_high_water} hour${S.hours_heavy_rain_near_high_water > 1 ? 's' : ''}.</b>` : 'No heavy rain is forecast near a high tide.'} Tide heights come from a sea level model, not the port's tide table: the timing is good, the heights approximate.</p>`; }
    else week = `<p class="hint">The week-ahead outlook in this build dates from ${new Date(O.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}. <a href="#live">See City data for the weather now.</a></p>`;

    // past rain and the places known to flood
    const P = F.past, over = tideOnly || !P ? 0 : P.wettest_day_mm.filter(v => v >= C.rain_mm).length, K = F.known, dry = K.spots.filter(s => !s.found).map(s => s.name.split(',')[0]);
    const past = !P ? '<h4>The wettest day of each year</h4><p class="hint">Data not available: the weather record did not answer when this was worked out.</p>' : `<h4>The wettest day of each year at ${esc(P.place)}</h4>${CS.chart.bars({ title: 'Wettest day of each year, mm', labels: P.years.map(String), vals: P.wettest_day_mm, unit: ' mm', hot: i => !tideOnly && P.wettest_day_mm[i] >= C.rain_mm, ref: [P.median_mm, 'typical year: ' + nfi(P.median_mm) + ' mm'] })}
      <p class="hint">${tideOnly ? '' : `In ${over} of ${P.years.length} years this record holds a day of ${C.rain_mm} mm or more. `}It is a weather model's record of the past, not rain gauge readings, and it smooths out cloudbursts${P.record_2005_mm == null ? '' : `: for 26 July 2005 it holds ${nfi(P.record_2005_mm)} mm where the ${esc(P.place)} gauge read ${nfi(P.gauge_2005_mm)} mm`}. Heavy days are more common than it shows.</p>`;
    const known = `<h4>Checked against places known to flood</h4><p class="hint">Of ${K.placed} places the city knows flood in heavy rain, the ${main.rain_mm} mm storm puts ${d0} cm of water or more within ${K.within_m} m of <b>${K.found}</b>. ${dry.slice(0, 3).map(esc).join(', ')} and ${dry.length - 3} more come out dry. The map marks each place${K.not_placed ? `; ${K.not_placed} more could not be placed on the map` : ''}.</p><ul class="pts">${F.limits.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;

    const provs = full && X.provs ? X.provs(k, full) : F.prov, grade = k.gradeOf(full || F, provs), why = (full || F).reliability.why, more = X.detail ? X.detail(k, F, full, { C, tideOnly }) : {};
    const title = tideOnly ? `Land a ${T.level_m_cd} m high tide could reach` : `Standing water after ${C.rain_mm} mm of rain in a day, ${C.tide} tide`;
    const note = { title, finding: k.plain(f), rows: kp.map(x => [k.plain(x[0]), k.plain(x[1])]), list: [`Wards with most people in ${d0} cm of water or more`, top.map(w => [w.name, people(w.p)])], rel: k.REL[grade][0] + '. ' + why,
      basis: more.basis || (tideOnly ? `Land lower than a ${T.level_m_cd} m tide and open to the sea, on a 30 m terrain model of ${CS.area.core}.` : `${C.name}, with the same rain over the whole city, on a 30 m terrain model of ${CS.area.core}.`) + ' People are from Census 2011 placed on a 100 m grid. Stations, bus stops and main roads are from open maps and timetables.',
      limits: F.limits.join(' ') };
    k.out(k.finding(f) + k.tiles(kp) + bars + (Z.length > F.zone_ids.length ? CS.area.only() : '') + week + past + known + k.basis(provs) + (more.html || '') + k.checks(full ? full.checks : F.checks, 'Checks on this answer') + k.rel(grade, why) + k.actions(), k.plain(f), note);
    k.lead(F);

    // the map: water in depth bands where the build carries the layer, people by electoral ward otherwise
    const layer = G ? (tideOnly ? G.tide.data : G.depth[C.id]) : null, view = layer && st.view !== 'people' ? 'depth' : 'people';
    k.views(layer ? [['depth', 'Water depth'], ['people', 'People by ward']] : null, view, v => { st.view = v; k.rerender(); });
    const val = i => { const j = zix[String(Z[i].id)]; return j == null ? null : zp[j]; };
    const tip = (i, z) => `${CS.area.tip(z)}${val(i) ? nfi(val(i)) + ` people where water stands ${d0} cm or more` : `No one in ${d0} cm of water`}`;
    const BL = CS.WATER, sw = (c, css) => `<span class="sw" style="background:${c};${css || ''}"></span>`;
    const spotKey = `<div class="row muted">Places known to flood</div><div class="row">${sw('#0f1c2e', 'width:10px;height:10px;border-radius:50%')}water nearby in the ${main.rain_mm} mm storm</div><div class="row">${sw('#ffffff', 'width:10px;height:10px;border-radius:50%;box-shadow:inset 0 0 0 2px #0f1c2e')}comes out dry</div>`;
    if (view === 'people') {
      k.paint({ title: `People where water stands ${d0} cm or more`, breaks: [1, 250, 1000, 2500], none: true, labels: ['None', 'Under 250', '250 to 1,000', '1,000 to 2,500', '2,500 and over'], cols: [k.NONE].concat(k.SEQ.slice(1)), val, tip });
    } else {
      k.paint({ title: '', breaks: [], labels: [], cols: ['#ffffff'], fill: 0.02, line: '#aab6c5', val: i => (val(i) == null ? null : 0), tip });
      const cv = CS.depthPicture(G, layer);
      if (!k.map.getPane('dwater')) { const p = k.map.createPane('dwater'); p.style.zIndex = 405; p.style.pointerEvents = 'none'; }
      const Water = L.ImageOverlay.extend({ _initImage() { const e = this._image = this._url; L.DomUtil.addClass(e, 'leaflet-image-layer'); if (this._zoomAnimated) L.DomUtil.addClass(e, 'leaflet-zoom-animated'); L.DomUtil.addClass(e, 'pxl'); } });
      new Water(cv, G.bounds, { pane: 'dwater', interactive: false }).addTo(k.layer);
      const b = G.bands_m.map(v => Math.round(v * 100));
      k.legend(`<div class="t">${tideOnly ? `Land a ${T.level_m_cd} m tide could reach` : `Standing water: ${esc(C.label)}`}</div>` + [`${b[0]} to ${b[1]} cm`, `${b[1]} to ${b[2]} cm`, `${b[2]} cm and over`].map((t, i) => `<div class="row">${sw(BL[i])}${t}</div>`).join('') + (Z.length > F.zone_ids.length ? `<div class="row">${sw('#9aa3ad')}Data not available</div>` : '') + spotKey + '<div class="row muted">Zoom in to see streets</div>');
    }
    const tipOpt = { sticky: true, direction: 'top', opacity: 1, offset: [0, -6] };
    K.spots.forEach(s => { const ll = [s.lat, s.lon];
      L.circleMarker(ll, { renderer: k.canvas, radius: 4.5, color: '#0f1c2e', weight: 2, fillColor: s.found ? '#0f1c2e' : '#ffffff', fillOpacity: 1, interactive: false }).addTo(k.layer);
      L.circleMarker(ll, { renderer: k.svg, radius: 9, stroke: false, fillOpacity: 0 }).bindTooltip(`<b>${esc(s.name)}</b><br>Known to flood. In the ${main.rain_mm} mm storm ${s.found ? `water stands within ${K.within_m} m` : 'it comes out dry'}.`, tipOpt).addTo(k.layer); });
    if (view === 'people') { const g = k.$('#dc-legend'); if (g) g.insertAdjacentHTML('beforeend', spotKey); }
  }
});
