import * as THREE from 'three';
import { CharacterController } from '../engine/CharacterController';
import { LoadedSchoolEnvironment } from '../engine/SceneLoader';
import { StoryPhase } from '../types/game';
import { PsycheHud } from '../ui/PsycheHud';
import { AudioManager } from '../systems/AudioManager';
import { CompanionAI } from '../systems/CompanionAI';
import { RadioSystem } from '../systems/RadioSystem';

export class FirstContactDirector {
  public phase: StoryPhase = 'TITLE';
  public tabSwitchUnlocked = false;
  private deskEchoTriggered = false;
  private doorLockedLinePlayed = false;
  private room204SequenceStarted = false;
  private reunionTriggered = false;
  private runToken = 0;

  private fadeEl: HTMLDivElement;

  public constructor(
    private characters: CharacterController,
    private companion: CompanionAI,
    private audio: AudioManager,
    private radio: RadioSystem,
    private hud: PsycheHud,
    private getEnv: () => LoadedSchoolEnvironment | null,
    private setCameraAim: (yaw: number, pitch: number) => void,
    private getCamera: () => THREE.PerspectiveCamera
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
    this.radio.reset();
    this.audio.stopDaisyLoop();

    const env = this.getEnv();
    const actors = this.characters.actors;
    if (!env || !actors) return;

    // Reset Room_101 Flashlight prop & lock starting doors
    if (env.flashlight) env.flashlight.visible = true;
    this.setDoorLocked(env, 'Door_North2', true);
    this.setDoorLocked(env, 'Door_South2', true);
    this.setDoorLocked(env, 'Door_North6', true);
    this.setDoorLocked(env, 'Door_South6', true);

    // Stage GUY inside Room_101 facing Desk_00123 (10.42, 0.80, 8.93) with flashlight OFF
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
    this.setCameraAim(guy.yaw, -0.05);
    this.characters.snapCameraBehindActive(this.getCamera(), guy.yaw, -0.05);

    this.hud.setVisible(true);
    this.hud.setCharacter('guy');
    this.hud.setComposure(guy.composure);
    this.hud.setInventory(guy.inventory);
    this.hud.setSwitchStatus('guy', 0, false);
    this.hud.setObjective(
      'Pick up the flashlight on the desk across Room 101',
      'someone left row three blank in the register'
    );
    this.hud.setActionHint('WASD MOVE • [E] INTERACT • [ESC] MENU');

    this.characters.playOneShot(guy, 'WakeUp', 1.65, 1.15);
    await this.audio.playVoice(
      '/assets/audio/voices/guy_01_wake1.wav',
      'GUY',
      "Okay... ow. Cold tiles. Why am I—hello? Guys? Did the bell ring and nobody woke me up— ...Wait. Where did everyone go?"
    );
    if (token !== this.runToken || this.phase !== 'GUY_ROOM_EXPLORE') return;

    await this.audio.playVoice(
      '/assets/audio/voices/guy_02_wake2.wav',
      'GUY',
      "Zero bars, no texts... ha, awesome. Look, if this is a senior prank, it's a terrible one—everyone's bags are still on the hooks! Hello?!"
    );
  }

