import * as THREE from 'three';
import { CharacterController } from '../engine/CharacterController';
import { CollisionWorld } from '../engine/Collision';
import { CurseActor } from '../engine/SceneLoader';
import { AudioManager } from './AudioManager';

export type CurseState = 'DORMANT' | 'STALKING' | 'HUNTING' | 'STUNNED' | 'EXPOSED' | 'DEAD';

export class CurseAI {
  public state: CurseState = 'DORMANT';
  public position = new THREE.Vector3(-2.95, 0, -1.7);
  private stateTimer = 0;
  private attackCooldown = 0;
  private barkCooldown = 0;
  private activeClipName = '';
  private huntTarget = new THREE.Vector3();
  private coreGlow: THREE.PointLight | null = null;

  public reset(actor: CurseActor | null): void {
    this.state = 'DORMANT';
    this.stateTimer = 0;
    this.attackCooldown = 0;
    this.barkCooldown = 0;
    this.activeClipName = '';
    if (actor) {
      actor.root.visible = false;
      this.position.set(-2.95, 0, -1.7);
      actor.root.position.copy(this.position);
      if (this.coreGlow) {
        this.coreGlow.intensity = 0;
      }
    }
  }

  public spawnStalker(actor: CurseActor | null, pos: THREE.Vector3, aggressive = false): void {
    if (!actor) return;
    this.position.copy(pos);
    actor.root.position.copy(this.position);
    actor.root.visible = true;
    this.state = aggressive ? 'HUNTING' : 'STALKING';
    this.stateTimer = aggressive ? 11.0 : 0;
    this.huntTarget.copy(pos);
    this.ensureCoreLight(actor);
    this.playActorClip(actor, 'stalk');
  }

  public alertToPosition(actor: CurseActor | null, pos: THREE.Vector3): void {
    if (!actor || this.state === 'DEAD' || this.state === 'EXPOSED') return;
    if (!actor.root.visible) {
      // Manifest along the main corridor at safe standoff distance from player
      const spawnZ = pos.z > 0 ? Math.max(-6, pos.z - 9.5) : Math.min(8, pos.z + 9.5);
      this.position.set(-0.2, 0, spawnZ);
      actor.root.position.copy(this.position);
      actor.root.visible = true;
    }
    this.huntTarget.copy(pos);
    this.state = 'HUNTING';
    this.stateTimer = 10.5;
    this.ensureCoreLight(actor);
    this.playActorClip(actor, 'stalk');
  }

  public stun(actor: CurseActor | null, durationSec: number, exposeCore = false): void {
    if (!actor || this.state === 'DEAD') return;
    actor.root.visible = true;
    this.ensureCoreLight(actor);
    this.state = exposeCore ? 'EXPOSED' : 'STUNNED';
    this.stateTimer = durationSec;
    this.playActorClip(actor, 'exposed');
  }

  public kill(actor: CurseActor | null): void {
    if (!actor) return;
    this.state = 'DEAD';
    this.stateTimer = 0;
    if (this.coreGlow) this.coreGlow.intensity = 0;
    this.playActorClip(actor, 'death');
  }

  public isActiveThreat(): boolean {
    return this.state === 'STALKING' || this.state === 'HUNTING';
  }

  public update(
    dt: number,
    actor: CurseActor | null,
    characters: CharacterController,
    collision: CollisionWorld,
    audio: AudioManager,
    onPlayerHurt: (newComposure: number) => void,
    onTriggerJolt: (amt: number) => void
  ): void {
    if (!actor || this.state === 'DORMANT') return;
    actor.mixer.update(dt);

    const active = characters.getActive();
    if (!active) return;

    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.barkCooldown > 0) this.barkCooldown = Math.max(0, this.barkCooldown - dt);

    if (this.state === 'DEAD') {
      return;
    }

    if (this.state === 'STUNNED' || this.state === 'EXPOSED') {
      this.stateTimer -= dt;
      if (this.coreGlow) {
        this.coreGlow.intensity = this.state === 'EXPOSED' ? 2.4 + Math.sin(performance.now() * 0.015) * 0.9 : 0.7;
      }
      if (this.stateTimer <= 0) {
        if (this.coreGlow) this.coreGlow.intensity = 0;
        this.state = 'STALKING';
        this.playActorClip(actor, 'stalk');
      }
      return;
    }

