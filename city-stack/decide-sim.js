/* Decision: what if the signals on a corridor responded to traffic? The same simulated traffic is put through each way
   of running the signals, several times over. The page compares them and plays ten minutes of the morning peak back on
   the map, vehicle by vehicle, with the colour each signal shows and the queue on each side street. */
(() => {
  const SIZE = { car: [4.2, 1.8], taxi: [4.0, 1.7], two_wheeler: [1.9, 0.7], auto_rickshaw: [2.7, 1.4], bus: [11.5, 2.6], lcv: [5.0, 1.9], truck: [8.5, 2.5], cycle: [1.8, 0.6] };
  const COLOR = { car: '#2f6fdf', taxi: '#c99700', two_wheeler: '#16a34a', auto_rickshaw: '#0f766e', bus: '#c81e1e', lcv: '#ea7a12', truck: '#5b6472', cycle: '#8a5a1c' };
  const NAME = { car: 'Car', taxi: 'Taxi', two_wheeler: 'Two-wheeler', auto_rickshaw: 'Auto-rickshaw', bus: 'Bus', lcv: 'Goods van', truck: 'Truck', cycle: 'Bicycle' };
  const LIGHT = ['#1f9d55', '#e0a100', '#d33a2c'], LWORD = ['green', 'amber', 'red'], SPEEDS = [5, 10, 30];

  // playback decoding: the packing is described in the playback file itself
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  function decode(P, W) {
    const h = b64(W.head), tb = b64(W.track), u = i => h[2 * i] | h[2 * i + 1] << 8, tracks = [];
    let o = 0;
    for (let i = 0; 8 * i + 7 < h.length; i++) {
      const s = u(4 * i), n = u(4 * i + 1), a = u(4 * i + 3), d = a & 1, q = new Int32Array(n), l = new Uint8Array(n);
      let pos = u(4 * i + 2), lat = 0, k = 0;
      while (k < n && o < tb.length) {
        const b = tb[o++];
        let again = 1;
        if (b >> 5 === 7) again = (b & 31) + 2;              // a pause: the vehicle stays where it was
        else { lat = b >> 5; pos += d ? -(b & 31) : b & 31; }
        for (; again > 0 && k < n; again--, k++) { q[k] = pos; l[k] = lat; }
      }
      tracks.push({ s, n, d, t: P.types[(a >> 1) & 7], q, l });
    }
    return { tracks, queues: b64(W.queues), signals: b64(W.signals), w: W };
  }
  // end of playback decoding

  // the corridor as drawn on the map: a distance along the road (metres from the first junction, northwards) to a
  // point and the way north there, in metres east and north of the first point of the drawn road
  function road(C) {
    const p0 = C.path[0], kx = 111320 * Math.cos(p0[0] * Math.PI / 180), ky = 110574;
    const xy = C.path.map(p => [(p[1] - p0[1]) * kx, (p[0] - p0[0]) * ky]), cum = [0];
    for (let i = 1; i < xy.length; i++) cum.push(cum[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]));
    const along = (x, y) => { let best = Infinity, at = 0; for (let i = 1; i < xy.length; i++) { const [ax, ay] = xy[i - 1], dx = xy[i][0] - ax, dy = xy[i][1] - ay, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)), ex = ax + t * dx - x, ey = ay + t * dy - y; if (ex * ex + ey * ey < best) { best = ex * ex + ey * ey; at = cum[i - 1] + t * Math.sqrt(l2); } } return at; };
    const A = C.junctions.map(j => [j.chain_m, along((j.lon - p0[1]) * kx, (j.lat - p0[0]) * ky)]).sort((a, b) => a[0] - b[0]), n = A.length;
    const sgn = n > 1 && A[n - 1][1] < A[0][1] ? -1 : 1;
    const toS = c => { if (c <= A[0][0]) return A[0][1] + sgn * (c - A[0][0]); if (c >= A[n - 1][0]) return A[n - 1][1] + sgn * (c - A[n - 1][0]); let i = 1; while (c > A[i][0]) i++; return A[i - 1][1] + (c - A[i - 1][0]) / ((A[i][0] - A[i - 1][0]) || 1) * (A[i][1] - A[i - 1][1]); };
    const at = c => { const s = Math.max(0, Math.min(cum[cum.length - 1], toS(c))); let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const t = (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), dx = xy[i][0] - xy[i - 1][0], dy = xy[i][1] - xy[i - 1][1], m = Math.hypot(dx, dy) || 1; return [xy[i - 1][0] + t * dx, xy[i - 1][1] + t * dy, sgn * dx / m, sgn * dy / m]; };
    return { at, ll: (x, y) => [p0[0] + y / ky, p0[1] + x / kx] };
  }

  const secs = s => { s = Math.round(s); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s'; };
  const clock = s => { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  Decide.register({
    id: 'sim', group: 'roads', icon: 'sim', short: 'Signals that respond', metro: false,
    title: 'What if the signals responded to traffic?',
    blurb: 'One corridor played second by second under each way of running its signals.',
    lead: { file: 'sim', pub: true, say(k, R) { const P = R.periods[0], res = R.results[P.id] || {}, base = res.today, by = w => res[w.id].delay_person_s[0];
      const top = R.ways.filter(w => w.id !== 'today' && res[w.id] && res[w.id].delay_person_s).sort((a, b) => by(a) - by(b))[0]; if (!base || !top) return null;
      return [`On ${k.esc(R.corridor.short)}, ${k.esc(top.name.toLowerCase())} would cut the ${k.esc(P.label.toLowerCase())} delay per person from ${secs(base.delay_person_s[0])} to <b>${secs(by(top))}</b>.`, k.gradeOf(R)]; } },
    async run(k) {
      const { esc, nfi, L, state: st } = k, X = k.ext;
      const [R, P] = await Promise.all([k.pub('sim'), k.pub('sim_play').catch(() => null)]); if (!k.alive()) return;
      const full = X.full ? await X.full(k) : null; if (!k.alive()) return;
      const C = R.corridor, J = C.junctions, km = (C.length_m / 1000).toFixed(1);
      if (!R.periods.some(p => p.id === st.per)) st.per = R.periods[0].id;
      const PER = R.periods.find(p => p.id === st.per), per = PER.label.toLowerCase(), res = R.results[st.per] || {}, base = res.today;
      const ways = R.ways.filter(w => res[w.id]), IND = R.indicators, clearOf = (w, i) => (R.clear[st.per] || []).some(c => c[0] === w && c[1] === i);
      const ranked = ways.filter(w => w.id !== 'today' && res[w.id].delay_person_s).sort((a, b) => res[a.id].delay_person_s[0] - res[b.id].delay_person_s[0]), top = ranked[0];
      const provs = full ? X.provs(k, full) : R.prov, grade = k.gradeOf(full || R, provs), smp = grade === 'demo', why = (full || R).reliability.why;
      const fmtv = (i, v) => i.unit === 'seconds' ? (i.id.startsWith('tt_') ? clock(v) + ' min' : secs(v)) : i.unit === 'metres' ? nfi(v) + ' m' : i.unit === 'grams' ? nfi(v) + ' g' : v.toFixed(i.digits);
      const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (P) {
        if (!P.ways.some(w => w.id === st.way)) st.way = P.best || P.ways[P.ways.length - 1].id;
        if (!(st.t >= 0 && st.t <= P.frames - 1)) st.t = 0;
        st.speed = st.speed || 10; if (st.playing == null) st.playing = !still; st.dec = st.dec || {};
      }
      const PP = P && R.periods.find(p => p.id === P.period), playPer = PP ? PP.label.toLowerCase() : '';

      k.inputs(`<p class="hint lead">${k.icon('sim', 16)} ${esc(C.name)}, ${esc(C.area)}: ${J.length} signals over ${km} km. The same simulated traffic is run ${R.runs} times under each way of running the signals.</p>
        <div class="fld"><div class="lbl">Time of day</div><div class="seg" id="sm-per">${R.periods.map(p => `<button data-p="${p.id}" aria-pressed="${p.id === st.per}">${esc(p.label)}<small>${esc(p.start)} to ${esc(p.end)}</small></button>`).join('')}</div></div>` +
        (P ? `<div class="fld"><div class="lbl">Play back ten minutes of the ${esc(playPer)} on the map</div><div class="seg" id="sm-way">${P.ways.map(w => `<button data-w="${w.id}" aria-pressed="${w.id === st.way}">${esc(w.name)}</button>`).join('')}</div>
          <div style="display:flex;gap:10px;align-items:center;margin-top:10px"><button class="btn pri" id="sm-play">${st.playing ? 'Pause' : 'Play'}</button><input type="range" id="sm-t" min="0" max="${P.frames - 1}" step="any" value="${st.t}" aria-label="Time in the ten minutes played back" style="flex:1"><span class="num" id="sm-clock" style="min-width:64px">${P.clock_start}</span></div>
          <div class="seg" id="sm-speed" style="margin-top:8px">${SPEEDS.map(v => `<button data-v="${v}" aria-pressed="${v === st.speed}">${v} times</button>`).join('')}</div></div>` : ''));
      k.$$('#sm-per button').forEach(b => b.onclick = () => { st.per = b.dataset.p; k.rerender(); });

      // the finding: the way with the lowest delay per person against today's plans
      let f;
      if (!base || !top) f = `The simulation of ${esc(C.short)} is not in this build for the ${esc(per)}.`;
      else {
        const a = base.delay_person_s[0], b = res[top.id].delay_person_s[0];
        f = b < a ? `In the ${esc(per)}, <b>${esc(top.name.toLowerCase())}</b> would cut the delay for each person in a vehicle on ${esc(C.short)} from ${secs(a)} to <b>${secs(b)}</b>` +
            (clearOf(top.id, 'delay_person_s') ? `, and even the worst of its ${R.runs} runs beats the best run of today's plans.` : `, though its runs overlap with those of today's plans, so the gain is not certain.`)
          : `In the ${esc(per)}, none of the other ways of running the signals would cut the delay below today's plans on ${esc(C.short)}.`;
        if (smp) f += ' The traffic counts and today\'s timings are sample figures, so this shows how each way behaves, not what this road would gain.';
      }
      const pair = (id, fmt) => { const a = base && base[id], b = top && res[top.id][id]; return a && b ? k.delta(a[0], b[0], fmt, false) : '–'; };
      const kp = base && top ? [['Delay per person in a vehicle', pair('delay_person_s', secs)], ['Drive end to end, northbound', pair('tt_nb_s', clock) + ' <small>min</small>'],
        ['Drive end to end, southbound', pair('tt_sb_s', clock) + ' <small>min</small>'], ['Stops per vehicle', pair('stops_veh', v => v.toFixed(2))],
        ['Delay per bus', pair('delay_bus_s', secs)], ['Wait to cross on foot', pair('ped_wait_s', secs)]] : [];
      const cell = (w, i) => { const v = res[w.id][i.id]; if (!v) return '<td class="r">–</td>'; const b = base && base[i.id], c = w.id !== 'today' && b && clearOf(w.id, i.id), good = c && (i.better === 'lower' ? v[0] < b[0] : v[0] > b[0]);
        return `<td class="r">${c ? `<b class="num ${good ? 'up' : 'down'}">${fmtv(i, v[0])}</b>` : fmtv(i, v[0])}<br><small>${fmtv(i, v[1])} to ${fmtv(i, v[2])}</small></td>`; };
      const table = `<h4>Each way of running the signals, ${esc(per)}</h4><div class="tablewrap"><table class="tbl wide"><thead><tr><th>Mean of ${R.runs} runs, with the lowest and highest</th>${ways.map(w => `<th class="r">${esc(w.name)}</th>`).join('')}</tr></thead><tbody>` +
        IND.map(i => `<tr><td>${esc(i.name)}</td>${ways.map(w => cell(w, i)).join('')}</tr>`).join('') + `</tbody></table></div>
        <p class="hint">Coloured figures differ from today's plans by more than the spread between runs: green better, red worse.</p>`;
      const board = P ? `<h4>The signals in the playback</h4><div class="tablewrap"><table class="tbl"><thead><tr><th>Junction</th><th>Northbound</th><th>Southbound</th><th class="r">Side-street queue</th></tr></thead><tbody id="sm-board"></tbody></table></div>` : '';
      const more = X.detail ? X.detail(k, R, full, { per: st.per }) : {};
      const note = { title: `Ways of running the signals on ${C.name}, ${per}`, finding: k.plain(f), rows: kp.map(x => [k.plain(x[0]), k.plain(x[1])]),
        table: [['Measure'].concat(ways.map(w => w.name)), IND.map(i => [i.name].concat(ways.map(w => res[w.id][i.id] ? fmtv(i, res[w.id][i.id][0]) : '–')))],
        rel: k.REL[grade][0] + '. ' + why, sample: smp ? 'The traffic counts and today\'s signal timings are sample figures. The road and its junctions are real.' : null,
        basis: `${J.length} signalled junctions on ${C.name} over ${km} km. The same simulated traffic of one hour in each peak is run ${R.runs} times under each way of running the signals, every vehicle followed second by second. The figures are the mean of the runs, with the lowest and highest.`,
        limits: 'The traffic is held fixed: drivers who would change route or time once the road runs differently are not counted. Signals that respond to traffic need working detectors on every approach. A gain in a simulation has to be confirmed by a trial on the road.' };
      k.out(k.finding(f) + k.tiles(kp) + (top ? `<p class="hint">Today's plans <span aria-hidden="true">→</span> ${esc(top.name.toLowerCase())}, ${esc(per)}, mean of ${R.runs} runs.</p>` : '') + table + board +
        k.basis(provs) + (more.html || '') + k.checks(full ? full.checks : R.checks, 'Checks on this answer') + k.rel(grade, why) + k.actions(), k.plain(f), note);
      k.lead(R);

      // the map: the corridor, and the playback drawn over it
      k.zonesOff();
      if (!P || !k.map) { L.polyline(C.path, { renderer: k.deco, color: '#ffffff', weight: 9, opacity: 0.95, interactive: false }).addTo(k.layer); L.polyline(C.path, { renderer: k.deco, color: '#0f1c2e', weight: 4.5, opacity: 1, interactive: false }).addTo(k.layer); }
      J.forEach((j, i) => L.marker([j.lat, j.lon], { interactive: false, keyboard: false, icon: L.divIcon({ className: '', html: `<span class="xlbl">${esc(j.name)}</span>`, iconSize: [0, 0], iconAnchor: i % 2 ? [-22, 8] : [-22, 22] }) }).addTo(k.layer));
      k.fit(L.latLngBounds(C.path).pad(0.2), 'sm-' + C.short);
      if (!P || !k.map) { k.legend(`<div class="t">${esc(C.short)}</div>`); return; }

      const RD = road(C), lat0 = C.path[0][0], half = 1, edge = half + (P.corridor.lanes_each_way || 2) * (P.corridor.lane_width_m || 3.2), NJ = P.junctions.length, NA = P.approaches.length;
      const JX = P.junctions.map(id => J.find(j => j.id === id)), cache = new Map();
      const pt = c => { const q = Math.round(c); let v = cache.get(q); if (!v) { v = RD.at(P.pos_origin_m + q * P.pos_unit_m); cache.set(q, v); } return v; };
      const jq = j => (j.chain_m - P.pos_origin_m) / P.pos_unit_m;
      const dec = () => st.dec[st.way] || (st.dec[st.way] = decode(P, P.ways.find(w => w.id === st.way)));
      const lightsAt = (W, f, ji) => { const code = W.signals[f * NJ + ji], g = (W.w.stages[P.junctions[ji]] || [])[code >> 2] || {}, a = Math.min(code & 3, 2); return [g.northbound ? a : 2, g.southbound ? a : 2]; };
      const sideQ = (W, f, jid) => Math.max(0, ...P.approaches.map(([id, d], ai) => id === jid && (d === 'E' || d === 'W') ? W.queues[f * NA + ai] * P.queue_unit_m : 0));
      const Lay = L.Layer.extend({
        onAdd(m) { this._m = m; const c = this._c = L.DomUtil.create('canvas', 'leaflet-zoom-hide'), pane = m.getPane('simplay') || m.createPane('simplay'); pane.style.zIndex = 450; pane.style.pointerEvents = 'none'; c.style.pointerEvents = 'none'; pane.appendChild(c); m.on('moveend zoomend resize viewreset', this._reset, this); this._reset(); },
        onRemove(m) { m.off('moveend zoomend resize viewreset', this._reset, this); L.DomUtil.remove(this._c); this._c = null; },
        _reset() { const m = this._m, s = m.getSize(), r = window.devicePixelRatio || 1; L.DomUtil.setPosition(this._c, m.containerPointToLayerPoint([0, 0])); this._c.width = Math.round(s.x * r); this._c.height = Math.round(s.y * r); this._c.style.width = s.x + 'px'; this._c.style.height = s.y + 'px'; paint(); }
      });
      const lay = new Lay();
      function paint() {
        const c = lay._c; if (!c || !k.alive()) return;
        const m = lay._m, g = c.getContext('2d'), r = window.devicePixelRatio || 1, W = dec(), f = Math.min(P.frames - 1, Math.floor(st.t)), fr = st.t - f;
        const mpp = 40075016.686 * Math.cos(lat0 * Math.PI / 180) / (256 * Math.pow(2, m.getZoom())), scr = (x, y) => m.latLngToContainerPoint(RD.ll(x, y));
        const ex = Math.max(1, 9 * mpp / edge);       // zoomed out, the road is drawn wider so that the two directions stay apart
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(r, 0, 0, r, 0, 0);
        const line = C.path.map(p => m.latLngToContainerPoint(p)), trace = () => { g.beginPath(); line.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); };
        g.lineJoin = 'round'; g.lineCap = 'round'; trace(); g.strokeStyle = 'rgba(120,132,148,0.35)'; g.lineWidth = 2 * (edge * ex / mpp + 2); g.stroke();
        trace(); g.strokeStyle = 'rgba(15,28,46,0.7)'; g.lineWidth = 1.2; g.stroke(); g.lineCap = 'butt';
        g.strokeStyle = 'rgba(180,35,24,0.75)'; g.lineWidth = Math.max(3, 6 / mpp);
        P.approaches.forEach(([jid, d], ai) => { if (d !== 'E' && d !== 'W') return; const qm = W.queues[f * NA + ai] * P.queue_unit_m; if (!qm) return;
          const [x, y, ux, uy] = pt(jq(JX[P.junctions.indexOf(jid)])), sx = d === 'E' ? uy : -uy, sy = d === 'E' ? -ux : ux, o0 = (edge + 2) * ex, a = scr(x + sx * o0, y + sy * o0), b = scr(x + sx * (o0 + qm), y + sy * (o0 + qm));
          g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); });
        for (const tr of W.tracks) {
          if (tr.s > f) break; const i = f - tr.s; if (i >= tr.n) continue;
          const q = i + 1 < tr.n ? tr.q[i] + (tr.q[i + 1] - tr.q[i]) * fr : tr.q[i], [x, y, ux, uy] = pt(q), off = (half + (tr.l[i] + 0.5) * P.lat_unit_m) * ex, sx = tr.d ? uy : -uy, sy = tr.d ? -ux : ux;
          const p = scr(x + sx * off, y + sy * off), sz = SIZE[tr.t] || SIZE.car, lw = Math.max(2.4, sz[0] / mpp), ww = Math.max(1.8, sz[1] / mpp);
          g.setTransform(r, 0, 0, r, r * p.x, r * p.y); g.rotate(Math.atan2(-uy, ux)); g.fillStyle = COLOR[tr.t] || '#333'; g.fillRect(-lw / 2, -ww / 2, lw, ww);
        }
        g.setTransform(r, 0, 0, r, 0, 0); g.lineWidth = 1.5; g.strokeStyle = '#ffffff';
        const rad = Math.max(3.5, 2.2 / mpp);
        JX.forEach((j, ji) => { const [x, y, ux, uy] = pt(jq(j)), ab = lightsAt(W, f, ji);
          ab.forEach((a, d) => { const sx = d ? uy : -uy, sy = d ? -ux : ux, p = scr(x + sx * (edge + 3) * ex, y + sy * (edge + 3) * ex); g.beginPath(); g.arc(p.x, p.y, rad, 0, 2 * Math.PI); g.fillStyle = LIGHT[a]; g.fill(); g.stroke(); }); });
      }
      const lamp = a => `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${LIGHT[a]};vertical-align:-1px"></span> ${LWORD[a]}`;
      const clockAt = f => { const [hh, mm] = P.clock_start.split(':').map(Number), s = hh * 3600 + mm * 60 + Math.round(f * P.step_s); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':'); };
      let shown = -1;
      const tick = force => { const f = Math.min(P.frames - 1, Math.floor(st.t)), t = k.$('#sm-t'); if (t && document.activeElement !== t) t.value = st.t; if (f === shown && !force) return; shown = f;
        const W = dec(), ce = k.$('#sm-clock'), bd = k.$('#sm-board'); if (ce) ce.textContent = clockAt(f);
        if (bd) bd.innerHTML = JX.map((j, ji) => { const ab = lightsAt(W, f, ji), q = sideQ(W, f, P.junctions[ji]); return `<tr><td>${esc(j.name)}</td><td>${lamp(ab[0])}</td><td>${lamp(ab[1])}</td><td class="r">${nfi(q)}${q >= 255 * P.queue_unit_m ? '+' : ''} m</td></tr>`; }).join(''); };
      const legend = () => { const w = P.ways.find(x => x.id === st.way), seen = new Set(dec().tracks.map(t => t.t));
        k.legend(`<div class="t">${esc(C.short)}, ${esc(playPer)}: ${esc(w.name.toLowerCase())}</div>` + P.types.filter(t => seen.has(t)).map(t => `<div class="row"><span class="sw" style="background:${COLOR[t] || '#333'}"></span>${NAME[t] || esc(t)}</div>`).join('') +
          `<div class="row"><span class="sw" style="background:${LIGHT[0]};width:11px;border-radius:50%"></span>Signal for the main road, each side</div><div class="row"><span class="sw" style="background:rgba(180,35,24,0.75)"></span>Queue on a side street</div>`); };
      lay.addTo(k.layer); legend(); tick(true);
      k.$$('#sm-way button').forEach(b => b.onclick = () => { st.way = b.dataset.w; k.$$('#sm-way button').forEach(x => x.setAttribute('aria-pressed', x === b)); legend(); paint(); tick(true); });
      k.$$('#sm-speed button').forEach(b => b.onclick = () => { st.speed = +b.dataset.v; k.$$('#sm-speed button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
      const pb = k.$('#sm-play'); if (pb) pb.onclick = () => { st.playing = !st.playing; pb.textContent = st.playing ? 'Pause' : 'Play'; };
      const sl = k.$('#sm-t'); if (sl) sl.oninput = () => { st.t = +sl.value; paint(); tick(); };
      let raf = 0, last = 0;
      const loop = now => { if (!k.alive()) return; if (st.playing) { if (last) { st.t += (now - last) / 1000 * st.speed / P.step_s; if (st.t >= P.frames - 1) st.t = 0; } last = now; paint(); tick(); } else last = 0; raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop); k.onLeave(() => cancelAnimationFrame(raf));
    }
  });
})();
