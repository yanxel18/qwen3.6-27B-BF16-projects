# TODO — next pass

## Street Racer (VESTA CORTE V12)

- [ ] Sync README section 19 numbers: harness is now **19 checks** (was written as 16) and
  there are **six** `street-racer-*.png` shots (showroom, traffic, drive, drift, nitro, day);
  also mention the **T / Time button day-night toggle** in the section prose and in the
  `.shots` comment block at the bottom of this file's repo-layout section.
- [ ] Pitch site (`index.html`): add `T` day/night to the Street Racer keys row and a
  daylight clause to the section sub-copy; lineup card copy unchanged otherwise.
- [ ] Eyeball the committed `screenshots/street-racer-traffic.png` (mid-race pack) and
  `street-racer-day.png` (daylight chase): re-capture via `node .shots/check-street-racer.js`
  if the framing or the daylight tuning (water glare, city albedo, horizon band) looks off.
- [ ] Steering feel: headless probes confirm A/D steer correctly, but at ~80 km/h a held
  key yaws ~90°/s and pins the car into the rail — consider softening `yawTarget` above
  ~25 m/s (see `steerMax` in `05-race.js` physicsStep) if playtest says it is twitchy.
- [ ] If a player on a non-QWERTY layout still reports dead steering: capture
  `e.code` / `e.key` from their browser (KEYCHAR fallback covers AZERTY/QWERTZ labels).
- [ ] Optional: touch controls for phones (showroom + drive HUD are desktop-keyboard only).

## Done this pass (do not redo)

- Rival cars were invisible: `rv.off` (undefined) fed `roadYAt` → NaN transform → three.js
  skipped the meshes while the minimap kept drawing their dots. Fixed to `rv.offset`.
- Gantry crossbar had a stray `rotation.z = π/2`, standing a 17.6 m steel column mid-road
  at each gantry. Removed (same bug previously fixed on the start gate).
- Day/night mode added: `T` or the Time button eases sky shader, stars, moon→sun, hemisphere,
  lamp pools/heads/glow, city window glow + albedo, water roughness/color, fog and the
  PMREM env (NIGHT_ENV ↔ DAY_ENV). `applyDay(k)` lives in `04-track.js`.
- Rebuilt with `.qwen/tmp/sr/join.js` after editing parts — parts are the source of truth,
  `street-racer/index.html` is generated. Never hand-edit the built file.