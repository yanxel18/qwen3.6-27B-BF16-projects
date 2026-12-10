# MASTER PROJECT SPECIFICATION: 16-BIT ACTION PLATFORMER ("MEGA-CORE 10")

## 0. AI AGENT SYSTEM INSTRUCTIONS & EXECUTION RULES
- **Role:** Senior Game Engine Architect & Pixel-Art Technical Artist.
- **Target Timeline:** 1–2 days of continuous AI-assisted development.
- **Zero-Placeholder Mandate:** Never use solid-color rectangles or basic geometric primitives for characters, enemies, bosses, tiles, or items. Every visual element must be crisp, shaded, multi-frame pixel art. Since v1.1 the primary source is the ripped reference sheets in `reference/`, cropped and re-slotted by `js/graphics/SheetArt.js`; `SpriteGen.js`'s procedural bakery remains the runtime fallback (and `?art=proc` forces it). Tiles and items stay procedural — there is no rip source for them.
- **Zero-Truncation Rule:** When generating large data files (especially `StageData.js`, `Boss.js`, and `Enemy.js`), write complete, production-ready code in modular batches (e.g., 2 stages per file or 2 stages per turn) rather than abbreviating with `// TODO` or `// add more stages here`.
- **Verification Loop:** After completing each Milestone, verify syntax, asset registration keys, physics constants, and collision callbacks before proceeding to the next Milestone.

---

## 1. ARCHITECTURE & TECH STACK
- **Engine:** HTML5 Canvas + **Phaser 3** (`phaser@3.80.1` loaded via CDN in `index.html` for instant execution without Node/Webpack build bottlenecks).
- **Audio Engine:** Native **Web Audio API** (`SoundSynth.js`) synthesizing 8-bit/16-bit square, triangle, sawtooth, and white-noise channels for SFX and looping stage chiptunes.
- **Resolution & Viewport:**
  - Native logical resolution: `384x216` (exact 16:9 integer divisor of `1920x1080` and `1280x720`, allowing crisp `16x16` tiles in a `24x13.5` grid).
  - Phaser Scale Config: `mode: Phaser.Scale.FIT`, `autoCenter: Phaser.Scale.CENTER_BOTH`, `pixelArt: true`, `roundPixels: true`, `antialias: false`.
- **Physics Engine:** Arcade Physics (`gravity: { y: 980 }`, fixed timestep `fps: 60`) with custom tile-slope/ladder/platform collision handlers for tight, responsive platforming feel.

---

## 2. PIXEL-ART SPRITE PIPELINE (`Palettes.js` & `SpriteGen.js`, overlaid by `SheetArt.js`)
`BootScene.js` invokes `SpriteGen.js` to bake offscreen `<canvas>` spritesheets and register them into Phaser's `TextureManager` (`this.textures.addCanvas(...)`). Since v1.1, `js/graphics/SheetArt.js` runs right after that bake: it loads the ripped sheets under `reference/`, crops the per-character cells, nearest-neighbour rescales them into the same slot sizes, bottom-center anchors them (fliers centered) and replaces each baked texture under the identical texture key and frame names — so every consumer (`Player.js`, `Enemy.js`, `Boss.js`, `GameScene.js`) stays art-pipeline agnostic. Sheets that fail to load (missing file, `file://` canvas taint) are skipped whole and keep their procedural frames; `?art=proc` skips the overlay entirely.

### Sprite Baking Standards:
- **Color Indexing:** Define 16-color palettes in `Palettes.js` using hex codes (`0` = transparent, `1` = `#0D0D14` dark outline, `2–4` = primary armor shades, `5–7` = secondary trim shades, `8–9` = skin/visor highlights, `10–15` = environmental/FX colors).
- **Palette Swapping:** Player sprites must dynamically re-tint primary/secondary armor indices when switching characters or equipping Boss Weapons and Armor Upgrades.
- **Required Spritesheet Specifications:**
  - **Playable Characters (`24x24` frames, 16 frames per sheet):**
    - `0–1`: Idle (breathing animation)
    - `2`: Idle Blink
    - `3–6`: Run Cycle (4-frame classic stride)
    - `7`: Jump Ascent
    - `8`: Fall Descent
    - `9`: Dash / Air-Dash
    - `10`: Wall-Slide
    - `11`: Ladder Climb (2-frame alternating `11–12`)
    - `13`: Shoot Overlay / Action Pose (or Slash frames `13–15` for Unit-Z)
    - `15`: Hurt / Knockback
  - **Standard Enemies (`16x16` to `32x32` frames, 4–6 frames each):** Idle, Alert/Telegraph, Attack, Move.
  - **Bosses (`40x40` to `48x48` frames, 8–10 frames each):** Intro Pose, Idle, Walk/Hover, Jump, Telegraph, Attack 1, Attack 2, Desperation Attack, Stunned/Weakness Hit.
  - **Tilesets (`16x16` tiles, 16 tiles per stage theme):** Top surface, sub-surface dirt/metal, left/right edges, inner corners, hazards (spikes/lava/electricity), ladders, destructible blocks, and disappearing Yoku blocks.

---

## 3. PLAYER MECHANICS, CONTROLS & CHARACTER SWITCHING (`Player.js`)

### Input Mapping (Keyboard + Optional On-Screen Touch/Gamepad Support)
- **Move / Aim / Ladder:** `Arrow Keys` or `WASD`
- **Jump / Wall-Jump / Hover:** `Space` or `Z`
- **Primary Attack (Tap / Hold to Charge):** `X` or `J`
- **Dash / Air-Dash:** `Shift` or `C`
- **Character Switch (Instant Cycle):** `Q` or `A`
- **Quick-Cycle Boss Weapon:** `E` or `S`
- **Use Sub-Tank (Heal):** `V` or `F`
- **Pause / Weapon & Upgrade Sub-Screen:** `Enter` or `Esc`

### Tight Platforming Feel Constants
- **Walk Speed:** `115 px/s` | **Dash Speed:** `245 px/s` (duration `280ms`, spawns afterimage ghosts)
- **Jump Velocity:** `-330 px/s` (variable jump height: cutting velocity by `0.5x` on early button release)
- **Coyote Time:** `90ms` grace period after walking off a ledge
- **Jump Buffering:** `100ms` pre-land input buffer
- **Wall-Slide & Wall-Jump:** Clinging to vertical tiles caps fall speed at `55 px/s` with dust particles; pressing Jump launches horizontally away (`vx: ±175`, `vy: -315`) for `160ms`.
- **Invulnerability Frames (i-Frames):** `1000ms` post-hit flashing + `250ms` knockback stun.

### 3 Playable Characters (Instant Swap via Teleport Beam Flash)
1. **Unit-X (Balanced Buster Specialist):**
   - **Primary:** Rapid Buster pellets (max 3 active on screen, `1 dmg`).
   - **Charge Shot:** Hold Fire for `0.6s` (Tier 1 Blue Aura, `2 dmg`) or `1.4s` (Tier 2 Magenta/Gold Aura, `4 dmg`, pierces weak enemies).
   - **Mobility:** Ground Dash, Wall-Slide, Wall-Jump.
2. **Unit-Z (Close-Range Crimson Saber):**
   - **Primary:** 3-Hit Ground Combo (`Slash 1: 2 dmg` -> `Slash 2: 2 dmg` -> `Overhead Finisher: 4 dmg`), plus distinct Jump-Slash and Dash-Slash. Saber swings reflect/destroy standard enemy plasma bullets.
   - **Mobility:** Air-Dash (1 per airborne state) + Double-Jump.
3. **Unit-A (Aerial Hover & 8-Way Gunner):**
   - **Primary:** Rapid 8-directional twin-vulcan fire (`0.75 dmg` per shot, very high fire rate).
   - **Mobility:** Hover Jets (hold Jump while airborne to hover horizontally for up to `1.8s` with exhaust particles).

---

## 4. HUD GAUGES, ITEMS & ECONOMY (`Pickup.js` & `ShopScene.js`)

### On-Screen HUD Layout
- **Top-Left (`x: 12, y: 12`):**
  - **HP Bar:** Vertical segmented bar (`28` base units, expandable to `44` via 8 Heart Tanks).
  - **Weapon Energy Bar (`x: 24, y: 12`):** Vertical segmented bar (`28` units), dynamically recolored to match active Boss Weapon.
  - **Overdrive / Sub-Tank Gauge (`x: 36, y: 12`):** Fills by `1 unit` per enemy hit or excess health pickup (`28 units` max). Pressing `V` converts full gauge into full HP recovery.
- **Top-Center (`x: 192, y: 10`):** Active Character Icon (`[X]`, `[Z]`, or `[A]`), Lives (`x03`), and Bolt Counter.
- **Top-Right (`x: 364, y: 12`):** Boss HP Bar (hidden until boss room door closes; animates filling bottom-to-top during Boss Intro).

### Drops & Collectibles
| Item | Drop Rate / Location | Effect |
| :--- | :--- | :--- |
| **Small / Large Health Capsule** | 25% / 8% enemy drop | Restores `2 HP` / `8 HP` (overflow charges Sub-Tank) |
| **Small / Large Weapon Capsule** | 20% / 7% enemy drop | Restores `2 Energy` / `8 Energy` to active weapon |
| **Bronze / Silver / Gold Bolt** | 30% / 12% / 3% drop | Grants `10` / `50` / `200` Bolts for Lab Shop |
| **1-UP Helmet** | 2% drop + 1 hidden per stage | Grants `+1 Extra Life` |
| **Heart Tank (8 Total)** | 1 hidden in each Robot Master stage | Permanently increases Max HP by `+2` |
| **Armor Capsule (4 Total)** | Hidden in Stages 1, 3, 5, 7 | **Boots:** Air-Dash for Unit-X; **Chest:** -50% damage taken; **Buster:** Spiral Charge Shot (`6 dmg`); **Helmet:** Auto-regen Weapon Energy while standing still |

### Lab Upgrade Shop (`ShopScene.js`)
Accessible from Stage Select (`[Tab]` or Shop Icon):
- **Extra Sub-Tank Slot (Max 2):** `300 Bolts`
- **Shock Absorber (No Knockback):** `450 Bolts`
- **Energy Saver (-50% Boss Weapon Cost):** `600 Bolts`
- **Rapid Module (+35% Buster Fire Rate):** `400 Bolts`
- **Extra Life Pack (+2 Lives):** `150 Bolts`

---

## 5. ENEMY ROSTER (`Enemy.js`)
Every enemy inherits from `EnemyBase` (handles HP, contact damage, hit-flash shader, explosion burst, and loot table rolls):
1. **Met-Guard (`HP: 2`):** Invulnerable when helmet is down (`clink` SFX + bullet deflection); pops up every `2.0s` when player is within `140px` to fire a 3-way spread shot.
2. **Sniper Joe (`HP: 6`):** Carries frontal shield (blocks frontal attacks unless dashing/behind); alternates between blocking (`1.5s`), jumping (`vy: -240`), and firing 3 horizontal plasma shots.
3. **Batton (`HP: 2`):** Hangs on ceilings; detaches and swoops in a sine-wave curve toward player when within `130px`, then returns to ceiling.
4. **Bunby Heli (`HP: 3`):** Flies at player altitude + `60px`; tracks player X-axis and drops timed bombs (`1.2s` fuse, `48px` blast radius).
5. **Cannon Hopper (`HP: 4`):** Leaps in high arcs toward player; pauses `0.5s` on landing to fire a fast horizontal laser.
6. **Gabyoall (`HP: 99`, invincible to normal shots, destroyed by Explosives/Ice):** Fast floor/ceiling saw-crawler; doubles horizontal speed when player shares its Y-plane.
7. **Shield Attacker (`HP: 5`):** Spiked front bumper; charges across platform edges, turns around with brief telegraph. Vulnerable from behind or via overhead slash.
8. **Wall Turret (`HP: 4`):** Mounted on walls/ceilings; tracks player angle smoothly and fires aimed energy orbs every `1.8s`.
9. **Totem Bot (`HP: 2` per segment, 3 segments):** Stacked 3-high turret column; each segment fires independently at staggered intervals; destroying bottom segments drops upper ones with gravity.
10. **Fortress Mid-Boss: Goliath Mech (`HP: 40`):** Appears mid-way through Stages 9 & 10. Cockpit weak-point only; alternates between Rocket Punch, Ground Pound shockwave, and Homing Micro-Missiles.

---

## 6. COMPLETE 10-STAGE DESIGN & BOSS WEAKNESS MATRIX (`StageData.js` & `Boss.js`)

### Stage Tilemap Format (`StageData.js`)
Each stage is defined as a structured object containing:
- `id`, `name`, `bossName`, `themePalette`, `bgmTrack`, `physicsMod` (`normal`, `ice`, `lowGrav`, `wind`)
- `width` (approx `180–240` tiles), `height` (`14` tiles per horizontal screen, or `42–56` tiles for vertical tower sections)
- `layers`: `terrain` (2D grid), `hazards`, `movingPlatforms`, `yokuBlocks` (timed disappearing patterns), `enemies` (spawn coordinates + type), `pickups` (exact coordinates for Heart Tank & Armor Capsule), `checkpointX`, and `bossRoomX`.

### Stages 1–8: Robot Masters (Selectable in Any Order)
1. **Stage 1 — Magma Foundry (`Flame Man`):**
   - *Gimmicks:* Rising lava geysers, conveyor belts, collapsing slag bridges. *Hidden:* **Heart Tank #1** + **Boots Capsule**.
   - *Boss Pattern:* Fire Pillar summon, Flame Dash, Meteor Rain.
   - *Reward:* **Magma Wave** (Ground-hugging fire wave; `Cost: 2`). *Weakness:* **Bubble Shield**.
