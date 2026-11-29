import * as THREE from 'three';
import { CharacterController } from '../engine/CharacterController';
import { PerspectiveLayers } from '../engine/PerspectiveLayers';
import { LoadedSchoolEnvironment } from '../engine/SceneLoader';
import { AudioManager } from '../systems/AudioManager';
import { CompanionAI } from '../systems/CompanionAI';
import { RadioSystem } from '../systems/RadioSystem';
import { StoryPhase } from '../types/game';
import { PsycheHud } from '../ui/PsycheHud';
import { StoryModals } from '../ui/StoryModals';

export class FirstContactDirector {
  public phase: StoryPhase = 'TITLE';
  public tabSwitchUnlocked = false;
  private deskEchoTriggered = false;
  private doorLockedLinePlayed = false;
  private room204SequenceStarted = false;
  private reunionTriggered = false;
  private avEnteredTriggered = false;
  private avGuyEchoPlayed = false;
  private sheetInspected = false;
  private curseFlybyTimer = 0;
  private curseFlybyActive = false;
  private forkPickedUp = false;
  private runToken = 0;

  private fadeEl: HTMLDivElement;

  public constructor(
    private characters: CharacterController,
    private companion: CompanionAI,
    private audio: AudioManager,
    private radio: RadioSystem,
    private hud: PsycheHud,
    private modals: StoryModals,
    private perspectives: PerspectiveLayers,
    private getEnv: () => LoadedSchoolEnvironment | null,
    private setCameraAim: (yaw: number, pitch: number) => void,
    private getCamera: () => THREE.PerspectiveCamera,
    private onTriggerJolt?: (amount: number) => void
  ) {
    this.fadeEl = document.createElement('div');
    this.fadeEl.className = 'scene-fade-overlay hidden';
    document.body.appendChild(this.fadeEl);
  }

  public async beginStory(): Promise<void> {
    this.runToken++;
    const token = this.runToken;
    this.phase = 'GUY_ROOM_EXPLORE';
    this.tabSwitchUnlocked = false;
    this.deskEchoTriggered = false;
    this.doorLockedLinePlayed = false;
    this.room204SequenceStarted = false;
    this.reunionTriggered = false;
    this.avEnteredTriggered = false;
    this.avGuyEchoPlayed = false;
    this.sheetInspected = false;
    this.curseFlybyActive = false;
    this.forkPickedUp = false;

    this.radio.reset();
    this.modals.reset();
    this.audio.stopDaisyLoop();

    const env = this.getEnv();
    const actors = this.characters.actors;
    if (!env || !actors) return;

    // Reset props & restore school ceiling lights cleanly on fresh run
    if (env.flashlight) env.flashlight.visible = true;
    if (env.resonanceFork) env.resonanceFork.visible = true;
    if (env.attendanceBeacon) env.attendanceBeacon.visible = false;
    if (env.forkBeacon) env.forkBeacon.visible = false;
    if (env.curseActor) env.curseActor.root.visible = false;
    for (const pt of env.roomLights) {
      pt.intensity = (pt.userData.baseIntensity as number | undefined) ?? pt.intensity;
    }

    // Lock room doors initially according to story flow
    this.setDoorLocked(env, 'Door_North2', true);
    this.setDoorLocked(env, 'Door_South2', true);
    this.setDoorLocked(env, 'Door_North6', true);
    this.setDoorLocked(env, 'Door_South6', true);
    this.setDoorLocked(env, 'Door_North3', true);
    this.setDoorLocked(env, 'Door_South3', true);
    this.setDoorLocked(env, 'Door_North', true);
    this.setDoorLocked(env, 'Door_South', true);

    // Stage GUY inside Room_101 facing Desk_00123 with flashlight OFF
    const guy = actors.guy;
    const girl = actors.girl;
    guy.position.set(9.1, 0, 11.25);
    guy.yaw = -0.52;
    guy.root.rotation.y = guy.yaw;
    guy.flashlightEnabled = false;
    guy.inventory = { flashlight: false, radio: false, fork: false, key203: false, bindingPaper: false };
    guy.composure = 0.88;

    // Stage GIRL offline inside Room_204 until cut
    girl.position.set(9.2, 0, -9.2);
    girl.yaw = -2.52;
    girl.root.rotation.y = girl.yaw;
    girl.flashlightEnabled = false;
    girl.root.visible = false;
    girl.inventory = { flashlight: true, radio: false, fork: false, key203: false, bindingPaper: false };
    girl.composure = 0.94;

    this.characters.activeId = 'guy';
    this.characters.setVisible(false);
    guy.root.visible = true;
    this.perspectives.apply('guy', guy.flashlightSpot, this.getCamera());
    this.setCameraAim(guy.yaw, -0.05);
    this.characters.snapCameraBehindActive(this.getCamera(), guy.yaw, -0.05);

    this.hud.setVisible(false);
    this.hud.setInteractPrompt(null);

    // Story Prologue black screen before waking in Room 101
    await this.modals.playPrologueCard(() => token === this.runToken);
    if (token !== this.runToken) return;

    this.hud.setVisible(true);
    this.hud.setCharacter('guy');
    this.hud.setComposure(guy.composure);
    this.hud.setInventory(guy.inventory);
    this.hud.setSwitchStatus('guy', 0, false);
    this.hud.setObjective(
      'Pick up the flashlight on the desk across Room 101',
      'someone left row three blank in the register'
    );
    this.hud.setActionHint('WASD MOVE • [E] PICKUP / INTERACT • [ESC] MENU');

    // Let GUY stand up completely before speaking, with a natural beat between lines
    this.characters.playOneShot(guy, 'WakeUp', 1.65, 1.15);
    await this.waitMs(1850);
    if (token !== this.runToken || this.phase !== 'GUY_ROOM_EXPLORE') return;

    await this.audio.playVoice(
      '/assets/audio/voices/guy_01_wake1.wav',
      'GUY',
      "Okay... ow. Cold tiles. Why am I—hello? Guys? Did the bell ring and nobody woke me up— ...Wait. Where did everyone go?"
    );
    if (token !== this.runToken || this.phase !== 'GUY_ROOM_EXPLORE') return;

    await this.waitMs(1350);
    if (token !== this.runToken || this.phase !== 'GUY_ROOM_EXPLORE') return;

    await this.audio.playVoice(
      '/assets/audio/voices/guy_02_wake2.wav',
      'GUY',
      "Zero bars, no texts... ha, awesome. Look, if this is a senior prank, it's a terrible one—everyone's bags are still on the hooks! Hello?!"
    );
  }

