# Operation Neon Vault — 3D Multi-Stage Heist Design Document

## 1. Step Zero Codebase Inspection Summary
- **Rendering & Mini-Game Pattern**: `js/components/raceGame.js` uses a zero-dependency perspective-projected `<canvas>` modal (`class="race-modal"`) mounted inside `#phone-frame` (`PhoneShell`), avoiding external CDNs or `node_modules` dependencies because `.github/workflows/deploy.yml` runs `node --test`, `node scripts/validate.mjs`, and deploys static files (`index.html`, `sw.js`, `css/`, `js/`, `icons/`) directly without a Vite bundle step.
- **App Shell & Loop Integration**: `js/main.js` ticks market/economy state every 2s and skips re-rendering the active app whenever `hasFullscreenMiniGame` is true (`!raceModal.closed || !hackModal.closed || onboarding.isOpen`). Adding `!heistModal.closed` prevents background DOM refreshes from interrupting 3D gameplay.
- **Performance, Input & Settings**: `js/motion.js` monitors frame times (`>24ms` for 1s) and exposes `isReducedMotion()` (respecting `visualEffects === 'reduced'` and `prefers-reduced-motion`). `js/audio.js` and `js/haptics.js` default to OFF. `scripts/validate.mjs` forbids animating/transitioning `width`, `height`, `top`, `left`, or `box-shadow` in CSS and enforces a strict precache size budget (`< 1.5 MB`).
- **3D Architecture Decision**: Build a **zero-dependency raw WebGL2/WebGL1 engine** under `js/heist/` lazy-loaded when opening the new **Heists** home-screen app, with explicit GPU disposal, context-loss recovery, and a styled non-WebGL fallback view.

---

## 2. Story, Setting & Twist
**"Operation Neon Vault"** takes place across vice-drenched **Vice City & Port Leonida** at midnight under neon-sunset skies (`#ff4d8d`, `#00e5c3`, `#7c5cff`, `#ff8a4c`):
- **Target Contracts**:
  1. **Banco Rialto Penthouse (`heist_rialto_vault`)** — Mid-tier ($110k–$240k net). Glass penthouse office above Rialto Causeway, rotary titanium safe, lobby police siege.
  2. **Starfish Casino Cage (`heist_starfish_cage`)** — High-tier ($220k–$460k net). High-roller vault behind sweeping VIP lasers, resort courtyard SWAT standoff.
  3. **Vice Harbor Black-Budget Armory (`heist_harbor_armory`)** — Tactical tier ($160k–$360k net). Dockside contraband vaults guarded by heavy shield squads & exploding fuel drums.
  4. **Leonida Federal Reserve (`heist_fed_reserve`)** — Apex tier ($750k–$2.1M net). Rare multi-million bullion vault guarded by an armored **VCPD Rhino APC** finale.
- **Daily Seeded Contract**: Deterministically generated each calendar day from `saveSeed + dayNumber` with a rotating tactical modifier (*Blackout*, *Double Bullion*, *SWAT Surge*, *Ghost Payday*, *Laser Overdrive*, *Armored Escort*).
- **Narrative Twist**: Upon cracking the inner vault in Stage 3, a silent thermal/pressure backup trips VCPD's Rapid Response Perimeter—turning the clean extraction into an explosive multi-wave **Police Shootout** before the **Causeway Getaway**.

---

## 3. Hireable Crew Roster
Up to **2 specialists** can be hired and assigned per contract (with upfront hire fee unlock + percentage cut of gross take):
- **Elena "Ghost" Vega** (`ghost`, 8% cut, $12,000 hire): -25% guard vision cone angle, +1 EMP decoy charge in Stage 2.
- **Marco "Spark" Kovač** (`driller`, 10% cut, $18,000 hire): +28% safe/drill sweet-spot tolerance & slower laser sweeps in Stage 3.
- **Dante "Tank" Mercer** (`enforcer`, 12% cut, $22,000 hire): +35 armor, +1 frag grenade, +15% weapon damage in Stage 4 Shootout.
- **Sienna "Nitro" Cruz** (`driver`, 9% cut, $15,000 hire): +18% escape speed, +1 getaway shield, -25% final heat in Stage 5 Escape.

---

## 4. Connected 6-Stage Flow (`stateMachine.js`)
1. **`PLANNING`**: Select Contract (or Daily), Difficulty (`standard` / `veteran` / `elite`), Approach (`stealth` / `tactical` / `loud`), Crew (0–2), and Loadout.
2. **`INFILTRATION`**: 3D stealth courtyard/atrium with patrolling guards (visible vision cones), sweeping security cameras, EMP decoy toss, silent takedowns, and security terminal hack.
3. **`VAULT`**: 3D tactile vault breach — rotary/thermal drill alignment + sweeping neon laser timing + optional side-loot diamond racks before VCPD perimeter lockdown triggers.
4. **`SHOOTOUT` (Mandatory)**: Third-person/elevated 3D police standoff:
   - **Touch & Desktop Controls**: Virtual left move stick, right aim/fire stick + tap-to-aim, cover snap button, reload button, frag/EMP button, toggleable generous Aim Assist.
   - **Weapons (4 distinct)**: Suppressed Pistol (`pistol`), Vector-9 SMG (`smg`), Breacher Shotgun (`shotgun`), Neon Carbine (`carbine`).
   - **Enemy AI (`ai.js`)**: `rusher`, `flanker`, `shield`, `sniper`, plus `apc_boss` finale; behaviors include cover-seeking, flanking, suppression fire, reload, flash/retreat.
   - **Verlet Ragdoll Physics (`ragdoll.js`)**: Pure 16-joint Verlet skeleton with distance + angular limits, ground & AABB cover collision, pre-death flinch/stagger, shot/blast/prop impulses at impact point, post-death juggling, sleep state, fixed `1/60` timestep with max 4 catch-up substeps, and a fixed 12-body pool. Stylized non-gory presentation (sparks, dust, flash, slow-mo last-kill cam).
5. **`ESCAPE`**: High-speed 3D WebGL Vice Causeway pursuit integrating owned garage vehicle stats, colors & neon underglow.
6. **`PAYOUT`**: Cinematic itemized breakdown (`grossTake`, `bonusTake`, `crewCuts`, `gearCost`, `fines`, `netPayout`) settled in integer cents via Bank ledger.

---

## 5. Economy Balance & Anti-Exploit Math
- **Target Band**: Mid-tier runs net **$50k – $500k** (`5_000_000 – 50_000_000` cents); Apex (*Leonida Federal Reserve*) can reach **$1M – $2.4M** under Elite + stealth/combo multipliers—rewarding without eclipsing BAWSAQ mid/late-game portfolios ($10M–$100M+) or Lv.5 Vice Port property empires.
- **Safeguards**:
  - **Entry/Gear Cost**: Deducted upfront on mission launch (`gearCostCents`); aborted/failed runs do not refund spent gear, and defeat incurs a scaled VCPD bail fine capped at available cash.
  - **Monotonic Cooldown**: 5-minute (`300_000 ms`) per-contract cooldown; negative wall-clock deltas (`nowMs < lastRunAtMs`) clamp strictly to `0` elapsed time so clock rewinding cannot bypass cooldowns.
  - **Diminishing Returns**: Repeating the same contract back-to-back steps down the payout multiplier (`100% -> 80% -> 65% -> 50%` floor), resetting on calendar day rollover or playing other contracts.
  - **Net-Worth-Aware Cap**: Caps maximum net payout relative to `(baseCap + netWorth * scaleFactor)` so brand-new accounts cannot jump directly from $25k to $10M+ in one run while high-tier operators scale cleanly.
