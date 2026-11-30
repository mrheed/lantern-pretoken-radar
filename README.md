# lantern-pretoken-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/mrheed/lantern-pretoken-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/mrheed/lantern-pretoken-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Lantern is a pre-token launch radar. It reads a sealed DefiLlama snapshot and ranks every protocol that records no token
(and is not a wrapped, staked or bridged product of one that trades) by an implied value. Each row comes with a costed,
timed farm plan. One model file, `dashboard/model.js`, is run by `main.ts` to write `board.json` and run again by the
page in the browser, which checks every value against `board.json`.

- **Launch value**: a Huber fit of ln(market cap) on the traded tokens in the snapshot, using ln TVL and a shrunk category effect.
  Candidate terms (7-day growth, years listed, chain count, and a coin-flip control) join only if they lower the held-out
  miss in both leave-one-out and walk-forward tests. A nested 10-fold test re-runs that choice inside every fold.
- **Launch odds**: a logistic fit of "records a token" over the peers the house rule keeps, using years listed, size,
  growth and category share. It is turned into the chance of a token within 2 years given none so far.
- **Ranges**: P25–P75 and P10–P90 come from held-out misses, and their coverage is checked both leave-one-out and walk-forward.
- **Farm plans**: steps with the gas, fees, capital charge and time each one costs, an expected drop, and a FARM / MARGINAL / SKIP verdict.

No protocol is named in the model: every number comes from the snapshot's own fields.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
# then open out/dashboard/index.html (it reads out/data.js; no network)
```

Screenshots are taken with `node tools/shoot.mjs <chrome> out screenshots` (headless Chromium over the DevTools protocol).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
