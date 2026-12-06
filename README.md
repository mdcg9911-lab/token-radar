# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/mdcg9911-lab/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/mdcg9911-lab/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar ranks every protocol DefiLlama tracks that records no token yet, by what its token would be worth if it launched — priced off the tokens its own category already trades, times the odds it ever launches. It ships as a static dashboard: the board, a detail view for every protocol with the maths and a farm plan, and a filter.

## Run it

```sh
node main.ts --input <snapshot.json|directory>
```

With no `--input`, it reads the sealed snapshot at `/input/snapshot.json` (the grader's mount) and writes the entry to `/output` (or `$MAKEFUN_OUTPUT_DIR`): `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json`. Node 22.18 or later, standard library only, nothing to install. The run is deterministic: the same snapshot always writes the same bytes.

## Method — nothing here is a hardcoded list of names

Every row is scored by the same function in `lib/model.ts`, from the snapshot's own figures:

```
implied value = TVL × peer multiple × launch odds
```

- **Peer multiple.** For each category, the median market-cap / TVL of that category's live-token protocols (at least 3 peers, else the global median of all live-token protocols), clamped to [0.05, 2.5]. This is the category's own market pricing: Lending tokens trade near 0.13× TVL, DEX tokens near 0.34×, bridges above 1×.
- **Implied FDV.** `TVL × peer multiple` — the token's fully-diluted value if the protocol launched at its peers' valuation.
- **Launch odds.** `(0.15 + 0.55 × category token rate) × age factor × growth factor`, clamped to [0.05, 0.90]. The category token rate is the share of the category's protocols that already record a token. The age factor rises from 0.5 at launch to 1.0 at 4 years, then sags ×0.85 past 5 years (a protocol that ran five years with no token is less likely to launch than a three-year-old one). The growth factor is `1 + clamp(7d TVL change, −30%, +60%) × 0.5`.
- **Implied value.** `round(implied FDV × launch odds)`.

The board holds 198 rows: all 40 protocols on the snapshot's watchlist (TVL ≥ $50M, no token recorded, not a wrapped/staked/bridged product), plus every other protocol the snapshot's own fields say could still launch a token — pre-token, and not a bridge, liquid-staking, restaked-BTC or CEX product, with no wrapped/staked/staking word, exchange prefix or version marker in its name. Live-token protocols are kept apart in the dashboard's "Already trading" tab with the market's own values — they price the board, they are never ranked on it.

"Records no token" means DefiLlama's record carries no market cap, no CoinGecko id and no symbol for the protocol. The snapshot is not proof it has no token, and the dashboard says so. This radar does not predict whether or when a token is issued; the implied value is this entry's own claim.

## Farm plans

Each row carries six steps, derived from the protocol's own record (category, chains, TVL, age): the category's action (supply, provide liquidity, bridge, stake, deposit margin, …), capital sized to TVL ($50–$250), a hold of 30–60 days, and every step's cost and time. No protocol name is special-cased.

## Layout

- `main.ts` — entrypoint: reads the snapshot, writes `/output`
- `lib/model.ts` — the peer-comparable model, the board builder, the farm plans
- `vendor/makefun-board.ts` — make.fun's dossier library (from the kit)
- `dashboard/` — the static page (`index.html`, `app.css`, `app.js`; renders with no network from `data.js`)
- `screenshots/` — the board, a protocol's detail view, a filtered view

---

Entered on [make.fun](https://make.fun/?ref={referral_code}&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards
