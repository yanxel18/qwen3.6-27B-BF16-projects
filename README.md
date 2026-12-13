# qwen-27B-test-apps

**Nineteen self-contained web experiences. Each one opens from a single entry point — open it and it runs.**

No build step. No `node_modules`. No backend. Just double-click, in modern browsers, on any OS.

<img src="screenshots/nova-os-home.png" width="300" alt="Nova OS home screen">

---

## What's in the box

| App | Genre | File | Needs internet |
|---|---|---|---|
| [Nova OS](#1-nova-os--pocket-operating-system) | Simulated smartphone OS with 17 built-in apps — nine games inside | `nova-os.html` | optional — weather races two open APIs, falls back to simulated |
| [Rail Rush 3D](#2-rail-rush-3d--subway-rush) | 3D endless subway runner | `subway-rush.html` | yes — three.js from CDN (cdnjs → jsdelivr fallback) |
| [Drop Hero](#7-drop-hero--neon-tetris) | 3D neon Tetris in a Guitar-Hero-style arena | `drop-hero.html` | yes — three.js from CDN (cdnjs → jsdelivr fallback) |
| [Firewall: Circuit Defense](#3-firewall--circuit-defense) | Tower defense on 8 rotating circuits | `firewall.html` | no — fully offline |
| [Space Impact](#4-space-impact) | Nokia-3310-style LCD space shooter | `space-impact.html` | no — fully offline |
| [Safari Start Page](#5-safari-start-page) | Pixel-faithful browser start page | `safari-start-page.html` | no — fully offline |
| [Voxelcraft](#6-voxelcraft--voxel-sandbox) | Minecraft-style 3D voxel sandbox | `minecraft/index.html` | yes — three.js from CDN (cdnjs → jsdelivr fallback) |
| [Floating Pagoda](#8-floating-pagoda--the-dusk-flight) | Floating island at dusk with a fluffy white-maned dragon | `floating-pagoda.html` | yes — three.js from CDN (jsDelivr import map, polite CDN-error screen) |
| [Minka Estate](#9-minka-estate--the-four-seasons) | Floating-island minka inn diorama that lives through all four seasons | `minka-estate.html` | yes — three.js from CDN (jsDelivr import map, polite CDN-error screen) |
| [Pac-3D](#10-pac-3d--neon-arcade-edition) | 3D Pac-Man neon arcade edition — lightning strikes on a ghost bump | `pac-3d.html` | yes — three.js from CDN (jsDelivr import map, polite CDN-error screen) |
| [War on Tanks](#11-war-on-tanks--steel-front) | Endless top-down tank combat with chain-detonating barrels | `war-on-tanks.html` | yes — three.js from CDN (jsDelivr import map, polite CDN-error screen) |
| [Super Mario 3D](#12-super-mario-3d--mushroom-rush) | 3D platformer — stomp goombas, bump ? blocks, reach the flag | `super-mario-3d.html` | yes — three.js from CDN (cdnjs → jsdelivr fallback) |
| [Super Mario 2D](#13-super-mario-2d--classic-pixel) | Canvas-2D NES homage — shell kicks, ? blocks, flagpole + castle | `super-mario-2d.html` | no — fully offline (canvas 2D, zero libraries) |
| [MEGA-CORE 10](#14-mega-core-10--rip-sheet-run-and-gun) | Phaser run-and-gun homage — 10 stages, 3 hunters, 8 masters + Omega, rip-sheet sprites | `megaman/index.html` | yes — Phaser from CDN (vendored offline fallback) |
| [IRON SQUALL](#15-iron-squall--storm-arena-hover-tank) | Storm-arena hover-tank combat — raw WebGL2, 1M+ instanced triangles | `iron-squall.html` | no — fully offline (raw WebGL2, zero libraries) |
| [Sakura Floating Island](#16-sakura-floating-island--petals-over-the-pond) | Cherry-blossom floating island — koi pond, waterfall, bridge, lanterns | `sakura-floating-island.html` | yes — three.js from CDN (jsDelivr import map) |
| [Pawville](#17-pawville--svg-virtual-pet) | SVG virtual pet — care for a procedurally drawn companion | `pawville/index.html` | no — fully offline (vanilla JS + SVG, zero libraries) |
| [Tokyo Tower](#18-tokyo-tower--333-meters-of-lattice-steel) | 333 m lattice landmark at day, dusk and night above a living instanced city | `tokyo-tower.html` | no — fully offline (three.js r147 inlined into the file) |
| [Street Racer](#19-street-racer--vesta-corte-v12) | V12 grand tourer showroom + night-highway arcade racer against three AI rivals | `street-racer/index.html` | yes — three.js from CDN (jsDelivr import map, polite CDN-error screen) |

**Also:** [`index.html`](index.html) — a single-file marketing page for this collection (open it for a visual tour of every screen).

### The lineup at a glance

<table>
<tr>
<td align="center"><img src="screenshots/nova-os-boot.png" width="150" alt="Nova OS boot screen"><br><b>Nova OS</b><br><sub>a pocket operating system</sub></td>
<td align="center"><img src="screenshots/rail-rush-play.png" width="150" alt="Rail Rush 3D gameplay"><br><b>Rail Rush 3D</b><br><sub>outrun the express</sub></td>
<td align="center"><img src="screenshots/firewall-play.png" width="150" alt="Firewall: Circuit Defense"><br><b>Firewall</b><br><sub>circuit defense</sub></td>
</tr>
<tr>
<td align="center"><img src="screenshots/space-impact-play.png" width="150" alt="Space Impact"><br><b>Space Impact</b><br><sub>84×48 pixel shooter</sub></td>
<td align="center"><img src="screenshots/safari-start-page.png" width="150" alt="Safari start page"><br><b>Safari Start Page</b><br><sub>autumn, but make it CSS</sub></td>
<td align="center"><img src="screenshots/minecraft-play.png" width="150" alt="Voxelcraft voxel sandbox"><br><b>Voxelcraft</b><br><sub>a voxel sandbox</sub></td>
</tr>
<tr>
<td align="center"><img src="screenshots/drop-hero-play.png" width="150" alt="Drop Hero neon Tetris"><br><b>Drop Hero</b><br><sub>neon Tetris arena</sub></td>
<td align="center"><img src="screenshots/floating-pagoda.png" width="150" alt="Floating Pagoda at dusk"><br><b>Floating Pagoda</b><br><sub>the island + the dragon</sub></td>
<td align="center"><img src="screenshots/minka-estate-spring.png" width="150" alt="Minka Estate in spring"><br><b>Minka Estate</b><br><sub>the four seasons</sub></td>
</tr>
<tr>
<td align="center"><img src="screenshots/pacman3d-title.png" width="150" alt="Pac-3D title screen"><br><b>Pac-3D</b><br><sub>neon arcade edition</sub></td>
<td align="center"><img src="screenshots/war-on-tanks-title.png" width="150" alt="War on Tanks title screen"><br><b>War on Tanks</b><br><sub>steel front</sub></td>
<td align="center"><img src="screenshots/super-mario-play.png" width="150" alt="Super Mario 3D gameplay"><br><b>Super Mario 3D</b><br><sub>mushroom rush</sub></td>
</tr>
<tr>
<td align="center"><img src="screenshots/super-mario-2d-play.png" width="150" alt="Super Mario 2D gameplay"><br><b>Super Mario 2D</b><br><sub>classic pixel homage</sub></td>
<td align="center"><img src="screenshots/megaman-title.png" width="150" alt="MEGA-CORE 10 title screen"><br><b>MEGA-CORE 10</b><br><sub>rip-sheet run-and-gun</sub></td>
<td align="center"><img src="screenshots/tokyo-tower-dusk.png" width="150" alt="Tokyo Tower at dusk above the city grid"><br><b>Tokyo Tower</b><br><sub>333 m of lattice steel</sub></td>
</tr>
<tr>
<td align="center"><img src="screenshots/iron-squall-play.png" width="150" alt="IRON SQUALL gameplay in the storm arena"><br><b>IRON SQUALL</b><br><sub>storm-arena hover-tank</sub></td>
<td align="center"><img src="screenshots/sakura-island.png" width="150" alt="Sakura Floating Island with koi pond and blossoms"><br><b>Sakura Island</b><br><sub>petals over the pond</sub></td>
<td align="center"><img src="screenshots/pawville-home.png" width="150" alt="Pawville living room with your virtual pet"><br><b>Pawville</b><br><sub>SVG virtual pet</sub></td>
</tr>
<tr>
<td align="center" colspan="3"><img src="screenshots/street-racer-showroom.png" width="150" alt="VESTA CORTE V12 on the showroom turntable"><br><b>Street Racer</b><br><sub>V12 showroom + night highway race</sub></td>
</tr>
</table>

---

## How to run

```
open nova-os.html          ← best entry point: every other game lives inside it too
open subway-rush.html
open drop-hero.html
open firewall.html
open space-impact.html
open safari-start-page.html
open minecraft\index.html  ← the 3D voxel sandbox
open floating-pagoda.html  ← the floating island + the dragon
open minka-estate.html     ← the four-seasons minka inn
open pac-3d.html           ← the neon 3D Pac-Man
open war-on-tanks.html     ← endless top-down tank combat
open super-mario-3d.html   ← the three.js platformer
open super-mario-2d.html   ← the pixel-faithful 2D homage
open megaman\index.html    ← the rip-sheet run-and-gun
open iron-squall.html      ← raw-WebGL2 storm-arena hover-tank
open sakura-floating-island.html ← the cherry-blossom floating island
open pawville\index.html   ← the SVG virtual pet
open tokyo-tower.html      ← the 333 m lattice landmark
open street-racer\index.html ← the V12 showroom + night highway race
open index.html            ← the marketing tour of everything above
```

That's it. Any static file server (`npx serve`, `python -m http.server`, …) works too if you prefer URLs. High scores, notes, calendar events and settings persist per-browser via `localStorage`.

---

## The pitch page — `index.html`

The collection also ships with its own marketing page: one HTML file that tours every app and every screenshot above, in a lightbox you can fly through with the keyboard. Click any screenshot, use `←` `→` to move and `Esc` to close.

<img src="screenshots/pitch-hero.png" width="680" alt="Pitch page hero: headline, stats and the Nova OS device">

The lineup strip — nineteen apps, nineteen cards, one accent color each:

<img src="screenshots/pitch-lineup.png" width="680" alt="Pitch page lineup of the nineteen apps">

…then the deep dives, starting with the 3D runner:

<img src="screenshots/pitch-rail.png" width="680" alt="Pitch page Rail Rush section">

Seven screens of it are captured in [`screenshots/`](screenshots) as `pitch-*.png`. Like everything else here, the page is self-contained: inline CSS and JS, lazy-loaded images, `prefers-reduced-motion` respected — the only network fetch is the Poppins font (it degrades to system fonts offline).

---

## 1. Nova OS — pocket operating system

`nova-os.html` — a full simulated smartphone: boot animation, launcher, status bar, notification shade, task switcher, three wallpapers and **seventeen working apps — nine of them games** — all in one file of vanilla HTML/CSS/JS. On desktop it renders a phone frame that auto-scales to your window; on a small screen it goes full-bleed and uses your real device.

**Boot.** The NOVA star logo, a loading bar, "tap anywhere to skip".

<img src="screenshots/nova-os-boot.png" width="280" alt="Nova OS boot screen">

**Home.** Live clock, date and a weather widget (tap it to open Weather), the 17-app grid that **pages left and right like a real phone launcher** — mouse drag, touch swipe, scroll wheel, the page dots or the arrow keys all turn the page — and a dock with Calculator, Weather, Clock and Notes. The status bar keeps track of time, signal, Wi-Fi and a battery that reads the real charge when the browser offers it, and drains gently otherwise.

<img src="screenshots/nova-os-home.png" width="280" alt="Nova OS home screen, page one"> <img src="screenshots/nova-os-home2.png" width="280" alt="Nova OS home screen, page two">

*Page one carries the everyday apps; page two the rest. Drag sideways, or tap the dots — the grid snaps page by page, never scrolls vertically.*

### The built-in apps

**Calculator** — iOS-style layout with expression line, operator highlighting, error states and full keyboard support.

<img src="screenshots/nova-os-calc.png" width="220" alt="Calculator">

**Weather** — **live when the network allows it**: the app races Open-Meteo and wttr.in (5-second caps, first answer wins, 30-minute cache) and labels itself `live` in the header. When the providers are unreachable it falls back to a deterministic *simulated* engine — five cities (Tokyo, Osaka, London, New York, Sydney) on their real time zones, seasonal temperature curves, six sky conditions and day/dawn/dusk/night phases — labelled `simulated`, with a Retry chip and an honest notification instead of a spinner. No API keys, ever.

<img src="screenshots/nova-os-weather.png" width="220" alt="Weather">

**Calendar** — month grid with slide transitions, "Today" jump, and color-coded events you add day by day (dots show on the days that have them). Events persist.

<img src="screenshots/nova-os-calendar.png" width="220" alt="Calendar">

**Notes** — card list, full-screen editor with title, timestamp ("edited 1 h ago") and delete. Everything saved to `localStorage`.

<img src="screenshots/nova-os-notes.png" width="220" alt="Notes">

**Snake** — the classic on a crisp grid, with score, best score and instant restart.

<img src="screenshots/nova-os-snake.png" width="220" alt="Snake">

**2048** — the full classic with tile merge animations, score and best, and one-tap new games.

<img src="screenshots/nova-os-2048.png" width="220" alt="2048">

**Clock** — three panes: stopwatch with laps, countdown timer with a gradient progress ring (and a "Timer's up!" toast when it fires), and world clocks.

<img src="screenshots/nova-os-clock.png" width="220" alt="Clock">

**Settings** — pick from three wallpapers (*Ember dusk*, *Violet nebula*, *Mint circuit*), toggle sound effects, vibration and reduce-motion, reset the whole system, and read the About box: *NOVA OS 1.0 — no network calls required, everything runs offline.*

<img src="screenshots/nova-os-settings.png" width="220" alt="Settings">

### The nine games, inside the phone

Three games ship as embedded apps — the same code as their standalone files, mirrored in at build time (see [Developer notes](#developer-notes)) and rendered in srcdoc iframes, so the games even adapt to the portrait device. The other six — Pac-3D, War on Tanks, Drop Hero, Voxelcraft, Floating Pagoda, Minka Estate — are **linked, not duplicated**: the launcher hands each one its sibling file in an `iframe src`, so the games always track their source and the OS file stays lean.

<img src="screenshots/nova-os-subway.png" width="220" alt="Subway Rush on Nova OS"> <img src="screenshots/nova-os-firewall.png" width="220" alt="Firewall on Nova OS"> <img src="screenshots/nova-os-space.png" width="220" alt="Space Impact on Nova OS">

*Subway Rush · Firewall · Space Impact — the same games, at home on the little screen. The circuit auto-rotates for portrait; the LCD scales to fit.*

<img src="screenshots/nova-os-pac.png" width="280" alt="Pac-3D running inside Nova OS">

*Pac-3D loaded from `pac-3d.html` straight into the phone — the linked-game pattern at work.*

### System screens

**Notification shade** — pull it down from the top: notifications, quick settings (Sound, Airplane, Torch, Vibro — all real: the torch dims the desk and the brightness slider actually darkens the screen) and a brightness slider.

<img src="screenshots/nova-os-shade.png" width="220" alt="Notification shade">

**Task switcher** — the recents button shows every open app as a card. Tap to restore, swipe up (or ✕) to kill, "Clear all" to wipe the stack.

<img src="screenshots/nova-os-recents.png" width="220" alt="Task switcher">

---

## 2. Rail Rush 3D — Subway Rush

`subway-rush.html` — a three.js endless runner. You're **Kai** (rust beanie, mustard hoodie, sneakers, skateboard) riding through a subway corridor: switch between three tracks, jump trains, slide under signs, and **land on train roofs to ride them**. Pigeons, cats, dogs and rabbits keep the city alive.

**Menu.** Title, tagline (*"Outrun the express. Grab the coins. Own the rooftops."*), the control guide and your best score.

<img src="screenshots/rail-rush-menu.png" width="680" alt="Rail Rush menu">

**In a run.** The HUD tracks speed multiplier, coins, best and score. The world accelerates the longer you survive.

<img src="screenshots/rail-rush-play.png" width="680" alt="Rail Rush gameplay">

And in portrait, straight from a real capture session:

<img src="screenshots/subway-jake-gameplay.png" width="250" alt="Kai in a run">

**Paused** — `P` or `Esc`, resume any time.

<img src="screenshots/rail-rush-paused.png" width="680" alt="Rail Rush paused">

**Crashed.** Final score, coins, distance and top speed — plus a big ★ NEW BEST ★ when you earn one. `R` restarts instantly.

<img src="screenshots/rail-rush-gameover.png" width="680" alt="Rail Rush game over">

**Controls**

| Key | Action |
|---|---|
| `←` `→` | switch track |
| `↑` / `Space` | jump — clear cars, hop onto train roofs |
| `↓` / `S` | slide under signs · dive from the air |
| `P` / `Esc` | pause |
| `M` | mute |
| `R` | restart (game over) |

Touch: swipe to steer. If the CDN is unreachable you get a clear "CDN ERROR" screen instead of a silent blank page.

*Curious how Kai is built? He's a fully parametric three.js rig. `node .subway-sheet.js` extracts him into a front/side/back model sheet:*

<img src="screenshots/subway-jake-model-sheet.png" width="720" alt="Kai model sheet">

---

## 3. Firewall — Circuit Defense

`firewall.html` — a canvas tower defense disguised as a computer: hostile *glitches* crawl along a circuit toward your core (20 HP), and you hold the line with four tower types across **eight hand-drawn circuits** that rotate as the waves go on:

`DATA BUS · DOUBLE LOOP · SPIRAL · ZIGZAG · DOUBLE U · STAIRWAY · INNER RING · SERPENT`

Every circuit also exists pre-rotated 90°, so the board always fills your screen — landscape desktop or the tall Nova OS phone alike.

**Boot.** A clean title screen with the full control summary before the defense starts.

<img src="screenshots/firewall-boot.png" width="680" alt="Firewall boot screen">

**In defense.** You start with 140 credits. Enemies come in six flavors — fast *glitches* and *nanos*, tanky *drones*, armored *shields*, brutal *brutes* and a 750-HP *boss* — and killing them pays bounties you reinvest in the wall.

<img src="screenshots/firewall-play.png" width="680" alt="Firewall gameplay">

**Tower panel.** Click any tower to inspect it: damage, range, fire rate, special — and upgrade it through 4 levels or sell it for 60% back.

<img src="screenshots/firewall-tower.png" width="680" alt="Firewall tower panel">

**The arsenal**

| Tower | Cost | Range | Damage | Special |
|---|---|---|---|---|
| PULSE ⚡ | 50 | 135 | 9 | rapid single-target bolts |
| LANCE ✦ | 90 | 205 | 24 | piercing line beam |
| CRYO ❄ | 70 | 105 | 3 | chills everything in radius by 45% |
| MORTAR ☄ | 120 | 250 | 30 | area shells (62 px splash) |

**Controls**

| Key | Action |
|---|---|
| `1`–`4` | select tower type |
| click grid | place (hold `Shift` to chain-build) |
| click tower | inspect / upgrade / sell |
| `N` | send the next wave early for bonus credits |
| `Space` | pause · `F` 2× speed · `M` sound |
| `Esc` / right-click | cancel placement |

Let the core drop to zero and you get **CORE BREACHED** — but the circuits keep rotating, so every run feels different.

---

## 4. Space Impact

`space-impact.html` — a top-down space shooter rendered on a faithful **Nokia-3310-style LCD**: a 48×84-pixel green monochrome buffer, hand-authored pixel sprites with dithered half-tones, and a crisp integer-scale upscaler that fills whatever screen it runs in — browser window or Nova OS stage. It even opens with a "NOVA GAMES" boot splash, as if the phone were powering on.

**Boot.**

<img src="screenshots/space-impact-boot.png" width="560" alt="Space Impact boot">

**Title.** Hi-score (persisted), version tag, blinking TAP TO START.

<img src="screenshots/space-impact-title.png" width="560" alt="Space Impact title">

**In flight.** Three hearts, five-digit score, level gem. Shoot saucers (10 pts), fighters (25) and heavies (50), dodge rocks, grab power-up crates — weapon upgrades, shields, triple shot — and level up every ten kills. Particles, screen shake, a scrolling starfield and tiny WebAudio blips, all inside the 84-pixel budget.

<img src="screenshots/space-impact-play.png" width="560" alt="Space Impact gameplay">

**Paused** — `P` or `Esc`. Game over shows your score, a blinking **NEW RECORD!** when you deserve it, and TAP TO RETRY.

<img src="screenshots/space-impact-paused.png" width="560" alt="Space Impact paused">

**Controls**

| Key | Action |
|---|---|
| Arrows / `WASD` | fly |
| `Space` / `X` / `J` / `K` | fire |
| `P` / `Esc` | pause |
| `R` | restart (game over) |
| `M` | mute (remembered) |

Touch: drag anywhere to fly (the ship hovers above your finger), hold to fire, tap to start/resume/retry.

---

## 5. Safari Start Page

`safari-start-page.html` — a pixel-faithful recreation of a Japanese Safari start page. Pure-CSS autumn-forest wallpaper with floating light specks and film grain, a live clock in the corner, and the familiar layout: a favorites grid over a suggestions row.

<img src="screenshots/safari-start-page.png" width="680" alt="Safari start page">

- **Favorites** — Amazon, Booking.com, Yahoo! Japan, 楽天市場, 楽天Infoseek, 楽天Infoseek NEWS, AliExpress (in 11.11 party mode), Banggood, Apex Football (your slot — the tile is wired to `#` waiting for your URL), Twitter, ヤフオク! — plus an "Add a site" tile.
- **Suggestions** — Google Calendar (with a **live month/day** on the tile), Drive, Translate, Slides, Sheets, Meet.
- The whole 1116×561 stage scales down to fit your window and never upscales, so it stays razor-sharp.

---

## 6. Voxelcraft — voxel sandbox

`minecraft/index.html` — a complete, playable 3D voxel sandbox in the spirit of Minecraft, in one file. **Everything is procedural**: a 16×16 texture atlas drawn on a canvas at boot (grass, stone, ores, torches, lava…), sound effects synthesized with Web Audio oscillators and noise buffers, and a seeded terrain generator. No texture files, no model files, no audio files.

<img src="screenshots/minecraft-play.png" width="680" alt="Voxelcraft gameplay — first-person voxel terrain at day">

**World.** A seeded simplex-noise terrain with four biomes (plains, forest, desert, mountains), cave carving, water at sea level with sandy beaches, oak trees, coal/iron/diamond ore veins, and an unbreakable bedrock floor. The world is split into 16×64×16 chunks that stream in and out around you, with hidden-face culling so only visible block faces are drawn.

**Light & sky.** A smooth day/night cycle with a travelling sun and moon, interpolated sky and fog, column sky-light plus BFS block-light from torches and lava, and baked per-face shading. Caves are dark until you bring a torch.

**You.** First-person pointer-lock controls: `WASD` move, `Space` jump/swim (double-tap to fly in creative), `Shift` sneak (no falling off ledges), double-`W`/`Ctrl` sprint, full AABB collision, gravity, water buoyancy, fall damage, drowning, and lava damage. `C` toggles **Survival** (10 hearts, hunger, tool-based mining, item drops) and **Creative** (flight, instant break, full palette).

**Making things.** `E` opens inventory + a 2×2 crafting grid; right-clicking a placed Crafting Table gives the full 3×3. Working recipes for planks, sticks, tables, torches, a furnace (smelt sand→glass, iron ore→ingot), and wooden/stone/iron pickaxes, axes, shovels and swords.

**Life.** Procedural articulated mobs: wandering pigs that drop porkchop, and zombies that spawn at night, chase, and knock back when hit. Blocks drop as floating spinning items that magnetize to you.

**Keeping it.** `F3` debug overlay (FPS, coords, chunk, biome, seed), `Esc` pause menu with a render-distance slider, and `localStorage` save/load plus JSON export/import of your world edits, position and inventory.

<img src="screenshots/minecraft-inventory.png" width="440" alt="Voxelcraft inventory and crafting UI"> <img src="screenshots/minecraft-pause.png" width="440" alt="Voxelcraft pause menu">

**Controls**

| Key | Action |
|---|---|
| `WASD` · `Space` · `Shift` | move · jump/swim · sneak |
| mouse | look · left: mine/attack · right: place/use/eat |
| `1`–`9` / wheel | hotbar |
| `E` | inventory & crafting |
| `C` | creative / survival |
| `F3` | debug · `Esc` pause |

---

## 7. Drop Hero — neon Tetris

`drop-hero.html` — classic 10×20 Tetris in a **Guitar-Hero-style neon arena**, in one file (three.js from CDN). Pieces fall down a glass well that sits on a **scrolling neon highway**; the lock line at the base pulses with the beat, and every visual in the arena — hit light, floor lines, stage tubes, block glow — breathes with the music. When a row fills and clears, it **detonates — bigger the more rows**: 1 line pops, 2 lines burst with fire, 3+ is a full explosion (rising fire embers, a fireball at every cleared row, triple shockwave rings, screen shake, flash and a slow-motion hit). A **chibi My-Melody-style mascot** (pink bonnet, long pink hood ears, blush) stands beside the well and reacts to everything — cheering, sliding, exploding. Her **Kuromi-style friend** (dark jester hood, white rabbit ears, little smirk) **slides in from the side of the stage from level 1** so Melody never plays alone — and she waves when you pull off a **TETRIS**. **Click or tap either mascot** and she does a random cute reaction, weighted by where you poke her: head → head-bop, face → shy hands-to-face with a blush flare, tummy → belly rub (with a little *boop* sound).

**The music is real music.** A fully synthesized ~120 BPM loop (kick, snare, hats, sawtooth bass, delay-drenched arp) is scheduled sample-accurately with Web Audio and plays under the whole stage. The song gets a little faster as you level up.

**Juicy scoring.** Line clears pop Guitar-Hero-style judgments — `GOOD · GREAT · EXCELLENT · TETRIS!` — and build a **combo**; every 8 combo raises the score **multiplier up to MAX**.

**Everything else is faithful Tetris.** 7-bag randomizer, wall-kick rotation, ghost piece, hold, hard drop with light trails, lock delay with move resets, and a 3-piece next queue.

**Menu.**

<img src="screenshots/drop-hero-menu.png" width="680" alt="Drop Hero menu">

**On the highway** — judgment popup mid-clear:

<img src="screenshots/drop-hero-play.png" width="680" alt="Drop Hero gameplay">

**The front-row pair.** A level-1 frame with both mascots on stage:

<img src="screenshots/drop-hero-level1-duo.png" width="680" alt="Drop Hero: the My-Melody-style and Kuromi-style mascots flanking the well">

**Paused** — the pause screen stays see-through, so the arena (and the mascots) show behind the word:

<img src="screenshots/drop-hero-paused.png" width="680" alt="Drop Hero paused with the arena visible behind the overlay">

**Encore.** Game over with score, lines, level and max combo — plus ★ NEW BEST ★. `R` restarts.

<img src="screenshots/drop-hero-over.png" width="680" alt="Drop Hero game over">

**Controls**

| Key | Action |
|---|---|
| `←` `→` | move |
| `↓` | soft drop |
| `↑` / `X` · `Z` | rotate CW · CCW |
| `Space` | hard drop |
| `C` / `Shift` | hold |
| `P` / `Esc` | pause |
| `M` | mute (remembered) |
| `R` | restart (game over) |
| click a mascot | random cute reaction — head-bop, shy blush or belly rub |

Touch: tap to rotate, swipe left/right to move, swipe down to hard drop, swipe up to hold, tap a mascot to poke her. If the CDN is unreachable you get the same clear "CDN ERROR" screen as Rail Rush.

---

## 8. Floating Pagoda — the dusk flight

`floating-pagoda.html` — a **five-storied Chureito Pagoda on a floating island at dusk**, in one file (three.js via a jsDelivr import map). Concave tiled roofs with upturned eaves, a proper sōrin (nine rings, lotus, glowing jewel), vermilion beam bands, cherry trees in bloom, swaying wind chimes, falling petals, drifting clouds, Mt. Fuji on the horizon, gently bobbing islets — and a live HUD tracking FPS, resolution, draw calls and triangles.

The headliner is the **dragon**: a slim, wingless East Asian *ryū* circling the island on an endless orbit. It wears a **fluffy white mane** — 2,600 instanced fur cones flowing along the neck, back and tail with the wind — over **staggered bronze scales** drawn as a procedural canvas texture. The head has gold holed cheek plates, branching antler horns, cream whiskers, glowing amber eyes and a wide roaring jaw (a dark throat so the fangs read against the dusk sky). No red anywhere on the dragon — bronze, gold, cream and white only. The whole scene runs at around **242,000 triangles**, all generated in code: no textures, models or audio files.

**The scene.**

<img src="screenshots/floating-pagoda.png" width="680" alt="Floating Pagoda — the island at dusk">

**The mane.**

<img src="screenshots/dragon-wide.png" width="680" alt="The dragon's fluffy white mane along the body">

**The head.**

<img src="screenshots/dragon-head.png" width="680" alt="Close-up of the dragon's roaring head">

**Controls**

| Input | Action |
|---|---|
| `drag` | orbit the island |
| `wheel` | zoom in past the blossoms |
| `right-drag` | pan |

---

## 9. Minka Estate — the four seasons

`minka-estate.html` — a **Japanese minka inn on a floating island**, rendered as a **true-isometric diorama** in one file (three.js via a jsDelivr import map). A lantern-lit courtyard with warm windows, a stone bridge over a koi pond, scattered rocks and lanterns, a torii-gate island drifting nearby, and a big cherry tree at the heart of the scene. The whole estate **lives through all four seasons** — switch them with the HUD buttons or keys `1`–`4`:

- **Spring** — cherry blossoms over the courtyard, warm golden-hour light, a koi pond under the stone bridge.
- **Summer** — deep green grass, a full green canopy, wildflowers along the banks.
- **Autumn** — the tree and the ground turn to orange, gold and rust, with real flat leaves drifting down in a warm breeze.
- **Winter** — a soft snow settles on the roof, the ground, the bare branches and the far islands, in cool light with no harsh glare.

Every tile, leaf, petal, stone and lantern is drawn in code — pure 3D geometry and procedural canvas textures, no image files.

**Spring.**

<img src="screenshots/minka-estate-spring.png" width="680" alt="Minka Estate in spring">

**Autumn.**

<img src="screenshots/minka-estate-autumn.png" width="680" alt="Minka Estate in autumn">

**Winter.**

<img src="screenshots/minka-estate-winter.png" width="680" alt="Minka Estate in winter">

**The canopy in close-up.**

<img src="screenshots/minka-estate-autumn-tree.png" width="680" alt="Close-up of the cherry tree's autumn canopy">

**Controls**

| Input | Action |
|---|---|
| `drag` | orbit the island |
| `wheel` | zoom in |
| `right-drag` | pan |
| `1`–`4` | switch the season |

---

## 10. Pac-3D — neon arcade edition

`pac-3d.html` — Pac-Man rebuilt in **three.js as a neon arcade cabinet**: a glowing maze floating on a starfield, the four ghosts with their classic personalities (Blinky the chaser, Pinky the ambusher, Inky the flanker, Clyde the coward), camera-relative movement and a gamepad-ready control map. Every particle is a soft radial glow sprite — no square quads anywhere — and when a ghost bumps you mid-run, **lightning strikes**: jagged additive bolts, a decaying flash light and a gold spark burst.

**Title.** The cabinet attract screen — ghost roster, control guide, "PRESS START".

<img src="screenshots/pacman3d-title.png" width="680" alt="Pac-3D title screen with the ghost roster and controls">

**In a run.** The maze glows, the pellets shimmer, and the chase is on.

<img src="screenshots/pacman3d-play.png" width="680" alt="Pac-3D gameplay in the neon maze">

**Lightning on a ghost bump.** The death FX: bolts, flash and sparks — the bump reads as a hit, not a glitch.

<img src="screenshots/pacman3d-zap.png" width="680" alt="Lightning strike effect on a ghost bump in Pac-3D">

**Controls**

| Key | Action |
|---|---|
| `A` / `Enter` | start & confirm |
| left stick / `WASD` | move — camera-relative |
| `B` / `Esc` | back · quit to title |
| `X` / `M` | mute |
| `Y` / `R` | restart |

Single file · three.js from the jsDelivr import map · gamepad ready · polite CDN-error screen if the network blocks it.

---

## 11. War on Tanks — steel front

`war-on-tanks.html` — **endless top-down tank combat** in one file: you drive a tank across a battlefield while waves of enemy armor close in, with a live minimap, an armor bar and a wave counter. Red barrels **detonate** — chain them, including the enemy's own shells, for bonus score — and kills drop field supplies: repair, double-damage and shields you grab mid-fight.

**Title.** The deploy screen with the wave / ammo / supply briefing.

<img src="screenshots/war-on-tanks-title.png" width="680" alt="War on Tanks title screen with the mission briefing cards">

**In the fight.** The turret follows your aim while the HUD keeps score, wave, hostiles and armor in view.

<img src="screenshots/war-on-tanks-play.png" width="680" alt="War on Tanks gameplay with the tank, enemies and minimap">

**Controls**

| Key | Action |
|---|---|
| `W` `S` / `A` `D` | throttle & steer |
| mouse / right stick | aim the turret |
| `Click` / `Space` / `RT` | fire |
| `A` / `Enter` · `P` | start & pause |
| `B` / `Esc` | quit to title |
| `X` / `M` | mute |

Single file · three.js from the jsDelivr import map · gamepad ready · polite CDN-error screen.

---

## 12. Super Mario 3D — Mushroom Rush

`super-mario-3d.html` — a **three.js side-scrolling platformer** in one file: three stages (Mushroom Meadow, Underground Cavern, Sky Fortress), stompable goombas / bats / paratroopas, spiny that punishes stomps, `?` blocks that bump out coins and power-ups, bricks that shatter when you're super, moving platforms, lava gaps and a flagpole finish with a time bonus.

**The meadow is dressed, not bare.** Soft grass is alpha-tested blade tufts on crossed quads with per-instance tint — never cone triangles — tree canopies are leaf-cluster alpha silhouettes wrapped around a shadow-casting core, and every cloud is a cluster of overlapping puffs. Every texture is a procedural canvas draw; no image files.

**Menu.** Stage select, control guide and best score.

<img src="screenshots/super-mario-menu.png" width="680" alt="Super Mario 3D menu with stage select">

**In a run.** The HUD tracks score, coins, world, time and lives; a contact-shadow blob grounds the jump under the camera.

<img src="screenshots/super-mario-play.png" width="680" alt="Super Mario 3D gameplay on the grass stage">

**Underground Cavern.** Lava gaps, stone platforms and glowing crystals under a dark fog.

<img src="screenshots/super-mario-cave.png" width="680" alt="Super Mario 3D underground cavern stage">

**Controls**

| Key | Action |
|---|---|
| `←` `→` / `A` `D` | move |
| `Space` / `↑` / `W` | jump — hold for height |
| `Shift` / `X` | run |
| `P` / `Esc` | pause |
| `M` | mute |
| `R` | restart (game over / win) |

Touch: on-screen d-pad with JUMP and RUN buttons. Single file · three.js from cdnjs with a jsdelivr fallback · polite CDN-error screen.

---

## 13. Super Mario 2D — Classic Pixel

`super-mario-2d.html` — a **canvas-2D homage to the NES original** in one file of vanilla JS: 256×240 internal resolution, 16px tiles, integer upscale, no libraries and no network. Tile physics with run acceleration, stompable goombas and koopas with **shell kicks**, ? blocks, bricks, a hidden 1-up, mushroom power-up, a ticking clock, lives cards and the flagpole + castle finish with a time bonus.

**The lives card.** World card and ×3 lives before the drop-in.

<img src="screenshots/super-mario-2d-card.png" width="680" alt="Super Mario 2D world card with lives">

**In a run.** Super form on the brick row — bumped ? blocks, coins and goombas.

<img src="screenshots/super-mario-2d-big.png" width="680" alt="Super Mario 2D super form on bricks with coins and goombas">

**Course clear.** Flagpole down, time bonus tallied against the clock.

<img src="screenshots/super-mario-2d-clear.png" width="680" alt="Super Mario 2D course clear with time bonus">

**Controls**

| Key | Action |
|---|---|
| `←` `→` / `A` `D` | move |
| `Z` / `Space` / `↑` | jump |
| `Shift` / `X` | run |
| `M` | music on/off |

Click the canvas once if keys do nothing (focus). Single file · canvas 2D · fully offline.

---

## 14. MEGA-CORE 10 — Rip-Sheet Run-and-Gun

`megaman/index.html` — a **Phaser 3.80 run-and-gun homage** and the collection's one multi-file app: a small static folder with its own JS modules, a vendored engine copy and a reference-art library. Ten generated stages, three switchable hunters (UNIT-X / UNIT-Z / UNIT-A), eight Robot-Master-style bosses plus the Guardian gate with its Goliath mid-boss and the Omega Overlord final form, a weapon-get / ending flow, bolts, heart tanks, extra lives, a shop, and a WebAudio chiptune synth.

**Title.** The three hunters on the select line — dressed from the ripped classic sprite sheets.

<img src="screenshots/megaman-title.png" width="680" alt="MEGA-CORE 10 title screen with the three hunters">

**In a run.** A rip-sheet hunter over a generated night-city stage — hearts, weapon meter and pickup drops inside the 384×216 budget.

<img src="screenshots/megaman-play.png" width="680" alt="MEGA-CORE 10 gameplay">

**Master fight.** Boss poses come from the ripped sheets too — re-slotted onto the procedural 48×48 frames, nine poses per master.

<img src="screenshots/megaman-boss.png" width="680" alt="MEGA-CORE 10 robot master boss fight">

**Controls**

| Key | Action |
|---|---|
| `←` `→` / `A` `D` | move |
| `Z` / `Space` | jump |
| `X` / `J` | fire — hold to charge (3 tiers) |
| `Shift` / `C` | dash |
| `Q` | switch hunter |
| `E` | cycle weapon |
| `V` / `F` | sub-tank heal |
| `Esc` | pause |

**Art pipeline — rip sheets with a procedural fallback.** The classic sheets in [`megaman/reference/`](megaman/reference) load at runtime: `js/graphics/SheetArt.js` crops cells out of them and re-registers them under the exact texture keys and frame names `js/graphics/SpriteGen.js` bakes, so gameplay code never knows which pipeline painted a frame. The procedural bakery still runs first as the fallback — any sheet that fails to load (missing file, `file://` canvas taint) leaves its texture procedural, and `?art=proc` forces the pure-procedural pipeline. Cell boxes were derived with `megaman/verify/analyze-sheets.js` (pure-Node PNG decode, Adam7 deinterlace included) and eyeballed with `verify/sheetview.js`.

**Verified headless.** `megaman/verify/` carries its own puppeteer harnesses: `check-m1.js` (texture bake + sheet overlay), `check-m2.js` (routing, mechanics, boss flow, screens) and `check-playthrough.js` (all 10 stages end-to-end — boss kills, weapon gets, the Guardian gate, Omega phase 2, ending credits).

The ripped sheets are Capcom-owned artwork, used here as fan-homage reference art for a non-commercial tech showcase; all original characters, stages and code are our own. Credit stays with Capcom and the rip-pack authors listed in [`megaman/reference/README.md`](megaman/reference/README.md).

Multi-file folder · Phaser 3.80.1 from CDN with a vendored offline copy · chiptune synth · rip-sheet sprites with procedural fallback.

---

## 15. IRON SQUALL — Storm-Arena Hover-Tank

`iron-squall.html` — a **raw-WebGL2 hover-tank combat game** with zero libraries, zero CDN requests and zero external assets. Everything — geometry, PBR textures, shaders, audio-free VFX — is generated in JS at boot. The ULTRA preset pushes **1,000,000+ live triangles per frame** through `drawElementsInstanced` (the HUD counter is computed straight from `indexCount / 3 × instanceCount`), and the BALANCED preset trims to ~500k for mid-range GPUs.

**Engage.** The storm arena from the driver's view — hex basalt pillars, monoliths and rain-slicked floor under a lightning-lit sky.

<img src="screenshots/iron-squall-play.png" width="680" alt="IRON SQUALL gameplay in the storm arena">

**Storm surge.** Mid-wave lightning arcs ribbon across the sky, flash-lighting the arena and spiking the wet-floor specular.

<img src="screenshots/iron-squall-storm.png" width="680" alt="IRON SQUALL lightning storm over the arena">

**Controls**

| Key | Action |
|---|---|
| `W` / `S` | throttle |
| `A` / `D` | yaw thrusters |
| `Q` / `E` | lateral strafe thrusters |
| `SHIFT` | boost (drains the boost cell, refills over time) |
| `MOUSE` | aim turret (pointer lock) |
| `LMB` / `Space` | fire |
| HUD buttons | graphics preset toggle (Ultra 1M+ / Balanced 500k) · restart |

**Rendering.** Cook-Torrance GGX PBR with Schlick Fresnel and Smith masking, tangent-space normal mapping via screen-space derivatives, a 2048² directional shadow map with 3×3 PCF and slope-scaled bias, planar puddle reflections in a mirrored-camera FBO distorted by animated rain ripples, and a fixed array of 12 dynamic point lights for muzzle flashes, burning wreckage and lightning. HDR scene targets (`RGBA16F`, clean `RGBA8` fallback) run through dual-pass bloom, ACES tone mapping, vignette and sRGB output.

**Content.** Procedural 512² seamless textures (wet basalt, brushed gunmetal with panel seams and rivets, scorched cracked floor with puddle masks) built from periodic fBm noise with Sobel height-to-normals; crease-angle normal splitting for smooth/hard edge splits; an instanced VFX suite — blackbody-ramp fire, curl-advected smoke, hover-wake dust across 5,200 pooled billboard slots with depth soft-fade — plus midpoint-displacement lightning ribbons with branching sub-bolts, turret recoil springs, suspension pitch/roll tilt, velocity camera shake and impact pulse in the post pass.

**Simulation.** Fixed 1/60 s accumulator (dt clamped to 0.05 s) with 4 physics substeps: spring-damper hover suspension on four terrain probes, yaw/strafe thrusters, mouse-aimed turret, gravity-and-drag ballistic shells, sphere-vs-AABB and sphere-vs-cylinder collision against pillars and drones, and bouncing debris chunks with angular spin, restitution and friction. Escalating waves of armored storm drones; Hull, Boost, Wave, Score, FPS and Live-Triangles on a corner HUD.

**Verified headless.** `.shots/check-iron-squall.js` boots the page under SwiftShader and asserts 14 checks: no shader/boot/runtime/console errors, ≥1,000,000 live triangles on ULTRA, ~500k on BALANCED, preset toggle, restart state reset, and FPS reporting — and re-captures the four `iron-squall-*.png` shots.

Single file · raw WebGL2 · procedural everything · 1M+ instanced triangles.

---

## 16. Sakura Floating Island — petals over the pond

`sakura-floating-island.html` — a **Three.js cherry-blossom diorama**: a floating island at rest, built entirely from generated geometry. A sculpted terrain with terraces, a **koi pond** with swimming fish, a stepped **waterfall** spilling off the island edge, an arched **bridge**, stone **lanterns**, a wind chime and a canopy of sakura trees shedding a continuous **petal fall** — hundreds of drifting petals carried by a gentle wind field. OrbitControls let you walk the camera around the island (drag, wheel-zoom); an FXAA pass keeps the terrace edges clean, and a loading veil ("raising the island…") lifts once the first frame renders.

**The island.** Orbit view over the terraces — koi pond, bridge and lanterns under the blossom canopy.

<img src="screenshots/sakura-island.png" width="680" alt="Sakura Floating Island orbit view with koi pond and waterfall">

**Petals.** The blossom fall is the signature — instanced petals twist and catch the light as they drift past the camera.

<img src="screenshots/sakura-petals.png" width="680" alt="Sakura petals drifting close to the camera">

Single file · three.js from CDN · fully procedural · orbit to explore.

---

## 17. Pawville — SVG virtual pet

`pawville/` — a **virtual-pet companion game drawn entirely in SVG**. No sprites, no canvas, no images: the pet, the rooms, the props and every UI icon are generated vector geometry, animated with a custom spring/IK rig. Raise a companion through its needs — **hunger, happiness, hygiene, energy** — across three rooms (living room, kitchen, garden), with sleep cycles, mood states and offline decay that is capped at 24 hours so your pet is never punished for a long weekend away.

**The creator.** Fifteen customization axes — species (cat, dog, bunny, fox, red panda), ears, tails, coat patterns, eyes, mouths, iris colors, voices, personalities, favorite foods, HSL coat mixing, hats and outfits — all re-rigging the same vector body live.

**Care & play.** Feed from an 8-item food catalog, wash by dragging the brush over your pet, pet and play with toys, then burn off energy in three minigames — **Catch the Treat** (steer and catch, dodge boots, combos up to ×4), **Fetch Arc** (drag-aim throws with Perfect-timing rings) and **Bubble Pop** (pop golden bubbles, avoid burrs). Minigames cost energy and pay coins + XP scaled by score.

**Life systems.** A 32+ item shop across five categories with equipping and furniture placement, neighbor visits, daily login rewards, level/Paw-Points XP, versioned `localStorage` saves with JSON export/import, and a WebAudio chiptune blip synth (no audio files). Autosave on; a debug fast-forward lets you test decay curves honestly.

**The rooms.** The living room, with the pet and the care action bar:

<img src="screenshots/pawville-home.png" width="680" alt="Pawville living room with the virtual pet and care action bar">

The garden room — one of three environments:

<img src="screenshots/pawville-garden.png" width="680" alt="Pawville garden room with the pet on grass under a picket fence">

**The shop.** Five categories of items you can buy, equip and place:

<img src="screenshots/pawville-shop.png" width="680" alt="Pawville shop panel with its five categories and item grid">

Multi-file folder · vanilla JS + SVG · zero libraries · fully offline.

---

## 18. Tokyo Tower — 333 Meters of Lattice Steel

`tokyo-tower.html` — a **333-meter recreation of Tokyo Tower standing in a living city**, in one file that carries its own inlined three.js r147 copy, so it asks the network for nothing at all. The tower is built the way the real one is: **19 bays of tapered lattice** whose legs widen toward the foot, every member generated as a box beam and merged into just two meshes — **orange below 158 meters, white above**, the landmark's actual paint scheme. **719 truss members** in total, four observation decks with procedurally drawn window bands, a red-and-white striped antenna running to the tip, five blinking aviation beacons and four rotating searchlights.

Around it, **a city that runs**: a 90-meter road grid with lane-marked asphalt and sidewalks, **340 instanced buildings** whose windows are lit by a custom shader — a per-instance hash decides which ~30% glow, on a world-space 3-meter window grid — **600 instanced cars** that queue at four-phase traffic signals, **400 pedestrians** walking the pavements, and street lamps every 30 meters. The whole scene draws **about 1.9 million triangles** a frame, all of it generated in code.

**Night.** The default mode — the tower's own emissive paint, lit decks, searchlights and a city of warm windows under the stars.

<img src="screenshots/tokyo-tower-night.png" width="680" alt="Tokyo Tower at night above the lit city grid">

**Dusk.** One of three time-of-day modes; every light, fog and sky parameter eases across rather than cutting.

<img src="screenshots/tokyo-tower-dusk.png" width="680" alt="Tokyo Tower at dusk with the orange lattice against a warm sky">

**Day.** The lattice reads as steel and paint, the windows go dark, and the stars and moon fade out.

<img src="screenshots/tokyo-tower-day.png" width="680" alt="Tokyo Tower in daylight over the city">

**Main deck.** The camera preset that flies you up to the observation decks.

<img src="screenshots/tokyo-tower-deck.png" width="680" alt="Close view of the Tokyo Tower lattice at the main deck">

**Controls**

| Input | Action |
|---|---|
| `drag` | orbit the tower |
| `wheel` | zoom between 45 and 1,100 m |
| `right-drag` / `Shift`-drag | pan |
| `day` · `dusk` · `night` | time-of-day mode — everything eases between them |
| `orbit` | toggle the slow auto-orbit |
| `main deck` | fly up to the observation decks |
| `foot` | pull back out to street level |

The HUD reads out the real numbers as they are: height, **719 truss members**, live triangle count, fps, current mode and camera distance. A `window.onerror` hook swaps in a plain-text error panel rather than leaving a black screen.

**Verified headless.** `.shots/check-tokyo-tower.js` boots the page under SwiftShader and asserts 18 checks: no runtime or console errors, the veil lifting, a mounted canvas, a populated HUD, all three mode buttons switching and showing their active state, both camera presets flying, the orbit toggle flipping, and the scene animating frame to frame — and re-captures the four `tokyo-tower-*.png` shots.

Single file · three.js r147 inlined · fully offline · ~1.9M triangles · procedural everything.

---

## 19. Street Racer — VESTA CORTE V12

**File:** `street-racer/index.html` · **Genre:** 3D car showroom + arcade street racer · **Needs internet:** yes — three.js r160 from jsDelivr (import map, polite CDN-error screen)

Two apps in one file. The first is a **showroom**: a procedural, LaFerrari-inspired grand tourer — the whole body is **lofted from parametric cross-section tables**, so greenhouse, haunches and rockers read as one continuous surface — finished in clearcoat `MeshPhysicalMaterial` paint in **five swatches**, over a **black roof**, dark-gray star-spoke wheels with **yellow calipers**, and a **tan leather cockpit visible through the tinted glass**. It turns on a segmented turntable in a PMREM-baked light-box studio above a mirror-polished `Reflector` floor, with four camera presets (hero 3/4, front aero, wheel & caliper, rear diffuser) and a headlight toggle.

The second is the **race**: press `Enter` — or DRIVE NOW — and the same car is on a **night coast highway**, a closed circuit of varied curvature and elevation lit by sodium and cyan lamps, with **three AI rivals** on a rubber-band that keeps the pack honest, a **7-speed gearbox**, fixed **1/120 s substep** physics, **drift that charges nitro**, skidmarks, tire smoke, sparks and a chase camera that widens its FOV under boost. The V12 note is **synthesized live** with the Web Audio API — layered detuned saws and triangles tracking the revs, no audio files.

| Control | Action |
|---|---|
| `W` / `S` | throttle / brake |
| `A` / `D` | steer |
| `space` | handbrake — swings the tail and charges nitro |
| `shift` | burn nitro |
| `c` | cycle camera — chase / bumper / orbit |
| `r` | reset to the grid |
| `tab` | back to the showroom |

The HUD reads speed, gear, lap, position and the nitro bar; a corner minimap draws the circuit and every car on it.

**Verified headless.** `.shots/check-street-racer.js` boots the page under SwiftShader and asserts 16 checks: no runtime or console errors, the showroom mounting with the coupe closed over its cockpit, every paint swatch and camera preset responding, the drive mode booting, the gearbox and speed climbing, drift and nitro flags firing, rivals lapping, and the HUD and minimap rendering — and re-captures the five `street-racer-*.png` shots.

Single file · three.js r160 from CDN · showroom + race in one scene graph · procedural everything.

---

## Developer notes

### Repo layout

```
├── index.html              # single-file marketing tour of the collection
├── nova-os.html            # the pocket OS (3 games inline + 6 linked)
├── subway-rush.html        # Rail Rush 3D — source of truth
├── drop-hero.html          # Drop Hero — neon Tetris arena, source of truth
├── firewall.html           # Firewall — source of truth
├── space-impact.html       # Space Impact — source of truth
├── safari-start-page.html  # Safari start page
├── minecraft/index.html    # Voxelcraft — the 3D voxel sandbox
├── floating-pagoda.html    # Floating Pagoda — floating island + fluffy dragon
├── minka-estate.html       # Minka Estate — four-seasons floating-island inn diorama
├── pac-3d.html             # Pac-3D — neon arcade Pac-Man, source of truth
├── war-on-tanks.html       # War on Tanks — endless tank combat, source of truth
├── super-mario-3d.html     # Super Mario 3D — three.js platformer, source of truth
├── super-mario-2d.html     # Super Mario 2D — canvas-2D NES homage, source of truth
├── megaman/                # MEGA-CORE 10 — Phaser run-and-gun (the one multi-file app)
│                           #   index.html + js/ modules + vendor/ Phaser copy
│                           #   reference/ ripped sprite sheets + its own verify/ harnesses
├── iron-squall.html        # IRON SQUALL — raw-WebGL2 storm-arena hover-tank, source of truth
├── sakura-floating-island.html # Sakura Floating Island — three.js cherry-blossom diorama
├── pawville/               # Pawville — SVG virtual pet (index.html + styles.css + src/ modules)
├── tokyo-tower.html        # Tokyo Tower — 333 m lattice landmark + living city, three.js inlined
├── street-racer/index.html # Street Racer — V12 showroom + night highway racer, three.js from CDN
├── screenshots/            # README & pitch imagery
├── .fw-sync.js             # mirrors firewall.html  → tpl-firewall in nova-os.html
├── .si-sync.js             # mirrors space-impact.html → tpl-space  in nova-os.html
├── .subway-sync.js         # mirrors subway-rush.html → tpl-subway in nova-os.html
├── .subway-sheet.js        # extracts the rider's rig into a 3-view model sheet HTML
└── .shots/                 # screenshot & test tooling (puppeteer-core, pngjs);
                            # check-drop-hero.js = 33-check Drop Hero smoke test
                            # (+ visual/pitch checks), shot-*.js = capture scripts,
                            # verify-melody.js = pixel-level mascot likeness check,
                            # check-floating-pagoda.js = 11-check pagoda smoke test,
                            # check-minka-estate.js = minka estate season smoke test,
                            # check-pac-3d.js = 15-check Pac-3D smoke test + zap probe,
                            # check-war-on-tanks.js = War on Tanks smoke test,
                            # check-super-mario-3d.js = Super Mario 3D smoke test
                            # + jump-reachability probe (bump a ? block),
                            # check-super-mario-2d.js = Super Mario 2D smoke test,
                            # check-nova-os.js = 14-check Nova OS smoke test,
                            # check-iron-squall.js = 14-check IRON SQUALL smoke test
                            # (boot + triangle budget + presets + restart),
                            # check-tokyo-tower.js = 18-check Tokyo Tower smoke test
                            # (boot + HUD + modes + camera presets + animation),
                            # check-street-racer.js = 16-check Street Racer smoke test
                            # (showroom + race + HUD + drift/nitro),
                            # shot-nova-refresh.js = re-captures the Nova OS home/weather/game shots
```

**Sync convention:** the standalone game files are the source of truth. Nova OS carries each game as an inline `<script type="text/html">` template that it restores at load time into a srcdoc iframe. Internal `</script>` tags are stored as the token `__NOVA_SCRIPT_END__` so the template stays parseable (Rail Rush loads three.js from a CDN, so it has two). After editing a game, run e.g. `node .fw-sync.js` to mirror it into `nova-os.html` — the scripts include sanity checks that fail loudly on unexpected structure. The six linked games (Pac-3D, War on Tanks, Drop Hero, Voxelcraft, Floating Pagoda, Minka Estate) are **not** mirrored — the launcher iframes their source files directly, so they can never drift.

**Screenshots:** `cd .shots && npm i`, then `npm run shot` walks every app and screen in headless Chrome and writes the PNGs here; `node verify.js` re-checks them (pixel stats + targeted color checks + DOM assertions). Every capture asserts the on-screen state it claims, so a misnamed screenshot fails loudly instead of shipping.

**Drop Hero checks:** `node .shots/check-drop-hero.js` runs the 33-check headless smoke test — gameplay logic, render-state assertions (locked blocks must be *visible*, not just in the board array), mascot moods, Kuromi's level-1 slide-in, and poke reactions via real mouse clicks — and re-captures the menu/play/over shots. `node .shots/check-drop-hero-visual.js` pixel-probes those captures, `node .shots/verify-melody.js` verifies the mascot likeness feature-by-feature (hood, rim, ears, eyes, blush), and `node .shots/check-index.js` does the equivalent tour of the pitch page (lightbox, reveals, image decode) and re-captures the `pitch-*.png` README shots. `node .shots/check-floating-pagoda.js` runs the 11-check headless smoke test of the pagoda scene (render loop, island bob, petal spread, dusk-frame content) and re-captures both island shots; `node .shots/dragon-headshot.js` captures the frozen-dragon head/wide shots with DOM-churn + content verification.

### Engineering traits across the set

- **Single-file everything** — one HTML per app (and the pitch page); CSS and JS inline; no frameworks. MEGA-CORE 10 is the one exception by design — a small static folder with its own JS modules, because its sprite-overlay pipeline needs sibling folders for the engine copy and the reference art.
- **Offline-first** — nothing calls the network except the three.js CDN load for the nine 3D apps (Rail Rush, Drop Hero, Voxelcraft, Floating Pagoda, Minka Estate, Pac-3D, War on Tanks, Super Mario 3D, Sakura Floating Island), each with an explicit CDN-error screen or loading veil (the first three also try a fallback CDN), MEGA-CORE 10's Phaser load (CDN chain with a vendored offline copy behind it), and Nova OS's optional live weather — two open weather APIs, timeout-capped, with a deterministic simulated fallback. IRON SQUALL is the collection's one raw-WebGL2 app: no library at all, everything procedural, fully offline by construction — and so are Pawville, which draws its whole world in SVG, and Tokyo Tower, which carries its own inlined three.js r147 copy rather than fetching one.
- **Persistent** — scores, notes, events, weather-city, mute, wallpaper and settings survive reloads via `localStorage`, all behind safe try/catch wrappers.
- **Keyboard & touch** — every app is playable without a mouse; every mouse action has a touch equivalent.
- **Respectful of preferences** — `prefers-reduced-motion` is honored (overridable in Nova OS Settings), focus rings and ARIA labels throughout, `aria-live` where it matters.
- **Responsive by design** — Nova OS scales its device to the viewport and goes full-bleed on phones; Firewall rotates its circuits between landscape and portrait; Space Impact integer-scales its LCD to any surface.

---

*Prototyped end-to-end with Qwen Code as a test bench for the Qwen 27B model — one prompt per screen, one file per app.*
