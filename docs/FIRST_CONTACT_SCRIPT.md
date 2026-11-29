# THE UNSEEN — FIRST CONTACT: Playable Horror Script & Voice Cue Bible (~7–9 Min)

**Core Psychological Dynamic (Strangers Only — Never Exchange Names):**
* **GUY (`guy.glb`, `1.72m`)** — *Fear of Abandonment* | Coping Mask: **Anxious "Golden Retriever" Energy** (chaotic, fast-talking, nervous jokes & overly eager friendliness to keep people near — until true isolation cracks his voice into raw fear). Lens: **Emotional Echoes** (`Layer 1` — cold desolate slate-blue school, dissolving student afterimages).
* **GIRL (`girl.glb`, `1.66m`)** — *Fear of Attachment* | Coping Armor: **Ice-Cold Avoidance** (blunt, clipped, zero warmth, deeply guarded, irritated by nervous chatter; speaks only what keeps her alive). Lens: **Distorted Domain** (`Layer 2` — oppressive crimson fractures, doorway stalker silhouettes, hidden seals).
* **THE ANTAGONIST (`small_radio.glb` / `curse.glb`)** — Cold, unhurried, deeply intimate entity inside the copper wire. Dissects *both* their defenses aloud to split them apart.

**Companion AI & Natural Staging Note:**
* Whichever protagonist you are **not** controlling runs **`CompanionAI.ts`** (GUY shadows tighter at `~1.7–2.2m` with nervous glances; GIRL keeps a guarded `~2.4–3.2m` standoff sweeping intersections).
* When speaking dialogue, the AI partner reacts after a `0.25–0.45s` beat and blends **head/neck bone yaw (`±35°` clamp)** + slow damped shoulder-offset turn instead of robotic full-body snapping (unless `curse.glb` is within `8m`, where eyes lock onto the threat).

**Three Core Tools:**
* **Flashlight (`Flashlight.glb`)** — Placed on `Desk_00123` in `Room_101` with a **GTA-style glowing checkpoint marker**. GUY wakes in darkness, walks to the desk to equip the flashlight (`SpotLight` activates), triggering the collapse sequence.
* **Portable Radio (`small_radio.glb`)** — Found on `Room_204` teacher desk (`Teacher_Desk3`), carried permanently (`[Q]` power, `[T]` `87.3 MHz` dial, unprompted enemy transmissions).
* **Resonance Fork (`fork.glb`)** — Found on `Storage` worktable, equipped with **Tuning Collar (`Band 1–3`)** (`[R]` band, `[F]` pulse).

---

## BEAT 0 — Title / Intro
* **Backdrop:** Live 3D `Room_101` classroom diorama (`small_radio.glb`, `fork.glb`, `attendance_sheet.png`, drifting dust motes) with **`curse.glb` prowling** through the background shadows + distant *Daisy Bell* hum.
* **Card:** *"Two strangers wake inside an abandoned school. One fears being left alone; the other refuses to let anyone close."*

---

## SCENE 1A — `Room_101`: Awakening, Flashlight Marker & Collapse (`GUY` • ~75s)
* **Location:** `Room_101` (`Layer 1` — dim unlit slate-blue frost; student silhouettes flicker near desks).
* **Opening Spawn (`WakeUp` anim plays automatically):**
  * **`[guy_01_wake1]`** *(groggy, pushing up from cold tiles, rambling nervously to fill the dead room)*
    `"Okay... ow. Cold tiles. Why am I—hello? Guys? Did the bell ring and nobody woke me up— ...Wait. Where did everyone go?"`
  * **`[guy_02_wake2]`** *(checking dead phone, forcing a weak anxious joke)*
    `"Zero bars, no texts... ha, awesome. Look, if this is a senior prank, it's a terrible one—everyone's bags are still on the hooks! Hello?!"`
* **Primary Objective (`GTA-style Glowing Marker` on `Flashlight.glb` on `Desk_00123`):**
  * **Objective:** `Pick up the flashlight on the desk across Room 101`
  * *(Optional `[E]` Inspects):* Student Desk Echo -> **`[guy_03_desks]`** | Locked Door (`Door_South2`) -> **`[guy_04_door_locked]`**
  * Player walks into the glowing marker ring around `Desk_00123` -> presses `[E]` (or auto-equips at center) -> **`Flashlight.glb`** snaps to hand, **`SpotLight` clicks ON**, illuminating the room — and immediately air crushes down, tinnitus swells, walls blur dark -> **`Collapse` (`MDying`)** plays -> black fade (`1.8s`).
  * **`[guy_05_collapse]`** *(banter dies completely — breathless panic)*:
    `"Wait—what's wrong with the air—my chest—hey, who's standing outside the glass?! I can't—please, somebody—"`

