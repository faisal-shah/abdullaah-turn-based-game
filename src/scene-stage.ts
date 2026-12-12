import type { LevelId, Point } from './levels';
import type { EnemyAttack } from './combat';

export type Character = 'player' | 'mage' | 'guard' | 'hooded' | 'skeleton';
type Encounter =
  | { kind: 'interact'; label: string; result: string; point?: Point }
  | { kind: 'duel'; label: string; required: boolean; attacks?: readonly EnemyAttack[] }
  | { kind: 'spell'; label: string }
  | { kind: 'choice'; label: string; choice: number; point?: Point };

export interface WorldExit {
  label: string;
  point: Point;
  threshold: Point;
  choice: number;
}

export interface CounterweightPuzzle {
  weight: Point;
  plate: Point;
  gate: Point;
  unlockChoice: number;
}

export interface SceneStage {
  level: LevelId;
  location?: string;
  character?: Character;
  encounter?: Encounter;
  exits?: readonly WorldExit[];
  counterweight?: CounterweightPuzzle;
  effect?: 'fire' | 'ripples' | 'summon' | 'souls' | 'loop';
  fatal?: boolean;
}

export function requiresDuel(stage: SceneStage): boolean {
  return stage.encounter?.kind === 'duel' && stage.encounter.required;
}

const mage = (label: string, result: string, point?: Point): Encounter => ({ kind: 'interact', label, result, point });
const duel = (label: string, required = false, attacks?: readonly EnemyAttack[]): Encounter => ({ kind: 'duel', label, required, attacks });
const worldChoice = (label: string, choice: number, point?: Point): Encounter => ({ kind: 'choice', label, choice, point });
const journalPoint = { x: -1, z: -1.3 };

export const stages: Record<number, SceneStage> = {
  1: { level: 'cell', character: 'mage', encounter: mage('Speak to Imral', 'Imral waits for your answer.') },
  2: { level: 'cell', encounter: worldChoice('Grab the keys', 0) },
  3: { level: 'cell', character: 'mage', encounter: mage('Speak to Imral', 'He asks you to prove yourself.') },
  4: { level: 'cell', character: 'mage', encounter: mage('Speak to Imral', 'He offers to teach you.') },
  5: {
    level: 'corridors', location: 'The cell corridor',
    exits: [
      { label: 'Left archway', point: { x: -4, z: -4 }, threshold: { x: -4, z: -6.40 }, choice: 0 },
      { label: 'Right corridor', point: { x: 4, z: -4 }, threshold: { x: 4, z: -6.40 }, choice: 1 },
    ],
    counterweight: {
      weight: { x: 2, z: 2 }, plate: { x: -4, z: 0 }, gate: { x: -4, z: -6 }, unlockChoice: 0,
    },
  },
  6: { level: 'cell', character: 'mage' },
  7: { level: 'yard', character: 'guard', encounter: duel('Practice sparring', true) },
  8: { level: 'yard', character: 'mage', encounter: duel('Spar with Imral') },
  9: { level: 'school', character: 'mage', encounter: { kind: 'spell', label: 'Speak a word of magic' } },
  10: { level: 'castle', character: 'guard', encounter: worldChoice('Open the left door', 0, { x: -7.15, z: 0 }) },
  11: { level: 'library', character: 'mage', encounter: worldChoice('Pull the lever', 0, { x: -2.45, z: .78 }) },
  12: { level: 'dead-end', character: 'skeleton', encounter: worldChoice('Read the journal', 0, journalPoint) },
  13: { level: 'cell', character: 'mage' },
  14: { level: 'cell', character: 'mage' },
  15: { level: 'yard', character: 'guard', fatal: true },
  16: { level: 'temple-trail', character: 'mage', encounter: duel('Practice your stance') },
  17: { level: 'castle', character: 'hooded' },
  18: { level: 'castle', character: 'guard', fatal: true },
  19: { level: 'school', character: 'guard', effect: 'fire' },
  20: { level: 'school', character: 'mage', effect: 'ripples' },
  21: { level: 'corpse-room', character: 'skeleton', encounter: worldChoice('Take the map', 0) },
  22: { level: 'arena', character: 'guard' },
  23: { level: 'library', character: 'hooded' },
  24: { level: 'library', character: 'mage', fatal: true },
  25: { level: 'dead-end', character: 'skeleton', encounter: mage('Examine the journal', 'The last lines are stained with blood.', journalPoint) },
  26: { level: 'village', character: 'guard' },
  27: { level: 'castle', location: 'The executioner’s court', character: 'hooded' },
  28: { level: 'cell', character: 'mage', fatal: true },
  29: { level: 'temple', character: 'guard', encounter: duel('Face the temple challenger', true, ['cut', 'cut', 'cleave']) },
  30: { level: 'temple', character: 'mage', fatal: true },
  31: { level: 'guild-tower', character: 'mage' },
  32: { level: 'castle', character: 'guard', fatal: true },
  33: { level: 'school', character: 'mage' },
  34: { level: 'school', fatal: true },
  35: { level: 'wilds', encounter: mage('Check the map', 'The map bears the name “No-name.”') },
  36: { level: 'wilds', character: 'skeleton', fatal: true },
  37: { level: 'village', character: 'hooded' },
  38: { level: 'castle', character: 'mage', effect: 'loop' },
  39: { level: 'banquet', character: 'guard', fatal: true },
  40: { level: 'battlefield', location: 'The tombs of Alden', character: 'skeleton', effect: 'souls', fatal: true },
  41: { level: 'battlefield', character: 'hooded', fatal: true },
  42: { level: 'keep', character: 'guard', effect: 'souls' },
  43: { level: 'keep', character: 'skeleton', effect: 'summon', fatal: true },
  44: { level: 'enemy-castle', character: 'guard', encounter: duel('Duel the general', true, ['cut', 'cleave', 'cut']) },
  45: { level: 'enemy-castle', character: 'guard', fatal: true },
  46: { level: 'keep', character: 'guard', encounter: duel('Duel the Warlord', false, ['cleave', 'cut', 'cleave']) },
  47: { level: 'keep', character: 'mage', effect: 'summon' },
  48: {
    level: 'wilds', location: 'The road to the Black Keep', character: 'hooded',
    encounter: mage('Speak to No-name', 'No-name points toward the Black Keep.'),
  },
};
