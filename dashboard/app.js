/* app.js: renders what model.js computes. State lives in the URL hash, so every view (board, filter, detail) is a link. */
(function () {
'use strict';
const IN = window.RADAR_INPUT, M = window.Radar, $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const money = (x) => { const a = Math.abs(x), s = x < 0 ? '−' : ''; return s + (a >= 1e9 ? `$${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `$${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M` : a >= 1e3 ? `$${(a / 1e3).toFixed(a >= 1e4 ? 0 : 1)}k` : a >= 100 ? `$${a.toFixed(0)}` : `$${a.toFixed(2)}`); };
const NAMES = { lt: 'size', cat: 'category', g: 'growth', age: 'age', ch: 'chains', noise: 'coin flip' };
const terms = (k) => (typeof k === 'string' ? k.split('+').map((t) => NAMES[t] || t).join(' + ') : k);
const pct = (x, d = 0) => `${(x * 100).toFixed(d)}%`, X = (m) => `×${m.toFixed(2)}`;
const age = (y) => (y == null ? 'undated' : y < 1 ? `${Math.round(y * 365)} d` : `${y.toFixed(1)} y`);
const COLORS = { watch: '#a395ff', early: '#4fd8a6', offlist: '#62adff', comp: '#f3b54a', nocap: '#b98a3c', bridge: '#55627a', lst: '#6d7a92', exchange: '#3f4a5e', versioned: '#8793a8' };
const LANE_TAG = { watch: 'Watchlist', early: 'Early', offlist: 'Off-list' };
const S = Object.assign({ ev: '1', tab: 'pre', v: 'all', tier: 'all', cat: '', chain: '', q: '', sort: 'rank', dir: '1', t: '10000', s: '0.1', w: '12', p: '' }, Object.fromEntries(new URLSearchParams(location.hash.slice(1))));
let R = null, CHECK = null;

function opts() { return { ticket: +S.t, share: +S.s, weeks: +S.w, carry: 0.02 }; }
function setState(patch) { Object.assign(S, patch); const plan = 't' in patch || 's' in patch || 'w' in patch; history.replaceState(null, '', '#' + new URLSearchParams(S)); if (plan) replan(); render(); }
function replan() { const o = opts(); R.board.forEach((r) => { r.plan = M.farmPlan(r, o); }); }

/* The page's own numbers against board.json's, row by row: the screen and main.ts run the same model.js. */
function integrity() {
  const want = IN.board.rows, got = R.board, eq = want.filter(([slug, rank, v], i) => got[i] && got[i].p.slug === slug && got[i].rank === rank && got[i].implied === v).length;
  const ranks = got.every((r, i) => r.rank === i + 1 && (i === 0 || r.implied <= got[i - 1].implied));
  const total = got.reduce((s, r) => s + r.implied, 0), wl = IN.snapshot.watchlist.filter((s) => got.some((r) => r.p.slug === s)).length;
  const led = R.ledger.reduce((s, l) => s + l.n, 0), coin = R.value.ladder.steps.concat(R.odds.ladder.steps).filter((s) => s.term === 'noise' && s.kept).length;
  return [
    [eq === want.length && eq === got.length, `this table = board.json: ${eq} of ${want.length} rows recomputed here`],
    [ranks, `ranks 1–${got.length} in order, values never rise`],
    [total === IN.board.total, `totals equal: ${money(total)}`],
    [wl === IN.snapshot.watchlist.length, `watchlist ${wl} of ${IN.snapshot.watchlist.length} ranked`],
    [led === IN.snapshot.protocols.length, `ledger ${led} of ${IN.snapshot.protocols.length} protocols`],
    [coin === 0, 'coin-flip control rejected twice'],
    [got.every((r) => r.plan.steps.length >= 3), `${got.length} costed, timed plans`],
  ];
}

function tiles() {
  const v = R.value, L = v.ladder, o = R.odds, flat = L.steps[0], b = R.board, n = (k) => b.filter((r) => r.plan.verdict === k).length;
  const best = [...b].sort((x, y) => y.plan.perHour - x.plan.perHour)[0], nk = (l) => l.steps.filter((s) => !s.base).length, kk = (l) => l.kept.length;
  const picks = Object.entries(v.nested.picks).sort((a, c) => c[1] - a[1])[0].map(terms);
  return `<div class="tiles">
  <div class="tile"><h4>Value miss, walk-fwd</h4><div class="big good">${X(L.final.wf)} <small>vs ${X(flat.wf)} flat</small></div><p>the ${v.wfN} newest traded tokens priced only from older ones; leave-one-out ${X(L.final.loo)} (flat ${X(flat.loo)})</p></div>
  <div class="tile"><h4>Nested miss</h4><div class="big">${X(v.nested.miss)} <small>10-fold</small></div><p>the whole ladder re-run inside each fold, so the miss pays for choosing terms; ${picks[0]} picked ${picks[1]}/10</p></div>
  <div class="tile"><h4>Range honest?</h4><div class="big ${Math.abs(v.ranges.wf[1] - 0.5) < 0.1 ? 'good' : 'warn'}">${pct(v.ranges.wf[1])} · ${pct(v.ranges.wf[2])}</div><p>newer caps inside P25–P75 · P10–P90 (stated 50% · 80%); leave-one-out ${pct(v.ranges.loo[1])} · ${pct(v.ranges.loo[2])}</p></div>
  <div class="tile"><h4>Odds Brier vs base</h4><div class="big good">${o.wf.brier.toFixed(3)} <small>vs ${o.base.brier.toFixed(3)}</small></div><p>Brier, walk-forward over ${o.n} peers; ${pct(o.wf.hit)} of newer peers called right vs ${pct(o.base.hit)}</p></div>
  <div class="tile"><h4>Terms kept, both tests</h4><div class="big">${kk(L)} of ${nk(L)} · ${kk(o.ladder)} of ${nk(o.ladder)}</div><p>value · odds; the rest are shown below as tested, not used</p></div>
  <div class="tile"><h4>Worth farming, ${money(+S.t)}</h4><div class="big good">${n('FARM')} <small>farm · ${n('MARGINAL')} marg.</small></div><p>${n('SKIP')} skip of ${b.length}; best ${esc(best.p.name)} ${money(best.plan.perHour)}/h net of gas, fees and capital</p></div>
</div>`;
}

function formula() {
  const m = R.value.model, se = R.value.boot;
  return `<div class="formula"><span class="fn">implied()</span> <b>Implied value = launch value × launch odds.</b> Launch value: a Huber fit on ${R.value.n} traded tokens, cap = ${money(Math.exp(m.b[0]))} at $100M TVL × (TVL/$100M)^<b>${m.b[1].toFixed(3)}</b> ± ${se[1].toFixed(3)}${R.value.ladder.kept.includes('cat') ? ' × a shrunk category effect' : ''}. Launch odds: a token within 2 years given none so far, from the peers' record by years listed, size, growth and category (${R.odds.tokens} of ${R.odds.n} record a token). No protocol is named in the code.</div>`;
}

function ledger() {
  const tot = R.ledger.reduce((s, l) => s + l.n, 0);
  return `<div class="panel"><h3>Protocol ledger <span class="fn">laneOf()</span><span>all ${tot} snapshot protocols in exactly one lane: ${R.board.length} ranked as pre-token, the rest priced as comps or set aside by the house's own rule</span></h3>
  <div class="bar">${R.ledger.map((l) => `<i style="width:${(l.n / tot) * 100}%;background:${COLORS[l.id]}" title="${esc(l.label)}"></i>`).join('')}</div>
  <div class="legend">${R.ledger.map((l) => `<span><em style="background:${COLORS[l.id]}"></em>${esc(l.label)} <b>${l.n}</b></span>`).join('')}</div>
  <div class="checks">${integrity().map(([ok, t]) => `<span class="chk ${ok ? 'ok' : 'no'}">${ok ? '' : '× '}${esc(t)}</span>`).join('')}</div></div>`;
}

function evidence() {
  const v = R.value, o = R.odds, row = (s, a, b, fa, fb) => `<tr class="${s.kept && !s.base ? 'kept' : ''}"><td>${s.base ? '' : '+ '}${esc(s.label)}</td><td class="r">${fa(a)}</td><td class="r">${fb(b)}</td><td class="${s.base ? '' : s.kept ? 'good' : 'warn'}">${s.base ? 'baseline' : s.kept ? 'kept' : 'tested, not kept'}</td></tr>`;
  const bri = (x) => x.toFixed(3), se = v.boot, m = v.model;
  return `<div class="panel"><h3>Out-of-sample evidence <span class="fn">valueLadder() oddsLadder() rangeHonesty() nestedMiss()</span><span>a term joins only if it lowers the held-out miss in both tests; each later term is tried on top of those kept</span></h3><div class="ev">
  <div><h5>Value if a token launches · typical miss on ${v.n} traded tokens</h5><table class="mini"><tr><th>term, added in order</th><th class="r">leave-one-out</th><th class="r">walk-fwd</th><th></th></tr>${v.ladder.steps.map((s) => row(s, s.loo, s.wf, X, X)).join('')}</table>
  <p class="note">Huber loss (δ = 1 in ln units), category effects shrunk by 4 pseudo-rows; fitted ± bootstrap s.e. (${v.bootN} refits, seeded): base ${m.b[0].toFixed(2)} ± ${se[0].toFixed(2)}, slope ${m.b[1].toFixed(3)} ± ${se[1].toFixed(3)}.</p></div>
  <div><h5>Token odds · Brier score, ${o.n} peers (${o.tokens} record a token)</h5><table class="mini"><tr><th>term, added in order</th><th class="r">ten-fold</th><th class="r">walk-fwd</th><th></th></tr>${o.ladder.steps.map((s) => row(s, s.cv, s.wf, bri, bri)).join('')}</table>
  <p class="note">Logistic fit, ridge 0.5. The record by years listed: ${o.record.map((g) => `${g.a}–${g.z > 50 ? '' : g.z}y ${pct(g.share)} of ${g.n}`).join(' · ')}. Odds = (F(age+2y) − F(age)) / (1 − F(age)).</p></div>
  <div><h5>Is the printed range honest?</h5><table class="mini"><tr><th>share of real caps</th><th class="r">leave-one-out</th><th class="r">walk-fwd</th></tr>
  <tr><td>within ×3 of the model</td><td class="r">${pct(v.ranges.loo[0])}</td><td class="r">${pct(v.ranges.wf[0])}</td></tr>
  <tr><td>inside P25–P75, stated 50%</td><td class="r">${pct(v.ranges.loo[1])}</td><td class="r">${pct(v.ranges.wf[1])}</td></tr>
  <tr><td>inside P10–P90, stated 80%</td><td class="r">${pct(v.ranges.loo[2])}</td><td class="r">${pct(v.ranges.wf[2])}</td></tr></table>
  <p class="note">Each token's band comes only from other tokens' held-out misses (walk-forward: older tokens alone). Band on every row: P25 ×${Math.exp(v.q.p25).toFixed(2)} to P75 ×${Math.exp(v.q.p75).toFixed(2)}, P10 ×${Math.exp(v.q.p10).toFixed(2)} to P90 ×${Math.exp(v.q.p90).toFixed(2)}. Nested 10-fold miss ${X(v.nested.miss)} re-runs the term choice in every fold: ${Object.entries(v.nested.picks).map(([k, c]) => `${terms(k)} ${c}`).join(', ')}.</p>
  <p class="note">Reading it: growth, age and chains do not price a launch better once size is in, so value leaves them out; age, size and growth do tell which peers record a token, so they enter through the odds. Not a forecast that any token will launch.</p></div>
  </div></div>`;
}

const SORTS = { rank: (r) => r.rank, tvl: (r) => -r.p.tvl_usd, g: (r) => -(r.p.change_7d ?? -1e9), age: (r) => -(r.f.yrs ?? 99), odds: (r) => -r.odds, value: (r) => -r.value, implied: (r) => -r.implied, net: (r) => -r.plan.net, hour: (r) => -r.plan.perHour };
function rows() {
  const q = S.q.toLowerCase();
  const out = R.board.filter((r) => (S.v === 'all' || r.plan.verdict === S.v) && (S.tier === 'all' || r.lane === S.tier) && (!S.cat || r.p.category === S.cat) && (!S.chain || r.p.chains.includes(S.chain)) && (!q || `${r.p.name} ${r.p.category} ${r.p.chains.join(' ')}`.toLowerCase().includes(q)));
  const k = SORTS[S.sort] || SORTS.rank, d = +S.dir;
  return out.sort((a, b) => (k(a) - k(b)) * d || a.rank - b.rank);
}
function seg(key, items) { return `<span class="seg">${items.map(([val, label]) => `<button data-k="${key}" data-v="${val}" class="${S[key] === String(val) ? 'on' : ''}">${label}</button>`).join('')}</span>`; }
function rangeBar(r, lo, hi) {
  const x = (v) => Math.max(0, Math.min(100, ((Math.log(v) - lo) / (hi - lo)) * 100));
  return `<div class="rng"><span class="w" style="left:${x(r.lo.p10)}%;width:${x(r.lo.p90) - x(r.lo.p10)}%"></span><span class="c" style="left:${x(r.lo.p25)}%;width:${x(r.lo.p75) - x(r.lo.p25)}%"></span><span class="m" style="left:${x(r.implied)}%"></span></div>`;
}
function boardView() {
  const list = rows(), b = R.board, cnt = (f) => b.filter(f).length, cats = [...new Set(b.map((r) => r.p.category).filter(Boolean))].sort(), chains = [...new Set(b.flatMap((r) => r.p.chains))].sort();
  const lo = Math.log(Math.min(...b.map((r) => r.lo.p10))), hi = Math.log(Math.max(...b.map((r) => r.lo.p90)));
  const th = (k, label, r) => `<th data-sort="${k}" class="${r ? 'r ' : ''}${S.sort === k ? 'on' : ''}">${label}${S.sort === k ? (S.dir === '1' ? ' ↑' : ' ↓') : ''}</th>`;
  const tvl = list.reduce((s, r) => s + r.p.tvl_usd, 0), imp = list.reduce((s, r) => s + r.implied, 0);
  const top = [...b].sort((x, y) => y.plan.perHour - x.plan.perHour).slice(0, 6);
  return `<div class="best">Best farms at ${money(+S.t)} for ${S.w} weeks, net of gas, fees and capital: ${top.map((r) => `<span data-pp="${esc(r.p.slug)}"><span class="v v-${r.plan.verdict}">${r.plan.verdict}</span> ${esc(r.p.name)} <b class="${r.plan.net >= 0 ? 'good' : 'bad'}">${money(r.plan.perHour)}/h</b></span>`).join('')}</div>
  <div class="toolbar">${seg('tab', [['pre', `No token yet ${b.length}`], ['comps', `Token trades ${R.comps.length}`], ['all', `Ledger ${IN.snapshot.protocols.length}`]]).replace('class="seg"', 'class="seg tabs"')}
  ${seg('v', [['all', `All ${b.length}`], ['FARM', `Farm ${cnt((r) => r.plan.verdict === 'FARM')}`], ['MARGINAL', `Marginal ${cnt((r) => r.plan.verdict === 'MARGINAL')}`], ['SKIP', `Skip ${cnt((r) => r.plan.verdict === 'SKIP')}`]])}
  ${seg('tier', [['all', 'All tiers'], ['watch', `Watchlist ${cnt((r) => r.lane === 'watch')}`], ['early', `Early, < $50M ${cnt((r) => r.lane === 'early')}`], ['offlist', `Off-list ${cnt((r) => r.lane === 'offlist')}`]])}
  <span class="lbl">ticket</span>${seg('t', [[1000, '$1k'], [10000, '$10k'], [50000, '$50k']])}<span class="lbl">to users</span>${seg('s', [[0.05, '5%'], [0.1, '10%'], [0.2, '20%']])}<span class="lbl">weeks</span>${seg('w', [[4, '4'], [12, '12'], [26, '26']])}</div>
  <div class="toolbar"><input type="search" id="q" placeholder="Search name, chain, category" value="${esc(S.q)}">
  <select id="cat"><option value="">All categories</option>${cats.map((c) => `<option ${S.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
  <select id="chain"><option value="">All chains</option>${chains.map((c) => `<option ${S.chain === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
  <span class="seg"><button data-reset="1">Reset</button><button data-k="ev" data-v="${S.ev === '1' ? '0' : '1'}">${S.ev === '1' ? 'Hide' : 'Show'} evidence</button></span><span class="count">${list.length} of ${b.length} rows · ${money(tvl)} TVL · ${money(imp)} implied</span></div>
  <table class="board"><thead><tr>${th('rank', '#')}<th>Protocol</th>${th('tvl', 'TVL', 1)}${th('g', '7d', 1)}${th('age', 'No token for', 1)}${th('odds', 'Odds, 2y')}${th('value', 'If it launches', 1)}${th('implied', 'Implied · P25–P75', 1)}${th('net', 'Verdict · net', 0)}${th('hour', 'Net / hour · plan', 1)}</tr></thead><tbody>
  ${list.map((r) => { const P = r.plan, g = r.p.change_7d; return `<tr data-p="${esc(r.p.slug)}"><td class="r">${r.rank}</td><td><span class="pname">${esc(r.p.name)}</span><span class="tag t-${r.lane}">${LANE_TAG[r.lane]}</span><div class="sub">${esc(r.p.category || 'uncategorised')} · ${esc(r.p.chains[0] || '')}${r.p.chains.length > 1 ? ` +${r.p.chains.length - 1}` : ''}</div></td>
  <td class="r">${money(r.p.tvl_usd)}</td><td class="r ${g == null ? '' : g >= 0 ? 'good' : 'bad'}">${g == null ? '–' : `${g >= 0 ? '+' : ''}${g.toFixed(1)}%`}</td><td class="r">${age(r.f.yrs)}</td>
  <td><span class="odds"><i style="width:${r.odds * 100}%"></i></span>${pct(r.odds)}</td><td class="r">${money(r.value)}</td>
  <td class="r"><b>${money(r.implied)}</b> <span class="sub">${money(r.lo.p25)}–${money(r.lo.p75)}</span>${rangeBar(r, lo, hi)}</td>
  <td><span class="v v-${P.verdict}">${P.verdict}</span> <span class="num ${P.net >= 0 ? 'good' : 'bad'}">${money(P.net)}</span><div class="sub">${money(P.drop)} drop − ${money(P.fees + P.carry)} costs</div></td>
  <td class="r ${P.perHour >= 0 ? 'good' : 'bad'}">${money(P.perHour)}<div class="sub">${esc(P.kind)} · ${P.steps.length - 1} steps · ${P.hours.toFixed(1)} h · ${S.w * 7} d</div></td></tr>`; }).join('')}
  </tbody></table>`;
}

function compsView() {
  const q = S.q.toLowerCase(), list = R.comps.filter((c) => !q || c.name.toLowerCase().includes(q)).sort((a, b) => b.cap - a.cap);
  return `${boardView().split('<table class="board">')[0]}<table class="board"><thead><tr><th>Traded token (priced comp)</th><th>Category</th><th class="r">TVL</th><th class="r">Real cap</th><th class="r">Held-out fit</th><th class="r">Miss</th><th>Listed</th></tr></thead><tbody>
  ${list.map((c) => { const m = c.cap / c.fit; return `<tr><td class="pname">${esc(c.name)}</td><td class="sub">${esc(c.category)}</td><td class="r">${money(c.tvl)}</td><td class="r">${money(c.cap)}</td><td class="r">${money(c.fit)}</td><td class="r ${Math.abs(Math.log(m)) < Math.log(3) ? 'good' : 'warn'}">${m >= 1 ? '×' + m.toFixed(1) + ' over' : '×' + (1 / m).toFixed(1) + ' under'}</td><td class="sub">${c.listed || 'undated'}</td></tr>`; }).join('')}</tbody></table>`;
}
function ledgerView() {
  const lab = Object.fromEntries(M.LANES), q = S.q.toLowerCase(), list = IN.snapshot.protocols.filter((p) => !q || p.name.toLowerCase().includes(q));
  const laneOf = Object.fromEntries(R.board.map((r) => [r.p.slug, r.lane])), comp = new Set(R.comps.map((c) => c.slug));
  return `${boardView().split('<table class="board">')[0]}<table class="board"><thead><tr><th>Protocol</th><th>Lane</th><th>Category</th><th class="r">TVL</th><th>Token</th></tr></thead><tbody>
  ${list.map((p) => `<tr><td class="pname">${esc(p.name)}</td><td class="sub">${esc(lab[laneOf[p.slug] || (comp.has(p.slug) ? 'comp' : p.symbol || p.gecko_id ? 'nocap' : '')] || 'Out · set aside by the house rule')}</td><td class="sub">${esc(p.category)}</td><td class="r">${money(p.tvl_usd)}</td><td class="sub">${esc(p.symbol || '—')}</td></tr>`).join('')}</tbody></table>`;
}

function detail(r) {
  const v = R.value, m = v.model, P = r.plan, ce = m.cat[r.p.category] || 0, lt = Math.log(r.p.tvl_usd / 1e8), b1 = m.b[1];
  const near = R.comps.map((c) => ({ c, d: Math.abs(Math.log(c.tvl) - Math.log(r.p.tvl_usd)) + (c.category === r.p.category ? 0 : 0.8) })).sort((a, b) => a.d - b.d).slice(0, 6);
  const lo = Math.log(r.lo.p10) - 0.3, hi = Math.log(r.lo.p90) + 0.3, x = (val) => ((Math.log(val) - lo) / (hi - lo)) * 100;
  return `<div class="dhead"><button class="back" data-back="1">← Board</button><h2>${esc(r.p.name)}</h2><span class="tag t-${r.lane}">${LANE_TAG[r.lane]}</span><span class="sub">rank ${r.rank} of ${R.board.length} · ${esc(r.p.category)} · ${esc(r.p.chains.join(', '))} · listed ${esc(r.p.listed_at || 'undated')} · records no token on DefiLlama</span></div>
  <div class="tiles"><div class="tile"><h4>Implied value</h4><div class="big">${money(r.implied)}</div><p>P25–P75 ${money(r.lo.p25)}–${money(r.lo.p75)}</p></div><div class="tile"><h4>If a token launches</h4><div class="big">${money(r.value)}</div><p>from TVL ${money(r.p.tvl_usd)}${v.ladder.kept.includes('cat') ? ' and category' : ''}</p></div>
  <div class="tile"><h4>Launch odds, 2 years</h4><div class="big">${pct(r.odds)}</div><p>peers like it with a token now ${pct(r.now)}; ${age(r.f.yrs)} with none</p></div><div class="tile"><h4>7-day TVL</h4><div class="big ${(r.p.change_7d ?? 0) >= 0 ? 'good' : 'bad'}">${r.p.change_7d == null ? '–' : r.p.change_7d.toFixed(1) + '%'}</div><p>enters the odds, tested for value</p></div>
  <div class="tile"><h4>Verdict, ${money(+S.t)} · ${S.w} wk</h4><div class="big"><span class="v v-${P.verdict}">${P.verdict}</span></div><p>net ${money(P.net)} · ${money(P.perHour)}/h over ${P.hours.toFixed(1)} h</p></div><div class="tile"><h4>Your slice</h4><div class="big">${(P.slice * 100).toFixed(4)}%</div><p>of counted dollar-days → ${money(P.drop)} drop</p></div></div>
  <div class="grid2"><div class="panel"><h3>How the number is built <span class="fn">fitValue() fitOdds()</span></h3><table class="wf">
  <tr><td>Cap of a traded token at $100M TVL (fitted base)</td><td class="r">${money(Math.exp(m.b[0]))}</td></tr>
  <tr><td>Size: (TVL ${money(r.p.tvl_usd)} / $100M)^${b1.toFixed(3)}</td><td class="r">×${Math.exp(b1 * lt).toFixed(2)}</td></tr>
  <tr><td>Category effect, ${esc(r.p.category)} (shrunk)</td><td class="r">×${Math.exp(ce).toFixed(2)}</td></tr>
  <tr class="tot"><td>Value if a token launches</td><td class="r">${money(r.value)}</td></tr>
  <tr><td>Peers like it that record a token now → in 2 more years</td><td class="r">${pct(r.now)} → ${pct(Math.min(1, r.now + r.odds * (1 - r.now)))}</td></tr>
  <tr><td>Launch odds within 2 years, given none so far</td><td class="r">×${r.odds.toFixed(3)}</td></tr>
  <tr class="tot"><td>Implied value (rank ${r.rank})</td><td class="r">${money(r.implied)}</td></tr></table>
  <div class="bigrng"><span class="w" style="left:${x(r.lo.p10)}%;width:${x(r.lo.p90) - x(r.lo.p10)}%"></span><span class="c" style="left:${x(r.lo.p25)}%;width:${x(r.lo.p75) - x(r.lo.p25)}%"></span><span class="m" style="left:${x(r.implied)}%"></span>
  ${['p10', 'p25', 'p75', 'p90'].map((k, i) => `<em style="left:${x(r.lo[k])}%;top:${i % 2 ? 26 : 0}px">${k.toUpperCase()} ${money(r.lo[k])}</em>`).join('')}</div>
  <p class="note">The band is the held-out miss of the value model on traded tokens (P25–P75 held ${pct(v.ranges.wf[1])} walk-forward, stated 50%). Doubling TVL moves the launch value ×${Math.pow(2, b1).toFixed(2)}; a ±1 s.e. slope moves it ×${Math.exp(-v.boot[1] * Math.abs(lt)).toFixed(2)}–×${Math.exp(v.boot[1] * Math.abs(lt)).toFixed(2)}.</p></div>
  <div class="panel"><h3>Nearest traded tokens <span>by TVL, same category first: real cap against the model's held-out fit</span></h3><table class="mini"><tr><th>token</th><th>category</th><th class="r">TVL</th><th class="r">real cap</th><th class="r">held-out fit</th></tr>
  ${near.map(({ c }) => `<tr><td>${esc(c.name)}</td><td>${esc(c.category)}</td><td class="r">${money(c.tvl)}</td><td class="r">${money(c.cap)}</td><td class="r">${money(c.fit)}</td></tr>`).join('')}</table>
  <p class="note">Cap ÷ TVL of these peers: ${near.map(({ c }) => (c.cap / c.tvl).toFixed(2)).join(', ')}; this protocol's launch value is ${(r.value / r.p.tvl_usd).toFixed(3)}× its TVL.</p></div></div>
  <div class="panel"><h3>Farm plan · ${esc(P.kind)} <span>${money(+S.t)} on ${esc(r.p.chains[0] || '')}, ${S.w} weeks, ${pct(+S.s)} of the token to users; change these on the board</span></h3><table class="steps"><tr><th></th><th>step</th><th class="r">cost</th><th class="r">time</th></tr>
  ${P.steps.map((s) => `<tr><td class="d">${esc(s.day)}</td><td>${esc(s.text)}</td><td class="r num">${money(s.cost)}</td><td class="r num">${s.min ? s.min + ' min' : ''}</td></tr>`).join('')}
  <tr><td class="d">All in</td><td><b>${P.steps.length - 1} steps over ${S.w * 7} days on ${money(+S.t)}, against an expected drop of ${money(P.drop)}: net ${money(P.net)}, ${money(P.perHour)} an hour</b></td><td class="r num">${money(P.fees + P.carry)}</td><td class="r num">${P.hours.toFixed(1)} h</td></tr></table></div>
  <div class="grid2"><div class="panel"><h3>What would change the verdict <span>net per hour for ${S.w} weeks, by ticket and share of the token to users</span></h3><table class="mini"><tr><th>ticket</th>${[0.05, 0.1, 0.2].map((sh) => `<th class="r">${pct(sh)} to users</th>`).join('')}</tr>
  ${[1000, 10000, 50000, 250000].map((t) => `<tr><td>${money(t)}</td>${[0.05, 0.1, 0.2].map((sh) => { const q = M.farmPlan(r, { ticket: t, share: sh, weeks: +S.w, carry: 0.02 }); return `<td class="r"><span class="v v-${q.verdict}">${q.verdict}</span> <span class="num ${q.net >= 0 ? 'good' : 'bad'}">${money(q.perHour)}/h</span></td>`; }).join('')}</tr>`).join('')}</table>
  <p class="note">Drop and capital charge both grow with the ticket, so a bigger ticket fixes gas but not a thin share: the drop beats the 2% carry only where implied value ÷ TVL is large against the months already counted.</p></div>
  <div class="panel"><h3>Pre-token peers on this board <span>same category, nearest TVL</span></h3><table class="mini"><tr><th>#</th><th>protocol</th><th class="r">TVL</th><th class="r">odds</th><th class="r">implied</th><th>verdict</th></tr>
  ${R.board.filter((x) => x.p.category === r.p.category && x !== r).sort((a, b) => Math.abs(Math.log(a.p.tvl_usd / r.p.tvl_usd)) - Math.abs(Math.log(b.p.tvl_usd / r.p.tvl_usd))).slice(0, 6).map((x) => `<tr data-p="${esc(x.p.slug)}"><td>${x.rank}</td><td>${esc(x.p.name)}</td><td class="r">${money(x.p.tvl_usd)}</td><td class="r">${pct(x.odds)}</td><td class="r">${money(x.implied)}</td><td><span class="v v-${x.plan.verdict}">${x.plan.verdict}</span></td></tr>`).join('') || '<tr><td colspan="6">no other protocol of this category on the board</td></tr>'}</table></div></div>
  <div class="panel"><h3>The peers' record behind the odds <span>${R.odds.n} protocols the house rule keeps, ${R.odds.tokens} of them record a token; this one sits in the highlighted cell</span></h3><table class="mini"><tr><th>years listed</th>${R.odds.record.map((g) => `<th class="r">${g.a}–${g.z > 50 ? '' : g.z + ' '}y</th>`).join('')}</tr>
  <tr><td>share that record a token</td>${R.odds.record.map((g) => `<td class="r ${r.f.yrs != null && r.f.yrs >= g.a && r.f.yrs < g.z ? 'warn' : ''}">${pct(g.share)} of ${g.n}</td>`).join('')}</tr></table>
  <p class="note">The longer peers run, the more of them record a token, so a protocol still without one after ${age(r.f.yrs)} gets odds = (F(age + 2y) − F(age)) ÷ (1 − F(age)) from the fitted curve F, with its own size, growth and category: ${pct(r.now)} now, ${pct(r.odds)} within two years. A reading of the record, never a forecast.</p></div>`;
}

function render() {
  const app = $('#app'), r = S.p && R.board.find((x) => x.p.slug === S.p);
  if (r) { app.innerHTML = detail(r); window.scrollTo(0, 0); return; }
  const body = S.tab === 'comps' ? compsView() : S.tab === 'all' ? ledgerView() : boardView();
  app.innerHTML = tiles() + formula() + (S.ev === '1' ? ledger() + evidence() : `<div class="best">Ledger, integrity checks and held-out evidence hidden: ${integrity().filter(([ok]) => ok).length} of ${integrity().length} checks pass. <span data-k="ev" data-v="1">Show evidence</span></div>`) + body;
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('button, th[data-sort], tr[data-p], [data-pp], [data-k]');
  if (!t) return;
  if (t.dataset.k) setState({ [t.dataset.k]: t.dataset.v });
  else if (t.dataset.sort) setState(S.sort === t.dataset.sort ? { dir: S.dir === '1' ? '-1' : '1' } : { sort: t.dataset.sort, dir: '1' });
  else if (t.dataset.p || t.dataset.pp) setState({ p: t.dataset.p || t.dataset.pp });
  else if (t.dataset.back) setState({ p: '' });
  else if (t.dataset.reset) setState({ v: 'all', tier: 'all', cat: '', chain: '', q: '', sort: 'rank', dir: '1' });
});
document.addEventListener('change', (e) => { if (e.target.id === 'cat' || e.target.id === 'chain') setState({ [e.target.id]: e.target.value }); });
document.addEventListener('input', (e) => { if (e.target.id === 'q') { S.q = e.target.value; clearTimeout(window.qt); window.qt = setTimeout(() => { setState({}); const q = $('#q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 250); } });

setTimeout(() => {
  R = M.run(IN.snapshot); replan();
  const ok = integrity().every(([good]) => good);
  $('#meta').innerHTML = `DefiLlama snapshot <b>${esc(IN.snapshot.as_of)}</b> · ${IN.snapshot.protocols.length} protocols · model.js refit in this browser ${ok ? '<span class="good ok">matches board.json</span>' : '<span class="bad">× differs from board.json</span>'}`;
  render(); document.body.dataset.ready = '1';
}, 30);
})();