---

## SCENE 1B — `Room_204`: Awakening & Daisy Bell Radio (`GIRL` • ~75s)
* **Location:** `Room_204` (`Layer 2` — cracked crimson light along chalkboard & window edges).
* **Opening (`WakeUp` anim plays on fade-in):**
  * **`[girl_01_wake1]`** *(pushes up cleanly, low sharp exhale, eyes sweeping exits)*
    `"Damn it... concrete floor. Stop spinning, focus. How did I black out in 204?"`
  * **`[girl_02_wake2]`** *(hearing `daisy_bell.ogg` from `small_radio.glb` on `Teacher_Desk3` — dry, irritated)*
    `"Are you serious right now... Who plays a dusty music box loop in an empty classroom?"`
* **Objective:** `Investigate the music coming from the teacher's desk`
* **Pick Up Radio (`[E]` -> `Interact` anim on `Teacher_Desk3`):**
  * **`[girl_03_pickup_radio]`** *(cold, suspicious)*:
    `"No power cable. Battery latch is rusted shut... and the casing's warm. Whatever this is, shut up."`
  * **Objective:** `Press [Q] to switch the Portable Radio OFF`
* **Power OFF (`[Q]`) -> Supernatural Shift:**
  * *Daisy Bell* cuts dead -> `0.9s` oppressive silence -> ceiling bulbs strobe -> crimson fractures flare across walls -> corridor latch snaps unlocked.
  * **`[girl_04_radio_off_shift]`** *(ice-cold resignation)*:
    `"...Perfect. Killed the noise and woke up whatever's behind the walls. Keep moving. Door's open."`
  * **Objective:** `Exit Room 204 into Hallway_Lobby (bypass corridor barricades via AV_Records)`

---

## SCENE 2 — `Hallway_Lobby`: Reunion of Strangers & Radio Ambush (~120s)
* **Unlocking `GUY`:** When GIRL enters Center `Hallway_Lobby`, a dull metal thud echoes from `Room_101`. Banner: **`[TAB] SWITCH UNLOCKED — Check Room 101`**.
* Player hits `[TAB]` -> GUY plays **`WakeUp`** in `Room_101`:
  * **`[guy_06_reunion_wake]`** *(scrambling up, breathless)*:
    `"Wait—I passed out? No, no, no, the latch clicked! Hey—was someone out there just rattling the door?!"`
* **Extended First Contact Dialogue (Strangers -> Golden Retriever vs. Ice Wall -> Radio Ambush):**
  *(Both collide near the 3 dynamic `Locker.glb` units placed by `SceneLoader` along the west `Hallway_Lobby` wall, flashlights raised across the corridor. Strictly nameless — `"you"` / `"hey"`.)*
  1. **`[girl_05_reunion_halt]`** *(flashlight leveled toward him; plays `LookAround`/`Idle` tense stance)*:
     `"Don't take another step. Keep both hands out where I can see them."`
  2. **`[guy_07_reunion_intro]`** *(takes a defensive half-step back — plays `HandsUp` if packed, else `Dodge`/`Idle` with rapid chaotic warmth)*:
     `"Whoa—hey, easy! I'm not armed, I barely even have a working ballpen! I just woke up locked in 101. Did everyone disappear on your side too?"`
  3. **`[girl_06_reunion_blocked]`** *(monotone cold, never drops beam)*:
     `"Hallway's barricaded with stacked benches. Every exit's jammed. And this dead radio started singing at me on its own. So unless you know who blocked the stairs, stay back."`
  4. **`[guy_08_reunion_together]`** *(trying an anxious joke to close the gap)*:
     `"Okay, look—two terrified strangers with cheap flashlights beats one terrified guy talking to walls, right? Clearly something messed up is going on, so... you and me, stick together, find the main gate?"`
  5. **`[girl_07_reunion_guarded]`** *(cutting him dead, zero patience)*:
     `"Stop grinning through your teeth. I don't know you, I don't trust strangers in pitch-black corridors, and I'm definitely not babysitting someone who cracks jokes when he's scared."`
  6. **`[guy_09_reunion_plea]`** *(nervous grin vanishes — raw Fear of Abandonment breaking out)*:
     `"Hey—look, I'm not trying to be funny! Something in 101 dropped me flat on the floor. You actually walk off and leave someone alone down here, you don't even know if I'll wake up next time—"`
  7. **`[girl_08_reunion_alone]`** *(turning toward North lockers, voice dropping dead cold)*:
     `"Everyone looks out for themselves here. Catch up or stay behind."`
