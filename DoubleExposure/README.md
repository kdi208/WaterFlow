# Double Exposure

A text-based life sim built with **Twine / SugarCube 2.37.3**, compiled from plain files with **Tweego**.

## Play it

Open `dist/index.html` in any browser. It's one self-contained file and works offline.

Add `?debug` to the end of the URL to show the debug bar in the sidebar (money, skip week, unlock everything, force any storylet).

## Build it

```bash
./build.sh           # compile src/ → dist/index.html (downloads Tweego + SugarCube on first run)
./build.sh --watch   # rebuild automatically every time you save a file
```

Windows: install [Tweego](https://www.motoslave.net/tweego/) and SugarCube 2.37.3, then run `build.bat`.

## Balance simulator

```bash
./build.sh && node tools/balance-sim.cjs 25
```

Plays 25 full seasons per strategy (strategies unlock their path directly, skipping the tier gates) with the real game code and prints finish/burnout/outed rates, money, GPA and mental health. Run it after any number change. Edit `STRATEGIES` at the top of the file to test new builds.

```bash
node tools/balance-sim.cjs 15 dancing                                   # one strategy
OVERRIDE='{"REST.mentalCap":20,"DANCE_TOLL.mental":0}' node tools/balance-sim.cjs 15   # try values without editing code
OVERRIDE='{"$finances.rentMonthly":900}' node tools/balance-sim.cjs 15  # "$" keys target State.variables
TRACE=1 node tools/balance-sim.cjs 1 "escort balanced"                  # week-by-week log
MHLEDGER=1 node tools/balance-sim.cjs 10 sugar                          # where Mental Health went, by source line
LEDGER=opsec node tools/balance-sim.cjs 10 Cam                          # same for any stat
STUBBORN=0.02 node tools/balance-sim.cjs 30 "sub grind"                 # how often grinders ignore Breaking Point 2/3
```

Gear for each strategy is assumed bought before the season; its price comes off the final net.

### Target table (25+ runs, medians, $15k goal)

| Strategy | Finish | Net | Lowest MH |
|---|---|---|---|
| Fine Art safe | 100% | $7–10k | 15–25 |
| Subscription balanced | 95–100% | $10–13k | 12–20 |
| Subscription grind | 85–90% | $15–19k | 5–12 |
| Cam | 90–95% | $13–17k | 12–22 |
| Dancing | 90–95% | $16–21k | 8–18 |
| Sugar | 88–92% | $13–17k | 15–25 |
| Escorting | 80–90% | $21–26k | 5–15 |

Tax-dodgers and cash hoarders must finish worse than honest players.

### Canon guardrails (tune around these, never through them)

1. Rent stays $850/mo with real living costs (food, $300/mo lifestyle).
2. Weight and measurements never raise pay; skipping meals never helps.
3. Tier gating, poaching, Renata and 3-beat sessions stay intact.
4. Mental Health and tax enforcement stay real: balanced runs don't coast near 100 MH, and dodging costs more than paying.

## Danger clocks & burnout spirals

Four segmented clocks live in the Ledger tab and the Sunday summary (`src/systems/ClocksAndSpirals.js`):

- **Breaking Point (3)**: ticks each week that ends at 0 MH (weekend scenes can't save you), unwinds after a week ending above 25. Burnout at 3/3.
- **Campus Rumor Mill (5)**: ticks on big OpSec weeks, salon nails in lab, and Tier 2+ work without wig + burner. Roommate confrontation at 5/5.
- **IRS Delinquency (4)**: ticks on each unpaid notice. Levy and 50% garnishment from 3/4, federal lien (FAFSA revoked) at 4/4. Paying in full resets it.
- **Landlord Patience (3)**: ticks on each missed rent (−8 MH the first time, −20 when it repeats). Eviction notice at 3/3.

**Burnout spirals:** below 25 MH or above 75 touch fatigue, Maya overrides one block of the week's plan with self-sabotage (two below 15 MH / above 85 fatigue). The planner shows what she did.

## Intimate scene detail

There are three heat levels: Fade to black, Sensual and Explicit. They're chosen on the Start screen and changeable under **Settings**. All three share the same choices, stats and payouts. Explicit only shows up in the menu once `setup.EXPLICIT_PROSE` (`src/js/00_explicit_prose.js`) has entries. Missing keys fall back to the Sensual text.

## Layout

| Path | What's in it |
|---|---|
| `src/01_Init.tw` | **System 1** — `StoryInit`: every saved `$variable` |
| `src/js/01_schema.js` | Save versioning, `updateStat` clamping, calendar, collaborators |
| `src/03_CoreLoop.tw` + `systems/TimeAndRoutine.js` | **System 2** — Monday planner → resolve week → scenes → Sunday summary |
| `src/systems/BodyAndGrooming.js`, `BodyFrame.js` | **System 3** — grooming timers, body multipliers, frame presets, laser rules |
| `src/systems/EconomyAndTaxes.js` | **System 4** — path payouts, taxes, FAFSA, gear |
| `src/systems/OpSecAndStorylets.js` | **System 5** — OpSec bleed, collaborators, storylet catalog & selector |
| `src/04_Menus.tw` | Salon/clinic, banking/gear, network and path menus |
| `src/05_Prologue.tw` | **System 6** — character creation, sidebar HUD, debug bar, crises, epilogue |
| `src/systems/IntimacyAndScenes.js`, `SessionProse.js`, `src/events/Sessions.tw` | Heat setting, touch fatigue, 3-beat interactive sessions |
| `src/systems/Progression.js`, `src/events/Poaching.tw` | Path tiers, contact routes, poaching, Visual Polish, Veteran Mentor |
| `src/events/` | Storylet scenes (one passage each, ending in `[[Continue\|EventRouter]]`) |
| `src/styles/main.css` | Dark editorial theme |

## Adding content

- **New scene:** add an entry to `setup.storyletCatalog` (OpSecAndStorylets.js) and a passage in `src/events/`.
- **New salon/clinic/gear item:** add an object to `setup.BODY_SERVICES` or `setup.BANK_SERVICES`. The menus render themselves.
- **Changing saved variables:** bump `setup.SAVE_VERSION` and add a migration in `Save.onLoad` so old saves keep working.