  public async onInteract(): Promise<boolean> {
    const env = this.getEnv();
    const active = this.characters.getActive();
    if (!env || !active) return false;

    // Scene 1A: GUY interacts inside Room_101
    if (this.phase === 'GUY_ROOM_EXPLORE' && active.id === 'guy') {
      // 1. Check Flashlight pickup on Desk_00123
      if (env.flashlight && env.flashlight.visible) {
        const fPos = env.flashlight.position;
        if (Math.hypot(fPos.x - active.position.x, fPos.z - active.position.z) < 2.3) {
          await this.triggerGuyFlashlightCollapse(env);
          return true;
        }
      }

      // 2. Optional Desk Echo check in Room_101
      if (!this.deskEchoTriggered && Math.hypot(11.6 - active.position.x, 9.2 - active.position.z) < 2.8) {
        this.deskEchoTriggered = true;
        this.characters.playOneShot(active, 'Interact', 0.8);
        this.audio.playPaperSfx();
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
        void this.audio.playVoice(
          '/assets/audio/voices/girl_03_pickup_radio.wav',
          'GIRL',
          "No power cable. Battery latch is rusted shut... and the casing's warm. Whatever this is, shut up."
        );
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

    await this.waitMs(850);
    if (token !== this.runToken) return;

    // Flash Room_204 lights & unlock exit door to Hallway_Lobby
    this.audio.playSfx('/assets/audio/oga_horror_horror_sfx/horror_effect1.wav', 0.48, 0.95);
    const env = this.getEnv();
    if (env) {
      this.setDoorLocked(env, 'Door_North6', false);
      this.setDoorLocked(env, 'Door_South6', false);
    }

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

      // Wake GUY in Room_101 and unlock Door_South2 so he walks straight to central Hallway_Lobby
      this.setDoorLocked(env, 'Door_North2', false);
      this.setDoorLocked(env, 'Door_South2', false);

      actors.guy.root.visible = true;
      actors.guy.flashlightEnabled = true;
      actors.guy.inventory.flashlight = true;
      actors.guy.composure = 0.62;
      actors.guy.yaw = -Math.PI * 0.5;
      this.characters.activeId = 'guy';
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
      void this.audio.playVoice(
        '/assets/audio/voices/guy_06_reunion_wake.wav',
        'GUY',
        "Wait—I passed out? No, no, no, the latch clicked! Hey—was someone out there just rattling the door?!"
      );
      void token;
      return true;
    }

    return true;
  }

  public update(elapsed: number): void {
    const active = this.characters.getActive();
    const env = this.getEnv();
    if (!active || !env) return;

    this.radio.update(
      elapsed,
      this.phase === 'GIRL_WAKE_RADIO' && active.id === 'girl',
      active.position,
      this.audio
    );

    // Trigger Room 101 switch unlock once GIRL exits Room 204 into main corridor (x < 3.6 && z > -5.5)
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
    await this.waitMs(650);
    if (token !== this.runToken) return;

    guy.composure = 0.24;
    this.hud.setComposure(guy.composure);
    this.audio.playCollapseTinnitus(2.8);
    this.characters.playOneShot(guy, 'Collapse', 2.2, 1.0);

    await this.audio.playVoice(
      '/assets/audio/voices/guy_05_collapse.wav',
      'GUY',
      "Wait—what's wrong with the air—my chest—hey, who's standing outside the glass?! I can't—please, somebody—"
    );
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

    // Position GIRL inside Room_204 facing Teacher_Desk3, leave GUY unconscious on Room_101 floor
    guy.root.visible = false;
    girl.root.visible = true;
    girl.position.set(9.2, 0, -9.2);
    girl.yaw = -2.52;
    girl.root.rotation.y = girl.yaw;
    girl.flashlightEnabled = true;

    this.characters.activeId = 'girl';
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

    this.characters.playOneShot(girl, 'WakeUp', 1.65, 1.15);
    await this.audio.playVoice(
      '/assets/audio/voices/girl_01_wake1.wav',
      'GIRL',
      "Damn it... concrete floor. Stop spinning, focus. How did I black out in 204?"
    );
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
    // Bring GIRL near west lockers in Hallway_Lobby facing GUY across corridor
    actors.girl.root.visible = true;
    actors.girl.flashlightEnabled = true;
    actors.girl.position.set(-1.6, 0, 4.3);
    actors.girl.yaw = Math.atan2(-(actors.guy.position.x + 1.6), -(actors.guy.position.z - 4.3));
    this.companion.resetLook();
    this.companion.notifyDialogueBeat(0.25);

    this.hud.setObjective(
      'Hold steady — Confront the stranger in Hallway_Lobby',
      'she will not drop the flashlight'
    );

    const lines: Array<{ url: string; who: 'GUY' | 'GIRL' | 'ANTAGONIST'; text: string }> = [
      {
        url: '/assets/audio/voices/girl_05_reunion_halt.wav',
        who: 'GIRL',
        text: "Don't take another step. Keep both hands out where I can see them.",
      },
      {
        url: '/assets/audio/voices/guy_07_reunion_intro.wav',
        who: 'GUY',
        text: "Whoa—hey, easy! I'm not armed, I barely even have a working ballpen! I just woke up locked in 101. Did everyone disappear on your side too?",
      },
      {
        url: '/assets/audio/voices/girl_06_reunion_blocked.wav',
        who: 'GIRL',
        text: "Hallway's barricaded with stacked benches. Every exit's jammed. And this dead radio started singing at me on its own. So unless you know who blocked the stairs, stay back.",
      },
      {
        url: '/assets/audio/voices/guy_08_reunion_together.wav',
        who: 'GUY',
        text: "Okay, look—two terrified strangers with cheap flashlights beats one terrified guy talking to walls, right? Clearly something messed up is going on, so... you and me, stick together, find the main gate?",
      },
      {
        url: '/assets/audio/voices/girl_07_reunion_guarded.wav',
        who: 'GIRL',
        text: "Stop grinning through your teeth. I don't know you, I don't trust strangers in pitch-black corridors, and I'm definitely not babysitting someone who cracks jokes when he's scared.",
      },
      {
        url: '/assets/audio/voices/guy_09_reunion_plea.wav',
        who: 'GUY',
        text: "Hey—look, I'm not trying to be funny! Something in 101 dropped me flat on the floor. You actually walk off and leave someone alone down here, you don't even know if I'll wake up next time—",
      },
      {
        url: '/assets/audio/voices/girl_08_reunion_alone.wav',
        who: 'GIRL',
        text: "Everyone looks out for themselves here. Catch up or stay behind.",
      },
    ];

    for (const line of lines) {
      if (token !== this.runToken) return;
      this.companion.notifyDialogueBeat(0.3);
      await this.audio.playVoice(line.url, line.who, line.text);
    }
    if (token !== this.runToken) return;

    // TURNING POINT: Hallway Locker slams violently behind GUY -> Radio Ambush!
    env.lockers[0]?.slam();
    this.audio.playLockerSlam();
    actors.guy.composure = 0.46;
    actors.girl.composure = 0.56;
    this.hud.setComposure(actors.guy.composure);
    await this.waitMs(500);
    if (token !== this.runToken) return;

    await this.audio.playVoice(
      '/assets/audio/radio_reunion_tx.wav',
      'ANTAGONIST',
      "Look how loud he begs... just to keep someone standing beside him. ...And how fast you freeze the air so nobody gets close enough to leave. ...Keep pulling apart. Empty corridors love stray voices."
    );
    if (token !== this.runToken) return;

    await this.audio.playVoice(
      '/assets/audio/voices/girl_09_reunion_truce.wav',
      'GIRL',
      "...It wants us separated. Fine. Walk two steps ahead in my flashlight cone. Don't wander off, and stop talking unless something moves."
    );
    if (token !== this.runToken) return;

    await this.audio.playVoice(
      '/assets/audio/voices/guy_10_reunion_deal.wav',
      'GUY',
      "Wait—really? Yes, okay! Silent mode, totally zip-lipped—right inside your light."
    );
    if (token !== this.runToken) return;

    // Phase 3 Climax Unlocked: Co-op [TAB] Switching & Scene 3 Ready!
    this.phase = 'COOP_RECORDS_CLUE';
    this.hud.setObjective(
      'Investigate the strange sound coming from AV & Records (Door_South3)',
      'both stay inside the light'
    );
    this.hud.setActionHint('[TAB] SWITCH • WASD • SHIFT RUN • SPACE DODGE • [E] DOOR • [F] LIGHT');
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