  public onPerspectiveChanged(): void {
    const active = this.characters.getActive();
    if (!active) return;
    this.perspectives.apply(active.id, active.flashlightSpot, this.getCamera());
    // In AV_Records, switching to GUY for the first time triggers his echo sighting line
    if (
      this.phase === 'COOP_RECORDS_CLUE' &&
      active.id === 'guy' &&
      !this.avGuyEchoPlayed &&
      active.position.x < -4.4 &&
      Math.abs(active.position.z) < 4.5
    ) {
      this.avGuyEchoPlayed = true;
      void this.playAvRecordsEchoLines();
    }
  }

  public async onRadioDialTrigger(): Promise<void> {
    if (this.phase !== 'COOP_RECORDS_CLUE' && this.phase !== 'STORAGE_FORK_DISCOVERY') return;
    const actors = this.characters.actors;
    if (!actors || (!actors.guy.inventory.radio && !actors.girl.inventory.radio)) return;

    if (this.modals.isOpen()) {
      this.modals.closeDial();
      return;
    }

    const token = this.runToken;
    this.modals.openDial(() => {
      if (token !== this.runToken) return;
      void this.onTunedTo873MHz();
    });
  }

  private async onTunedTo873MHz(): Promise<void> {
    if (this.phase !== 'COOP_RECORDS_CLUE') return;
    const token = this.runToken;
    const env = this.getEnv();
    if (env) {
      this.setDoorLocked(env, 'Door_North', false);
      this.setDoorLocked(env, 'Door_South', false);
    }

    await this.waitMs(650);
    if (token !== this.runToken) return;

    await this.audio.playVoice(
      '/assets/audio/radio_clue_873.wav',
      'ANTAGONIST',
      "Class two-B... attendance altered... name torn out. ...Look at the storage bench west of the hall... the steel fork still remembers his frequency."
    );
    if (token !== this.runToken) return;

    await this.waitMs(850);
    if (token !== this.runToken) return;

    this.phase = 'STORAGE_FORK_DISCOVERY';
    this.hud.setObjective(
      'Investigate Storage (West Hall) — Recover the Resonance Fork',
      'the steel fork still remembers his frequency'
    );
    this.hud.setActionHint('[TAB] SWITCH • [E] PICKUP FORK / DOOR • [F] LIGHT • [SPACE] DODGE');
  }

