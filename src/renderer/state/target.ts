import type { TargetRef } from '@shared/project';

// The id of a sprite's or the stage's row in the Project panel.
export const targetId = (target: TargetRef): string => (target.kind === 'stage' ? 'stage' : `sprite:${target.name}`);

export const sameTarget = (a: TargetRef | null, b: TargetRef | null): boolean =>
  !!a && !!b && targetId(a) === targetId(b);
