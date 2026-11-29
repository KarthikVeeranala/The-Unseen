# THE UNSEEN: FIRST CONTACT — Official Game Design & Technical Documentation

**Genre:** 3D Third-Person Dual-Perspective Psychological Survival Horror  
**Engine & Stack:** Three.js • TypeScript • Web Audio API • Vite  
**Repository:** [https://github.com/KarthikVeeranala/The-Unseen](https://github.com/KarthikVeeranala/The-Unseen)  
**Hackathon:** OUT OF BOUNDS  

---

## 1. Executive Summary & Lore

**November 1998 — St. Jude Academy (Wing B).**  
After five o'clock, the hallway lights buzzed dead and every staircase sealed from the outside. Every student roster was cleared—except **Row Three**, crossed out in wet black ink.

Two strangers wake locked inside separate rooms of Wing B:
- **GUY** wakes alone on the cold floor of **Room 101** (*Fear of Abandonment*). His world is wide, ash-grey, and filled with dissolving acoustic echoes.
- **GIRL** wakes inside **Room 204** (*Fear of Claustrophobia*). Her world is compressed, crimson-lit, and stalked by red-eyed shadow watchers.

Neither can escape alone. Only by switching perspectives (`[TAB]`), tuning an analog radio to **87.3 MHz**, surviving total blackouts and **THE UNMARKED**'s jumpscares, and wielding the **Resonance Fork** can they bind and shatter the entity before the bell rings.

---

## 2. Characters & Dual-Perspective Architecture

| Character | Psychological Domain | Visual & Audio Signature | Exclusive Mechanics |
| :--- | :--- | :--- | :--- |
| **GUY** (`guy.glb`) | **Abandonment & Isolation** | Wide FOV, ash-grey desaturated fog, floating dust, dissolving grey `Idle` ash-echoes | Picks up **Flashlight**, **Resonance Fork**, **Room 102 Key**; hears Echo whispers |
| **GIRL** (`girl.glb`) | **Claustrophobia & Paranoia** | Tight compressed FOV, crimson vignette, CRT static snow, red-eyed shadow watchers | Picks up **Portable Radio**, tunes **87.3 MHz**, perceives **Crimson Ritual Seals** |
| **THE UNMARKED** (`curse.glb`) | **The Wing B Entity** | Horned silhouette, glowing core when stunned, phases through hallway bench barricades | Lurks until hallway entry; dead-flashlight **Jumpscare** + 3-strike / 0% Composure Game Over |

### Curse Closeup Jumpscare Sequence
When GUY's flashlight fails during the blackout scare—or when THE UNMARKED lands a melee ambush—the player is thrust into an animated multi-frame closeup jumpscare paired with a piercing shriek and a circular **Mash `[LMB]` / `[E]` to Break Free** struggle meter:

![THE UNMARKED Jumpscare Closeup](../public/assets/ui/curse_jumpscare_1.jpg)

---

## 3. Environment & Scene Layout (`School_Layout.glb`)

Wing B is modeled as a continuous, collision-verified 3D school wing with interactive doors, slamming lockers, flickering red emergency fixtures, wall clocks, and barricaded hallways:
- **Room 101:** GUY's starting classroom with desks, chairs, and **Flashlight** pickup.
- **Room 204:** GIRL's starting room with **Portable Radio** and doorway watchers.
- **AV & Records Room:** Houses the altered **Attendance Register** (`Row 03` scratched out, `87.3 MHz` etched in margin).
- **Hallway Lobby & Lockers:** Barricaded with stacked benches (which THE UNMARKED phases through); **Locker #2** conceals the **3 Binding Papers**.
- **Storage Room:** Houses the **Resonance Fork** (`fork.glb`) triggering the **Total Blackout Scare**.
- **Principal's Office & Room 102:** Houses **School Key 203** (`School_key_203.glb`) and the final exorcism arena.

---

## 4. Items & Inventory System (`[C]` Radial Wheel)

Players hold **`[C]`** to open the borderless icon-only **Radial Item Wheel** and press **`[LMB]`** to use the equipped item:

| Item | Asset / Icon | Gameplay Function |
| :--- | :--- | :--- |
| **Flashlight** | `Flashlight.glb` / `icon_torch.jpg` | Illuminates pitch-black rooms and total blackouts; flickers & dies before the first jumpscare |
| **Portable Radio** | `small_radio.glb` / `icon_radio.png` | Opens the Analog Tuner (`87.3 MHz`, drag or scroll wheel) to receive `UNKNOWN` transmissions |
| **Resonance Fork** | `fork.glb` / `icon_fork.png` | Triggers **The Domino Protocol**; stuns THE UNMARKED within `6.5m` |
| **Attendance Register** | `attendance_sheet.png` | Clue document revealing the scratched-out Row 03 and `87.3 MHz` frequency |
| **Binding Papers (×3)** | `binding_paper.png` / `icon_binding_paper.png` | Collected from Hallway Locker #2; place all 3 around the stunned Curse to lock it down |
| **Crimson Seal (×1)** | `crimson_seal.jpg` | Manifests once 3/3 Binding Papers lock down THE UNMARKED; apply to shatter & exorcise it |

![Attendance Register Clue](../public/assets/textures/attendance_sheet.png)
![Binding Paper](../public/assets/textures/binding_paper.png)
![Crimson Ritual Seal](../public/assets/textures/crimson_seal.jpg)

---

## 5. Signature Mechanism — The Domino Protocol

Striking the **Resonance Fork** (`[LMB]`) triggers **3 interconnected consequences** across **Environment Power**, **Player Psyche**, and **Curse AI**:

```
[Player Strikes Resonance Fork (LMB)]
   ├──► (1) ENVIRONMENT POWER: Blows nearby lights, triggers Total Blackout dips, unlocks electronic latches
   ├──► (2) PSYCHOLOGICAL COMPOSURE: Drains Composure (-22%) & grants 6.5s Trans-Perspective Sight
   └──► (3) ENTITY AI (Situation-Dependent):
           ├── If THE UNMARKED is < 6.5m ──► STUNS & EXPOSES CORE (allows placing Binding Papers)
           └── If THE UNMARKED is > 6.5m ──► ALERTS & ENRAGES IT to hunt your exact position
```

---

## 6. Boss Exorcism Loop (`CURSE_ENCOUNTER`)

1. **Stun:** Strike the **Resonance Fork** within `6.5m` of **THE UNMARKED**.
2. **Bind (3/3):** Equip **Binding Paper** and place **3 Binding Papers** around the stunned entity to lock it in place (`CURSE BOUND`).
3. **Exorcise (1/1):** Locking it down manifests **1 Crimson Ritual Seal**. Equip and apply it to trigger `Curse_Death`, the final `UNKNOWN` radio transmission, and **TO BE CONTINUED...**.

---

## 7. Difficulty Tiers

- **Faint Pulse** *(Easy)* — Slower Curse pursuit (`0.8x`), lighter composure drain (`0.75x`).
- **Cold Sweat** *(Medium — Default)* — Balanced psychological survival pacing (`1.0x`).
- **Row Three** *(Hard)* — Relentless pursuit (`1.25x`), severe composure drain (`1.3x`).