  public async onInteract(): Promise<boolean> {
    if (this.modals.isOpen()) {
      this.modals.closeSheet();
      return true;
    }

    const env = this.getEnv();
    const active = this.characters.getActive();
    if (!env || !active) return false;

    // Scene 1A: GUY interacts inside Room_101
    if (this.phase === 'GUY_ROOM_EXPLORE' && active.id === 'guy') {
      if (env.flashlight && env.flashlight.visible) {
        const fPos = env.flashlight.position;
        if (Math.hypot(fPos.x - active.position.x, fPos.z - active.position.z) < 2.4) {
          await this.triggerGuyFlashlightCollapse(env);
          return true;
        }
      }

      if (!this.deskEchoTriggered && Math.hypot(11.6 - active.position.x, 9.2 - active.position.z) < 2.8) {
        this.deskEchoTriggered = true;
        this.characters.playOneShot(active, 'Interact', 0.8);
        this.audio.playPaperSfx();
        await this.waitMs(450);
        void this.audio.playVoice(
          '/assets/audio/voices/guy_03_desks.wav',
          'GUY',
          "Whoa—hey, hang on, did you just—gone. Notebooks open, pens uncapped... everyone left mid-sentence. What even happened here?"
        );
        return true;
      }
    }

    // Scene 1B: GIRL picks up small_radio.glb on Teacher_Desk3 in Room_204
    if (this.phase === 'GIRL_WAKE_RADIO' && active.id === 'girl' && !this.radio.pickedUp) {
      if (active.position.distanceTo(this.radio.propPosition) < 2.5) {
        this.characters.playOneShot(active, 'Interact', 0.85);
        this.radio.pickUp();
        active.inventory.radio = true;
        this.hud.setInventory(active.inventory);
        this.audio.playPaperSfx();
        this.hud.setObjective('Press [Q] to switch the Portable Radio OFF', 'the casing is warm');
        this.hud.setActionHint('[Q] RADIO POWER • WASD MOVE • [E] DOOR');
        await this.waitMs(450);
        void this.audio.playVoice(
          '/assets/audio/voices/girl_03_pickup_radio.wav',
          'GIRL',
          "No power cable. Battery latch is rusted shut... and the casing's warm. Whatever this is, shut up."
        );
        return true;
      }
    }

    // Scene 3: Inspect Attendance Register on Archive_Worktable in AV_Records
    if (this.phase === 'COOP_RECORDS_CLUE' && env.attendanceRegister) {
      const regPos = env.attendanceRegister.position;
      if (Math.hypot(regPos.x - active.position.x, regPos.z - active.position.z) < 2.6) {
        this.characters.playOneShot(active, 'Interact', 0.75);
        const token = this.runToken;
        this.modals.openSheet(() => {
          if (token !== this.runToken) return;
          if (!this.sheetInspected) {
            this.sheetInspected = true;
            void this.triggerCurseDoorwaySighting(env);
          }
        });
        return true;
      }
    }

    // Scene 4: Grab Resonance Fork (fork.glb) on Flashlight_Table inside Storage
    if (this.phase === 'STORAGE_FORK_DISCOVERY' && !this.forkPickedUp && env.resonanceFork) {
      const fkPos = env.resonanceFork.position;
      if (Math.hypot(fkPos.x - active.position.x, fkPos.z - active.position.z) < 2.5) {
        await this.triggerForkPickupAndBlackout(env);
        return true;
      }
    }

    // Door interactions (including locked feedback)
    let bestDoor = null as typeof env.doors[number] | null;
    let bestDist = 3.0;
    for (const d of env.doors) {
      const dist = Math.hypot(d.position.x - active.position.x, d.position.z - active.position.z);
      if (dist < bestDist) {
        bestDist = dist;
        bestDoor = d;
      }
    }
    if (bestDoor) {
      this.characters.playOneShot(active, 'Interact', 0.55);
      if (bestDoor.locked) {
        this.audio.playDoorRattle();
        this.hud.setActionHint(`${bestDoor.id} -> LOCKED • ${bestDoor.lockReason ?? 'SEALED'}`);
        if (this.phase === 'GUY_ROOM_EXPLORE' && !this.doorLockedLinePlayed) {
          this.doorLockedLinePlayed = true;
          await this.waitMs(550);
          void this.audio.playVoice(
            '/assets/audio/voices/guy_04_door_locked.wav',
            'GUY',
            "Locked. Of course it's locked. Hey! Outside! If somebody bolted 101 as a joke, it's not funny anymore—don't leave me stuck in here!"
          );
        }
      } else {
        bestDoor.toggle();
        this.audio.playDoorSound(bestDoor.isOpen);
        this.hud.setActionHint(
          `${bestDoor.id} -> ${bestDoor.isOpen ? 'OPEN' : 'CLOSED'} • WASD • [E] DOOR • [F] LIGHT`
        );
      }
      return true;
    }

    return false;
  }

  public async onRadioPowerToggle(): Promise<void> {
    if (this.phase !== 'GIRL_WAKE_RADIO' || !this.radio.pickedUp) return;
    const token = this.runToken;
    const on = this.radio.togglePower(this.audio);
    if (on) return;

    // [Q] OFF -> Dead Silence -> Supernatural Flicker -> Door_North6 Unlocks!
    this.phase = 'GIRL_TO_HALLWAY';
    const girl = this.characters.getActive();
    if (girl) {
      girl.composure = 0.68;
      this.hud.setComposure(girl.composure);
    }
    this.hud.setObjective('Wait...', 'something moved in the corridor');

    await this.waitMs(1150);
    if (token !== this.runToken) return;

    this.audio.playSfx('/assets/audio/oga_horror_horror_sfx/horror_effect1.wav', 0.48, 0.95);
    const env = this.getEnv();
    if (env) {
      this.setDoorLocked(env, 'Door_North6', false);
      this.setDoorLocked(env, 'Door_South6', false);
    }

    await this.waitMs(650);
    if (token !== this.runToken) return;

    this.hud.setObjective(
      'Exit Room 204 into Hallway_Lobby',
      'latch snapped open from the outside'
    );
    this.hud.setActionHint('[E] OPEN Door_North6 • WASD MOVE • [Q] RADIO');
    await this.audio.playVoice(
      '/assets/audio/voices/girl_04_radio_off_shift.wav',
      'GIRL',
      "...Perfect. Killed the noise and woke up whatever's behind the walls. Keep moving. Door's open."
    );
  }

