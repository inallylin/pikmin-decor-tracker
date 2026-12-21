/**
 * type 的種類（同一個 type 內的 variant 一致）：
 * - normal：一般款式，決定 category 是否完成
 * - rare：category 完成後解鎖；沒有稀有盆
 * - event：活動限定，不算進完成度、不鎖定；有盆、沒有苗階段，盆上看得出 type、看不出顏色
 */
export const VARIANT_KINDS = ['normal', 'rare', 'event'] as const

export type VariantKind = (typeof VARIANT_KINDS)[number]
