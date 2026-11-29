# THE UNSEEN: FIRST CONTACT

An atmospheric third-person **dual-perspective psychological horror** vertical slice built with **Three.js, TypeScript, Vite, and Web Audio API** for the **OUT OF BOUNDS** Hackathon.

---

## Core Psychological Horror Mechanics

- **Dual Asymmetric Perspectives (`[TAB]`):**
  - **GUY (Abandonment & Isolation):** Wide hollow `66°` FOV, bleached desaturated ash-gray fog, dissolving charcoal-soot human impressions, ash footprints, and weathered chalk pleas.
  - **GIRL (Paranoia & Claustrophobia):** Tight compressed `54°` tunnel-vision FOV, crushed pitch-black / dried-rust fog, narrow chiaroscuro flashlight cone, dark soot wall fractures, and peripheral doorway stalker silhouettes that duck out of sight when illuminated.
- **Auditory Dread & Antagonist Presence:** Sub-bass rumble, screen tremor, and chromatic glitch bursts whenever `THE UNMARKED` speaks, plus spatial phantom footsteps.
- **Analog Radio Dial (`[T]`) & Resonance Fork (`[F]` / `[R]`):** Tune frequencies (`87.3 MHz`) and wield the harmonic tuning fork to survive **Stage 1 (Ash-Echo Hunt)**, **Stage 2 (Crimson Ritual Seals in Room 102)**, and the **Final Exorcism (`[B]` Binding Paper)**.

---

## Special Mechanism: PATH A — THE DOMINO PROTOCOL
### *"The Acoustic Resonance Cascade"* (`src/systems/DominoProtocol.ts`)

Our Domino Protocol interconnects **three core gameplay systems** so that a single player action (**Striking the Resonance Fork `[F]`**) triggers **three connected cascading consequences** with situation-dependent outcomes:

1. **System 1 — Environmental Power & Spatial Geometry (`SceneLoader` / `CollisionWorld`):**
   - Overloads nearby fluorescent ceiling ballasts into pitch darkness (`7.5s` blackout) and trips electromagnetic latches on locked doors within `8m`, altering navigation and escape routes.
2. **System 2 — Entity Threat AI (`src/systems/CurseAI.ts`):**
   - **Close Proximity (`< 6.5m`):** The harmonic shockwave disrupts `THE UNMARKED`, **stunning it for `4.5s`** (or exposing its core for `6.5s` on Band 2 during the Final Encounter).
   - **Distant / Dormant:** Structural rebar vibrations **alert `THE UNMARKED`**, shifting it into an aggressive **Pursuit Sprint** toward the pulse coordinates.
3. **System 3 — Psychological Composure & Trans-Perspective Sight (`PerspectiveLayers` / `PostFX` / `PsycheHud`):**
   - Inflicts `-22%` Composure and screen tremor, while fracturing the psychic barrier for `6.5s` (**Trans-Perspective Sight**) so both protagonists briefly perceive cross-domain clues.
   - **Low-Composure Branch (`< 30%`):** Triggers a **Resonance Hallucination** with heavy camera jolt and phantom footsteps behind the player.

### Controls
- `WASD` — Move | `Shift` — Run | `Space` — Dodge
- `E` — Pickup / Inspect / Door / Flash Binding Paper (when Core Exposed)
- `Tab` — Switch Perspective (`GUY` ↔ `GIRL`)
- `T` — Portable Radio Dial (`87.3 MHz`) | `Q` — Radio Power
- `F` — Resonance Fork Strike (**Domino Protocol**) | `R` — Toggle Band 1 / Band 2
- `L` — Toggle Flashlight | `B` — Flash Binding Paper | `Esc` — Settings
