# MEGA-CORE 10 — art reference library

These ripped sheets **are** loaded at runtime since v1.1: `js/graphics/SheetArt.js`
crops cells out of them and re-registers them under the texture keys and frame
names `js/graphics/SpriteGen.js` bakes, so gameplay code is art-pipeline
agnostic. The procedural bakery still runs first and stays as the fallback —
any sheet that fails to load (missing file, `file://` canvas taint) leaves its
texture procedural, and `?art=proc` forces the pure-procedural pipeline.

The ripped sheets are Capcom-owned artwork, used here as fan-homage reference
art for a non-commercial tech showcase; all original characters, stages and
code are our own. Credit stays with Capcom / the rip-pack authors listed below.

## Runtime manifest

`js/graphics/SheetArt.js` holds the crop manifest (texture key → source file →
per-frame boxes). Cell boxes were derived with `verify/analyze-sheets.js`
(pure-Node PNG decode + connected-component cell detection) and eyeballed via
`verify/sheetview.js`. Slot sizes mirror SpriteGen exactly (players 24×24,
bosses 48×48, enemies per their `makeSheet` call), frames are bottom-center
anchored (flying enemies centered) and nearest-neighbour scaled, so physics
bodies — which come from constants, not textures — never move.

## Sources

| Prefix / folder | Origin |
| --- | --- |
| `players/megaman-nes-spritesheet.png` | provided by the owner (classic NES Mega Man animation sheet: idle/run/jump/slide/shoot + buster icons) |
| `players/unity-*`, `bosses/mm*`, `enemies/*`, `weapons/*`, `tiles/*` | https://github.com/MegaChibisX/MegaMan-Unity-8Bit-Engine (classic rip pack, organized per character) |
| `bosses/mmlabs-thunderman-*` | https://github.com/MoltenGears/Mega-Man-Labs (8-bit-styled Godot engine, hand-built Thunder Man poses) |

## Mapping to the in-game cast

### players/
- `megaman-nes-spritesheet.png` → **UNIT-X** rig: run/jump/slide/shoot pose cadence and proportions.
- `unity-megaman-blue.png`, `unity-megaman-full.png` → player-family silhouette, clean palette separation.
- `unity-protoman-full.png`, `unity-x-full.png` → alternate player looks (UNIT-Z / UNIT-A colorways, rival-character read).

### bosses/ (our boss id ← reference)
- `flame` ← `mm-bombman-bombsheet.png` (explosive heavy silhouette)
- `spark` ← `mmlabs-thunderman-idle/shoot/jump/dash.png` + `mm5-starman.png` (projectile language)
- `tornado` ← `mm6-windman.png` (6-pose strip + wind projectiles)
- `stone` ← `mm-metalman-metalsheet.png` (armored chassis, heavy tread)
- `data` ← `mm3-geminiman.png` (split-body / duplicate boss)
- `guardian` ← `mm10-commandoman.png` (military heavy)
- `omega` ← `mm9-galaxyman.png` (cosmic final-form read)
- `goliath` (mid-boss) ← `mm10-commandoman.png` + `mm-metalman-metalsheet.png` (huge frame + cockpit)
- NPC / ally humanoid ← `rnr-roll.png`, `roll-attacks.png`
- `frost`, `tidal`, `vine` — **no direct classic rip obtained this pass** (see Gaps). Closest study: `mm3-geminiman.png` body language; frost palette can lean on the ice weapon colors in `Palettes.js`.

### enemies/
- `classic-enemies.png` → the `met` / `joe` / `turret` / `hopper` / `heli` family (walkers, helmet metas, jetty troopers, flyers) in one tall sheet.
- `mm3-enemysheet.png`, `mm4-enemies.png`, `mm5-unusedenemies.png`, `mm10-enemy.png` → per-game enemy variety.
- `effects.png` → hit sparks / poof language.

### weapons/
- `mm1-weaponsheet.png` … `mm10-weaponsheet.png`, `MegaManWeapons`-style sheets + `weapon-icons.png` → icon/ projectile design language for magma / ice / thunder / aero / terra / leaf / glitch and the slash.

### tiles/
- `fortress-path.png`, `fortress-boss.png` → stage 9/10 fortress walls and boss-room trim.
- `shop-background.png` → Shop scene backdrop study.
- `data-background.png` → `data`-stage (glitch) backdrop study.
- `boss-icons.png` → boss-select icon framing.

## Gaps / notes
- The Spriters Resource (full NES rip catalog) is unreachable from this box: the corporate proxy MITMs its TLS cert (`UNABLE_TO_VERIFY_LEAF_SIGNATURE`). GitHub was the working channel.
- No Freeze Man / Bubble Man / Wood Man sheets found in the searched repos; if those three bosses need exact references, retry via a different mirror or model them from the closest analogs above.
- Sheets are raw rips with transparent padding; crop per-sprite before measuring proportions.