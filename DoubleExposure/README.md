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
| `src/events/` | Storylet scenes (one passage each, ending in `[[Continue\|EventRouter]]`) |
| `src/styles/main.css` | Dark editorial theme |

## Adding content

- **New scene:** add an entry to `setup.storyletCatalog` (OpSecAndStorylets.js) and a passage in `src/events/`.
- **New salon/clinic/gear item:** add an object to `setup.BODY_SERVICES` or `setup.BANK_SERVICES`. The menus render themselves.
- **Changing saved variables:** bump `setup.SAVE_VERSION` and add a migration in `Save.onLoad` so old saves keep working.
