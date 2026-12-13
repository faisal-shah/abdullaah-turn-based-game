import type { LevelId, Point } from './levels';
import type { EnemyAttack } from './combat';

export type Character = 'player' | 'mage' | 'guard' | 'hooded' | 'skeleton';
type Encounter =
  | { kind: 'interact'; label: string; result: string; point?: Point; approachLabel?: string; range?: number }
  | { kind: 'duel'; label: string; required: boolean; attacks?: readonly EnemyAttack[]; health?: number; warded?: boolean }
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
  adventureTitle?: string;
  character?: Character;
  encounter?: Encounter;
  exits?: readonly WorldExit[];
  endingAfterInteraction?: boolean;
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
const journalPoint = { x: -1.86, z: -1.02 };

export const adventureChoices: Readonly<Partial<Record<number, readonly string[]>>> = {
  1: ['Say nothing', 'Play along', 'Ask who he is'],
  2: ['Grab the keys quietly', 'Tell him he dropped the keys'],
  3: ['Strike his palms', 'Try to knock him out'],
  4: ['Agree to learn', 'Refuse'],
  6: ['Offer to help', 'Say it’s too dangerous'],
  7: ['Take the weapons and run', 'Take the weapons and follow Imral'],
  8: ['Take the job', 'Attack and run'],
  10: ['Choose the left door', 'Surrender'],
  11: ['Use the strange device', 'Slip away'],
  12: ['Read the book', 'Follow Imral'],
  16: ['Go in with Imral', 'Turn on Imral'],
  21: ['Pocket the map', 'Leave the map behind'],
  25: ['Head for the village', 'Steal a guard’s uniform'],
};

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
  22: {
    level: 'arena', adventureTitle: 'The arena trial', character: 'guard', endingAfterInteraction: true,
    encounter: {
      kind: 'interact', label: 'Face the verdict', approachLabel: 'Walk into the ring',
      result: 'The crowd votes. The young prince claims your service.', point: { x: 0, z: .44 }, range: .65,
    },
  },
  23: { level: 'library', character: 'hooded' },
  24: { level: 'library', character: 'mage', fatal: true },
  25: { level: 'dead-end', character: 'skeleton', encounter: mage('Examine the journal', 'The last lines are stained with blood.', journalPoint) },
  26: { level: 'village', character: 'guard' },
  27: { level: 'castle', location: 'The executioner’s court', character: 'hooded' },
  28: { level: 'cell', character: 'mage', fatal: true },
  29: { level: 'temple', character: 'guard', encounter: duel('Face the temple challenger', true, ['cut', 'cut', 'cleave']) },
  30: { level: 'temple', character: 'mage', fatal: true },
  31: {
    level: 'guild-tower', character: 'mage', effect: 'souls',
    encounter: mage('Hear the Guild', 'The Guild gives you another chance.'),
    endingAfterInteraction: true,
  },
  32: { level: 'castle', character: 'guard', fatal: true },
  33: { level: 'school', character: 'mage' },
  34: { level: 'school', fatal: true },
  35: {
    level: 'wilds',
    encounter: {
      kind: 'interact', label: 'Check the map', approachLabel: 'Walk to the map',
      result: 'The map bears the name “No-name.”',
    },
    exits: [
      { label: 'Village road', point: { x: -2, z: -4.1 }, threshold: { x: -2, z: -6.4 }, choice: 0 },
      { label: 'Traveler’s trail', point: { x: 6.15, z: 4 }, threshold: { x: 8.4, z: 4 }, choice: 1 },
    ],
  },
  36: { level: 'wilds', character: 'skeleton', fatal: true },
  37: {
    level: 'village', character: 'hooded',
    encounter: mage('Greet the villager', 'Bulla! You’re home.'),
    endingAfterInteraction: true,
  },
  38: { level: 'castle', character: 'mage', effect: 'loop' },
  39: { level: 'banquet', character: 'guard', fatal: true },
  40: { level: 'battlefield', location: 'The tombs of Alden', character: 'skeleton', effect: 'souls', fatal: true },
  41: { level: 'battlefield', character: 'hooded', fatal: true },
  42: {
    level: 'keep', adventureTitle: 'The Warden’s chamber', character: 'guard', effect: 'souls',
    encounter: { kind: 'duel', label: 'Face the Warden', required: true, attacks: ['cut', 'cleave'], health: 6, warded: true },
  },
  43: {
    level: 'keep', character: 'hooded', effect: 'summon', endingAfterInteraction: true,
    encounter: {
      kind: 'interact', label: 'Place the cookie', result: 'The twins arrive. Both have eyes for the cookie.',
      point: { x: 0, z: 0 }, range: .94,
    },
  },
  44: { level: 'enemy-castle', character: 'guard', encounter: duel('Duel the general', true, ['cut', 'cleave', 'cut']) },
  45: { level: 'enemy-castle', character: 'guard', fatal: true },
  46: { level: 'keep', character: 'guard', encounter: duel('Duel the Warlord', false, ['cleave', 'cut', 'cleave']) },
  47: {
    level: 'throne-hall', character: 'guard', endingAfterInteraction: true,
    encounter: {
      kind: 'interact', label: 'Cast Rubble!', result: 'The dust settles. The throne room falls silent.',
      point: { x: 0, z: 1.1 }, range: 1.2,
    },
  },
  48: {
    level: 'wilds', location: 'The road to the Black Keep', character: 'hooded',
    encounter: {
      kind: 'interact', label: 'Speak to No-name', approachLabel: 'Walk to No-name',
      result: 'No-name points out the lantern trail to the Black Keep.',
    },
    exits: [{ label: 'Lantern trail', point: { x: -2, z: -4.1 }, threshold: { x: -2, z: -6.4 }, choice: 0 }],
  },
};
