/* Shared helpers: formatting, icons, the drawn basemap and its labels. */
window.CS = (() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nfi = n => Math.round(n).toLocaleString('en-IN');
const pct = v => v == null ? 'n/a' : (v * 100).toFixed(v > 0 && v < 0.095 ? 1 : 0) + '%';
// Indian units: lakh from one lakh up, crore from one crore up
const people = n => { const a = Math.abs(n); if (a >= 1e7) return (n / 1e7).toFixed(2).replace(/\.?0+$/, '') + ' crore'; if (a >= 1e5) return (n / 1e5).toFixed(a >= 1e6 ? 1 : 2).replace(/\.?0+$/, '') + ' lakh'; return nfi(Math.round(n / 100) * 100); };
const cssv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const D = {}, cache = {};
// A data file beside the page. When the engine serves the page and lets this visitor in, it hands out its own fuller copy instead.
const load = name => cache[name] || (cache[name] = internal && (engine.data || []).includes(name) ? api('data/' + name) : fetch('data/' + name + '.json').then(r => { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json(); }));
// the published copy of a snapshot, whoever is looking: a screen that draws only what is published reads this one
const pubs = {}, pub = name => pubs[name] || (pubs[name] = fetch('data/' + name + '.json').then(r => { if (!r.ok) throw new Error('These results are not in this build yet (' + name + ').'); return r.json(); }).catch(e => { delete pubs[name]; throw e; }));
const hav = (la1, lo1, la2, lo2) => { const p = Math.PI / 180, a = Math.sin((la2 - la1) * p / 2) ** 2 + Math.cos(la1 * p) * Math.cos(la2 * p) * Math.sin((lo2 - lo1) * p / 2) ** 2; return 2 * 6371.0088 * Math.asin(Math.sqrt(a)); };

const P = {
  home: '<path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/><path d="M10 19v-5h4v5"/>',
  decide: '<circle cx="6" cy="6" r="2.2"/><circle cx="18" cy="18" r="2.2"/><path d="M6 8.2v4.3a3.5 3.5 0 0 0 3.5 3.5h6.3"/><path d="M14 6h6M17 3v6"/>',
  explore: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
  live: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
  evidence: '<path d="M12 3l7 3v5.5c0 4.3-2.9 7.6-7 9.5-4.1-1.9-7-5.2-7-9.5V6l7-3z"/><path d="M8.8 12.2l2.2 2.2 4.2-4.6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.6 2.4c-.8.5-1.2 1-1.2 2"/><path d="M12 17h.01"/>',
  plan: '<path d="M4 7h9M19 7h1M4 17h3M13 17h7"/><circle cx="16" cy="7" r="2.2"/><circle cx="10" cy="17" r="2.2"/>',
  rank: '<rect x="4" y="11" width="4" height="9" rx="1"/><rect x="10" y="4" width="4" height="16" rx="1"/><rect x="16" y="14" width="4" height="6" rx="1"/>',
  site: '<path d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/>',
  gaps: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.6"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  metro: '<rect x="6" y="3" width="12" height="13" rx="3"/><path d="M6 10h12M9 20l1.5-4M15 20l-1.5-4"/><path d="M9.5 13.2h.01M14.5 13.2h.01"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', chev: '<path d="M6 9l6 6 6-6"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', reset: '<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4.5h4.5"/>',
  note: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>', print: '<path d="M7 8V3h10v5"/><rect x="4" y="8" width="16" height="9" rx="2"/><path d="M7 14h10v7H7z"/>',
  signals: '<rect x="8" y="2.5" width="8" height="19" rx="3"/><circle cx="12" cy="7" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="17" r="1.6"/>',
  sim: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5l5.5 3.5-5.5 3.5z"/>',
  demand: '<circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="12" cy="19" r="2"/><path d="M7 6h10M6.2 7.6l4.8 9.6M17.8 7.6L13 17.2"/>',
  monsoon: '<path d="M7 15a4 4 0 0 1 .5-8 5.5 5.5 0 0 1 10.6 1.5A3.3 3.3 0 0 1 17.5 15z"/><path d="M9 18l-1 3M13 18l-1 3M17 18l-1 3"/>',
  roads: '<path d="M8 3L5 21M16 3l3 18"/><path d="M12 4v3M12 10.5v3M12 17v3"/>',
  safety: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
  buses: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l4-5"/><path d="M4 19h16"/>',
  siting: '<path d="M4 21V9l6-4v16M10 21V11l6-3v13M3 21h18"/><path d="M19 8V4M17 6h4"/>',
  ask: '<path d="M5 5h14v11H10l-4 3.5V16H5z"/><path d="M9 9.5h6M9 12.5h4"/>',
  play: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  pen: '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z"/>', bus: '<rect x="5" y="4" width="14" height="13" rx="3"/><path d="M5 11h14M8 20v-3M16 20v-3"/><path d="M8.5 14h.01M15.5 14h.01"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'
};
const icon = (n, size = 20) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;
// The Urbasense mark, as drawn on urbasense's own site: a framed junction with a teal centre. On a dark ground the frame is white.
const LOGO_FRAME = 'M30 4H90C104.35940551757812 4 116 15.640596389770508 116 30V90C116 104.35940551757812 104.35940551757812 116 90 116H30C15.640596389770508 116 4 104.35940551757812 4 90V30C4 15.640596389770508 15.640596389770508 4 30 4ZM30 9C18.402019500732422 9 9 18.402019500732422 9 30V90C9 101.59797668457031 18.402019500732422 111 30 111H90C101.59797668457031 111 111 101.59797668457031 111 90V30C111 18.402019500732422 101.59797668457031 9 90 9ZM38 20H55V28H38C32.47715377807617 28 28 32.47715377807617 28 38V55H20V38C20 28.058874130249023 28.058874130249023 20 38 20ZM28 65V82C28 87.5228500366211 32.47715377807617 92 38 92H55V100H38C28.058874130249023 100 20 91.94112396240234 20 82V65ZM92 55V38C92 32.47715377807617 87.5228500366211 28 82 28H65V20H82C91.94112396240234 20 100 28.058874130249023 100 38V55ZM65 92H82C87.5228500366211 92 92 87.5228500366211 92 82V65H100V82C100 91.94112396240234 91.94112396240234 100 82 100H65ZM65 41H76C77.65685272216797 41 79 42.34314727783203 79 44V55C79 56.65685272216797 77.65685272216797 58 76 58H68.26336669921875C67.51864624023438 54.912017822265625 65.08798217773438 52.481353759765625 62 51.736629486083984V44C62 42.34314727783203 63.34314727783203 41 65 41ZM62 68.26336669921875C65.08798217773438 67.51864624023438 67.51864624023438 65.08798217773438 68.26336669921875 62H76C77.65685272216797 62 79 63.34314727783203 79 65V76C79 77.65685272216797 77.65685272216797 79 76 79H65C63.34314727783203 79 62 77.65685272216797 62 76ZM44 41H55C56.65685272216797 41 58 42.34314727783203 58 44V51.736629486083984C54.912017822265625 52.481353759765625 52.481353759765625 54.912017822265625 51.736629486083984 58H44C42.34314727783203 58 41 56.65685272216797 41 55V44C41 42.34314727783203 42.34314727783203 41 44 41ZM44 62H51.736629486083984C52.481353759765625 65.08798217773438 54.912017822265625 67.51864624023438 58 68.26336669921875V76C58 77.65685272216797 56.65685272216797 79 55 79H44C42.34314727783203 79 41 77.65685272216797 41 76V65C41 63.34314727783203 42.34314727783203 62 44 62Z', LOGO_DOT = 'M60 55.5C62.48528289794922 55.5 64.5 57.51471710205078 64.5 60C64.5 62.48528289794922 62.48528289794922 64.5 60 64.5C57.51471710205078 64.5 55.5 62.48528289794922 55.5 60C55.5 57.51471710205078 57.51471710205078 55.5 60 55.5Z';
const logo = (size = 28, dark = false) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true"><path fill="${dark ? '#fff' : '#243148'}" d="${LOGO_FRAME}"/><path fill="#699D8D" d="${LOGO_DOT}"/></svg>`;
// The wordmark, outlined from the site's typeface (Sora 600, letters 0.02 em closer) so it reads the same where no web font loads. `px` is the type size; the drawing sits on the text baseline.
const WORD_URBA = 'M264 17Q170 17 118 -45Q67 -107 67 -229V-544H206V-217Q206 -167 234 -138Q262 -108 310 -108Q358 -108 388 -139Q419 -170 419 -223V-544H558V0H448V-231H459Q459 -149 438 -94Q417 -39 375 -11Q333 17 270 17ZM698 0V-543H808V-313H805Q805 -430 855 -490Q905 -550 1002 -550H1022V-429H984Q914 -429 876 -392Q837 -354 837 -283V0ZM1414 18Q1347 18 1296 -10Q1245 -39 1216 -94Q1187 -149 1184 -227H1205V0H1095V-730H1234V-365L1197 -308Q1201 -392 1230 -448Q1260 -504 1310 -532Q1360 -560 1423 -560Q1479 -560 1525 -539Q1571 -518 1604 -480Q1637 -443 1654 -393Q1672 -343 1672 -284V-263Q1672 -204 1654 -153Q1636 -102 1602 -64Q1568 -25 1520 -4Q1473 18 1414 18ZM1383 -99Q1428 -99 1462 -122Q1495 -144 1514 -183Q1533 -222 1533 -273Q1533 -325 1514 -363Q1495 -401 1462 -422Q1428 -443 1383 -443Q1342 -443 1308 -425Q1273 -407 1252 -372Q1230 -337 1230 -288V-248Q1230 -201 1252 -168Q1274 -135 1309 -117Q1344 -99 1383 -99ZM2103 0V-161H2080V-340Q2080 -387 2057 -410Q2034 -433 1986 -433Q1961 -433 1926 -432Q1891 -431 1856 -430Q1820 -428 1792 -426V-544Q1815 -546 1844 -548Q1873 -550 1904 -550Q1934 -551 1961 -551Q2045 -551 2100 -529Q2156 -507 2184 -460Q2213 -413 2213 -337V0ZM1928 14Q1869 14 1824 -7Q1780 -28 1756 -67Q1731 -106 1731 -161Q1731 -221 1760 -259Q1790 -297 1844 -316Q1897 -335 1969 -335H2095V-252H1967Q1919 -252 1894 -228Q1868 -205 1868 -168Q1868 -131 1894 -108Q1919 -85 1967 -85Q1996 -85 2020 -96Q2045 -106 2062 -132Q2078 -157 2080 -201L2114 -162Q2109 -105 2086 -66Q2064 -27 2024 -6Q1985 14 1928 14Z', WORD_SENSE = 'M2539 17Q2427 17 2364 -30Q2300 -78 2297 -162H2422Q2425 -134 2453 -111Q2481 -88 2541 -88Q2591 -88 2620 -106Q2650 -124 2650 -155Q2650 -182 2628 -198Q2605 -214 2551 -219L2503 -224Q2412 -234 2363 -276Q2314 -318 2314 -388Q2314 -444 2342 -482Q2370 -520 2420 -540Q2469 -559 2533 -559Q2633 -559 2695 -515Q2757 -471 2760 -386H2635Q2633 -414 2607 -434Q2581 -454 2532 -454Q2488 -454 2464 -437Q2440 -420 2440 -393Q2440 -367 2460 -353Q2479 -339 2523 -334L2571 -329Q2667 -319 2722 -276Q2776 -233 2776 -160Q2776 -106 2746 -66Q2717 -27 2664 -5Q2611 17 2539 17ZM3114 19Q3044 19 2992 -5Q2939 -29 2904 -70Q2870 -110 2852 -160Q2835 -210 2835 -262V-281Q2835 -335 2852 -386Q2870 -436 2904 -476Q2939 -515 2990 -538Q3041 -562 3108 -562Q3196 -562 3256 -524Q3315 -485 3345 -422Q3375 -360 3375 -288V-238H2894V-323H3288L3245 -281Q3245 -333 3230 -370Q3215 -407 3184 -427Q3154 -447 3108 -447Q3062 -447 3030 -426Q2998 -405 2982 -366Q2965 -326 2965 -271Q2965 -220 2981 -180Q2997 -141 3030 -118Q3063 -96 3114 -96Q3165 -96 3197 -116Q3229 -137 3238 -167H3366Q3354 -111 3320 -69Q3286 -27 3234 -4Q3181 19 3114 19ZM3471 0V-543H3581V-310H3571Q3571 -393 3593 -448Q3615 -504 3658 -532Q3702 -560 3767 -560H3773Q3870 -560 3920 -498Q3970 -435 3970 -311V0H3831V-323Q3831 -373 3802 -404Q3774 -435 3724 -435Q3673 -435 3642 -404Q3610 -372 3610 -319V0ZM4296 17Q4184 17 4120 -30Q4057 -78 4054 -162H4179Q4182 -134 4210 -111Q4238 -88 4298 -88Q4348 -88 4378 -106Q4407 -124 4407 -155Q4407 -182 4384 -198Q4362 -214 4308 -219L4260 -224Q4169 -234 4120 -276Q4071 -318 4071 -388Q4071 -444 4099 -482Q4127 -520 4176 -540Q4226 -559 4290 -559Q4390 -559 4452 -515Q4514 -471 4517 -386H4392Q4390 -414 4364 -434Q4338 -454 4289 -454Q4245 -454 4221 -437Q4197 -420 4197 -393Q4197 -367 4216 -353Q4236 -339 4280 -334L4328 -329Q4424 -319 4478 -276Q4533 -233 4533 -160Q4533 -106 4504 -66Q4474 -27 4421 -5Q4368 17 4296 17ZM4871 19Q4801 19 4748 -5Q4696 -29 4662 -70Q4627 -110 4610 -160Q4592 -210 4592 -262V-281Q4592 -335 4610 -386Q4627 -436 4662 -476Q4696 -515 4747 -538Q4798 -562 4865 -562Q4953 -562 5012 -524Q5072 -485 5102 -422Q5132 -360 5132 -288V-238H4651V-323H5045L5002 -281Q5002 -333 4987 -370Q4972 -407 4942 -427Q4911 -447 4865 -447Q4819 -447 4787 -426Q4755 -405 4738 -366Q4722 -326 4722 -271Q4722 -220 4738 -180Q4754 -141 4787 -118Q4820 -96 4871 -96Q4922 -96 4954 -116Q4986 -137 4995 -167H5123Q5111 -111 5077 -69Q5043 -27 4990 -4Q4938 19 4871 19Z';
const wordmark = (px = 18, dark = false) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -730 5169 730" width="${+(px * 5.169).toFixed(1)}" height="${+(px * .73).toFixed(1)}" role="img" aria-label="urbasense" style="overflow:visible;flex:none"><path fill="${dark ? '#fff' : '#243148'}" d="${WORD_URBA}"/><path fill="${dark ? '#8FBFB0' : '#4E8878'}" d="${WORD_SENSE}"/></svg>`;

// ---------------------------------------------------------------- drawn basemap
const BASE = { sea: '#cfe0ec', land: '#f4f2ec', park: '#d6e7ce', lake: '#b3d1e8', road: '#ffffff', casing: '#cfc9b9', rail: '#55626f' };
function addBase(map, o = {}) {
  const b = D.base; if (!b || !window.L) return null;
  map.getContainer().style.background = BASE.sea;
  const mk = (n, z) => { const p = map.getPane(n) || map.createPane(n); p.style.zIndex = z; p.style.pointerEvents = 'none'; return L.canvas({ pane: n, padding: 0.3 }); };
  const rLand = mk('cs-land', 300), rRoad = mk('cs-road', 404), f0 = b.frame, ll = g => g.map(r => r.map(p => [p[1] >= f0[3] - 1e-4 ? 20.3 : p[1] <= f0[1] + 1e-4 ? 18.1 : p[1], p[0] >= f0[2] - 1e-4 ? 74.3 : p[0]]));
  for (const g of b.land) L.polygon(ll(g), { renderer: rLand, stroke: true, color: '#b9c9d6', weight: 0.8, fillColor: BASE.land, fillOpacity: 1, interactive: false }).addTo(map);
  for (const g of b.park) L.polygon(ll(g), { renderer: rLand, stroke: false, fillColor: BASE.park, fillOpacity: 1, interactive: false }).addTo(map);
  for (const g of b.lakes) L.polygon(ll(g), { renderer: rLand, stroke: false, fillColor: BASE.lake, fillOpacity: 1, interactive: false }).addTo(map);
  const dec = d => { const pts = []; let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; pts.push([y / 1e5, x / 1e5]); } return pts; };
  const roads = L.layerGroup();
  for (const r of b.roads) { const pts = dec(r[1]); if (r[0] === 1) L.polyline(pts, { renderer: rRoad, color: BASE.casing, weight: 3, opacity: 0.55, interactive: false }).addTo(roads); }
  for (const r of b.roads) L.polyline(dec(r[1]), { renderer: rRoad, color: BASE.road, weight: r[0] === 1 ? 1.8 : 0.9, opacity: r[0] === 1 ? 0.95 : 0.8, interactive: false }).addTo(roads);
  roads.addTo(map);
  if (o.rail !== false) load('rail').then(r => { for (const k in r.lines) for (const c of r.lines[k]) { L.polyline(c, { renderer: rRoad, color: BASE.rail, weight: 2.2, opacity: 0.9, interactive: false }).addTo(map); L.polyline(c, { renderer: rRoad, color: '#ffffff', weight: 1, opacity: 0.9, dashArray: '5 6', interactive: false }).addTo(map); } });
  map.setMaxBounds([[18.8, 72.4], [19.42, 73.45]]);
  const lab = labels(map, b.labels);
  return { roads, labels: lab };
}
// place labels: ranked, with simple collision avoidance, redrawn after each move
function labels(map, list) {
  const pane = map.getPane('cs-label') || map.createPane('cs-label'); pane.style.zIndex = 440; pane.style.pointerEvents = 'none';
  const minZoom = [0, 10.5, 12, 13.2], state = { placed: [] };
  const draw = () => {
    const z = map.getZoom(), sz = map.getSize(), boxes = [], out = []; state.placed = [];
    for (const L_ of list.slice().sort((a, b) => a[4] - b[4])) {
      if (z < minZoom[L_[4]]) continue;
      const cp = map.latLngToContainerPoint([L_[2], L_[3]]); if (cp.x < -40 || cp.y < -10 || cp.x > sz.x + 40 || cp.y > sz.y + 10) continue;
      const big = L_[1] === 'r' || L_[1] === 'w' || L_[1] === 'p', w = L_[0].length * (big ? 6.9 : 5.9) + 8, h = 15, bx = [cp.x - w / 2, cp.y - h / 2, cp.x + w / 2, cp.y + h / 2];
      if (boxes.some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) continue;
      boxes.push(bx); const lp = map.latLngToLayerPoint([L_[2], L_[3]]);
      out.push(`<span class="ml ml-${L_[1]}" style="left:${Math.round(lp.x)}px;top:${Math.round(lp.y)}px">${esc(L_[0])}</span>`); state.placed.push({ t: L_[0], k: L_[1], x: cp.x, y: cp.y });
    }
    pane.innerHTML = out.join('');
  };
  map.on('moveend zoomend resize', draw); map.on('zoomstart', () => { pane.innerHTML = ''; }); draw();
  state.draw = draw; return state;
}
// one flat image of the map: every canvas layer in stacking order, then the labels
function snapshot(map, lab) {
  const c = map.getContainer(), r = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), out = document.createElement('canvas');
  out.width = Math.round(r.width * dpr); out.height = Math.round(r.height * dpr); const ctx = out.getContext('2d'); ctx.scale(dpr, dpr); ctx.fillStyle = BASE.sea; ctx.fillRect(0, 0, r.width, r.height);
  const zi = e => parseInt(getComputedStyle(e.parentElement).zIndex, 10) || 0;
  for (const cv of $$('canvas', c).sort((a, b) => zi(a) - zi(b))) { const q = cv.getBoundingClientRect(); try { ctx.drawImage(cv, q.left - r.left, q.top - r.top, q.width, q.height); } catch (e) {} }
  if (lab) { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const p of lab.placed) { ctx.font = (p.k === 'r' ? '700 10px ' : p.k === 'w' || p.k === 'p' ? 'italic 11px ' : '10.5px ') + 'IBM Plex Sans, sans-serif'; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3; ctx.strokeText(p.t, p.x, p.y); ctx.fillStyle = p.k === 'w' ? '#4a7da6' : p.k === 'p' ? '#4b7a52' : p.k === 'r' ? '#5a6672' : '#3d4a57'; ctx.fillText(p.t, p.x, p.y); } }
  try { return out.toDataURL('image/png'); } catch (e) { return null; }
}
// the engine, when it is the one serving this page. CS.engine is null until asked, then false or its health reply.
let engine = null, internal = false;
async function api(path, o = {}) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), o.ms || 20000);
  let key = ''; try { key = sessionStorage.getItem('cs-api-key') || ''; } catch (e) {}
  try { const r = await fetch('api/' + path, { method: o.body ? 'POST' : 'GET', headers: Object.assign({}, o.body ? { 'Content-Type': 'application/json' } : {}, key ? { 'X-API-Key': key } : {}), body: o.body ? JSON.stringify(o.body) : undefined, signal: c.signal });
    if (!r.ok) { let m = 'HTTP ' + r.status; try { m = (await r.json()).detail || m; } catch (e) {} const err = new Error(m); err.status = r.status; throw err; } return o.text ? await r.text() : await r.json(); }
  catch (e) { if (e.status) throw e; throw new Error(e.name === 'AbortError' ? 'the engine took too long' : (e.message || 'failed')); }
  finally { clearTimeout(t); }
}
async function findEngine() { try { const h = await api('health', { ms: 4000 }); engine = h && h.engine ? h : false; } catch (e) { engine = false; } return engine; }
// The engine keeps further pages for the people it lets in. This page holds none of them: it asks the engine for the
// list and runs what comes back. Returns true when they are in place, false when there is no engine or it wants a key.
async function loadInternal() {
  if (internal || !engine || !engine.internal) return internal;
  let list; try { list = await api('internal/files'); } catch (e) { if (e.status === 401) return false; throw e; }
  const css = await Promise.all((list.css || []).map(f => api('internal/file/' + f, { text: true }))), js = await Promise.all((list.js || []).map(f => api('internal/file/' + f, { text: true })));
  internal = true; document.body.dataset.internal = '1'; engine.data = list.data || []; engine.published = list.published || []; engine.ask = !!list.ask;
  for (const name of engine.data) delete cache[name];
  css.forEach(t => { const st = document.createElement('style'); st.textContent = t; document.head.appendChild(st); });
  js.forEach((t, i) => { const sc = document.createElement('script'); sc.textContent = t + '\n//# sourceURL=internal/' + list.js[i]; document.head.appendChild(sc); });
  return true;
}
return { $, $$, esc, nfi, pct, people, cssv, D, load, pub, hav, icon, logo, wordmark, addBase, snapshot, BASE, api, findEngine, loadInternal, get engine() { return engine; }, get internal() { return internal; } };
})();