    if (this.state === 'HUNTING') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = 'STALKING';
      }
    }

    const target = this.state === 'HUNTING' && active.position.distanceTo(this.position) > 6.5
      ? active.position
      : active.position;

    const dx = target.x - this.position.x;
    const dz = target.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    // Move toward player with obstacle-aware sliding
    if (dist > 1.25) {
      const speed = this.state === 'HUNTING' ? 2.72 : 1.78;
      const step = Math.min(dist, speed * dt);
      const nx = this.position.x + (dx / dist) * step;
      const nz = this.position.z + (dz / dist) * step;
      collision.resolveCircleMove(this.position, nx, nz, 0.42);
      actor.root.position.copy(this.position);

      const yaw = Math.atan2(dx, dz);
      actor.root.rotation.y = yaw;
      this.playActorClip(actor, 'stalk');
    } else {
      this.playActorClip(actor, 'idle');
    }

    // Proximity dread & non-repeating reactive barks
    if (dist < 7.2) {
      active.composure = Math.max(0.08, active.composure - 0.032 * dt);
      if (this.barkCooldown <= 0 && dist < 5.8) {
        this.barkCooldown = 9.5;
        const idx = Math.random() < 0.5 ? 1 : 2;
        const url =
          active.id === 'guy'
            ? `/assets/audio/voices/bark_guy_curse_near_${idx}.wav`
            : `/assets/audio/voices/bark_girl_curse_near_${idx}.wav`;
        const line =
          active.id === 'guy'
            ? idx === 1
              ? "It's right behind us—don't look back!"
              : 'Stay in the light, keep moving!'
            : idx === 1
              ? 'Too close. Get the fork ready.'
              : 'Watch the corner—it is pacing us.';
        void audio.playVoice(url, active.id === 'guy' ? 'GUY' : 'GIRL', line);
      }
    }

    // Melee strike with recovery window so player can dodge/stun
    if (dist < 1.65 && this.attackCooldown <= 0) {
      this.attackCooldown = 3.2;
      this.playActorClip(actor, 'attack');
      characters.playOneShot(active, 'Hurt', 0.85, 1.05);
      audio.playSfx('/assets/audio/oga_horror_horror_sfx/horror_effect2.wav', 0.62, 0.95);
      onTriggerJolt(0.88);
      active.composure = Math.max(0.08, active.composure - 0.24);
      onPlayerHurt(active.composure);

      const hurtIdx = Math.floor(Math.random() * 3) + 1;
      const hurtUrl =
        active.id === 'guy'
          ? `/assets/audio/voices/bark_guy_hurt_${hurtIdx}.wav`
          : `/assets/audio/voices/bark_girl_hurt_${hurtIdx}.wav`;
      void audio.playVoice(
        hurtUrl,
        active.id === 'guy' ? 'GUY' : 'GIRL',
        active.id === 'guy' ? 'Gah—back off!' : 'Damn it—keep distance!'
      );
    }
  }

  private ensureCoreLight(actor: CurseActor): void {
    if (this.coreGlow) return;
    this.coreGlow = new THREE.PointLight(0xd8323c, 0, 5.5, 1.8);
    this.coreGlow.position.set(0, 1.35, 0.2);
    actor.root.add(this.coreGlow);
  }

  private playActorClip(
    actor: CurseActor,
    kind: 'idle' | 'stalk' | 'attack' | 'exposed' | 'death'
  ): void {
    if (this.activeClipName === kind) return;
    const map: Record<typeof kind, THREE.AnimationAction | null> = {
      idle: actor.idle,
      stalk: actor.stalk,
      attack: actor.attack,
      exposed: actor.exposed,
      death: actor.death,
    };
    const next = map[kind] ?? actor.stalk ?? actor.idle;
    if (!next) return;
    const prev = map[this.activeClipName as typeof kind];
    if (prev && prev !== next) prev.fadeOut(0.18);
    next.reset().fadeIn(0.18).play();
    this.activeClipName = kind;
  }
}
