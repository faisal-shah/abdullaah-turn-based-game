export type DuelAction = 'strike' | 'parry' | 'dodge';
export type EnemyAttack = 'cut' | 'cleave';
export type DuelFeedback = 'ready' | 'strike' | 'miss' | 'parry' | 'dodge' | 'deflect' | 'evade' | 'opening' | 'guarded' | 'hit' | 'finish' | 'fall';

export interface Duel {
  health: number;
  enemyHealth: number;
  nextAttack: number;
  attackPattern: readonly EnemyAttack[];
  attackIndex: number;
  parryUntil: number;
  dodgeUntil: number;
  actionAt: number;
  lastStrike: number;
  combo: number;
  heavy: boolean;
  warded: boolean;
  feedback: DuelFeedback;
}

export const telegraphDuration = .64;
export const parryDuration = .25;
export const strikeRange = 2.1;
const cleaveRange = 2.5;

export function beginDuel(now: number, enemyHealth = 5, pattern: readonly EnemyAttack[] = ['cut'], warded = false): Duel {
  return {
    health: 3, enemyHealth, nextAttack: now + 1.75, attackPattern: pattern, attackIndex: 0, parryUntil: 0,
    dodgeUntil: 0, actionAt: now, lastStrike: -Infinity, combo: 0,
    heavy: false, warded, feedback: 'ready',
  };
}

export function incomingAttack(duel: Duel): EnemyAttack {
  return duel.attackPattern[duel.attackIndex] ?? 'cut';
}

export function isFinished(duel: Duel): boolean {
  return duel.health === 0 || duel.enemyHealth === 0;
}

export function isTelegraphing(duel: Duel, now: number): boolean {
  const duration = incomingAttack(duel) === 'cleave' ? .88 : telegraphDuration;
  return !isFinished(duel) && duel.nextAttack - now <= duration;
}

export function act(duel: Duel, action: DuelAction, now: number, distance: number): Duel {
  if (isFinished(duel) || now < duel.actionAt) return duel;
  if (action === 'parry') return { ...duel, parryUntil: now + parryDuration, actionAt: now + .27, feedback: 'parry' };
  if (action === 'dodge') return { ...duel, dodgeUntil: now + .36, actionAt: now + .38, feedback: 'dodge' };
  if (distance > strikeRange + (duel.heavy ? .35 : 0)) return { ...duel, actionAt: now + .29, feedback: 'miss' };
  if (!duel.heavy && (duel.warded || incomingAttack(duel) === 'cleave' && isTelegraphing(duel, now))) {
    return { ...duel, actionAt: now + .23, feedback: 'guarded' };
  }
  const combo = now - duel.lastStrike < .88 ? duel.combo % 3 + 1 : 1;
  const enemyHealth = Math.max(0, duel.enemyHealth - (duel.heavy ? 3 : combo === 3 ? 2 : 1));
  return {
    ...duel, enemyHealth, actionAt: now + .31, lastStrike: now, combo,
    heavy: false, feedback: enemyHealth === 0 ? 'finish' : 'strike',
  };
}

export function advanceDuel(duel: Duel, now: number, distance: number): Duel {
  if (isFinished(duel) || now < duel.nextAttack) return duel;
  const cleave = incomingAttack(duel) === 'cleave';
  const attackIndex = (duel.attackIndex + 1) % Math.max(1, duel.attackPattern.length);
  const state = { ...duel, attackIndex, nextAttack: now + (cleave ? 1.88 : 1.55) };
  if (cleave && duel.dodgeUntil >= now) return { ...state, heavy: true, actionAt: now, feedback: 'opening' };
  if (distance > (cleave ? cleaveRange : strikeRange) || duel.dodgeUntil >= now) return { ...state, feedback: 'evade' };
  if (!cleave && duel.parryUntil >= now) return { ...state, heavy: true, actionAt: now, feedback: 'deflect' };
  const health = Math.max(0, duel.health - (cleave ? 2 : 1));
  return { ...state, health, combo: 0, feedback: health === 0 ? 'fall' : 'hit' };
}