  public async handleTabSwitch(): Promise<boolean> {
    if (!this.tabSwitchUnlocked) return false;
    const actors = this.characters.actors;
    const env = this.getEnv();
    if (!actors || !env) return false;

    if (this.phase === 'SWITCH_TO_GUY_UNLOCKED') {
      const token = this.runToken;
      this.phase = 'GUY_EXIT_TO_HALLWAY';

      this.setDoorLocked(env, 'Door_North2', false);
      this.setDoorLocked(env, 'Door_South2', false);

      actors.guy.root.visible = true;
      actors.guy.flashlightEnabled = true;
      actors.guy.inventory.flashlight = true;
      actors.guy.composure = 0.62;
      actors.guy.yaw = -Math.PI * 0.5;
      this.characters.activeId = 'guy';
      this.perspectives.apply('guy', actors.guy.flashlightSpot, this.getCamera());
      this.setCameraAim(actors.guy.yaw, -0.05);
      this.characters.snapCameraBehindActive(this.getCamera(), actors.guy.yaw, -0.05);

      this.hud.setCharacter('guy');
      this.hud.setComposure(actors.guy.composure);
      this.hud.setInventory(actors.guy.inventory);
      this.hud.setSwitchStatus('guy', 2.5, true);
      this.hud.setObjective(
        'Exit Room 101 through the south door into Hallway_Lobby',
        'someone is moving near the lockers'
      );
      this.hud.setActionHint('[E] OPEN Door_South2 • WASD MOVE • [TAB] SWITCH');

      this.characters.playOneShot(actors.guy, 'WakeUp', 1.6, 1.15);
      await this.waitMs(1750);
      if (token !== this.runToken) return true;

      void this.audio.playVoice(
        '/assets/audio/voices/guy_06_reunion_wake.wav',
        'GUY',
        "Wait—I passed out? No, no, no, the latch clicked! Hey—was someone out there just rattling the door?!"
      );
      return true;
    }

    return true;
  }

  public update(elapsed: number, dt = 0.016): void {
    const active = this.characters.getActive();
    const env = this.getEnv();
    if (!active || !env) return;

    const camForward = new THREE.Vector3();
    this.getCamera().getWorldDirection(camForward);
    this.perspectives.update(elapsed, active.position, camForward);

    this.radio.update(
      elapsed,
      this.phase === 'GIRL_WAKE_RADIO' && active.id === 'girl',
      active.position,
      this.audio
    );

    // Pulse Scene 3 & Scene 4 beacons subtly
    if (env.attendanceBeacon) {
      env.attendanceBeacon.visible = this.phase === 'COOP_RECORDS_CLUE' && !this.sheetInspected;
      this.animateBeacon(env.attendanceBeacon, elapsed, dt);
    }
    if (env.forkBeacon) {
      env.forkBeacon.visible = this.phase === 'STORAGE_FORK_DISCOVERY' && !this.forkPickedUp;
      this.animateBeacon(env.forkBeacon, elapsed, dt);
    }

    // Scene 3 doorway glide for curse.glb outside AV_Records glass doors
    if (env.curseActor) {
      env.curseActor.mixer.update(dt);
      if (this.curseFlybyActive) {
        this.curseFlybyTimer += dt;
        const t = this.curseFlybyTimer / 2.6;
        if (t >= 1) {
          this.curseFlybyActive = false;
          env.curseActor.root.visible = false;
        } else {
          env.curseActor.root.position.set(-2.95, 0, -1.7 + t * 5.6);
          env.curseActor.root.rotation.y = 0;
        }
      }
    }

    // Update contextual "[E] to pickup / interact" reticle prompt
    this.updateContextualPrompt(active, env);

    // Trigger Room 101 switch unlock once GIRL exits Room 204 into main corridor
    if (this.phase === 'GIRL_TO_HALLWAY' && active.id === 'girl') {
      if (active.position.x < 3.6 && active.position.z > -5.2) {
        this.phase = 'SWITCH_TO_GUY_UNLOCKED';
        this.tabSwitchUnlocked = true;
        this.audio.playDoorRattle();
        this.hud.setSwitchStatus('girl', 0, true);
        this.hud.setObjective(
          '[TAB] Switch Unlocked — Check Room 101',
          'a metal latch rattled down the hall'
        );
        this.hud.setActionHint('PRESS [TAB] TO SWITCH TO GUY IN ROOM 101');
      }
    }

    // Trigger Scene 2 Hallway Reunion once GUY exits Door_South2 into central Hallway_Lobby
    if (this.phase === 'GUY_EXIT_TO_HALLWAY' && !this.reunionTriggered && active.id === 'guy') {
      if (active.position.x < 3.5 && active.position.z < 7.8) {
        this.reunionTriggered = true;
        void this.playHallwayReunion(env);
      }
    }

    // Trigger Scene 3 inside AV_Records when entering past Door_South3/Door_North3
    if (this.phase === 'COOP_RECORDS_CLUE' && !this.avEnteredTriggered) {
      if (active.position.x < -4.5 && Math.abs(active.position.z) < 4.3) {
        this.avEnteredTriggered = true;
        this.hud.setObjective(
          'Inspect the Attendance Register on the worktable (use [TAB] to compare views)',
          'someone altered row three'
        );
        if (active.id === 'guy' && !this.avGuyEchoPlayed) {
          this.avGuyEchoPlayed = true;
          void this.playAvRecordsEchoLines();
        }
      }
    }
  }