2. **Stage 2 — Glacier Spire (`Frost Man`):**
   - *Gimmicks:* Low-friction ice floors, falling ceiling icicles, blizzard wind gusts. *Hidden:* **Heart Tank #2**.
   - *Boss Pattern:* Ice Block Toss, Sliding Tackle, Ceiling Icicle Drop.
   - *Reward:* **Ice Slasher** (Freezes enemies solid into usable platforms; `Cost: 2`). *Weakness:* **Magma Wave**.
3. **Stage 3 — Volt Dynamo (`Spark Man`):**
   - *Gimmicks:* Timed electric arcs, dark generator rooms illuminated by player shots/auras, vertical elevators. *Hidden:* **Heart Tank #3** + **Buster Capsule**.
   - *Boss Pattern:* Ceiling-to-floor Spark Orb, Tesla Cage, Twin Electric Bolts.
   - *Reward:* **Thunder Beam** (Fires simultaneously forward, upward, and downward; `Cost: 2`). *Weakness:* **Terra Crusher**.
4. **Stage 4 — Gale Skyway (`Tornado Man`):**
   - *Gimmicks:* Upward wind tunnels, disappearing cloud platforms, bottomless pit sky-ships. *Hidden:* **Heart Tank #4**.
   - *Boss Pattern:* Tornado Pull + Jump, Aerial Dive Kick, 4-Way Wind Blades.
   - *Reward:* **Aero Cutter** (Boomerang wind disc that collects distant items; `Cost: 1`). *Weakness:* **Thunder Beam**.
5. **Stage 5 — Quarry Depths (`Stone Man`):**
   - *Gimmicks:* Cracked rock walls (breakable via Charge Shot/Bombs), rolling boulders, deep vertical mine shafts. *Hidden:* **Heart Tank #5** + **Chest Capsule**.
   - *Boss Pattern:* High Leap + Earthquake Stun, Rock Scatter, Boulder Roll.
   - *Reward:* **Terra Crusher** (Heavy arcing boulder that shatters shields; `Cost: 3`). *Weakness:* **Aero Cutter**.
6. **Stage 6 — Hydro Dam (`Tidal Man`):**
   - *Gimmicks:* Underwater low-gravity jump physics (`gravity: 480`), pressurized water currents, floating spike mines. *Hidden:* **Heart Tank #6**.
   - *Boss Pattern:* Bubble Trap (slows player), Tidal Wave Surge, Torpedo Barrage.
   - *Reward:* **Bubble Shield** (Orbiting water shield that absorbs projectiles & damages on contact; `Cost: 3`). *Weakness:* **Razor Leaf**.
7. **Stage 7 — Neon Cyber-Grid (`Data Man`):**
   - *Gimmicks:* Teleporter nodes, timed laser grids, classic Yoku disappearing block puzzles. *Hidden:* **Heart Tank #7** + **Helmet Capsule**.
   - *Boss Pattern:* Hologram Decoy Split, Glitch Teleport behind player, Pixel Laser Sweep.
   - *Reward:* **Glitch Pulse** (Screen-wide EMP blast damaging all visible foes; `Cost: 4`). *Weakness:* **Ice Slasher**.
8. **Stage 8 — Timber Canopy (`Vine Man`):**
   - *Gimmicks:* Canopy zip-lines, bouncy mushroom caps, thorn walls. *Hidden:* **Heart Tank #8**.
   - *Boss Pattern:* Ceiling Vine Swing, Spore Cloud, Root Spike Eruption.
   - *Reward:* **Razor Leaf** (Fires 3 spreading leaf blades; `Cost: 1`). *Weakness:* **Glitch Pulse**.

### Stages 9–10: Endgame Fortress (Unlocks Upon Defeating All 8 Robot Masters)
9. **Stage 9 — Outer Citadel (Fortress 1):**
   - *Layout:* High-difficulty vertical tower climb combining moving platforms, spikes, and Mid-Boss Goliath Mech.
   - *Boss:* **Twin Guardians (Alpha & Beta)** — Two synchronized airborne mechs sharing a `56 HP` bar; weak to **Thunder Beam** and **Magma Wave**.
10. **Stage 10 — Core Reactor (Fortress 2):**
    - *Layout:* Teleporter Hub (4-Boss Rematch Gauntlet with health refills) leading to the Final Chamber.
    - *Final Boss:* **Omega Overlord (2 Phases):**
      - *Phase 1 (`48 HP`):* Giant Armored Mech Walker (weak to **Terra Crusher** & **Buster Charge**).
      - *Phase 2 (`56 HP`):* Levitating Core Entity with rotating shield rings and screen-spanning laser patterns (weak to **Glitch Pulse** & **Unit-Z Saber**).

