/* City data: vehicles on the register, road crashes and highway gateways, read from the Ministry's open dashboards and reports. */
window.City = (() => {
'use strict';
const { $, $$, esc, nfi, pct, people } = CS;
const lakh = n => (n / 1e5).toFixed(n >= 1e6 ? 1 : 2).replace(/\.?0+$/, '') + ' lakh';
// vertical bars over years: one hue, value on the last and the highest bar, hover titles on every bar
function barsSvg(vals, labs, o = {}) {
  const W = 640, Hh = 210, l = 8, r = 8, t = 20, b = 26, n = vals.length, max = Math.max(...vals) * 1.08, bw = (W - l - r) / n, hi = vals.indexOf(Math.max(...vals)), f = o.fmt || nfi;
  let s = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(o.label || '')}" class="chart">`;
  for (let g = 1; g <= 3; g++) { const y = t + (Hh - t - b) * (1 - g / 3.2); s += `<line x1="${l}" x2="${W - r}" y1="${y}" y2="${y}" class="grid"/>`; }
  vals.forEach((v, i) => { const h = (Hh - t - b) * v / max, x = l + i * bw + 2, y = Hh - b - h, w = bw - 4, part = o.partial === i;
    s += `<path d="M${x},${Hh - b} V${y + 3} q0,-3 3,-3 H${x + w - 3} q3,0 3,3 V${Hh - b} Z" class="bar${part ? ' part' : ''}"><title>${labs[i]}: ${f(v)}${part ? ' (year not complete)' : ''}</title></path>`;
    if (i === n - 1 || i === hi || (o.mark || []).includes(i)) s += `<text x="${x + w / 2}" y="${y - 5}" class="val">${f(v)}</text>`;
    if (n <= 8 || i % 2 === (n - 1) % 2) s += `<text x="${x + w / 2}" y="${Hh - 8}" class="ax">${labs[i]}</text>`; });
  return s + `<line x1="${l}" x2="${W - r}" y1="${Hh - b}" y2="${Hh - b}" class="base"/></svg>`;
}
// lines over years: at most two series, each labelled at its end
function linesSvg(series, labs, o = {}) {
  const W = 640, Hh = 210, l = 8, r = 132, t = 18, b = 26, n = labs.length, max = Math.max(...series.flatMap(s => s.v)) * 1.12, X = i => l + i * (W - l - r) / (n - 1), Y = v => t + (Hh - t - b) * (1 - v / max), f = o.fmt || (v => v);
  let s = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(o.label || '')}" class="chart">`;
  for (let g = 1; g <= 3; g++) { const v = max * g / 3.4, y = Y(v); s += `<line x1="${l}" x2="${W - r}" y1="${y}" y2="${y}" class="grid"/><text x="${l}" y="${y - 4}" class="ax" style="text-anchor:start">${f(v)}</text>`; }
  series.forEach((q, k) => { s += `<polyline points="${q.v.map((v, i) => X(i) + ',' + Y(v)).join(' ')}" class="ln ln${k}"/>`; q.v.forEach((v, i) => { s += `<circle cx="${X(i)}" cy="${Y(v)}" r="${i === n - 1 ? 4 : 3}" class="pt pt${k}"><title>${esc(q.name)}, ${labs[i]}: ${f(v)}</title></circle>`; });
    s += `<text x="${X(n - 1) + 9}" y="${Y(q.v[n - 1]) + 4}" class="end end${k}">${f(q.v[n - 1])} ${esc(q.name)}</text>`; });
  labs.forEach((lb, i) => { s += `<text x="${X(i)}" y="${Hh - 8}" class="ax">${lb}</text>`; });
  return s + `<line x1="${l}" x2="${W - r}" y1="${Hh - b}" y2="${Hh - b}" class="base"/></svg>`;
}
const spark = a => { const v = a.filter(x => x != null); if (v.length < 3) return ''; const mx = Math.max(...v), mn = Math.min(...v), W = 90, Hh = 22; return `<svg viewBox="0 0 ${W} ${Hh}" class="spark" aria-hidden="true"><polyline points="${v.map((x, i) => (i * W / (v.length - 1)).toFixed(1) + ',' + (Hh - 2 - (Hh - 4) * (x - mn) / Math.max(mx - mn, 1)).toFixed(1)).join(' ')}"/></svg>`; };
const hb = (rows, cls = '') => { const mx = Math.max(...rows.map(r => r[1])); return `<div class="hbars ${cls}">${rows.map(r => `<div class="hb"><span class="n">${esc(r[0])}</span><span class="tr"><i style="width:${Math.max(2, r[1] / mx * 100)}%"></i></span><span class="num v">${r[2] || nfi(r[1])}</span></div>`).join('')}</div>`; };
const src = (s, extra) => `<p class="srcline">Source: <a href="${esc(s[1])}" target="_blank" rel="noopener">${esc(s[0])}</a>${extra ? '. ' + extra : ''}</p>`;

