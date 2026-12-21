import { i18n } from '@/i18n'
import type { CategoryVariant, ColorCode, PikminStatus } from '@pikmin/shared'

/*
 * 主資料與 status 的顯示文字（見 CLAUDE.md「翻譯」）。
 * 以全域的 i18n 取字串：在 template 或 computed 中呼叫時會隨語系切換重新計算，
 * 元件以外（describeError、useQuickCreate 等）也可使用。
 */

const { t, te } = i18n.global

/** 目前語系或 en 有翻譯時取翻譯，都沒有時退回 fallback（主資料的 id） */
const lookup = (key: string, fallback: string): string => (te(key) || te(key, 'en') ? t(key) : fallback)

export const categoryName = (categoryId: string): string => lookup(`category.${categoryId}`, categoryId)

export const typeName = (categoryId: string, type: string): string => lookup(`type.${categoryId}.${type}`, type)

export const colorName = (color: ColorCode): string => lookup(`color.${color}`, color)

export const statusName = (status: PikminStatus): string => t(`status.${status}`)

/**
 * 同一個 type 內同色的第幾款（從 1 開始），依 variants 中的順序（即 YAML 的順序）。
 * variants 至少要包含同 type 的所有 variant（傳 category.variants 或該 type 的分組皆可）。
 */
export const variantOrdinal = (variants: readonly CategoryVariant[], variant: CategoryVariant): number => {
  const sameTypeColor = variants.filter(v => v.type === variant.type && v.color === variant.color)
  return sameTypeColor.findIndex(v => v.id === variant.id) + 1
}

/** variant 的顯示文字：type 名稱 + 顏色名稱，同色第二款起加序號 */
export const variantName = (
  categoryId: string,
  variants: readonly CategoryVariant[],
  variant: CategoryVariant
): string => {
  const n = variantOrdinal(variants, variant)
  const params = { type: typeName(categoryId, variant.type), color: colorName(variant.color), n }
  return t(n > 1 ? 'variant.nameIndexed' : 'variant.name', params)
}
