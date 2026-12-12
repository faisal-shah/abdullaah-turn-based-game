export const playerClips = { pickup: 'PickUp', rest: 'Lie_Pose', rise: 'Lie_StandUp' } as const;

export const characterClips = {
  idle: 'Idle', walk: 'Walking_A', run: 'Running_A', interact: 'Interact',
  strike: '1H_Melee_Attack_Slice_Diagonal', thrust: '1H_Melee_Attack_Stab',
  sweep: '1H_Melee_Attack_Slice_Horizontal', heavy: '1H_Melee_Attack_Chop',
  parry: 'Block', dodge: 'Dodge_Backward', hit: 'Hit_A', fall: 'Death_A',
  spell: 'Spellcast_Shoot', hold: '2H_Melee_Idle',
  ...playerClips,
} as const;

export type AnimationName = keyof typeof characterClips;
