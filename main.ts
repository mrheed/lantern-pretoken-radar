// Pre-token launch radar (Node 22, standard library only).
//
// Reads the sealed snapshot (/input/snapshot.json, or --input <file|dir>), runs the one model file the dashboard
// also runs (dashboard/model.js), writes the ranked board to /output/board.json and the page's input to
// /output/data.js, copies dashboard/ and screenshots/ to /output and writes /output/dossier.json last.
// Outside the grader, MAKEFUN_OUTPUT_DIR (or --output) stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}
function fail(msg: string): never {
  process.stderr.write(`radar: ${msg}\n`);
  process.exit(1);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) fail(`no snapshot at ${inputFile}: pass --input <snapshot.json|directory>`);
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

interface Protocol { slug: string; name: string; category: string | null; chains: string[]; tvl_usd: number; change_7d: number | null; mcap_usd: number | null; listed_at: string | null; gecko_id: string | null; symbol: string | null }
interface Snapshot { as_of: string; source: string; floor_usd: number; protocols: Protocol[]; watchlist: string[] }

const raw = readFileSync(inputFile, 'utf8');
const snap = JSON.parse(raw) as Snapshot;
if (!Array.isArray(snap.protocols) || !Array.isArray(snap.watchlist)) fail('the snapshot has no protocols or watchlist array');
const slugs = new Set(snap.protocols.map((p) => p.slug));
const strays = snap.watchlist.filter((s) => !slugs.has(s));
if (strays.length > 0) fail(`watchlist names ${strays.length} slug(s) the protocols list lacks: ${strays.slice(0, 3).join(', ')}`);

// The model is plain browser JavaScript; run it here in a fresh context so Node and the page share one file.
const modelSrc = readFileSync(join(here, 'dashboard', 'model.js'), 'utf8');
const ctx: { Radar?: any } = {};
vm.runInNewContext(modelSrc, ctx, { filename: 'model.js' });
const R = ctx.Radar!.run(snap);
const modelSha = createHash('sha256').update(modelSrc).digest('hex');

const rows = R.board.map((r: any) => ({
  slug: r.p.slug,
  name: r.p.name,
  rank: r.rank,
  implied_value_usd: r.implied,
  farm_steps: r.plan.steps.map((s: any) => `${s.day}: ${s.text}${s.day === 'Budget' ? '' : ` (cost ${s.cost < 100 ? `$${s.cost.toFixed(2)}` : `$${Math.round(s.cost)}`}, ${s.min} min)`}`),
  lane: r.lane,
  category: r.p.category,
  chains: r.p.chains,
  tvl_usd: r.p.tvl_usd,
  change_7d: r.p.change_7d,
  years_without_token: r.f.yrs === null ? null : Number(r.f.yrs.toFixed(2)),
  value_if_launched_usd: Math.round(r.value),
  launch_odds_2y: Number(r.odds.toFixed(4)),
  implied_p25_p75_usd: [Math.round(r.lo.p25), Math.round(r.lo.p75)],
  implied_p10_p90_usd: [Math.round(r.lo.p10), Math.round(r.lo.p90)],
  farm_verdict: r.plan.verdict,
  farm_net_usd: Math.round(r.plan.net),
  farm_hours: Number(r.plan.hours.toFixed(2)),
}));

// Hold the board to the gate's own shape before writing anything.
const known = new Set(snap.protocols.map((p) => p.slug));
const seen = new Set<string>();
rows.forEach((row: any, i: number) => {
  if (!known.has(row.slug) || seen.has(row.slug)) fail(`row ${i}: slug ${row.slug} unknown or repeated`);
  seen.add(row.slug);
  if (row.rank !== i + 1) fail(`row ${i}: rank ${row.rank}`);
  if (!Number.isInteger(row.implied_value_usd) || row.implied_value_usd < 1) fail(`row ${i}: implied value ${row.implied_value_usd}`);
  if (i > 0 && row.implied_value_usd > rows[i - 1].implied_value_usd) fail(`row ${i}: value rises with rank`);
  if (row.farm_steps.length < 3 || row.farm_steps.length > 12) fail(`row ${i}: ${row.farm_steps.length} farm steps`);
  for (const s of row.farm_steps) if (s.trim().length < 20 || s.trim().length > 600) fail(`row ${i}: a farm step of ${s.trim().length} characters`);
});
if (rows.length < 100 || rows.length > 4000) fail(`${rows.length} rows`);
for (const w of snap.watchlist) if (!seen.has(w)) fail(`watchlist slug ${w} missing`);

const totals = rows.reduce((s: number, r: any) => s + r.implied_value_usd, 0);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ as_of: snap.as_of, model_sha256: modelSha, rows })}\n`);
// The page refits from the snapshot itself and checks its own numbers against these board values.
const check = { model_sha256: modelSha, rows: rows.map((r: any) => [r.slug, r.rank, r.implied_value_usd]), total: totals };
writeFileSync(join(out, 'data.js'), `window.RADAR_INPUT = ${JSON.stringify({ snapshot: snap, board: check })};\n`);

function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const done: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    done.push(name);
  }
  return done;
}
const dash = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) fail(`screenshots/ holds ${shots.length} images: hand in 3`);

writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: 65_536, screenshots: { max: 4, max_bytes: 524_288 }, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

const v = R.value, verdicts = rows.reduce((m: Record<string, number>, r: any) => ((m[r.farm_verdict] = (m[r.farm_verdict] ?? 0) + 1), m), {});
process.stdout.write(
  `radar: ${snap.protocols.length} protocols, ${snap.watchlist.length} on the watchlist, ${rows.length} ranked; value terms ${v.ladder.kept.join('+')}, ` +
    `held-out miss x${v.ladder.final.loo.toFixed(2)} leave-one-out, x${v.ladder.final.wf.toFixed(2)} walk-forward; verdicts ${JSON.stringify(verdicts)}\n` +
    `radar: wrote board.json, data.js, dashboard/ (${dash.length} files), screenshots/ (${shots.length}) and dossier.json to ${out}; model.js sha256 ${modelSha.slice(0, 12)}\n`,
);
