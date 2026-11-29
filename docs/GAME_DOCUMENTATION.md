# THE UNSEEN: FIRST CONTACT — Official Game Documentation

**Genre:** 3D Third-Person Dual-Perspective Psychological Survival Horror  
**Stack:** Three.js • TypeScript • Web Audio API • Vite  
**GitHub:** [https://github.com/KarthikVeeranala/The-Unseen](https://github.com/KarthikVeeranala/The-Unseen)  
**Live Demo:** [https://karthikveeranala.github.io/The-Unseen/](https://karthikveeranala.github.io/The-Unseen/)  

---

## 1. Game Lore — November 1998, St. Jude Academy (Wing B)

> *"After five o'clock, the hallway lights buzzed dead and every staircase sealed from the outside. Every student roster was cleared—except Row Three, crossed out in wet black ink."*

In the abandoned Wing B of St. Jude Academy, two strangers wake separated behind locked classroom doors—each wearing an electronic collar tuned to an anomalous broadcast at **87.3 MHz**. A voice on the dead intercom calls itself only **UNKNOWN**, reminding them that *"if his name stays off paper, the bell never rings."*

To survive the night, **GUY** and **GIRL** must bridge two incompatible psychological realities: one sees the hollow ash-grey echoes left behind by vanished students; the other sees the suffocating crimson paranoia of whatever erased them—**THE UNMARKED**.

---

## 2. Characters & Dual-Perspective Profiles

| Character | Image | Domain & Role |
| :--- | :---: | :--- |
| **GUY** (`guy.glb`) | ![GUY](file:///C:/Users/bhupa/.gemini/antigravity/brain/5f22b550-f226-4cde-a0aa-538c3ac4d42c/guy_horror_perspective_1795949370460.jpg) | **Fear of Abandonment & Isolation.** Wide ash-grey fog, floating dust, dissolving grey `Idle` echoes. Picks up **Flashlight**, **Resonance Fork**, and **Room 102 Key**. |
| **GIRL** (`girl.glb`) | ![GIRL](file:///C:/Users/bhupa/.gemini/antigravity/brain/5f22b550-f226-4cde-a0aa-538c3ac4d42c/girl_horror_perspective_1795949373383.jpg) | **Fear of Claustrophobia & Paranoia.** Compressed FOV, crimson vignette, CRT snow, red-eyed doorway watchers. Picks up **Portable Radio**, tunes **87.3 MHz**, perceives **Crimson Seals**. |
| **THE UNMARKED** (`curse.glb`) | ![THE UNMARKED](file:///C:/Users/bhupa/.gemini/antigravity/brain/5f22b550-f226-4cde-a0aa-538c3ac4d42c/curse_jumpscare_closeup_1795966069773.jpg) | **The Wing B Entity.** Lurks until the player enters `Hallway_Lobby`, then hunts and phases through hallway bench barricades. 3 Jumpscares or 0% Composure = Game Over. |

---

## 3. Items & Assets (`[C]` Radial Wheel)

- **Flashlight (`Flashlight.glb` / `icon_torch.jpg`):** Illuminates pitch-black rooms and Total Blackout; fails before the first jumpscare.
- **Portable Radio (`small_radio.glb` / `icon_radio.png`):** Analog tuner (drag or scroll wheel to `87.3 MHz`) to receive `UNKNOWN` transmissions.
- **Resonance Fork (`fork.glb` / `icon_fork.png`):** Triggers **The Domino Protocol**; stuns THE UNMARKED within `6.5m` or alerts it from afar.
- **Attendance Register (`attendance_sheet.png`):** Reveals Row 03 scratched out and `87.3 MHz` etched in the margin.
- **Binding Papers (×3) (`binding_paper.png` / `icon_binding_paper.png`):** Hidden inside **Hallway Locker #2**; place all 3 around the stunned Curse to lock it down.
- **Crimson Ritual Seal (×1) (`crimson_seal.jpg`):** Manifests once 3/3 Binding Papers bind THE UNMARKED; apply to shatter & exorcise it.

---

## 4. Core Game Mechanics & Special Mechanism — The Domino Protocol

### Core Mechanics
1. **Dual-Perspective Switching (`[TAB]`):** Instant `0.25s` swap with first-time tutorial and no repeated voicelines.
2. **Total Blackout Scare:** Shuts off all room lights AND red flickering emergency fixtures, leaving only the player's Torch and loud phantom footsteps before the animated dead-flashlight Jumpscare (**Mash `[LMB]` / `[E]`**).
3. **3-Step Boss Exorcism:** Stun with **Resonance Fork** → Place **3 Binding Papers** → Manifest & apply **1 Crimson Seal** → `Curse_Death` → `UNKNOWN` radio → **TO BE CONTINUED...**

### Special Mechanism: The Domino Protocol
One action—striking the **Resonance Fork (`[LMB]`)**—simultaneously cascades across three interconnected systems:
1. **Environment Power:** Blows nearby lights and trips electronic door latches.
2. **Psychological Composure:** Drains `-22%` Composure while granting `6.5s` Trans-Perspective Sight.
3. **Situation-Dependent Entity AI:** Stuns & exposes THE UNMARKED if `< 6.5m`, or alerts & enrages it to hunt your exact position if `> 6.5m`.
