/** 狀態推進：盆 → 苗 → 裝飾 */
export const STAGES = ['pot', 'sprout', 'decor'] as const;
export type Stage = (typeof STAGES)[number];

/** 可以推進的來源階段（裝飾是最後一階） */
export const ADVANCEABLE_STAGES = ['pot', 'sprout'] as const;
export type AdvanceableStage = (typeof ADVANCEABLE_STAGES)[number];

export function nextStage(stage: AdvanceableStage): Stage {
  return stage === 'pot' ? 'sprout' : 'decor';
}