* **THE TURNING POINT (Locker Slam + Unprompted Radio):**
  * **3D Event + SFX:** **CRACK-SLAM!** One of the dynamic `Locker.glb` instances along the west `Hallway_Lobby` wall plays its **`Locker_Open_Close`** slam animation + heavy metal `playLockerSlam()` right behind GUY (no need to bake into `School_Layout.glb`) -> `small_radio.glb` screeches ON by itself (`audio/radio_reunion_tx.wav`):
  * **`[antag_reunion_tx]`** *(unhurried, chillingly amused whisper through AM static)*:
    `"Look how loud he begs... just to keep someone standing beside him. ...And how fast you freeze the air so nobody gets close enough to leave. ...Keep pulling apart. Empty corridors love stray voices."`
  * **`[girl_09_reunion_truce]`** *(radio cuts to hiss; she turns her head/shoulders back slightly — strictly tactical)*:
     `"...It wants us separated. Fine. Walk two steps ahead in my flashlight cone. Don't wander off, and stop talking unless something moves."`
  * **`[guy_10_reunion_deal]`** *(exhale of relief, eager whisper)*:
     `"Wait—really? Yes, okay! Silent mode, totally zip-lipped—right inside your light."`
* **Unlocked:** Full Co-op **`[TAB]` Perspective Switching** (`2.5s` cooldown + `CompanionAI` active).

---

## SCENE 3 — Sound Lure -> `AV_Records` & First Sighting (~120s)
* **Trigger:** Distorted tape-whir & heavy scrape echoes behind `AV_Records` (`Door_South3`).
* **Objective:** **`Investigate the strange sound coming from AV & Records`**
  * **`[bark_girl_lure]`**: `"Did you hear that? Tape reel scraping inside AV & Records. Eyes sharp."`
* **Dual-Fear Room Shift (`[TAB]` Contrast):**
  * **GUY (`Layer 1`):** Desolate blue mist; clerk ghosts dissolve over `Archive_Worktable`.
    * **`[guy_11_av_echo]`**: `"Whoa—don't blink, they were sitting right at that desk three seconds ago! Whoever worked here was frantically erasing something from the register..."`
    * **`[echo_av]`** *(ghostly whisper)*: `"Cross out row three... if his name stays on paper, he never leaves the hall..."`
  * **GIRL (`Layer 2`):** Crimson wall fractures + `87.3 MHz` scratched into desk + `CRT_TV` snow.
* **Horrific Near-Miss:** Inspecting `attendance_sheet.png` reveals Row 03 scratched black; **`curse.glb` silently glides past the glass door outside!**
  * **`[bark_girl_doorway_shadow]`** *(hushed choke)*: `"Don't breathe... outside the glass. Something tall just crossed the corridor."`
* **Radio Puzzle (`[T]` Dial -> `87.3 MHz` -> `audio/radio_clue_873.wav`):**
  * **`[antag_clue_873]`**: `"Class two-B... attendance altered... name torn out. ...Look at the storage bench west of the hall... the steel fork still remembers his frequency."`

---

## SCENE 4 — `Storage`: Resonance Fork & Blackout Scare (~75s)
* **Objective:** `Investigate Storage (West hall) — Recover the Resonance Fork`
* **Grab `fork.glb` (`Flashlight_Table`):**
  * **`[guy_12_fork_pickup]`** *(trying a weak nervous quip)*: `"Okay, antique tuning fork next to a dead flashlight... please tell me this actually hits ghosts and isn't just fancy cutlery."`
* **Blackout Scare:** Ceiling light **blows out** (`intensity -> 0`), slow heavy footsteps (`Curse_Stalk`) stalk outside, hall `Locker.glb` doors rattle!
  * **`[bark_girl_blackout]`**: `"Light's dead. Shut up and back away from the door—it's right outside!"`

---

## SCENE 5 — Dual-Fear Horror Puzzle: Hunting & Manifesting `THE UNMARKED` (~180s)
### Stage 1 — Follow 3 Erased Echoes (`Must Use GUY`)
* Only GUY sees **3 trembling cyan echoes** (`Storage` -> `Hallway_Lobby` -> `Principal_Office`). Touching each triggers an echo whisper and spawns `THE UNMARKED` behind GUY, forcing sprint/swap pressure.
  * **`[echo_01]`**: `"They locked the classroom... I banged until my knuckles bled..."`
  * **`[echo_02]`**: `"Footsteps outside... nobody opened the latch..."`
  * **`[echo_03]`**: `"Room one-oh-two... second band on the fork... unbind the register..."`
  * **`[bark_guy_echo_chill]`**: `"Cold—god, my collar's freezing—don't turn around, it's standing right behind my shoulder!"`
