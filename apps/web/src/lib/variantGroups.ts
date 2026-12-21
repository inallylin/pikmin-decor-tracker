import { COLOR_CODES, VARIANT_KINDS, type CategoryVariant, type ColorCode, type VariantKind } from '@pikmin/shared'

export interface VariantGroup {
  type: string
  kind: VariantKind
  variants: CategoryVariant[]
}

/**
 * 依 type 分組。組的順序先依 kind（normal → rare → event），
 * 同 kind 內依 variant 第一次出現的順序（即 YAML 中 type 的順序）。
 */
export const groupByType = (variants: readonly CategoryVariant[]): VariantGroup[] => {
  const groups = new Map<string, VariantGroup>()
  for (const v of variants) {
    const group = groups.get(v.type)
    if (group) group.variants.push(v)
    else groups.set(v.type, { type: v.type, kind: v.kind, variants: [v] })
  }
  // sort 為穩定排序，同 kind 維持原順序
  return [...groups.values()].sort((a, b) => VARIANT_KINDS.indexOf(a.kind) - VARIANT_KINDS.indexOf(b.kind))
}

/** type 的 kind；type 為 null 或不存在時為 null */
export const kindOfType = (variants: readonly CategoryVariant[], type: string | null): VariantKind | null =>
  (type === null ? null : variants.find(v => v.type === type)?.kind ?? null)

/** 第一行 red ~ purple，第二行 white ~ ice */
const ROWS: readonly (readonly ColorCode[])[] = [COLOR_CODES.slice(0, 4), COLOR_CODES.slice(4)]

/**
 * 依顏色順序排成固定兩行；同色多款維持原本順序並排。
 * 沒有任何 variant 的行不回傳（例如只有藍色時只有一行）。
 */
export const colorRows = <V extends { color: ColorCode }>(variants: readonly V[]): V[][] => {
  return ROWS
    .map(colors => colors.flatMap(color => variants.filter(v => v.color === color)))
    .filter(row => row.length > 0)
}
