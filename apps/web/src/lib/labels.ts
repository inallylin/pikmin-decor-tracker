import { COLOR_NAMES, type CatalogVariant } from '@pikmin/shared'

/** variant 的顯示名稱：name 為 NULL 時顯示顏色名稱 */
export const variantLabel = (variant: Pick<CatalogVariant, 'name' | 'color'>) =>
  variant.name ?? COLOR_NAMES[variant.color]