function render(M) {
  const V = M.vahan, U = V.units, gm = U.filter(u => u.gm), mh = U.find(u => u.id === 'MH0'), sum = f => gm.reduce((s, u) => s + f(u), 0), ny = V.years.length, fy = V.flow_years.length;
  const active = sum(u => u.active), popn = sum(u => u.pop2011), reg = V.years.map((y, i) => sum(u => u.reg[i])), ev = V.flow_years.map((y, i) => sum(u => u.ev[i]) / sum(u => u.reg[ny - fy + i])), evMH = V.flow_years.map((y, i) => mh.ev[i] / mh.reg[ny - fy + i]);
  const C = M.crashes, last = C.morth[C.morth.length - 1], first = C.morth[0], cls = k => sum(u => u.cls[k]), fuel = k => sum(u => u.fuel[k]), k0 = fy - 8;
  const kp = [[lakh(active), 'vehicles active on the register in ' + esc(CS.area.core), `${Math.round(active / popn * 1000)} for every 1,000 residents (Census 2011)`], [lakh(reg[ny - 2]), 'new registrations in 2025', `${lakh(reg[ny - 1])} already in 2026, to 1 December`], [pct(ev[fy - 1]), 'of this year\'s registrations are battery-electric', `Maharashtra as a whole: ${pct(evMH[fy - 1])}`], [nfi(last.killed), 'people killed on the roads in ' + last.y, `${nfi(first.killed)} in ${first.y}; ${nfi(last.acc)} accidents recorded in ${last.y}`]];
  const T = M.tolls, tm = T.months.length - 1, show = ['Khaniwade', 'Arjunali', 'Shilphata', 'Shedung', 'Kharpada'], dim = m => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 0).getDate(); }, mname = m => new Date(m + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const gates = show.map(n => T.plazas.find(p => p.name === n)).filter(p => p && p.total[tm] != null);
  $('#city').innerHTML = `
  <div class="pagehead"><p class="eyebrow">City data · Ministry of Road Transport and Highways</p><h2>Vehicles, crashes and highway gateways</h2><p class="lede">Read on 2 December 2026 from the Ministry's open dashboards and reports. Nothing here is estimated. Record-level data needs the Ministry's approval.</p></div>
  <div class="kpis big">${kp.map(k => `<div class="kpi"><div class="v">${k[0]}</div><div class="k">${k[1]}</div><div class="s">${k[2]}</div></div>`).join('')}</div>
  <div class="grid g2">
    <div class="card"><h3>New vehicles registered each year, ${esc(CS.area.core)}</h3>${barsSvg(reg, V.years.map(y => "'" + String(y).slice(2)), { fmt: lakh, partial: ny - 1, label: 'New vehicle registrations per year' })}<p class="hint">Four RTOs: Tardeo, Andheri, Wadala and Borivali. 2026 runs to 1 December and is already above 2025.</p></div>
    <div class="card"><h3>Battery-electric share of new registrations</h3>${linesSvg([{ name: 'Mumbai', v: ev.slice(k0) }, { name: 'Maharashtra', v: evMH.slice(k0) }], V.flow_years.slice(k0).map(y => "'" + String(y).slice(2)), { fmt: v => (v * 100).toFixed(1) + '%', label: 'Battery-electric share of registrations' })}<p class="hint">Mumbai was ahead of the State until 2021 and has trailed it since.</p></div>
  </div>
  <div class="grid g2">
    <div class="card"><h3>What is on the register</h3>${hb([['Two-wheelers', cls('tw')], ['Cars', cls('car')], ['Auto-rickshaws', cls('auto')], ['Taxis and cabs', cls('taxi')], ['Goods vehicles', cls('goods')], ['Buses', cls('bus')]].map(r => [r[0], r[1], lakh(r[1])]))}
      <h4>By fuel</h4>${hb([['Petrol', fuel('petrol')], ['CNG and LPG', fuel('gas')], ['Diesel', fuel('diesel')], ['Battery-electric', fuel('ev')], ['Hybrid', fuel('hybrid')]].map(r => [r[0], r[1], lakh(r[1])]), 'alt')}
      <p class="hint">${pct(sum(u => u.compliant) / active)} of active vehicles are marked compliant on the register. ${lakh(sum(u => u.old))} were first registered before 2012.</p></div>
    <div class="card"><h3>By transport office</h3><div class="tblwrap"><table class="tbl"><thead><tr><th>Office</th><th class="r">Active</th><th class="r">Per 1,000 residents</th><th class="r">Cars per 1,000</th><th class="r">Electric share, 2026</th></tr></thead><tbody>
      ${U.filter(u => u.region).map(u => `<tr><td><b>${esc(u.office)}</b> <small>${esc(u.code)} · ${esc(u.area)}</small></td><td class="r num">${lakh(u.active)}</td><td class="r num">${u.pop2011 ? Math.round(u.active / u.pop2011 * 1000) : ''}</td><td class="r num">${u.pop2011 ? Math.round(u.cls.car / u.pop2011 * 1000) : ''}</td><td class="r num">${pct(u.ev[fy - 1] / u.reg[ny - 1])}</td></tr>`).join('')}</tbody></table></div>
      <p class="hint">A vehicle is counted where it is registered, not where it runs. Per-resident figures use Census 2011 for the wards each Mumbai office serves.</p></div>
  </div>${src(V.src, 'Queried office by office; totals by category, fuel and class agree exactly.')}
  <div class="grid g2">
    <div class="card"><h3>People killed on the roads of ${esc(CS.area.core)}</h3>${barsSvg(C.morth.map(c => c.killed), C.morth.map(c => String(c.y)), { label: 'Road deaths per year', mark: [0] })}<p class="hint">Police-reported, from the Ministry's tables for cities above a million people. Mumbai ranked ${last.rk}th of 50 cities for deaths in ${last.y}.</p>${src(C.src)}</div>
    <div class="card"><h3>Who died, ${C.city.year}</h3>${hb(C.city.users.filter(u => u[1] > 2).map(u => [u[0], u[1], u[1] + ' · ' + pct(u[1] / C.city.deaths)]), 'warm')}<h4>What struck them</h4>${hb(C.city.struck_by.filter(u => u[0] !== 'Not recorded' && u[1] > 10).map(u => [u[0], u[1]]), 'alt')}${src(C.city.src)}</div>
  </div>
  <div class="grid g2">
    <div class="card"><h3>Corridors with most deaths, 2021 to 2023</h3><div class="tblwrap"><table class="tbl"><thead><tr><th>Road</th><th class="r">Deaths</th><th class="r">Length</th><th class="r">Per km</th></tr></thead><tbody>${C.city.corridors.slice(0, 9).map(c => `<tr><td><b>${esc(c[0])}</b></td><td class="r num">${c[2]}</td><td class="r num">${c[1]} km</td><td class="r num">${(c[2] / c[1]).toFixed(1)}</td></tr>`).join('')}</tbody></table></div><p class="hint">Per kilometre, the 1.2 km of Dr Babasaheb Ambedkar Road is the deadliest stretch on the list.</p></div>
    <div class="card"><h3>Junctions with most deaths within 250 m</h3>${hb(C.city.junctions.slice(0, 9).map(j => [j[0], j[1]]), 'warm wide')}<p class="hint">Three years together, as the city police report counts them.</p></div>
  </div>
  <div class="card"><h3>Highway gateways into the region, ${mname(T.months[tm])}</h3><div class="tblwrap"><table class="tbl"><thead><tr><th>Fee plaza</th><th class="r">Vehicles a day</th><th class="r">Cars</th><th class="r">Trucks of 3 axles or more</th><th class="r">Toll paid</th><th>Since ${mname(T.months[0]).split(' ')[0].slice(0, 3)} ${T.months[0].slice(0, 4)}</th></tr></thead><tbody>
    ${gates.map(p => `<tr><td><b>${esc(p.name)}</b> <small>${esc(p.road)} · ${esc(p.where)}</small></td><td class="r num">${nfi(p.total[tm] / dim(T.months[tm]))}</td><td class="r num">${pct(p.cars[tm] / p.total[tm])}</td><td class="r num">${pct(p.heavy[tm] / p.total[tm])}</td><td class="r num">Rs ${(p.rs[tm] / 1e7).toFixed(1)} cr</td><td>${spark(p.total)}</td></tr>`).join('')}</tbody></table></div>
    <p class="hint">FASTag transactions at national-highway plazas, both directions together. The Mumbai entry points, the Sea Link, the expressway to Pune and Atal Setu belong to State agencies and are not in these tables.</p>${src(T.src)}</div>
  <div class="grid g2">
    <div class="card"><h3>Checked against outside figures</h3><div class="chk">${M.checks.map(c => { const d = Math.abs(c.ours - c.ref) / c.ref, ok = d <= 0.01; return `<div><span class="pill ${ok ? 'good' : 'warn'}">${ok ? 'Agrees' : 'Differs'}</span><div><b>${esc(c.what)}</b><small>Here ${nfi(c.ours)}; ${esc(c.by)}: ${esc(c.ref_text)}</small></div></div>`; }).join('')}</div></div>
    <div class="card gated"><h3>Not public yet</h3><p>Three datasets would sharpen every answer in this product, and each needs the Ministry's approval:</p><ul><li><b>Vahan by PIN code</b>: where vehicles are kept inside each RTO's area.</li><li><b>eDAR / iRAD crash records</b>: the place, hour and road feature of every crash.</li><li><b>FASTag by hour and direction</b>: when freight and intercity traffic enter the city.</li></ul><p>None of the three is open data. The Ministry's <a href="${esc(M.policy[1])}" target="_blank" rel="noopener">data-sharing policy</a> of 18 August 2025 sets out who may receive them and on what terms.</p></div>
  </div>`;
}
function init(M) { if (!M) { $('#city').innerHTML = '<p class="hint">The vehicles and road safety file did not load.</p>'; return; } try { render(M); } catch (e) { $('#city').innerHTML = `<p style="color:var(--bad)">This page could not be drawn (${esc(e.message)}).</p>`; console.error(e); } }
return { init };
})();
