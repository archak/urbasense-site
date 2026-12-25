/* What opens, and when: every project in the city's register on its date. The timeline bar along the foot of the map
   moves through the months; a project is drawn dashed until its date and solid from then on. The register is one file in
   the engine for each city, and this screen draws its public copy: a changed date there shows here after one rebuild. */
(() => {
'use strict';
const T = window.Timeline;
// a group of the register: its name, its colour, and what one of its rows is called
const SETS = { roads: ['Roads, bridges and tunnels', '#2b78d6', 'road, bridge and tunnel project'], transit: ['Metro, rail and buses', '#f0562b', 'metro, rail and bus project'],
  growth: ['Large developments', '#12a06a', 'large development'], works: ['Street works', '#b0672a', 'street works project'], plans: ['Programmes and studies', '#8a5cd1', 'programme or study'] };
const WORD = { open: 'Open', building: 'Being built', planned: 'Planned', running: 'Under way' };

// the present month: the reader's own, or the register's when a clock is behind it
const today = d => { const t = new Date(); return Math.max(t.getFullYear() * 12 + t.getMonth(), T.month(d.asof)); };
const dated = rows => rows.filter(r => r.status !== 'open' && r.target).sort((a, b) => T.month(a.target.on) - T.month(b.target.on) || a.name.localeCompare(b.name));
const due = (rows, now) => dated(rows).filter(r => T.month(r.target.on) >= now);
const by = on => (String(on).length === 4 ? 'the end of ' : '') + T.words(on);
// the headline looks to the end of the fourth year from now; what is due later is counted, not listed
const soon = (rows, now) => { const end = 12 * (Math.floor(now / 12) + 4) + 11, near = rows.filter(r => T.month(r.target.on) <= end); return near.length && near.length < rows.length ? { n: near.length, by: `the end of ${Math.floor(end / 12)}`, later: rows.length - near.length } : { n: rows.length, by: by(rows[rows.length - 1].target.on), later: 0 }; };
const parts = r => (!r.line ? [] : Array.isArray(r.line[0][0]) ? r.line : [r.line]);
const far = (a, b) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * 0.94), len = p => p.reduce((s, q, i) => (i ? s + far(p[i - 1], q) : 0), 0);
// where a project's name stands: at its place, or half way along the longest piece of its line
function mid(r) {
  if (r.at) return r.at; const p = parts(r).reduce((a, b) => (len(b) > len(a) ? b : a)); let left = len(p) / 2;
  for (let i = 1; i < p.length; i++) { const d = far(p[i - 1], p[i]); if (d >= left) return [0, 1].map(c => p[i - 1][c] + (p[i][c] - p[i - 1][c]) * (d ? left / d : 0)); left -= d; }
  return p[p.length - 1];
}
const when = r => (r.opened ? 'opened ' + T.words(r.opened.on) : r.status === 'open' ? 'open' : r.target ? 'due ' + T.words(r.target.on) : r.ends ? `${T.words(r.start.on)} to ${T.words(r.ends.on)}` : r.start ? 'from ' + T.words(r.start.on) : 'no date given yet');

window.Decide.register({
  id: 'projects', group: 'growth', icon: 'projects', short: 'Projects by date', title: 'What opens, and when?', metro: false,
  blurb: 'Every road, bridge, tunnel, metro and rail project in the city on its date, with a bar that moves through the months.',
  lead: {
    file: 'register', pub: true,
    say(k, d) { const R = due(d.rows.filter(r => r.group === 'roads'), today(d)); if (R.length < 2) return null; const s = soon(R, today(d)); return [`<b>${k.nfi(s.n)} road, bridge and tunnel project${s.n === 1 ? '' : 's'}</b> ${s.n === 1 ? 'is' : 'are'} due to open by ${s.by}${s.later ? `, and ${k.nfi(s.later)} after that` : ''}.`, d.reliability.grade]; },
    show(k, d) {
      const R = due(d.rows.filter(r => r.group === 'roads' && (r.line || r.at)), today(d)), blue = SETS.roads[1], y = k.Z.map(z => z.pt[0]), x = k.Z.map(z => z.pt[1]);
      const inside = p => p[0] > Math.min(...y) - 0.005 && p[0] < Math.max(...y) + 0.005 && p[1] > Math.min(...x) - 0.02 && p[1] < Math.max(...x) + 0.02, near = R.filter(r => inside(mid(r)));
      return { title: 'Roads, bridges and tunnels due to open', key: [[blue, 'A project with a date', 'line']], lines: R.flatMap(r => parts(r).map(at => ({ at, color: blue }))),
        dots: near.filter(r => !r.line).map(r => ({ at: r.at, r: 4.5, color: blue })), names: near.map(r => ({ at: mid(r), r: 5, html: k.esc(r.name) })) };
    } },

  async run(k) {
    const [d] = await Promise.all([k.pub('register'), k.plan.read()]); if (!k.alive()) return;
    const { $, $$, esc, L, map } = k, st = k.state, now = today(d), phone = matchMedia('(max-width:820px)').matches, sets = Object.keys(SETS).filter(g => d.rows.some(r => r.group === g));
    if (!sets.includes(st.set)) st.set = 'all';
    const plans = st.set === 'plans', mine = d.rows.filter(r => (st.set === 'all' ? r.group !== 'plans' : r.group === st.set)), S = (r, m) => T.state(r, m, now);
    const D = dated(mine), D1 = due(mine, now), late = D.filter(r => !D1.includes(r)), open0 = mine.filter(r => S(r, now) === 'open').length;
    const noun = n => { const w = st.set === 'all' ? 'project' : SETS[st.set][2]; return n === 1 ? w : w === 'programme or study' ? 'programmes and studies' : w + 's'; };

    // ---- the months the bar covers: back to the first opening on record, two years at most, and on to the last date
    const y = Math.floor(now / 12), year = f => mine.filter(r => r[f]).map(r => Math.floor(T.month(r[f].on) / 12));
    const from = 12 * (phone ? y : Math.max(y - 2, Math.min(y, ...year('opened'), ...year('start')))), to = 12 * Math.max(y + 1, ...year('target'), ...year('likely'), ...year('ends')) + 11;
    st.at = Math.max(from, Math.min(to, st.at == null ? now : st.at));

    k.inputs(`<div class="chips" id="pj-set" role="group" aria-label="Show">${['all'].concat(sets).map(g => `<button class="chip" data-g="${g}" aria-pressed="${g === st.set}">${g === 'all' ? 'All projects' : SETS[g][0]}</button>`).join('')}</div>`);
    $$('#pj-set button').forEach(b => { b.onclick = () => { st.set = b.dataset.g; st.sel = null; k.rerender(); }; });

    // ---- the words, for any month. A project that is open but has no opening date on record is left out of the past
    const tally = m => { const o = mine.filter(r => S(r, m) === 'open'), bare = m < now ? o.filter(r => !r.opened).length : 0; return { open: o.length - bare, bare, rest: mine.length - o.length }; };
    function finding(m) {
      if (plans) { const n = mine.filter(r => r.status === 'running').length, p = mine.filter(r => r.status === 'planned').length; return `<b>${k.nfi(n)} ${noun(n)}</b> ${n === 1 ? 'is' : 'are'} under way and ${k.nfi(p)} more ${p === 1 ? 'is' : 'are'} planned.`; }
      const more = D.filter(r => S(r, m) === 'open'), next = D1.find(r => S(r, m) !== 'open'), then = next ? ` Next is ${esc(next.name)}, due ${T.words(next.target.on)}.` : '', few = phone ? 2 : 3;
      if (m < now) { const t = tally(m); return `By the end of ${T.name(m)}, <b>${k.nfi(t.open)}</b> of the ${k.nfi(open0)} ${noun(open0)} open today had opened${t.bare ? `; the register does not date ${k.nfi(t.bare)} of the others` : ''}.`; }
      if (m === now && D1.length) { const s = soon(D1, now), wait = late.length ? ` ${k.nfi(late.length)} more ${late.length === 1 ? 'was' : 'were'} due by now, and no report of ${late.length === 1 ? 'its' : 'their'} opening was found.` : ''; return `<b>${k.nfi(s.n)} ${noun(s.n)}</b> ${s.n === 1 ? 'is' : 'are'} due to open by ${s.by}${s.later ? `, and ${k.nfi(s.later)} after that` : ''}.${then}${phone ? '' : wait}`; }
      if (m === now) return `<b>${k.nfi(open0)} ${noun(open0)}</b> ${open0 === 1 ? 'is' : 'are'} open today. None of the others has a date yet.`;
      if (!more.length) return `Nothing more is due to open by the end of <b>${T.name(m)}</b>.${then}`;
      const say = more.slice(-few).reverse().map(r => esc(r.name)), rest = more.length - say.length;
      return `By the end of ${T.name(m)}, <b>${k.nfi(more.length)} more ${noun(more.length)}</b> ${more.length === 1 ? 'is' : 'are'} due to be open: ${rest ? say.join(', ') + ` and ${k.nfi(rest)} other${rest > 1 ? 's' : ''}` : say.length > 1 ? say.slice(0, -1).join(', ') + ' and ' + say[say.length - 1] : say[0]}.${phone ? '' : then || ' That is every one with a date.'}`;
    }
    const figures = m => { const t = tally(m); return plans ? '' : k.tiles([[m === now ? 'Open today' : m > now ? 'Open or due to be open' : 'Open by then', m > now ? k.delta(open0, t.open, k.nfi) : `<b class="num">${k.nfi(t.open)}</b>`], ['Still being built or planned', `<b class="num">${k.nfi(t.rest)}</b>`]]); };

    // ---- the list, each with where its dates come from
    const src = r => { const all = ['target', 'opened', 'start', 'ends'].filter(f => r[f]).map(f => r[f]).concat(r.links || []), one = [...new Map(all.map(s => [s.url || s.by, s])).values()];
      return (one.length > 1 ? 'Sources: ' : 'Source: ') + one.map(s => (s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.by)}</a>` : esc(s.by))).join('; ') + '.'; };
    const brief = s => String(s || '').replace(/\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]+(?= \d{4})/g, '$1');          // for the note's table, where each row has one line
    const stop = s => (s ? esc(s) + (/[.?!]$/.test(s) ? ' ' : '. ') : '');
    // the switches of Test a plan, on the same projects: on here is on there. One that has none says why
    const sw = r => { const q = k.plan.of(r.id); return !q || (r.status === 'open' && !q.r.case) ? '' : q.r.case ? `<div class="pj-do"><button type="button" class="swt" data-sw="${esc(r.id)}" role="switch" aria-checked="${k.plan.on(r.id)}" aria-label="${esc(r.name)} in the plan"><i></i>In the plan</button><span>${k.plan.say(r.id)}</span></div>` : `<p>It has no switch: ${esc(q.r.why_not)}.</p>`; };
    const inPlan = () => { const w = k.plan.words; return w ? `<div class="pj-plan"><p><b>In the plan:</b> ${esc(w)}.</p><a class="btn pri" href="#plan">See the whole effect</a></div>` : ''; };
    const item = r => `<div class="pj" data-id="${esc(r.id)}"><button type="button"><i class="pj-i" role="img" style="--c:${SETS[r.group][1]}"></i><b>${esc(r.name)}</b><span class="num">${r.status !== 'open' && r.target ? T.words(r.target.on) : r.opened ? T.words(r.opened.on) : r.ends || r.start ? T.words((r.ends || r.start).on) : ''}</span></button>
      <p>${stop(r.agency)}${stop(r.place)}${stop(r.note)}${r.ends ? `From ${T.words(r.start.on)} to ${T.words(r.ends.on)}. ` : ''}${r.likely ? `A later report gives ${T.words(r.likely.on)} (${r.likely.url ? `<a href="${esc(r.likely.url)}" target="_blank" rel="noopener">${esc(r.likely.by)}</a>` : esc(r.likely.by)}). ` : ''}${src(r)}</p>${sw(r)}</div>`;
    const done = mine.filter(r => r.status === 'open').sort((a, b) => (b.opened ? T.month(b.opened.on) : 0) - (a.opened ? T.month(a.opened.on) : 0) || a.name.localeCompare(b.name)), none = mine.filter(r => r.status !== 'open' && !r.target);
    const fold = (id, t, list) => (list.length ? `<details class="fold pj-fold" id="${id}"${st[id] ? ' open' : ''}><summary>${t} (${k.nfi(list.length)})</summary><div class="pjs">${list.map(item).join('')}</div></details>` : '');
    const F = { text: finding(st.at) };
    k.finding(F.text);
    k.out(`<div id="pj-top"></div><div id="pj-plan">${plans ? '' : inPlan()}</div>` + (plans ? `<div class="pjs">${none.concat(done).map(item).join('')}</div>` : (D1.length ? `<h4>Due to open</h4><div class="pjs">${D1.map(item).join('')}</div>` : '') + (late.length ? `<h4>Due by now, opening not confirmed</h4><div class="pjs">${late.map(item).join('')}</div>` : '') + fold('pj-none', 'No date given yet', none) + fold('pj-done', 'Open already', done)) +
      k.basis(d.prov) + k.rel(d.reliability.grade, esc(d.reliability.why), '') + k.checks(d.checks) + k.actions(), null, {
      get title() { return plans ? 'Programmes and studies' : st.at > now ? `What opens by the end of ${T.name(st.at)}` : 'What opens, and when'; }, get finding() { return k.plain(F.text); },
      get table() { return [['Project', 'Agency', plans ? 'Date' : 'Target date', 'Source', plans ? 'State' : st.at > now ? 'By then' : 'State'], (plans ? none.concat(done) : D).map(r => { const s = r.target || r.opened || r.ends || r.start || (r.links || [])[0] || {}; return [r.name, r.agency, brief(r.target ? T.words(r.target.on) : when(r)), brief(s.by), plans ? WORD[r.status] : S(r, st.at) === 'open' ? 'Due to open' : WORD[S(r, st.at)]]; })]; },
      rel: 'Indicative. ' + d.reliability.why, basis: `The city's project register as of ${T.words(d.asof)}. Each date is from the report or paper named beside it.`, get figcap() { return `Projects at the end of ${T.name(st.at)}: solid lines open or due to be open, dashed lines being built, dotted lines planned.`; },
      limits: 'A date is as exact as its source: a target of 2028 counts as open at the end of 2028. Some lines are drawn roughly between the ends of a project.', foot: 'Prepared with City Stack. Map: OpenStreetMap.' });
    // A phone shows the finding above the map. It is given the room its longest wording needs, so that the bar does not move
    // under the finger that drags it.
    if (phone) { const p = $('#dc-finding p'); let most = 0; for (let m = from; m <= to; m++) { p.innerHTML = finding(m); most = Math.max(most, p.offsetHeight); } p.innerHTML = F.text; p.style.minHeight = most + 'px'; }
    for (const id of ['pj-none', 'pj-done']) { const f = $('#' + id); if (f) f.ontoggle = () => { st[id] = f.open; }; }

    // ---- the map: what is open today stands back, what opens as the bar moves stands out
    k.zonesOff(); let hot = null;
    const drawn = mine.filter(r => r.line || r.at).sort((a, b) => !!a.target - !!b.target).map(r => {
      const P = parts(r), c = SETS[r.group][1], quiet = { interactive: false }, grab = P.length ? L.polyline(P, { renderer: k.svg, weight: 18, opacity: 0 }) : L.circleMarker(r.at, { renderer: k.svg, radius: 14, opacity: 0, fillOpacity: 0 });
      const el = P.length ? [L.polyline(P, { ...quiet, renderer: k.deco, color: '#ffffff' }), L.polyline(P, { ...quiet, renderer: k.deco, color: c })] : [L.circleMarker(r.at, { ...quiet, renderer: k.canvas, color: c, weight: 2.5, fillOpacity: 1 })];
      el.concat(grab).forEach(e => e.addTo(k.layer));
      grab.bindTooltip(`<b>${esc(r.name)}</b><br>${esc(r.agency)}, ${when(r)}${r.rough ? '<br><small>Drawn roughly between its ends</small>' : ''}`, { sticky: true }).on('click', () => pick(r.id, true)).on('mouseover', () => { hot = r.id; look(st.at); }).on('mouseout', () => { hot = null; look(st.at); });
      return { r, c, el, key: '' };
    });
    function look(m) {
      for (const q of drawn) {
        const s = S(q.r, m), fresh = s === 'open' && S(q.r, now) !== 'open', lit = hot === q.r.id || st.sel === q.r.id, key = s + fresh + lit; if (key === q.key) continue; q.key = key;
        const w = (s === 'planned' ? 2.4 : s === 'building' ? 3.4 : fresh ? 5.5 : 2.8) + (lit ? 2.6 : 0);
        if (q.el.length === 2) { q.el[0].setStyle({ weight: w + 3, opacity: s === 'open' ? 0.95 : 0.75 }); q.el[1].setStyle({ weight: w, opacity: s === 'planned' ? 0.8 : 1, dashArray: s === 'open' ? null : s === 'building' ? '7 8' : '1 7' }); }
        else { q.el[0].setStyle({ fillColor: s === 'open' ? q.c : '#ffffff' }); q.el[0].setRadius((fresh ? 7 : 5) + (lit ? 2 : 0)); }
      }
    }
    // The name of each project with a date, where there is room for it. A phone names only the latest to open.
    const tags = D.filter(r => r.line || r.at).map(r => ({ r, on: T.month(r.target.on), icon: L.marker(mid(r), { interactive: false, keyboard: false, icon: L.divIcon({ className: 'nm pj-nm', html: esc(r.name), iconSize: null }) }).addTo(k.layer) }));
    const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    function place() {
      const size = map.getSize(), full = [], last = Math.max(...tags.filter(t => S(t.r, st.at) === 'open').map(t => t.on)), lab = map.getPane('cs-label'), o = map.getContainer().getBoundingClientRect(), lg = $('#dc-legend');
      if (lg && lg.offsetWidth) { const b = lg.getBoundingClientRect(); full.push([b.left - o.left, b.top - o.top, b.right - o.left, b.bottom - o.top]); }
      // of the places that are free, a name takes the one that covers least of the lines and marks of what has a date
      const ink = drawn.filter(q => q.r.target).flatMap(q => (q.r.line ? parts(q.r) : [[q.r.at]]).flatMap(l => { const c = l.map(z => map.latLngToContainerPoint(z)); return c.flatMap((z, i) => { const from = c[Math.max(0, i - 1)], n = Math.max(1, Math.ceil(from.distanceTo(z) / 8)); return Array.from({ length: n }, (_, j) => [from.x + (z.x - from.x) * (j + 1) / n, from.y + (z.y - from.y) * (j + 1) / n]); }); }));
      const on = b => ink.reduce((s, z) => s + (z[0] > b[0] - 3 && z[0] < b[2] + 3 && z[1] > b[1] && z[1] < b[3]), 0);
      for (const t of tags) {
        const e = t.icon.getElement(); if (!e) continue; const p = map.latLngToContainerPoint(t.icon.getLatLng()), w = e.offsetWidth, h = e.offsetHeight, west = p.x < size.x / 2, side = [[9, -h / 2], [-w - 9, -h / 2]], near = [[-w / 2, -h - 9], [-w / 2, 9], [9, 3], [-w - 9, 3], [9, -h - 3], [-w - 9, -h - 3], [18, -h / 2], [-w - 18, -h / 2], [-w / 2, -h - 18], [-w / 2, 18]];
        const q = phone && t.on !== last ? undefined : (west ? side.reverse() : side).concat(near).map(([a, b]) => [p.x + a, p.y + b, p.x + a + w, p.y + b + h, a, b]).filter(b => b[0] > 4 && b[1] > 4 && b[2] < size.x - 4 && b[3] < size.y - 4 && !full.some(f => hit(f, b))).map((b, i) => [10 * on(b) + i, b]).sort((a, b) => a[0] - b[0]).map(c => c[1])[0];
        e.style.visibility = q ? '' : 'hidden'; if (q) { e.style.marginLeft = q[4] + 'px'; e.style.marginTop = q[5] + 'px'; e.classList.toggle('west', q[4] < -w); full.push(q); }
        e.classList.toggle('on', S(t.r, st.at) === 'open');
      }
      // the base map's own names give way to these
      const spots = drawn.filter(q => !q.r.line).map(q => map.latLngToContainerPoint(q.r.at)).map(p => [p.x - 8, p.y - 8, p.x + 8, p.y + 8]);
      if (lab) [...lab.children].forEach(e => { const b = e.getBoundingClientRect(), q = [b.left - o.left, b.top - o.top, b.right - o.left, b.bottom - o.top]; e.style.visibility = full.concat(spots).some(f => hit(f, q)) ? 'hidden' : ''; });
    }
    const legend = m => { const line = (dash, w) => `<svg width="22" height="8" aria-hidden="true"><path d="M2 4h18" stroke="#0f1c2e" stroke-width="${w}" stroke-linecap="round" fill="none"${dash ? ` stroke-dasharray="${dash}"` : ''}/></svg>`;
      k.legend(`<div class="t">${m === now ? 'Projects today' : 'Projects at the end of ' + T.name(m)}</div>` + (st.set === 'all' ? sets.filter(g => g !== 'plans').map(g => `<div class="row"><span class="sw" style="background:${SETS[g][1]}"></span>${SETS[g][0]}</div>`).join('') : '') +
        `<div class="row">${line('', 4)}${m > now ? 'Open or due by then' : 'Open'}</div><div class="row">${line('5 5', 3)}Being built</div><div class="row">${line('0.5 5', 2.4)}Planned</div>`); };

    // ---- a month: everything that follows the handle
    let shown = '';
    function month(m) {
      st.at = m; F.text = finding(m); const p = $('#dc-finding p'), top = $('#pj-top'); if (p) p.innerHTML = F.text; if (top) top.innerHTML = figures(m);
      $$('.pj').forEach(e => { const r = mine.find(x => x.id === e.dataset.id), s = r.status === 'running' ? 'running' : S(r, m), i = $('.pj-i', e); i.className = 'pj-i ' + s; i.setAttribute('aria-label', WORD[s]); });
      look(m); const key = drawn.map(q => q.key).join() + (m > now) + (m === now); if (key !== shown || m <= now) { shown = key; place(); } legend(m);
    }
    function pick(id, fromMap) {
      const r = mine.find(x => x.id === id), on = r.target || r.opened, again = st.sel === id && !fromMap; st.sel = again ? null : id; $$('.pj').forEach(e => e.classList.toggle('sel', e.dataset.id === st.sel));
      const e = $(`.pj[data-id="${id}"]`), f = e && e.closest('details'); if (f) f.open = true; if (fromMap && e) e.scrollIntoView({ block: 'nearest' });
      if (again) { if (frame.isValid()) map.flyToBounds(frame, { ...room, duration: 0.6 }); look(st.at); return; }
      if (!fromMap && (r.line || r.at)) map.flyToBounds(L.latLngBounds(r.line ? parts(r).flat() : [r.at]).pad(0.35), { maxZoom: 13.5, duration: 0.6 });
      if (bar && on && !fromMap) bar.set(T.month(on.on)); look(st.at);
    }
    $$('.pj > button').forEach(b => { b.onclick = () => pick(b.parentNode.dataset.id); });
    $$('.swt').forEach(b => { b.onclick = () => { k.plan.set(b.dataset.sw, !k.plan.on(b.dataset.sw)); $$('.swt').forEach(e => e.setAttribute('aria-checked', k.plan.on(e.dataset.sw))); $('#pj-plan').innerHTML = inPlan(); }; });

    const num = f => r => (r[f] ? T.month(r[f].on) : null), [start, target, opened, likely, ends] = ['start', 'target', 'opened', 'likely', 'ends'].map(num);
    const bar = k.timeline({ label: 'Month', from, to, at: st.at, now, groups: Object.fromEntries(sets.map(g => [g, [SETS[g][0], SETS[g][1]]])), room: () => (matchMedia('(max-width:820px)').matches ? 34 : Math.max(92, Math.min(118, Math.round(innerHeight * 0.15)))),
      rows: mine.map(r => ({ id: r.id, name: r.name, group: r.group, done: r.status === 'open', when: when(r), start: start(r), open: r.status === 'open' ? opened(r) : target(r), likely: likely(r), ends: ends(r) })),
      say: m => { const t = tally(m); return plans ? ['', ''] : [`${k.nfi(t.open)} open`, `${k.nfi(t.open)} open${m > now ? ' or due to be open' : ''}, ${k.nfi(t.rest)} being built or planned`]; }, move: month, over: id => { if (hot !== id) { hot = id; look(st.at); } } });

    // the map opens on the projects with a date, or on all of them where none has one
    const main = drawn.filter(q => q.r.target && (st.set !== 'all' || q.r.group === 'roads')), frame = L.latLngBounds((main.length ? main : drawn).flatMap(q => (q.r.line ? parts(q.r).flat() : [q.r.at])));
    const room = phone ? { paddingTopLeft: [14, 74], paddingBottomRight: [14, 16] } : { padding: [34, 34] };
    if (frame.isValid()) k.fit(frame, 'projects-' + st.set, room); else k.cityView();
    map.on('zoomend moveend resize', place);
    k.onLeave(() => { map.off('zoomend moveend resize', place); const lab = map.getPane('cs-label'); if (lab) [...lab.children].forEach(e => { e.style.visibility = ''; }); });
    month(st.at);
  }
});
})();
