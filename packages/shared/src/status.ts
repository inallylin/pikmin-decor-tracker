/** pikmin 的階段：盆 → 苗 → 裝飾（萬步盆沒有苗階段） */
export const PIKMIN_STATUSES = ['pot', 'sprout', 'decor'] as const
export type PikminStatus = (typeof PIKMIN_STATUSES)[number]
