# Qwen4-35B-A3B · BF16 Full Power — AI Showcase

Everything in this folder was produced by an AI coding session: real vLLM
telemetry from a **DGX Station A100 (4×40GB)** running **Qwen4-35B-A3B** in
native **bfloat16** (tensor-parallel 4, MTP speculative decoding), plus four
1,000,000+ triangle Three.js benchmark scenes generated from single prompts.

## Contents

| File | What it is |
|---|---|
| `ai_showcase_v4.mp4` | 2:47 1080p30 showcase video — live telemetry graphs, benchmark comparison, token stats, and the four Three.js scenes below |
| `dgxlogs.txt` | Raw vLLM engine telemetry (~54 min run, 14:12–15:06) used for every number in the video |
| `scenes/scene1_floating_minka_estate.html` | Floating Japanese estate at twilight — 1,727,258 triangles |
| `scenes/scene2_tokyo_skytree.html` | Tokyo Skytree district at golden hour — 1,988,262 triangles |
| `scenes/scene3_pelican_courier.html` | Pelican cycling a looping city — 1,972,780 triangles |
| `scenes/scene4_rogue_wave_storm.html` | Full-rigged ship in a rogue-wave storm — 1,021,228 triangles |

~6.7 million triangles total. Each scene is ONE self-contained HTML file:
three.js r187 (ES-module import map), procedural CanvasTexture/DataTexture
only — zero external assets — custom GLSL, UnrealBloom + ACES tone mapping,
OrbitControls, and an on-screen HUD reporting the live triangle count from
`renderer.info.render.triangles`.

## Running the scenes

The scenes resolve three.js via a relative import map
(`../three/node_modules/three/...`), so serve them from a folder that also
contains the `three` npm package — or edit the import map to point at a CDN:

```json
{"imports":{"three":"https://unpkg.com/three@0.187.0/build/three.module.js",
            "three/addons/":"https://unpkg.com/three@0.187.0/examples/jsm/"}}
```

Then `python -m http.server 8765` and open
`http://localhost:8765/scenes/sceneN_*.html`. Drag = orbit, wheel = zoom.

## Headline numbers (from `dgxlogs.txt`)

- Peak generation: **518.7 tok/s** · peak prompt/prefill: **18,501 tok/s**
- Avg active generation: **147.3 tok/s** · GPU KV cache peak: **30.7%**
- Prefix-cache hit avg **~97.4%** · MM-cache hit avg **~99.0%**
- Speculative acceptance length: avg **3.29×**, peak **4.00×** (~76% draft acceptance)
- ~375,579 generated + 2,639,624 prompt tokens over 54 minutes — zero cloud spend