* **Reward (3rd Echo in `Principal_Office`):** Unlocks **`Collar Band 2`** + **`School_key_203.glb`** (`Room_102`).

### Stage 2 — Shatter 3 Crimson Seals (`Must Use GIRL`)
* Inside `Room_102`, only GIRL sees **3 Crimson Ritual Seals**. Pulsing `Resonance Fork` (`[R]` Band 2 + `[F]`) triggers violent lunges (`Curse_Attack`), demanding GIRL evasion and GUY blindspot callouts:
  * **`[bark_girl_seal_sight]`**: `"The walls are bleeding sigils. Watch the desks—I'm tuning Band Two."`
  * **`[bark_girl_seal_strain]`**: `"One seal cracked—brace yourself, it's lunging!"`
  * **`[bark_guy_blindspot]`**: `"Left flank! Behind the chalkboard—move, move!"`

---

## SCENE 6 — Binding `THE UNMARKED` & Cliffhanger (~60s)
1. **Exorcism (`Curse_Exposed` -> `[B]` / `[E]` `binding_paper.png`):**
   * **`[bark_girl_core_open]`**: `"Its chest is split open—burn the binding sheet now!"`
2. **Aftermath (`Curse_Death` collapses `THE UNMARKED`):**
   * **`[guy_13_relief]`** *(shaky breathless half-laugh)*: `"Wait... did we—is it actually gone? Hey, tell me that counted as teamwork, even a little—"`
3. **Final Radio Twist (`2s` later -> `audio/radio_ending_tx.wav`):**
   * **`[antag_ending_tx]`**: `"You held onto each other in one shallow room... well done. ...Too bad the basement staircase just unlocked behind you."`
   * **End Card:** `"FIRST CONTACT COMPLETE"`

---

## Randomized Reactive Bark Pools (Non-Repetitive Playback via `BarkManager`)
No situation repeats the same line back-to-back — each trigger draws randomly without immediate repeat:

* **Hurt / Hit (`GUY` — `3` variants):**
  * **`[bark_guy_hurt_1]`**: `"Gah—damn it! Watch the arms! I'm okay, I'm still here!"`
  * **`[bark_guy_hurt_2]`**: `"Ow—shit, that ripped my sleeve—back up, back up!"`
  * **`[bark_guy_hurt_3]`**: `"Nngh—okay, felt that in my ribs... not letting go, keep moving!"`
* **Hurt / Hit (`GIRL` — `3` variants):**
  * **`[bark_girl_hurt_1]`**: `"Tch—stay back! That barely grazed me."`
  * **`[bark_girl_hurt_2]`**: `"Ngh—don't hover. Focus on the room, not me."`
  * **`[bark_girl_hurt_3]`**: `"Damn it... keep your beam on it, I'm fine."`
* **Close-Scrape Dodge (`[Shift]` near `THE UNMARKED` — `2` variants each):**
  * **`[bark_guy_dodge_1]`**: `"Whoa—too close! Half an inch from my face!"`
  * **`[bark_guy_dodge_2]`**: `"Ha—missed me! Okay, please stop rushing me like that!"`
  * **`[bark_girl_dodge_1]`**: `"Slow. Keep missing."`
  * **`[bark_girl_dodge_2]`**: `"Not fast enough—move while it recovers."`
* **Stalking Proximity (`curse.glb < 7m` — `2` variants each):**
  * **`[bark_guy_curse_near_1]`**: `"Hey—breathing... do you hear wet breathing right behind that pillar?"`
  * **`[bark_guy_curse_near_2]`**: `"My flashlight's flickering—it's close, please tell me you see it too!"`
  * **`[bark_girl_curse_near_1]`**: `"Footsteps stopped dead. It's waiting at the corner—quiet."`
  * **`[bark_girl_curse_near_2]`**: `"Air just dropped freezing. Hand off the switch, keep moving."`
* **`[TAB]` Perspective Swap Handover (`2` variants each, rare cooldown `>= 18s`):**
  * **`[bark_guy_swap_1]`**: `"Okay, my turn—don't walk out of earshot!"`
  * **`[bark_guy_swap_2]`**: `"Got it, I'm on point—stay right behind me."`
  * **`[bark_girl_swap_1]`**: `"Step aside. Follow my beam."`
  * **`[bark_girl_swap_2]`**: `"Stay close behind my shoulder. Say nothing."`
