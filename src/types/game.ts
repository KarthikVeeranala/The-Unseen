export type CharacterId = 'guy' | 'girl';

export type StoryPhase =
  | 'TITLE'
  | 'GUY_ROOM_EXPLORE'
  | 'GUY_COLLAPSING'
  | 'GIRL_WAKE_RADIO'
  | 'GIRL_TO_HALLWAY'
  | 'SWITCH_TO_GUY_UNLOCKED'
  | 'GUY_EXIT_TO_HALLWAY'
  | 'HALLWAY_REUNION'
  | 'COOP_RECORDS_CLUE'
  | 'STORAGE_FORK_DISCOVERY'
  | 'STAGE1_ECHO_HUNT'
  | 'STAGE2_SEAL_RITUAL'
  | 'CURSE_ENCOUNTER'
  | 'ENDING_TRANSMISSION'
  | 'COMPLETE';

export type QualityPreset = 'high' | 'balanced';

export type DifficultyMode = 'faint_pulse' | 'cold_sweat' | 'row_three';

export interface GameSettings {
  muteAll: boolean;
  muteSfx: boolean;
  muteVoice: boolean;
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  voiceVolume: number; // 0..1
  sensitivity: number; // 0.4..2.0
  quality: QualityPreset;
  difficulty: DifficultyMode;
  filmGrain: boolean;
  subtitles: boolean;
}

export interface AABBCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  active: boolean;
  label?: string;
}

export interface DoorController {
  id: string;
  position: { x: number; y: number; z: number };
  isOpen: boolean;
  locked: boolean;
  lockReason?: string;
  toggle: () => boolean;
}

export interface LockerInstance {
  id: string;
  root: unknown;
  position: { x: number; y: number; z: number };
  slam: () => void;
}
