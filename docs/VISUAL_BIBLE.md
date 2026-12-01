# Leonida Phone — 3D Visual, Animation & Audio Bible (V0)

## 1. Step-Zero Audit Summary
- **Engine & Deployment**: Static ES modules (`index.html`, `js/`, `css/`, `sw.js`) deployed directly to GitHub Pages (`_site/`) and wrapped in Vite (`vite.config.ts`) for local dev. Tests run via `node --test tests/*.test.mjs` (54/54 pass) and asset budget checks via `node scripts/validate.mjs` (70 precached files, 1443.4 KB / 1536 KB cap).
- **Environment Constraints**: No outbound sandbox network (`NO_NET`) -> **Tier 2 (100% procedural offline geometry, PBR textures, skeletal animation, IBL, and Web Audio synthesis)** with zero runtime external URLs. No headless browser binary (`chromium`/`playwright`/`puppeteer`) is installed in this environment.
- **Current 3D & Race State**:
  - `js/heist/webgl/`: Custom WebGL2/1 renderer with 1536×1536 PCF shadows, 6 point lights, procedural sky, vertex-color/albedo meshes, capsule ragdoll lines, basic blocky weapon viewmodels, and cyan enemy ground rings. Missing: FBO bloom/FXAA/AO/vignette/grain/DoF post-processing, normal/roughness/AO PBR maps, IBL env maps, rigged skeletal skinning, LOD/frustum culling, quality tiers, destructible rebar/glass/decals, and realistic interiors.
  - `js/components/raceGame.js`: Currently a 2D `<canvas>` synthwave arcade strip racer with neon triangles; must be rebuilt onto the shared realistic 3D WebGL PBR pipeline.

---

## 2. Target Visual Direction
- **Identity**: Mid-2010s premium mobile tactical shooter + realistic police pursuit simulator (Counter-Strike-grade tactical urban FPS & sunlit/night-lit realistic highway pursuit).
- **Phone UI Boundary**: Phone shell (`shell.css`, `tokens.css`) retains Leonida Phone's Neon Sunset glassmorphism. Inside 3D viewports, worlds shift to grounded photoreal PBR materials graded with cinematic golden-hour or crisp sodium/neon night light.

---

## 3. Color Grading & Lighting Presets per Scene
| Scene | Time / Mood | Key Sun / Moon Light | Fog / Height Haze | IBL Reflection Tint | Accent Lights |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Bank Exterior & Plaza** (`infiltration_ext`) | Golden Hour | Warm `#ffcf96`, 32° elevation | `#c6d5e3` soft atmospheric scatter | Sky azure `#6ca0dc` / warm horizon `#f5b882` | Warm brass sconces `#ffd28a` |
| **Bank Lobby & Offices** (`infiltration_int`) | Interior Daylight + Tungsten | Cool skylight `#d9e9ff` through skylights | `#c6d5e3` mild indoor depth (`0.008`) | Warm marble bounce `#ead9c3` | Recessed ceiling downlights `#ffe4b8`, terminal green |
| **Subterranean Vault** (`vault`) | Cool Industrial Security | Overhead fluorescents `#cfe4ff` | `#1b2636` cool haze (`0.015`) | Brushed steel `#9bb0c4` | Crimson alarm beacons `#ff2e4c`, sweeping laser `#ff3355` |
| **Courtyard / Street Shootout** (`shootout_street`) | Late Afternoon Tactical | Golden key `#ffd59e`, crisp shadows | `#b8cde0` urban haze (`0.012`) | Limestone & brick bounce `#d9c7b2` | Police red/blue lightbars (`#ef4444` / `#3b82f6`), muzzle flashes |
| **Rooftop Shootout** (`shootout_rooftop`) | Sunset Golden Hour | Low warm `#ffb36b`, long shadows | `#c9b8c2` skyline mist (`0.010`) | Warm copper sky `#e09f7d` | HVAC beacons, helicopter searchlight `#f8fafc`, lightbars |
| **Highway Pursuit / Escape** (`chase` / `escape`) | Day Sunlit / Dusk / Night / Rain | Sun `#fff0d6` or Moon `#9cb8e8` | `#bfd2e2` (day) / `#1e2a3c` (night) | Horizon chrome & asphalt specular | Headlight cones `#fff4dc`, taillights `#ff2233`, lightbar bloom `#ff2a3c` / `#2563eb` |

---

