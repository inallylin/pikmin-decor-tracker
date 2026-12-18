import { COLOR_CODES, type CategoryVariant, type ColorCode } from '@pikmin/shared'

export interface VariantGroup {
  type: string
  rare: boolean
  variants: CategoryVariant[]
}

/** 依 type 分組，組的順序依 variant 第一次出現的順序（即 YAML 中 type 的順序） */
export const groupByType = (variants: readonly CategoryVariant[]): VariantGroup[] => {
  const groups = new Map<string, VariantGroup>()
  for (const v of variants) {
    const group = groups.get(v.type)
    if (group) group.variants.push(v)
    else groups.set(v.type, { type: v.type, rare: v.rare, variants: [v] })
  }
  return [...groups.values()]
}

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
