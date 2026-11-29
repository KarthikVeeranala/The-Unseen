<div align="center">

<img src="public/assets/ui/title_logo.gif" alt="THE UNSEEN: FIRST CONTACT" width="560" />

### *`N O V E M B E R   1 9 9 8   //   S T .   J U D E   A C A D E M Y   —   W I N G   B`*

> *"They crossed out Row Three in wet black ink... and locked every staircase from the outside."*

[![Three.js](https://img.shields.io/badge/Engine-Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![TypeScript](https://img.shields.io/badge/Language-TypeScript-1a1a1d?style=for-the-badge&logo=typescript&logoColor=c73a46)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Build-Vite-111114?style=for-the-badge&logo=vite&logoColor=d4a56e)](https://vitejs.dev/)
[![Hackathon](https://img.shields.io/badge/OUT_OF_BOUNDS-PATH_A:_DOMINO_PROTOCOL-7a1219?style=for-the-badge)](#extra-mechanism-added--path-a-the-domino-protocol)

</div>

---

## ▸ Gameplay Preview

<div align="center">
  <img src="public/assets/ui/playthrough_storyboard.gif" alt="THE UNSEEN: FIRST CONTACT — Gameplay Preview" width="760" />
  <br />
  <sub><em>Real-time Three.js vertical slice featuring dual asymmetric perspectives, analog frequency tuning, and The Domino Protocol.</em></sub>
</div>

---

## ▸ Game Lore

After five o'clock on a November evening at **St. Jude Academy (Wing B)**, the fluorescent ceiling ballasts buzzed dead and every exit staircase sealed shut from the outside.

Every student roster was wiped clean—**except Row Three**, violently scratched out in wet black ink. Inside the abandoned classrooms, two strangers wake up locked on opposite sides of the hall with no memory of how they arrived:
- **Room 101** holds the desk where someone left mid-sentence.
- **Room 204** hums with an unplugged portable radio looping *Daisy Bell* on its own.
- Outside in **Hallway Lobby**, something tall without a name—**`THE UNMARKED`**—listens to every footstep and speaks through dead frequencies as **`UNKNOWN`**.

To survive Wing B, both strangers must confront what the school's walls remember—and decide when to fracture reality itself to survive.

---

## ▸ Characters

### 1. **GUY** — *Fear of Abandonment & Isolation*
* **Psychological Lens:** Wide, hollow **`66°` FOV** and cold, desaturated **ash-grey fog** that exaggerates empty corridors.
* **What Only He Sees:** Translucent grey **`Idle` ash-echo silhouettes** standing on concentric floor rings (`Room 101` → `Hallway` → `AV & Records` → `Principal's Office`) that dissolve as he approaches, weathered chalk pleas (`"DID EVERYONE LEAVE?"`), and drifting ash motes.
* **Role:** Tracks erased echoes through total blackouts and uncovers hidden routes (`School_key_203.glb`).

### 2. **GIRL** — *Fear of Attachment & Claustrophobia*
* **Psychological Lens:** Tight, compressed **`54°` tunnel-vision FOV** and oppressive **deep crimson & pitch-black fog** lit only by a narrow chiaroscuro flashlight cone.
* **What Only She Sees:** Dark organic wall fractures, dried-rust paranoia warnings (`"HE'S STANDING BEHIND YOU"`), **`CRT_TV` static**, **pitch-black human figures with glowing crimson eyes** staring at her from doorways/corners (which duck out of sight the instant her beam hits them), and the **3 Crimson Ritual Seals** inside `Room 102`.
* **Role:** Spots supernatural ambushes, breaks the Crimson Ritual Seals with Band 2 resonance, and executes the final binding.

### 3. **THE UNMARKED (`curse.glb` / `UNKNOWN`)**
* A tall, faceless stalker entity bound to Wing B's attendance register. Whenever **`UNKNOWN`** speaks over the radio, sub-bass dread rumbles through the floor, flashlights sputter, and the camera shakes violently.

---

## ▸ Items & Radial Hand Wheel (`[C]`)

Hold **`[C]`** (cursorless hover-select) to open the horror **Radial Hand Wheel** and equip items into your character's right hand (`rightHandBone`). **Left-Click (`LMB`)** exclusively operates whichever item is currently held:

| Item | Location | Purpose & Left-Click Action |
| :--- | :--- | :--- |
| **Flashlight** (`Flashlight.glb`) | **Room 101** (`Desk_00123`) | Illuminates dark rooms & blackouts. **LMB** toggles Torch ON/OFF. |
| **Portable Radio** (`small_radio.glb`) | **Room 204** (`Teacher_Desk3`) | Cuts the *Daisy Bell* loop & tunes **`87.3 MHz`** via drag-pointer dial. **LMB** toggles power / opens Tuner. |
| **Attendance Register** (`attendance_sheet.png`) | **AV & Records** (`Archive_Worktable`) | Reveals scratched-out Row 03 & the `87.3 MHz` frequency clue (`[E]` inspect). |
| **Resonance Fork** (`fork.glb`) | **Storage** (`Flashlight_Table`) | Harmonic steel fork triggering **The Domino Protocol**. **LMB** strikes; **`[R]`** switches Band 1 / Band 2. |
| **Room 102 Key** (`School_key_203.glb`) | **Principal's Office** (after Echo 3) | Unlocks **Room 102** and **Collar Band 2** frequency. |
| **Binding Paper** (`binding_paper.png`) | **Hallway Locker #2** (`Locker.glb`) | Hidden inside an animated locker (`Locker_Open_Close`). **LMB / `[E]`** exorcises `THE UNMARKED` when its Core is exposed. |
| **Crimson Ritual Seals** (`crimson_seal.jpg`) | **Room 102** (`0/3` HUD tracker) | 3 occult floor seals visible to GIRL; shatter with **Band 2 Fork** strikes. |

---

## ▸ Game Speciality

* **True Dual-Perspective Horror (`[TAB]`):** Switching between GUY and GIRL dynamically transforms the **camera FOV, fog color, flashlight beam cone, wall decals, and visible entities**—forcing players to share clues across two incompatible psychological realities.
* **Acoustic & Sensory Dread:** Spatial 3D audio (`Web Audio API`) with proximity *Daisy Bell* filtering, loud phantom footsteps creeping behind your shoulders in **total blackout**, random distant locker slams/bell chimes, and **non-repeating reactive bark pools** (`BarkManager.ts`).
* **First-Person Reunion Cinematic:** Unlocks co-op `[TAB]` only after an unobstructed first-person confrontation in `Hallway_Lobby` interrupted by a locker slam and `UNKNOWN`'s radio ambush.
* **3-Tier Tension Selection:** Choose **`Faint Pulse`** (*Forgiving*), **`Cold Sweat`** (*Intended*), or **`Row Three`** (*Nightmare*) before entering Wing B, with automatic `localStorage` checkpoint saving (**Continue** on Title).

---

## ▸ Extra Mechanism Added — PATH A: THE DOMINO PROTOCOL

### *"The Acoustic Resonance Cascade"* (`src/systems/DominoProtocol.ts`)

For the **OUT OF BOUNDS** Special Mechanism Challenge, we implemented **PATH A — THE DOMINO PROTOCOL**, interconnecting **three core gameplay systems** so that **one player action** (*Striking the Resonance Fork with Left-Click*) triggers **three connected cascading consequences** whose outcomes change depending on the situation:

```text
  [PLAYER ACTION: Strike Resonance Fork (LMB)]
                       │
      ┌────────────────┼────────────────┐
      ▼                ▼                ▼
[1. ENVIRONMENT]  [2. PSYCHE/VISION]  [3. ENTITY AI]
 Ballasts blow     -15%..-30%          < 6.5m: STUNS /
 out (7.5s dark)   Composure jolt +    EXPOSES Core (4.5-6.5s)
 & locked doors    6.5s Trans-Sight    > 6.5m: ALERTS stalker
 within 8m trip    (reveals both       via rebar echo ->
 open!             fear domains!)      AGGRESSIVE PURSUIT!
```

1. **System 1 — Environmental Power & Spatial Geometry (`SceneLoader` / `CollisionWorld`):**
   * Overloads nearby ceiling fluorescent ballasts into darkness (`7.5s` blackout, locked permanently during Stage 1's total blackout) and trips electromagnetic latches on locked doors within `8m`, reshaping escape routes.
2. **System 2 — Psychological Composure & Trans-Perspective Sight (`PerspectiveLayers` / `PostFX` / `PsycheHud`):**
   * Drains Composure (`-15%` / `-22%` / `-30%` by difficulty) and shakes the camera, while shattering the psychic barrier for `6.5s` (**Trans-Perspective Sight**) so GUY and GIRL briefly see across each other's domains.
   * **Low-Composure Situational Branch (`< 30%`):** Triggers a **Resonance Hallucination** with heavy camera jolt and phantom footsteps behind the player.
3. **System 3 — Entity Threat AI (`CurseAI.ts`):**
   * **Close Range (`< 6.5m`):** The harmonic shockwave disrupts `THE UNMARKED`, **stunning it for `4.5s`** (or exposing its Core for **`6.5s`** on Band 2 during the Final Encounter).
   * **Long Range / Dormant:** Structural rebar vibrations **alert `THE UNMARKED`** to sprint straight toward your pulse coordinates.

> **Why It Matters Strategically:** Every Fork strike is a deliberate gamble—you can sacrifice stealth and Composure to trip a locked door or stun a lunging stalker, or summon `THE UNMARKED` straight to your position in pitch darkness.

---

## ▸ Controls & Local Setup

### Controls
| Key | Action |
| :--- | :--- |
| **`WASD`** | Move (`Shift` to Sprint) |
| **`Space`** | Dodge |
| **`E`** | Pickup / Inspect / Open Door / Search Locker / Exorcise |
| **`C` (Hold)** | Open **Radial Hand Wheel** (hover to equip item) |
| **`Left-Click`** | Use currently equipped item (**Torch** / **Radio** / **Fork** / **Binding Paper**) |
| **`R`** | Switch Fork Band (`Band 1` ↔ `Band 2`, when Fork equipped) |
| **`Tab`** | Switch Perspective (`GUY` ↔ `GIRL`, once unlocked) |
| **`Esc`** | Full Game Pause & Settings |

### Run Locally
```bash
npm install
npm run dev      # Starts Vite dev server at http://localhost:5173
npm run build    # Runs tsc --noEmit && vite build
```
