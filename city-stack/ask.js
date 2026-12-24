/* The question box on Home. It matches the words of a typed question to one of the questions this page answers and
   opens that screen with the settings the words name (a rain amount, a time of day, a destination). It writes no
   answer of its own: every figure the reader then sees comes from the screen it opens. */
window.Ask = (() => {
'use strict';
const { $, $$, esc } = CS;

// Words that name a setting. Each returns undefined when the question does not say.
const HUBS = [['NMIA', /\b(navi mumbai (international )?airport|nmia)\b/, 'Navi Mumbai Airport'], ['BKC', /\b(bkc|bandra[- ]kurla|kurla complex)\b/, 'Bandra Kurla Complex'],
  ['NP', /\bnariman\b/, 'Nariman Point'], ['FORT', /\b(fort|csmt|cst|vt)\b/, 'Fort and CSMT'], ['LP', /\blower parel\b/, 'Lower Parel'],
  ['SEEPZ', /\b(seepz|midc)\b/, 'Andheri MIDC and SEEPZ'], ['POWAI', /\bpowai\b/, 'Powai'], ['T2', /\b(airport|t2|terminal 2)\b/, 'Mumbai Airport T2'], ['BEL', /\b(belapur|cbd)\b/, 'CBD Belapur']];
const hub = q => HUBS.find(h => h[1].test(q));
const period = q => /\b(morning|am peak|office hours?|9 ?am|10 ?am)\b|सकाळ|सुबह/.test(q) ? ['am', 'the morning peak'] : /\b(evening|pm peak|6 ?pm|7 ?pm)\b|संध्याकाळ|शाम/.test(q) ? ['pm', 'the evening peak']
  : /\b(mid ?day|noon|afternoon|off[- ]?peak|lunch)\b|दुपार|दोपहर/.test(q) ? ['mid', 'midday'] : /\b(night|late)\b|रात्र|रात/.test(q) ? ['night', 'late night'] : undefined;
function rain(q) {
  if (/\b(no rain|without rain|tide alone|only (the )?tide|dry day)\b/.test(q)) return 0;
  const m = q.match(/(\d{2,3})\s*(mm|millimet(re|er)s?)\b/); if (m) return +m[1];
  const c = q.match(/(\d{1,2})\s*(cm|centimet(re|er)s?)\b/); if (c) return +c[1] * 10;
  return /\bextreme(ly)? heavy\b|\bcloud ?burst\b|ढगफुटी/.test(q) ? 300 : /\bvery heavy\b/.test(q) ? 200 : /\brather heavy\b/.test(q) ? 50 : undefined;      // plain "heavy" names no amount: the screen opens on its own storm
}
const tide = q => /\blow (tide|water)\b|ओहोटी/.test(q) ? 'low' : /\bhigh (tide|water)\b|भरती/.test(q) ? 'high' : undefined;

// a month and a year, or a year alone, as the timeline bar counts months: a year stands for its last month
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const month = q => { const g = q.match(/(?:\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+)?\b(20[23]\d)\b/); return g ? g[2] * 12 + (g[1] ? MONTHS.findIndex(n => n.toLowerCase().startsWith(g[1])) : 11) : null; };

// One rule for each place a question can land. words: [pattern, weight]. set(q) gives the settings and a phrase that
// says what was understood. A rule whose screen is not in this build is skipped.
const RULES = [
  { to: 'monsoon', words: [[/\b(flood(s|ed|ing)?|water[- ]?logg?(ed|ing)?|inundat\w*|standing water|submerge\w*|under ?water)\b/, 3], [/\b(rain(s|fall|ed|ing|y)?|monsoon|cloud ?burst|storm|downpour|deluge)\b/, 3],
      [/\b(tide|high water|drain(s|age)?|nullahs?|nalas?)\b/, 2], [/\b(pa+ni|ba+ri?sh|paus)\b/, 3], [/\d\s*(mm|cm)\b/, 2], [/पाऊस|बारिश|पूर|बाढ़|पाणी साच|पानी भर|जलभराव|भरती/, 3]],
    set(q) { const r = rain(q), t = tide(q), o = {}, say = []; if (r != null) { o.rain = r; say.push(r ? `the storm nearest to ${r} mm of rain in a day` : 'the tide alone, with no rain'); o.tide = t || 'high'; } else if (t) o.tide = t; if (t && r !== 0) say.push(`${t} tide`); return [o, say.join(', at ')]; } },
  { to: 'signals', not: /\bhow many (signals|traffic lights|junctions)\b/, words: [[/\b(signals?|traffic lights?|signal timings?|retim\w+|re-tim\w+|green (time|wave)|cycle time|synchroni[sz]\w+)\b/, 3], [/\b(junctions?|corridor|lbs( marg| road)?|queues?)\b/, 1], [/सिग्नल/, 3]],
    set(q) { const p = period(q); return p && p[0] !== 'night' ? [{ per: p[0] }, p[1]] : [{}, '']; } },
  { to: 'sim', not: /\bhow many\b/, words: [[/\b(simulat\w+|adaptive|responsive signals?|smart signals?)\b/, 4], [/\b(signals?|traffic lights?)\b/, 1]], set: () => [{}, ''] },
  { to: 'plan', words: [[/\b(add|adding|more|extra|additional|increase)\b.{0,24}\bbus(es)?\b/, 4], [/\b(bus )?fleet\b/, 3], [/\bwhat if\b/, 2], [/\b(test|try|compare) (a |the |my )?plans?\b/, 4], [/\bopen(ing|s)? (a |the |another )?(new |planned )?(metro )?lines?\b/, 3],
      [/\b(speed(ing)? up|faster) (the )?bus(es)?\b/, 4], [/\b(bus lanes?|bus priority)\b/, 2], [/\b(under construction|committed lines?)\b/, 2]],
    set(q) { const h = hub(q); return h ? [{ hub: h[0] }, `trips to ${h[2]}`] : [{}, '']; } },
  { to: 'rank', words: [[/\b(which|what) (metro )?(line|corridor)\b/, 3], [/\b(rank(ing|ed)?|priorit\w+|sequence|phasing)\b/, 2], [/\b(open|build|fund|finish|complete)(ed)? first\b/, 3], [/\b(planned|proposed|new) (metro )?lines\b/, 2], [/\bfirst\b/, 1]],
    set(q) { const h = hub(q); return h ? [{ hub: h[0] }, `trips to ${h[2]}`] : [{}, '']; } },
  { to: 'site', words: [[/\b(site|plot|parcel|address|campus|location)\b/, 2], [/\b(well[- ])?connect(ed|ivity)\b/, 2], [/\baccessib\w+\b/, 2], [/\bwhere (to|should we|can we) (build|locate|put|site)\b/, 3], [/\bis (this|that|the) (place|site|area)\b/, 3], [/\b(hospital|school|college|office|housing|market)\b/, 1]], set: () => [{}, ''] },
  { to: 'gaps', words: [[/\b(under[- ]?served|gaps?|poor(ly)? (served|service)|thin service|no service|neglect\w+|left out|least served|worst served|badly served)\b/, 3], [/\bneeds? (more |better )?(service|buses|transit|public transport)\b/, 3], [/\bwhich (areas?|wards?|parts?|localit\w+)\b/, 1], [/\bpriority (list|areas?)\b/, 2]], set: () => [{}, ''] },
  { to: 'metro', words: [[/\bwith(out)? (the )?metro\b/, 3], [/\b(so far|delivered|achiev\w+|benefit(s|ed)?|impact|difference|worth it|what has)\b/, 2], [/\bmetro\b/, 1], [/मेट्रो/, 2]],
    set(q) { const h = hub(q); return h ? [{ hub: h[0] }, `trips to ${h[2]}`] : [{}, '']; } },
  { to: 'buses', words: [[/\bbus(es)?\b/, 2], [/\b(bus speeds?|slow(est|er)? (bus(es)?|routes?)|bunch\w+|late bus(es)?|bus delays?)\b/, 3], [/\b(routes?|slow(est|er)?|speeds?)\b/, 1], [/बस/, 2]], set: () => [{}, ''] },
  { to: 'roads', words: [[/\b(cars?|driv(e|ing)|by road|taxi|cab)\b/, 2], [/\b(congest\w*|traffic jams?|jam(s|med)?|traffic)\b/, 2], [/\b(car|road|driving) (or|vs\.?|versus|against) (public transport|transit|train|metro|bus|rail)\b/, 4],
      [/\b(by|or) (train|rail|public transport|transit)\b/, 1], [/\b(faster|quicker|travel times?|how long)\b/, 1]],
    set(q) { const h = hub(q), p = period(q), o = {}, say = []; if (h) { o.hub = h[0]; say.push(`trips to ${h[2]}`); } if (p) { o.per = p[0]; say.push(p[1]); } return [o, say.join(' in ')]; } },
  { to: 'safety', words: [[/\b(road )?safety\b/, 3], [/\b(accidents?|crash(es)?|collisions?)\b/, 3], [/\b(black ?spots?|dangerous|unsafe|fatal\w*|deaths?|killed|injur\w+)\b/, 3], [/\b(pedestrians?|speeding|junctions?)\b/, 1], [/अपघात|दुर्घटना/, 3]], set: () => [{}, ''] },
  { to: 'projects', words: [[/\b(when|by when|what date|which year|how soon)\b.{0,48}\b(open|opens|opening|ready|finish(ed)?|complet\w+|done)\b/, 4], [/\b(tunnels?|flyovers?|bridges?|sea ?links?|coastal road|link road|connectors?|atal setu)\b/, 3], [/\b(projects?|infra(structure)?|time ?line|target dates?)\b/, 3],
      [/\b(open|opens|opening|ready|finish\w*|complet\w+)\b.{0,32}\b(20[23]\d|this year|next year)\b/, 4], [/\b(new roads?|being built|under construction)\b/, 2], [/पूल|पुल|बोगदा|सुरंग|प्रकल्प|परियोजना/, 3]],
    set(q) { const m = month(q); return m == null ? [{ set: 'all' }, ''] : [{ set: 'all', at: m }, 'the end of ' + MONTHS[m % 12] + ' ' + Math.floor(m / 12)]; } },
  { to: 'demand', words: [[/\b(fares?|ticket prices?|fuel (price|cost)s?|petrol|diesel|parking (charge|fee|price|rate)s?|congestion (charge|pricing)|mode shares?|modal (share|split|shift)|travel demand|ridership|emissions?|co2|carbon)\b/, 3],
      [/\b(how many (people|trips|cars)|shift (to|from)|switch (to|from))\b/, 2], [/\bparking\b/, 3], [/\b(fuel|cng|fares?)\b/, 2],
      [/\b(charg(e|es|ed|ing)|pric(e|es|ed|ing)|fees?|tax(es|ed)?|levy|toll(s|ed)?|cost(s|lier)?)\b/, 1]], set: () => [{}, ''] },
  { to: 'live', page: 'Live feeds', words: [[/\b(air quality|aqi|pm ?2\.?5|pm ?10|pollution|smog|weather|temperature|humidity|earthquakes?|live (bus(es)?|feeds?)|sea level|waves?)\b/, 3], [/\b(right now|at the moment|today)\b/, 1]], set: () => [{}, ''] },
  { to: 'vehicles', page: 'Vehicles and road safety', words: [[/\b(vehicle registrations?|registered vehicles|how many (cars|vehicles|two[- ]wheelers)|vehicle (growth|numbers?)|two[- ]wheelers?|highway gateways?)\b/, 3]], set: () => [{}, ''] },
  { to: 'explore', page: 'City map', words: [[/\b(population|density|slums?|census|residents)\b/, 2], [/\b(wards?|map)\b/, 1], [/\b(how many people live|show (me )?the (city|map|wards?))\b/, 3]], set: () => [{}, ''] },
  { to: 'sources', page: 'Data', words: [[/\b(data sources?|sources?|credits?|licen[cs]es?|where (do|does|did) (the|this|these|your) (data|figures|numbers))\b/, 3]], set: () => [{}, ''] },
  { to: 'checks', page: 'Checks', words: [[/\b(how (do you|is (it|this)|are (they|these)) (know|worked out|calculated|checked)|accura\w+|reliab\w+|valid\w+|can (i|we) trust|how far to trust)\b/, 3], [/\b(method\w*|checks?|evidence)\b/, 2]], set: () => [{}, ''] }];

const here = r => r.page ? true : window.Decide.has(r.to);
const MIN = 2;          // below this a match is a guess: the box says so and offers the nearest instead of opening a screen
/* Every place the question could land, best first: [{ to, score, set, say, title }]. */
function match(text) {
  const q = ' ' + String(text || '').toLowerCase().replace(/[’']/g, '').replace(/[?!,;:()"“”।]+/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  if (q.trim().length < 2) return [];
  const titles = Object.fromEntries(window.Decide.list().map(t => [t.id, t.title]));
  return RULES.filter(here).map((r, i) => { const score = r.not && r.not.test(q) ? 0 : r.words.reduce((s, w) => s + (w[0].test(q) ? w[1] : 0), 0), [set, say] = r.set(q); return { to: r.to, score, set, say, i, title: r.page ? r.page : titles[r.to] }; })
    .filter(m => m.score > 0).sort((a, b) => b.score - a.score || a.i - b.i);
}
/* Where a question goes: { to, set, say, others } when the words fit a screen well enough, else { near } with the
   weaker matches, best first. */
function pick(text) {
  const M = match(text), top = M[0];
  if (!top || top.score < MIN) return { near: M.slice(0, 3) };
  const others = M.slice(1, 3).filter(m => m.score >= MIN || m.score >= top.score - 1).map(m => ({ id: m.to, title: m.title }));
  return { to: top.to, set: top.set, say: top.say, others };
}
function go(text) {
  const out = $('#ask-out'), P = pick(text);
  if (!P.to) {
    out.hidden = false;
    out.innerHTML = '<p>No question on this page answers that yet. Name the subject, such as rain, buses, signals, a metro line, road safety, fares or parking, or pick a question below.</p>' +
      (P.near.length ? `<div class="ask-pick"><span>Nearest:</span>${P.near.map(m => `<a href="#${m.to}">${esc(m.title)}</a>`).join('')}</div>` : '');
    out.scrollIntoView({ block: 'nearest' });          // on a small screen it can stand below what is seen
    return false;
  }
  out.hidden = true; out.innerHTML = '';
  if (window.Decide.has(P.to)) { window.Decide.preset(P.to, P.set); window.Decide.asked({ id: P.to, q: String(text).trim().slice(0, 160), say: P.say, others: P.others }); }
  location.hash = '#' + P.to;
  return true;
}
const EXAMPLES = [['rank', 'Which metro line should open first?'], ['projects', 'What opens by the end of 2028?'], ['roads', 'Is it faster by car or by train to Powai in the evening?'], ['monsoon', 'Where will water stand after 200 mm of rain?'], ['buses', 'Which bus routes are slowest?'],
  ['signals', 'What would retiming the signals do in the evening?'], ['safety', 'Where do crashes cluster?'], ['gaps', 'Which areas are underserved?']];
function init() {
  const f = $('#ask'); if (!f) return; const inp = $('#ask-q');
  f.onsubmit = e => { e.preventDefault(); go(inp.value); };
  const eg = EXAMPLES.filter(x => window.Decide.has(x[0])).slice(0, 3);
  $('#ask-eg').innerHTML = eg.length ? '<span>Try:</span>' + eg.map(x => `<button type="button">${esc(x[1])}</button>`).join('') : '';
  $$('#ask-eg button').forEach(b => b.onclick = () => { inp.value = b.textContent; go(inp.value); });
}
return { init, match, pick, go };
})();
