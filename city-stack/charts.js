/* Small drawn charts for the decision panels. Each returns an SVG string sized to its container. */
CS.chart = (() => {
'use strict';
const { esc } = CS;
const nice = v => { const p = Math.pow(10, Math.floor(Math.log10(v || 1))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
// vertical bars, optionally with a low-to-high whisker per bar and a dashed reference line
function bars(o) {
  const W = o.w || 420, H = o.h || 170, m = { l: 34, r: 8, t: 10, b: 26 }, iw = W - m.l - m.r, ih = H - m.t - m.b, n = o.vals.length;
  const top = nice(Math.max(...o.vals, ...(o.hi || [0]), o.ref ? o.ref[0] : 0) * 1.05), y = v => m.t + ih - v / top * ih, bw = iw / n;
  let s = `<svg class="xchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title || '')}">`;
  for (const f of [0, 0.5, 1]) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(top * f)}" y2="${y(top * f)}" class="g"/><text x="${m.l - 5}" y="${y(top * f) + 4}" class="ax" text-anchor="end">${+(top * f).toFixed(1)}</text>`;
  o.vals.forEach((v, i) => { const x = m.l + i * bw, hot = o.hot && o.hot(i);
    s += `<rect x="${(x + bw * 0.14).toFixed(1)}" y="${y(v).toFixed(1)}" width="${(bw * 0.72).toFixed(1)}" height="${(m.t + ih - y(v)).toFixed(1)}" rx="2" class="b${hot ? ' hot' : ''}"><title>${esc(o.labels[i])}: ${v}${o.unit || ''}${o.tip ? ' ' + esc(o.tip(i)) : ''}</title></rect>`;
    if (o.lo && o.hi) s += `<line x1="${(x + bw / 2).toFixed(1)}" x2="${(x + bw / 2).toFixed(1)}" y1="${y(o.lo[i]).toFixed(1)}" y2="${y(o.hi[i]).toFixed(1)}" class="wh"/>`;
    if (n <= 14 || i % Math.ceil(n / 9) === 0) s += `<text x="${(x + bw / 2).toFixed(1)}" y="${H - 8}" class="ax" text-anchor="middle">${esc(o.labels[i])}</text>`; });
  if (o.ref) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(o.ref[0])}" y2="${y(o.ref[0])}" class="ref"/><text x="${W - m.r}" y="${y(o.ref[0]) - 4}" class="ax" text-anchor="end">${esc(o.ref[1])}</text>`;
  return s + '</svg>';
}
// one or more lines over a shared x axis; series = [{name, pts:[[x,y]], cls}]
function lines(o) {
  const W = o.w || 420, H = o.h || 180, m = { l: 36, r: 10, t: 10, b: 26 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
  const xs = o.series.flatMap(q => q.pts.map(p => p[0])), ys = o.series.flatMap(q => q.pts.map(p => p[1])), x0 = Math.min(...xs), x1 = Math.max(...xs), top = nice(Math.max(...ys, o.ymin || 0) * 1.05);
  const X = v => m.l + (v - x0) / (x1 - x0 || 1) * iw, Y = v => m.t + ih - v / top * ih;
  let s = `<svg class="xchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title || '')}">`;
  for (const f of [0, 0.5, 1]) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(top * f)}" y2="${Y(top * f)}" class="g"/><text x="${m.l - 5}" y="${Y(top * f) + 4}" class="ax" text-anchor="end">${o.yfmt ? o.yfmt(top * f) : +(top * f).toFixed(1)}</text>`;
  for (const t of o.xticks || [x0, (x0 + x1) / 2, x1]) s += `<text x="${X(t).toFixed(1)}" y="${H - 8}" class="ax" text-anchor="middle">${o.xfmt ? o.xfmt(t) : t}</text>`;
  o.series.forEach((q, k) => { s += `<path d="${q.pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('')}" class="ln ${q.cls || 'l' + k}"><title>${esc(q.name)}</title></path>`; });
  for (const v of o.marks || []) s += `<line x1="${X(v[0])}" x2="${X(v[0])}" y1="${m.t}" y2="${m.t + ih}" class="ref"/><text x="${X(v[0]) + 3}" y="${m.t + 9}" class="ax">${esc(v[1])}</text>`;
  s += '</svg>';
  if (o.series.length > 1) s += `<div class="xlg">${o.series.map((q, k) => `<span><i class="${q.cls || 'l' + k}"></i>${esc(q.name)}</span>`).join('')}</div>`;
  return s;
}
// a stacked horizontal bar of shares: parts = [[label, value, colour]]
function share(parts, unit) {
  const tot = parts.reduce((a, p) => a + p[1], 0) || 1;
  return `<div class="xshare">${parts.map(p => `<i style="width:${(p[1] / tot * 100).toFixed(1)}%;background:${p[2]}" title="${esc(p[0])}: ${Math.round(p[1] / tot * 100)}%"></i>`).join('')}</div><div class="xlg">${parts.map(p => `<span><i style="background:${p[2]}"></i>${esc(p[0])} ${Math.round(p[1] / tot * 100)}%${unit || ''}</span>`).join('')}</div>`;
}
return { bars, lines, share, nice };
})();
