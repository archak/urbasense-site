/* The timeline bar: projects on their dates, along the foot of a map. The years run across. Each project has a lane,
   hatched while it is being built, solid once it is open and faint where the start of work is not on record, and one handle moves through the months by mouse, by touch
   and by the arrow keys (Shift with them for a year, Home and End for the ends). Where the lanes would be too thin to
   read, the projects that are open already share one for each group, with a dot for each opening, and the rest keep
   their own; where even that is too many, all of them share.

   Timeline.make(box, o) fills the box and returns { set(month), at(), end() }. Months are counted as month() counts them.
     o.rows     [{ id, name, when, group, done, start, open, likely, ends }, ...]   months, the words for its date, and
                                                                              whether it is open already
     o.groups   { id: [name, colour], ... }                                   in the order they fold
     o.from, o.to, o.at, o.now                                                the first and last month, the handle, today
     o.room     how many pixels the lanes may take, as a function
     o.say(m)   [a few words under the date, the same in full for a screen reader]
     o.move(m)  called when the handle comes to a month;  o.over(id)  when the mouse is on a lane, or null
   A row that ends (street works, a contract) is hatched from its start to its end and has nothing after it. */
window.Timeline = (() => {
'use strict';
const { esc, icon } = CS, TOP = 7, AXIS = 23, THIN = 4.5, THICK = 7, SHARED = 11, BEAT = 170;
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const STEP = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -12, PageUp: 12 };
let made = 0;

// A date is as exact as its source: '2027-05-31', '2028-02' or '2028'. It counts from the end of the period it names, so
// a target of 2028 counts from December 2028.
const bits = d => String(d).split('-').map(Number);
const month = d => { const p = bits(d); return p[0] * 12 + (p[1] || 12) - 1; };
const words = d => { const p = bits(d); return [p[2], p[1] && MON[p[1] - 1], p[0]].filter(Boolean).join(' '); };
const name = (m, short) => `${MON[m % 12].slice(0, short ? 3 : 9)} ${Math.floor(m / 12)}`;

// What a row of the register is by the end of a month. One marked open is open from its opening date, or throughout when
// that is not recorded. Any other is due on its target, and is never called open this month or before it, because the
// register has not said that it is.
const state = (r, m, now) => (r.status === 'open' ? (r.opened && month(r.opened.on) > m ? 'building' : 'open') : r.target && m > now && month(r.target.on) <= m ? 'open' : r.status === 'planned' ? 'planned' : 'building');

// where a key takes the handle, or null for a key that is not the bar's
const step = (key, shift, at, lo, hi) => { const by = STEP[key], to = key === 'Home' ? lo : key === 'End' ? hi : by ? at + (shift && Math.abs(by) === 1 ? 12 * by : by) : null; return to == null ? null : Math.max(lo, Math.min(hi, to)); };

// The lanes for so many pixels: one a project, in the order they open. Where those would be too thin, the projects that are
// open already share one a group and the rest keep their own; where they still would be, all of them share.
const last = r => (r.open != null ? r.open : r.ends);
function lanes(rows, groups, room, lo = -Infinity) {
  const own = rows.filter(r => last(r) != null && last(r) >= lo).sort((a, b) => last(a) - last(b) || a.name.localeCompare(b.name));
  for (const [together, alone] of [[[], own], [own.filter(r => r.done), own.filter(r => !r.done)], [own, []]]) {
    const top = Object.keys(groups).filter(g => together.some(r => r.group === g)), h = Math.min(THICK, (room - top.length * SHARED) / Math.max(1, alone.length)); if (alone.length && h < THIN) continue;
    const tall = alone.length ? SHARED : Math.min(17, room / Math.max(1, top.length));
    return { folded: top.length > 0, pitch: alone.length ? h : tall, lanes: [...top.map(g => ({ group: g, shared: true, h: tall, rows: together.filter(r => r.group === g) })), ...alone.map(r => ({ group: r.group, h, rows: [r] }))] };
  }
}

function make(box, o) {
  const lo = o.from, hi = o.to, span = hi - lo + 1, uid = 'tl' + ++made, keep = m => Math.max(lo, Math.min(hi, Math.round(m)));
  let at = keep(o.at), W = 0, L = null, frame = 0, timer = 0, held = null;
  const x = m => (m - lo) / span * W;
  // a play button only where movement is welcome
  box.innerHTML = `<div class="tl">${matchMedia('(prefers-reduced-motion:reduce)').matches ? '' : '<button type="button" class="tl-play"></button>'}<div class="tl-date"><b></b><span></span></div><div class="tl-track"><svg aria-hidden="true"></svg><div class="tl-grip" role="slider" tabindex="0" aria-label="${esc(o.label || 'Month')}" aria-valuemin="0" aria-valuemax="${hi - lo}"></div></div><div class="tl-tip" hidden></div></div>`;
  const q = s => box.querySelector(s), bar = q('.tl'), track = q('.tl-track'), svg = q('svg'), grip = q('.tl-grip'), tip = q('.tl-tip'), btn = q('.tl-play'), day = q('.tl-date b'), sub = q('.tl-date span');

  function draw() {
    L = lanes(o.rows, o.groups, o.room ? o.room() : 34, lo); const tall = L.lanes.reduce((s, l) => s + l.h, 0), room = Math.max(34, Math.round(tall)); let next = TOP + (room - tall) / 2;
    L.lanes.forEach(l => { l.y = next; next += l.h; }); bar.style.height = room + TOP + AXIS + 'px'; W = track.clientWidth; if (!W) return;
    const H = TOP + room, hue = g => (o.groups[g] || ['', '#6b7c93'])[1], years = []; let dots = '';
    for (let y = Math.ceil(lo / 12); y * 12 <= hi; y++) years.push(y);
    const rect = (a, b, y, h, fill, faint) => (b > a ? `<rect x="${a.toFixed(1)}" y="${y.toFixed(1)}" width="${(b - a).toFixed(1)}" height="${h.toFixed(1)}" rx="1" fill="${fill}"${faint ? ' opacity=".15"' : ''}/>` : '');
    const lane = l => { const h = l.shared ? 4 : l.h - 2, mid = l.y + l.h / 2, y = mid - h / 2, hatch = `url(#${uid}-${l.group})`;
      if (!l.shared) { const r = l.rows[0], known = r.start != null, b = x(last(r) + 1), a = known ? x(Math.max(lo, r.start)) : r.done ? b : Math.min(b, x(o.now != null ? keep(o.now) : lo));
        return (known ? '' : rect(0, a, y, h, hue(l.group), true)) + rect(a, b, y, h, hatch) + (r.open != null ? rect(b, W, y, h, hue(l.group)) : '') + (r.likely != null && r.likely <= hi ? `<path class="tl-likely" d="M${x(r.likely + 1).toFixed(1)} ${(mid - 3.5).toFixed(1)}l3.5 3.5l-3.5 3.5l-3.5 -3.5z"/>` : ''); }
      const when = new Map(), b = x(Math.max(...l.rows.map(last)) + 1); l.rows.forEach(r => when.set(last(r), (when.get(last(r)) || 0) + 1));
      dots += [...when].map(([m, c]) => `<circle class="tl-dot" data-m="${m}" cx="${Math.min(W - 2, x(m + 1)).toFixed(1)}" cy="${mid.toFixed(1)}" r="${Math.min(7, l.h / 2, 3.2 + 0.8 * c).toFixed(1)}" style="--c:${hue(l.group)}"/>`).join('');
      return rect(x(lo), b, y, h, hatch) + (l.rows.every(r => r.open != null) ? rect(b, W, y, h, hue(l.group)) : ''); };
    svg.setAttribute('width', W); svg.setAttribute('height', H + AXIS);
    svg.innerHTML = `<defs>${Object.keys(o.groups).map(g => `<pattern id="${uid}-${g}" width="4.5" height="4.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4.5" height="4.5" fill="${hue(g)}" opacity=".2"/><rect width="1.8" height="4.5" fill="${hue(g)}"/></pattern>`).join('')}</defs>` +
      years.map(y => (y * 12 > lo ? `<line class="tl-year" x1="${x(y * 12).toFixed(1)}" x2="${x(y * 12).toFixed(1)}" y1="2" y2="${H + 5}"/>` : '')).join('') + L.lanes.map(lane).join('') +
      `<rect class="tl-veil" y="0" height="${H - 1}"/>${dots}<line class="tl-base" x1="0" x2="${W}" y1="${H + 0.5}" y2="${H + 0.5}"/>` +
      (W / span >= 7 ? Array.from({ length: span }, (_, i) => `<line class="tl-base" x1="${x(lo + i).toFixed(1)}" x2="${x(lo + i).toFixed(1)}" y1="${H}" y2="${H + 3}"/>`).join('') : '') +
      (o.now >= lo && o.now <= hi ? `<path class="tl-today" d="M${x(o.now + 1).toFixed(1)} ${H + 1}l3.5 6h-7z"/>` : '') +
      years.map(y => { const a = Math.max(0, x(y * 12)), b = Math.min(W, x(y * 12 + 12)); return b - a > 26 ? `<text class="tl-yr" data-y="${y}" x="${((a + b) / 2).toFixed(1)}" y="${H + 16}">${y}</text>` : ''; }).join('');
    show();
  }
  function show() {
    const X = x(at + 1), v = q('.tl-veil'), s = o.say ? o.say(at) : ['', ''];
    grip.style.left = X.toFixed(1) + 'px'; if (v) { v.setAttribute('x', X); v.setAttribute('width', Math.max(0, W - X)); }
    day.textContent = name(at, true); sub.textContent = s[0]; grip.setAttribute('aria-valuenow', at - lo); grip.setAttribute('aria-valuetext', `${name(at)}. ${s[1] || s[0]}`);
    svg.querySelectorAll('.tl-dot').forEach(c => c.classList.toggle('on', +c.dataset.m <= at)); svg.querySelectorAll('.tl-yr').forEach(t => t.classList.toggle('on', +t.dataset.y === Math.floor(at / 12)));
  }
  function set(m) { m = keep(m); if (m === at) return; at = m; show(); if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (o.move) o.move(at); }); }
  const face = () => { if (btn) { btn.innerHTML = icon(timer ? 'pause' : 'play', 15); btn.setAttribute('aria-label', timer ? 'Stop' : 'Play month by month'); } };
  const stop = () => { if (timer) { clearInterval(timer); timer = 0; face(); } };
  if (btn) { face(); btn.onclick = () => { if (timer) return stop(); if (at >= hi) set(o.now != null ? o.now : lo); timer = setInterval(() => { if (at >= hi) stop(); else set(at + 1); }, BEAT); face(); }; }

  // The handle goes to the month the pointer is nearest. A finger that comes down on the bar to scroll the page is left to
  // do that: the handle follows it only once it moves across, or on a tap.
  const go = e => set(lo - 1 + (e.clientX - track.getBoundingClientRect().left) / W * span);
  track.onpointerdown = e => { if (e.button) return; stop(); hint(null); held = { x: e.clientX, on: e.pointerType === 'mouse' }; track.setPointerCapture(e.pointerId); bar.classList.add('held'); if (held.on) { go(e); e.preventDefault(); grip.focus({ preventScroll: true }); } };
  track.onpointermove = e => { if (!held) { if (e.pointerType === 'mouse') hint(e); return; } if (!held.on && Math.abs(e.clientX - held.x) > 3) held.on = true; if (held.on) go(e); };
  track.onpointerup = e => { if (held) go(e); held = null; bar.classList.remove('held'); };
  track.onpointercancel = () => { held = null; bar.classList.remove('held'); };
  track.onpointerleave = () => hint(null);
  grip.onkeydown = e => { if (e.altKey || e.ctrlKey || e.metaKey) return; const m = step(e.key, e.shiftKey, at, lo, hi); if (m == null) return; e.preventDefault(); stop(); set(m); };

  // what the mouse is on: a project's lane, or the openings next to it on a folded one
  function hint(e) {
    let list = []; if (e && L) { const b = track.getBoundingClientRect(), X = e.clientX - b.left, Y = e.clientY - b.top, l = L.lanes.find(v => Y >= v.y && Y < v.y + v.h); if (l) list = l.shared ? l.rows.filter(r => Math.abs(x(last(r) + 1) - X) < 9) : l.rows; }
    tip.hidden = !list.length; if (o.over) o.over(list.length === 1 ? list[0].id : null); if (!list.length) return;
    tip.replaceChildren(...list.slice(0, 6).map(r => { const d = document.createElement('div'), n = document.createElement('b'); n.textContent = r.name; d.append(n, ' ' + r.when); return d; }));
    const b = bar.getBoundingClientRect(), w = tip.offsetWidth; tip.style.left = Math.max(6, Math.min(b.width - w - 6, e.clientX - b.left - w / 2)) + 'px';
  }
  const eye = window.ResizeObserver ? new ResizeObserver(() => { if (track.clientWidth !== W) draw(); }) : null; if (eye) eye.observe(track);
  draw();
  return { set, at: () => at, end() { stop(); if (eye) eye.disconnect(); if (frame) cancelAnimationFrame(frame); frame = 0; box.innerHTML = ''; } };
}
return { make, month, words, name, state, step, lanes };
})();