  private animateBeacon(beacon: THREE.Group, elapsed: number, dt: number): void {
    if (!beacon.visible) return;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.8);
    const ring = beacon.getObjectByName('beacon_ring') as THREE.Mesh | undefined;
    if (ring) {
      const s = 0.96 + pulse * 0.08;
      ring.scale.set(s, s, 1);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.28 + pulse * 0.24;
    }
    const pin = beacon.getObjectByName('beacon_pin');
    if (pin) {
      pin.rotation.y += dt * 1.6;
      const baseY = (pin.userData.baseY as number | undefined) ?? 1.05;
      pin.position.y = baseY + Math.sin(elapsed * 2.8) * 0.025;
    }
  }

  private updateContextualPrompt(
    active: { id: string; position: THREE.Vector3 },
    env: LoadedSchoolEnvironment
  ): void {
    if (this.modals.isOpen() || this.phase === 'GUY_COLLAPSING') {
      this.hud.setInteractPrompt(null);
      return;
    }

    const cam = this.getCamera();
    const camDir = new THREE.Vector3();
    cam.getWorldDirection(camDir);
    camDir.y = 0;
    camDir.normalize();

    const isLookingNear = (pos: { x: number; z: number }, maxDist: number, minDot = 0.2): boolean => {
      const dx = pos.x - active.position.x;
      const dz = pos.z - active.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > maxDist) return false;
      if (dist < 1.1) return true;
      const dot = (dx / dist) * camDir.x + (dz / dist) * camDir.z;
      return dot >= minDot;
    };

    if (this.phase === 'GUY_ROOM_EXPLORE' && active.id === 'guy') {
      if (env.flashlight && env.flashlight.visible && isLookingNear(env.flashlight.position, 2.4)) {
        this.hud.setInteractPrompt('E', 'Pick up Flashlight');
        return;
      }
      if (!this.deskEchoTriggered && isLookingNear({ x: 11.6, z: 9.2 }, 2.6, 0.3)) {
        this.hud.setInteractPrompt('E', 'Inspect Student Desk');
        return;
      }
    }

    if (this.phase === 'GIRL_WAKE_RADIO' && active.id === 'girl' && !this.radio.pickedUp) {
      if (isLookingNear(this.radio.propPosition, 2.5)) {
        this.hud.setInteractPrompt('E', 'Pick up Portable Radio');
        return;
      }
    }

    if (this.phase === 'COOP_RECORDS_CLUE' && env.attendanceRegister) {
      if (isLookingNear(env.attendanceRegister.position, 2.6)) {
        this.hud.setInteractPrompt('E', 'Inspect Attendance Register');
        return;
      }
    }

    if (this.phase === 'STORAGE_FORK_DISCOVERY' && !this.forkPickedUp && env.resonanceFork) {
      if (isLookingNear(env.resonanceFork.position, 2.5)) {
        this.hud.setInteractPrompt('E', 'Pick up Resonance Fork');
        return;
      }
    }

    // Closest door in front/near player
    let bestDoor = null as typeof env.doors[number] | null;
    let bestScore = Infinity;
    for (const d of env.doors) {
      const dist = Math.hypot(d.position.x - active.position.x, d.position.z - active.position.z);
      if (dist < 2.8 && isLookingNear(d.position, 2.8, 0.15) && dist < bestScore) {
        bestScore = dist;
        bestDoor = d;
      }
    }
    if (bestDoor) {
      if (bestDoor.locked) {
        this.hud.setInteractPrompt('E', `${bestDoor.id} (Locked)`);
      } else {
        this.hud.setInteractPrompt('E', `${bestDoor.isOpen ? 'Close' : 'Open'} ${bestDoor.id}`);
      }
      return;
    }

    this.hud.setInteractPrompt(null);
  }

  private async triggerGuyFlashlightCollapse(env: LoadedSchoolEnvironment): Promise<void> {
    const token = this.runToken;
    const guy = this.characters.actors?.guy;
    if (!guy) return;

    this.phase = 'GUY_COLLAPSING';
    if (env.flashlight) env.flashlight.visible = false;
    guy.inventory.flashlight = true;
    guy.flashlightEnabled = true;
    this.audio.playFlashlightClick();
    this.characters.playOneShot(guy, 'Interact', 0.65);

    this.hud.setObjective('Something is standing outside the glass...', 'the air just dropped ten degrees');
    await this.waitMs(950);
    if (token !== this.runToken) return;

    guy.composure = 0.24;
    this.hud.setComposure(guy.composure);
    this.audio.playCollapseTinnitus(2.8);
    this.onTriggerJolt?.(0.72);
    this.characters.playOneShot(guy, 'Collapse', 2.2, 1.0);

    await this.audio.playVoice(
      '/assets/audio/voices/guy_05_collapse.wav',
      'GUY',
      "Wait—what's wrong with the air—my chest—hey, who's standing outside the glass?! I can't—please, somebody—"
    );
    if (token !== this.runToken) return;

    await this.waitMs(550);
    if (token !== this.runToken) return;
    await this.fadeBlack(true, 900);
    if (token !== this.runToken) return;
    await this.startGirlRoom204();
  }

  private async startGirlRoom204(): Promise<void> {
    if (this.room204SequenceStarted) return;
    this.room204SequenceStarted = true;
    const token = this.runToken;
    const actors = this.characters.actors;
    if (!actors) return;

    this.phase = 'GIRL_WAKE_RADIO';
    const guy = actors.guy;
    const girl = actors.girl;

    guy.root.visible = false;
    girl.root.visible = true;
    girl.position.set(9.2, 0, -9.2);
    girl.yaw = -2.52;
    girl.root.rotation.y = girl.yaw;
    girl.flashlightEnabled = true;

    this.characters.activeId = 'girl';
    this.perspectives.apply('girl', girl.flashlightSpot, this.getCamera());
    this.setCameraAim(girl.yaw, -0.05);
    this.characters.snapCameraBehindActive(this.getCamera(), girl.yaw, -0.05);

    this.hud.setCharacter('girl');
    this.hud.setComposure(girl.composure);
    this.hud.setInventory(girl.inventory);
    this.hud.setSwitchStatus('girl', 0, false);
    this.hud.setObjective(
      'Investigate the music coming from the teacher desk',
      'nobody tuned this frequency'
    );
    this.hud.setActionHint('WASD MOVE • [E] PICK UP RADIO • [ESC] MENU');

    void this.audio.startRoomDaisyLoop();
    await this.fadeBlack(false, 900);
    if (token !== this.runToken) return;

    // Wait for WakeUp animation to finish before GIRL speaks
    this.characters.playOneShot(girl, 'WakeUp', 1.65, 1.15);
    await this.waitMs(1700);
    if (token !== this.runToken || this.phase !== 'GIRL_WAKE_RADIO') return;

    await this.audio.playVoice(
      '/assets/audio/voices/girl_01_wake1.wav',
      'GIRL',
      "Damn it... concrete floor. Stop spinning, focus. How did I black out in 204?"
    );
    if (token !== this.runToken || this.phase !== 'GIRL_WAKE_RADIO') return;

    await this.waitMs(1350);
    if (token !== this.runToken || this.phase !== 'GIRL_WAKE_RADIO') return;

    await this.audio.playVoice(
      '/assets/audio/voices/girl_02_wake2.wav',
      'GIRL',
      "Are you serious right now... Who plays a dusty music box loop in an empty classroom?"
    );
  }

  private async playHallwayReunion(env: LoadedSchoolEnvironment): Promise<void> {
    const token = this.runToken;
    const actors = this.characters.actors;
    if (!actors) return;

    this.phase = 'HALLWAY_REUNION';
    actors.girl.root.visible = true;
    actors.girl.flashlightEnabled = true;
    actors.girl.position.set(-1.6, 0, 4.3);
    actors.girl.yaw = Math.atan2(-(actors.guy.position.x + 1.6), -(actors.guy.position.z - 4.3));
    this.companion.resetLook();
    this.companion.notifyDialogueBeat(0.35);

    this.hud.setObjective(
      'Hold steady — Confront the stranger in Hallway_Lobby',
      'she will not drop the flashlight'
    );

    const lines: Array<{ url: string; who: 'GUY' | 'GIRL' | 'ANTAGONIST'; text: string; pauseAfterMs: number }> = [
      {
        url: '/assets/audio/voices/girl_05_reunion_halt.wav',
        who: 'GIRL',
        text: "Don't take another step. Keep both hands out where I can see them.",
        pauseAfterMs: 850,
      },
      {
        url: '/assets/audio/voices/guy_07_reunion_intro.wav',
        who: 'GUY',
        text: "Whoa—hey, easy! I'm not armed, I barely even have a working ballpen! I just woke up locked in 101. Did everyone disappear on your side too?",
        pauseAfterMs: 900,
      },
      {
        url: '/assets/audio/voices/girl_06_reunion_blocked.wav',
        who: 'GIRL',
        text: "Hallway's barricaded with stacked benches. Every exit's jammed. And this dead radio started singing at me on its own. So unless you know who blocked the stairs, stay back.",
        pauseAfterMs: 950,
      },
      {
        url: '/assets/audio/voices/guy_08_reunion_together.wav',
        who: 'GUY',
        text: "Okay, look—two terrified strangers with cheap flashlights beats one terrified guy talking to walls, right? Clearly something messed up is going on, so... you and me, stick together, find the main gate?",
        pauseAfterMs: 900,
      },
      {
        url: '/assets/audio/voices/girl_07_reunion_guarded.wav',
        who: 'GIRL',
        text: "Stop grinning through your teeth. I don't know you, I don't trust strangers in pitch-black corridors, and I'm definitely not babysitting someone who cracks jokes when he's scared.",
        pauseAfterMs: 850,
      },
      {
        url: '/assets/audio/voices/guy_09_reunion_plea.wav',
        who: 'GUY',
        text: "Hey—look, I'm not trying to be funny! Something in 101 dropped me flat on the floor. You actually walk off and leave someone alone down here, you don't even know if I'll wake up next time—",
        pauseAfterMs: 1000,
      },
      {
        url: '/assets/audio/voices/girl_08_reunion_alone.wav',
        who: 'GIRL',
        text: "Everyone looks out for themselves here. Catch up or stay behind.",
        pauseAfterMs: 950,
      },
    ];

    for (const line of lines) {
      if (token !== this.runToken) return;
      this.companion.notifyDialogueBeat(0.35);
      await this.audio.playVoice(line.url, line.who, line.text);
      if (token !== this.runToken) return;
      await this.waitMs(line.pauseAfterMs);
    }
    if (token !== this.runToken) return;

    // TURNING POINT: Heavy dread silence, then Locker slams violently behind GUY -> Radio Ambush!
    await this.waitMs(650);
    if (token !== this.runToken) return;
    env.lockers[0]?.slam();
    this.audio.playLockerSlam();
    this.onTriggerJolt?.(0.84);
    actors.guy.composure = 0.46;
    actors.girl.composure = 0.56;
    this.hud.setComposure(actors.guy.composure);
    await this.waitMs(1250);
    if (token !== this.runToken) return;

    await this.audio.playVoice(
      '/assets/audio/radio_reunion_tx.wav',
      'ANTAGONIST',
      "Look how loud he begs... just to keep someone standing beside him. ...And how fast you freeze the air so nobody gets close enough to leave. ...Keep pulling apart. Empty corridors love stray voices."
    );
    if (token !== this.runToken) return;

    await this.waitMs(1200);
    if (token !== this.runToken) return;

    await this.audio.playVoice(
      '/assets/audio/voices/girl_09_reunion_truce.wav',
      'GIRL',
      "...It wants us separated. Fine. Walk two steps ahead in my flashlight cone. Don't wander off, and stop talking unless something moves."
    );
    if (token !== this.runToken) return;

    await this.waitMs(800);
    if (token !== this.runToken) return;

    await this.audio.playVoice(
      '/assets/audio/voices/guy_10_reunion_deal.wav',
      'GUY',
      "Wait—really? Yes, okay! Silent mode, totally zip-lipped—right inside your light."
    );
    if (token !== this.runToken) return;

    // Scene 3: Sound Lure inside AV_Records! Share radio across inventory cleanly.
    actors.guy.inventory.radio = true;
    actors.girl.inventory.radio = true;
    this.setDoorLocked(env, 'Door_South3', false);
    this.setDoorLocked(env, 'Door_North3', false);

    this.phase = 'COOP_RECORDS_CLUE';
    this.hud.setInventory(actors.guy.inventory);
    this.hud.setObjective(
      'Investigate the strange sound coming from AV & Records (West Hall)',
      'a tape reel scraped behind Door_South3'
    );
    this.hud.setActionHint('[TAB] SWITCH PERSPECTIVE • [E] DOOR / INSPECT • [T] RADIO DIAL');

    await this.waitMs(1100);
    if (token !== this.runToken) return;
    this.audio.playPaperSfx();
    await this.audio.playVoice(
      '/assets/audio/voices/bark_girl_lure.wav',
      'GIRL',
      "Did you hear that? Tape reel scraping inside AV & Records. Eyes sharp."
    );
  }

  private async playAvRecordsEchoLines(): Promise<void> {
    const token = this.runToken;
    await this.waitMs(650);
    if (token !== this.runToken || this.phase !== 'COOP_RECORDS_CLUE') return;

    await this.audio.playVoice(
      '/assets/audio/voices/guy_11_av_echo.wav',
      'GUY',
      "Whoa—don't blink, they were sitting right at that desk three seconds ago! Whoever worked here was frantically erasing something from the register..."
    );
    if (token !== this.runToken || this.phase !== 'COOP_RECORDS_CLUE') return;

    await this.waitMs(950);
    if (token !== this.runToken || this.phase !== 'COOP_RECORDS_CLUE') return;

    await this.audio.playVoice(
      '/assets/audio/voices/echo_av.wav',
      'ECHO',
      "Cross out row three... if his name stays on paper, he never leaves the hall..."
    );
  }

  private async triggerCurseDoorwaySighting(env: LoadedSchoolEnvironment): Promise<void> {
    const token = this.runToken;
    if (env.curseActor) {
      env.curseActor.root.visible = true;
      env.curseActor.root.position.set(-2.95, 0, -1.7);
      env.curseActor.stalk?.reset().play();
      this.curseFlybyTimer = 0;
      this.curseFlybyActive = true;
    }

    this.audio.playSfx('/assets/audio/oga_horror_horror_sfx/horror_effect1.wav', 0.42, 0.85);
    this.onTriggerJolt?.(0.45);
    const active = this.characters.getActive();
    if (active) {
      active.composure = Math.max(0.28, active.composure - 0.14);
      this.hud.setComposure(active.composure);
    }

    await this.waitMs(1100);
    if (token !== this.runToken) return;

    this.hud.setObjective(
      'Press [T] to tune the Portable Radio to 87.3 MHz',
      'etched next to row three'
    );
    this.hud.setActionHint('[T] TUNE RADIO TO 87.3 MHz • [TAB] SWITCH');
    await this.audio.playVoice(
      '/assets/audio/voices/bark_girl_doorway_shadow.wav',
      'GIRL',
      "Don't breathe... outside the glass. Something tall just crossed the corridor."
    );
  }

  private async triggerForkPickupAndBlackout(env: LoadedSchoolEnvironment): Promise<void> {
    const token = this.runToken;
    const active = this.characters.getActive();
    const actors = this.characters.actors;
    if (!active || !actors) return;

    this.forkPickedUp = true;
    if (env.resonanceFork) env.resonanceFork.visible = false;
    if (env.forkBeacon) env.forkBeacon.visible = false;
    this.characters.playOneShot(active, 'Interact', 0.85);
    this.audio.playFlashlightClick();
    actors.guy.inventory.fork = true;
    actors.girl.inventory.fork = true;
    this.hud.setInventory(active.inventory);

    await this.waitMs(550);
    if (token !== this.runToken) return;

    await this.audio.playVoice(
      '/assets/audio/voices/guy_12_fork_pickup.wav',
      'GUY',
      "Okay, antique tuning fork next to a dead flashlight... please tell me this actually hits ghosts and isn't just fancy cutlery."
    );
    if (token !== this.runToken) return;

    await this.waitMs(850);
    if (token !== this.runToken) return;

    // Phantom footsteps creep up behind the player's shoulders before cutting dead
    void this.audio.playPhantomStepsBehind();
    await this.waitMs(1750);
    if (token !== this.runToken) return;

    // BLACKOUT SCARE: lights blow out + violent jolt + staggered hallway locker slams + Girl blackout warning!
    this.audio.playSfx('/assets/audio/oga_horror_horror_sfx/horror_effect2.wav', 0.65, 0.9);
    this.onTriggerJolt?.(0.92);
    for (const pt of env.roomLights) {
      pt.intensity = 0.04;
    }
    active.composure = Math.max(0.22, active.composure - 0.16);
    this.hud.setComposure(active.composure);

    env.lockers.forEach((l, i) => {
      window.setTimeout(() => {
        if (token !== this.runToken) return;
        l.slam();
        this.audio.playLockerSlam();
        this.onTriggerJolt?.(0.45);
      }, i * 290);
    });

    await this.waitMs(950);
    if (token !== this.runToken) return;

    this.phase = 'STAGE1_ECHO_HUNT';
    this.hud.setObjective(
      'Follow the ash-pale Echoes as GUY (Storage -> Lobby -> Principal Office)',
      'it heard the fork ring'
    );
    await this.audio.playVoice(
      '/assets/audio/voices/bark_girl_blackout.wav',
      'GIRL',
      "Light's dead. Shut up and back away from the door—it's right outside!"
    );
  }

  private setDoorLocked(env: LoadedSchoolEnvironment, id: string, locked: boolean): void {
    const door = env.doors.find((d) => d.id === id);
    if (door) {
      door.locked = locked;
      door.lockReason = locked ? 'SEALED SHUT' : undefined;
    }
  }

  private fadeBlack(toBlack: boolean, durationMs: number): Promise<void> {
    this.fadeEl.classList.remove('hidden');
    this.fadeEl.style.transition = `opacity ${durationMs}ms ease`;
    this.fadeEl.style.opacity = toBlack ? '0' : '1';
    void this.fadeEl.offsetHeight;
    this.fadeEl.style.opacity = toBlack ? '1' : '0';
    return new Promise((resolve) => {
      window.setTimeout(() => {
        if (!toBlack) this.fadeEl.classList.add('hidden');
        resolve();
      }, durationMs + 40);
    });
  }

  private waitMs(ms: number): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }
}