## 4. Physical Scale & Proportion Standards (1 unit = 1 meter)
- **Human Character**: `1.78m` tall standing (`1.66m` FPS eye height, `1.14m` crouched eye height). Head `0.22m`, shoulder span `0.46m`.
- **Vehicles**: Police Interceptor / Sedan `4.6m × 1.92m × 1.44m`; Police SUV `4.85m × 2.02m × 1.78m`; Armored APC `6.2m × 2.55m × 2.55m`; Supercar `4.55m × 2.00m × 1.18m`; Superbike `2.10m × 0.78m × 1.12m`.
- **Architecture**: Road lane width `3.6m` (4-lane highway + shoulders = `18m`), sidewalk curb `0.18m`, ground floor story `3.8m`, upper stories `3.2m`, standard doorway `1.1m × 2.25m`, concrete Jersey barrier `1.10m` high, chest cover `1.15m–1.25m`.

---

## 5. PBR Material Palette (`materials.js`)
Every surface uses physical Albedo (sRGB->Linear), Tangent Normal, Packed ORM (`R=AO, G=Roughness, B=Metalness`), and Clearcoat where noted:
- **Masonry & Stone**: `brick_old` (rough 0.86), `plaster_worn` (rough 0.82), `limestone_trim` (rough 0.76), `concrete_cast` (rough 0.88), `concrete_chipped` (rough 0.92), `cobblestone` (rough 0.62, wet mortar specular), `marble_polished` (rough 0.14, clearcoat 0.55).
- **Road & Earth**: `asphalt_road` (rough 0.72), `asphalt_wet` (rough 0.22, planar/IBL reflection), `sidewalk_concrete` (rough 0.85), `bark_oak` (rough 0.94), `foliage_leaf` (rough 0.65).
- **Metals & Weapons**: `steel_brushed` (metal 0.92, rough 0.32), `steel_painted` (metal 0.45, rough 0.42), `gunmetal` (metal 0.90, rough 0.28), `polymer_gun` (metal 0.08, rough 0.58), `brass_casing` (metal 0.96, rough 0.22), `chrome_trim` (metal 1.0, rough 0.10), `gold_bullion` (metal 1.0, rough 0.18).
- **Glass & Transparent**: `glass_clear` (rough 0.06, clearcoat 0.9, tinted Fresnel), `glass_cracked` (rough 0.35, fracture normal map).
- **Tactical & Interior**: `kevlar_weave` (rough 0.74), `fabric_uniform` (rough 0.84), `leather_glove` (rough 0.46), `wood_varnished` (rough 0.28, clearcoat 0.35), `rubber_tire` (rough 0.88), `paint_police_bw` / `paint_clearcoat` (metal 0.2, rough 0.16, clearcoat 0.95).

---

## 6. Animation & Silhouette Rules
- **No cyan/neon ring markers** beneath enemies. Readability comes from lighting contrast, tactical uniform silhouettes, weapon stance, and subtle rim highlight only when Aim Assist locks.
- **Rigged Humanoid Skeleton** (`16` anatomical Verlet/IK bones matching `JOINT.*`): distinct head/helmet, visor/collar, armored vest with magazine pouches, articulated upper/lower arms with elbows/gloves, articulated legs with kneepads/boots.
- **First-Person Viewmodel**: Dual-tone tactical jacket cuffs/sleeves, sports wristwatch on left wrist, textured padded fingerless/full tactical gloves gripping detailed multi-part weapons (slide/charging handle, picatinny rails, iron/red-dot sights, detachable mag, barrel/suppressor).
- **Vehicles**: Zero boxy wedges — multi-panel contoured hoods, wheel arches with recessed tires/brake calipers/multi-spoke rims, side mirrors, front grilles, transparent cabin glass revealing seats/steering wheel/rollcage, glowing headlight lenses + taillight housings + dual-color roof lightbars.

---

## 7. Performance & Asset Budgets
- **Zero External Network**: 100% procedural + local JS/CSS.
- **Precache vs Runtime Cache**: Core PWA shell stays `< 1.5 MB` in `PRECACHE_URLS`. Stage-specific assets lazy-load on demand and cache into a versioned runtime SW cache.
- **Quality Tiers (`low`, `medium`, `high`, `auto`)**: Automatic hysteresis prevents tier oscillation on mobile GPUs; 3 LODs + frustum culling + capped particle/decal/blood/ragdoll pools guarantee smooth 60fps targets.
