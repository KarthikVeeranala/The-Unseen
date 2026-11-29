import { CharacterId } from '../types/game';
import { AudioManager } from './AudioManager';

interface BarkEntry {
  url: string;
  text: string;
}

const POOLS: Record<'dodge' | 'hurt' | 'near' | 'swap', Record<CharacterId, BarkEntry[]>> = {
  dodge: {
    guy: [
      { url: '/assets/audio/voices/bark_guy_dodge_1.wav', text: 'Whoa—too close!' },
      { url: '/assets/audio/voices/bark_guy_dodge_2.wav', text: 'Not today—keep moving!' },
    ],
    girl: [
      { url: '/assets/audio/voices/bark_girl_dodge_1.wav', text: 'Missed me.' },
      { url: '/assets/audio/voices/bark_girl_dodge_2.wav', text: 'Watch the angle!' },
    ],
  },
  hurt: {
    guy: [
      { url: '/assets/audio/voices/bark_guy_hurt_1.wav', text: 'Gah—back off!' },
      { url: '/assets/audio/voices/bark_guy_hurt_2.wav', text: 'My ribs—get back!' },
      { url: '/assets/audio/voices/bark_guy_hurt_3.wav', text: 'Don’t let it grab us!' },
    ],
    girl: [
      { url: '/assets/audio/voices/bark_girl_hurt_1.wav', text: 'Damn it—keep distance!' },
      { url: '/assets/audio/voices/bark_girl_hurt_2.wav', text: 'Get off—stay sharp!' },
      { url: '/assets/audio/voices/bark_girl_hurt_3.wav', text: 'Strike the fork now!' },
    ],
  },
  near: {
    guy: [
      { url: '/assets/audio/voices/bark_guy_curse_near_1.wav', text: "It's right behind us—don't look back!" },
      { url: '/assets/audio/voices/bark_guy_curse_near_2.wav', text: 'Stay in the light, keep moving!' },
    ],
    girl: [
      { url: '/assets/audio/voices/bark_girl_curse_near_1.wav', text: 'Too close. Get the fork ready.' },
      { url: '/assets/audio/voices/bark_girl_curse_near_2.wav', text: 'Watch the corner—it is pacing us.' },
    ],
  },
  swap: {
    guy: [
      { url: '/assets/audio/voices/bark_guy_swap_1.wav', text: 'Okay, my eyes—wait, why is it so cold?' },
      { url: '/assets/audio/voices/bark_guy_swap_2.wav', text: 'I see the ash again... stay close.' },
    ],
    girl: [
      { url: '/assets/audio/voices/bark_girl_swap_1.wav', text: 'Switching—keep the corridor covered.' },
      { url: '/assets/audio/voices/bark_girl_swap_2.wav', text: 'I have the angle. Don’t drift.' },
    ],
  },
};

/**
 * Non-repeating randomized reactive bark pool manager (Phase 6).
 * Tracks the last played index per pool+character so barks never repeat back-to-back.
 */
export class BarkManager {
  private lastIndex = new Map<string, number>();

  public constructor(private audio: AudioManager) {}

  public play(pool: 'dodge' | 'hurt' | 'near' | 'swap', who: CharacterId): void {
    const entries = POOLS[pool][who];
    if (!entries || entries.length === 0) return;

    const key = `${pool}_${who}`;
    const prev = this.lastIndex.get(key) ?? -1;
    let idx = Math.floor(Math.random() * entries.length);
    if (entries.length > 1 && idx === prev) {
      idx = (idx + 1 + Math.floor(Math.random() * (entries.length - 1))) % entries.length;
    }
    this.lastIndex.set(key, idx);

    const chosen = entries[idx];
    void this.audio.playVoice(chosen.url, who === 'guy' ? 'GUY' : 'GIRL', chosen.text);
  }

  public playDodgeBark(who: CharacterId): void {
    this.play('dodge', who);
  }
}