---

## 7. PROJECT FILE STRUCTURE
```text
/mega-core-10
├── index.html                  # HTML5 entry, Phaser 3.80.1 CDN, pixel CSS
├── css/
│   └── style.css               # Black background, crisp canvas scaling
└── js/
    ├── main.js                 # Phaser Game instance, SaveManager (localStorage)
    ├── audio/
    │   └── SoundSynth.js       # Web Audio 8/16-bit SFX & stage chiptune generator
    ├── graphics/
    │   ├── Palettes.js         # Indexed color palettes for all characters, bosses & stages
    │   ├── SpriteGen.js        # Procedural canvas spritesheet & tileset baker
    │   └── SheetArt.js         # v1.1 overlay: crops reference/ rip sheets onto SpriteGen's keys
    ├── entities/
    │   ├── Player.js           # Unit-X/Z/A switching, movement, wall-jump, charge, weapons
    │   ├── Projectile.js       # Buster shots, Saber hitboxes, all 8 Boss Weapons, enemy fire
    │   ├── Enemy.js            # EnemyBase + 10 distinct enemy AI classes
    │   ├── Boss.js             # BossBase + state machines for 8 Robot Masters & 2 Fortress Bosses
    │   └── Pickup.js           # Capsules, Bolts, Heart Tanks, Armor Capsules
    ├── data/
    │   ├── StageData1_4.js     # Full tilemaps & spawns for Stages 1–4
    │   ├── StageData5_8.js     # Full tilemaps & spawns for Stages 5–8
    │   └── StageData9_10.js    # Full tilemaps & spawns for Fortress Stages 9–10
    └── scenes/
        ├── BootScene.js        # Runs SpriteGen bake, SheetArt overlay & SoundSynth init
        ├── TitleScene.js       # Animated title screen, New Game / Continue
        ├── SelectScene.js      # 3x3 Boss Select grid, Boss bio, Shop & Fortress access
        ├── ShopScene.js        # Bolt upgrade lab
        ├── GameScene.js        # Core platforming loop, camera bounds, HUD, Pause Weapon Menu
        └── VictoryScene.js     # "WEAPON GET" demonstration screen & Final Ending Credits
```

---

## 8. STEP-BY-STEP DEVELOPMENT MILESTONES (48-HOUR SPRINT PLAN)

- **Milestone 1 — Core Bootstrap, Audio & Procedural Pixel Art (Hours 1–6):**
  - Build `index.html`, `style.css`, `main.js`, `Palettes.js`, `SpriteGen.js`, `SoundSynth.js`, and `BootScene.js`.
  - Verify all player frames, 10 enemy sheets, 10 boss sheets, item icons, and 10 stage tilesets render properly in a debug texture atlas check without console errors.
- **Milestone 2 — Player Physics, Character Switching & Weapons (Hours 7–14):**
  - Implement `Player.js` and `Projectile.js` with coyote time, jump buffering, wall-sliding/jumping, dashing, 3-tier charge shot, real-time `Unit-X / Unit-Z / Unit-A` switching, and all 8 Boss Weapons.
- **Milestone 3 — Enemies, Pickups & Segmented HUD (Hours 15–22):**
  - Implement `Enemy.js` (all 10 enemy AIs), `Pickup.js` (drops, Heart Tanks, Armor Capsules), and the `GameScene.js` vertical HUD bars + Pause Weapon/Sub-Tank menu.
- **Milestone 4 — Boss State Machines & Weakness System (Hours 23–30):**
  - Implement `Boss.js` with Boss Room shutter doors, "WARNING" intro, HP fill-up animation, distinct attack state machines for all 10 bosses, and `3x` weakness stun logic.
- **Milestone 5 — All 10 Stages, Stage Select, Shop & Save System (Hours 31–42):**
  - Populate `StageData1_4.js`, `StageData5_8.js`, and `StageData9_10.js` with complete, engaging platforming layouts, gimmicks, mid-stage checkpoints, and hidden collectibles.
  - Connect `TitleScene.js`, `SelectScene.js`, `ShopScene.js`, `VictoryScene.js`, and `localStorage` auto-save.
- **Milestone 6 — Playtesting, Tuning & Polish (Hours 43–48):**
  - Add hit-stop frames (`40ms` freeze on heavy saber/charge hits), camera shake on explosions, afterimage dash trails, and verify every stage and boss fight is fair and completable.
