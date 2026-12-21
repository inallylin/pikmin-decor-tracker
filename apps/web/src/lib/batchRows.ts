import {
  COLOR_CODES,
  isInInventory,
  type Category,
  type CategoryVariant,
  type ColorCode,
  type Pikmin,
  type PikminStatus,
  type StatusCounts,
  VARIANT_KINDS
} from '@pikmin/shared'

/** batch 新增的 key（不含 categoryId，表單只處理一個 category） */
export interface BatchKey {
  type: string | null
  color: ColorCode | null
  variantId: string | null
}

/**
 * - walk：萬步盆（只能填 pot）
 * - pot：一般盆，variant 未知（pot、sprout）
 * - unknown：萬步盆與一般盆的 key 相同而合併（例如雨天，pot、sprout）
 * - eventPot：event 的盆，variant 未知（該 type 有兩款以上時；只能填 pot）
 * - variant：指定 variant（可填的欄見 variantStatuses）
 */
export type BatchRowKind = 'walk' | 'pot' | 'unknown' | 'eventPot' | 'variant'

export interface BatchRow {
  id: string
  kind: BatchRowKind
  key: BatchKey
  variant: CategoryVariant | null
  /** 可輸入的欄；其他欄停用 */
  statuses: PikminStatus[]
}

export interface BatchLayout {
  /** type 為 null 的列，放在最上方，不隨 type 切換 */
  topRows: BatchRow[]
  /** type-selector 的選項，依 kind（normal → rare → event）排列；未解鎖時不含 rare type，event 一律包含 */
  types: string[]
  /** 各 type 區塊內的列：一般盆列在前，再來是 variant 列 */
  rowsByType: Map<string, BatchRow[]>
}

export const batchKeyId = (k: BatchKey): string => JSON.stringify([k.type, k.color, k.variantId])

const colorIndex = (c: ColorCode | null) => (c === null ? -1 : COLOR_CODES.indexOf(c))
const byColor = <T extends { key: BatchKey }>(rows: T[]) =>
  [...rows].sort((a, b) => colorIndex(a.key.color) - colorIndex(b.key.color))
const unique = <T>(list: T[]) => [...new Set(list)]

const makeRow = (kind: BatchRowKind, key: BatchKey, statuses: PikminStatus[], variant: CategoryVariant | null = null): BatchRow => {
  return { id: batchKeyId(key), kind, key, variant, statuses }
}

/**
 * variant 可新增的 status（batch 的 variant 列與單筆新增共用）：
 * - normal：可由盆推得（pot_shows_type，且該 type 的該顏色只有一款）→ pot / sprout / decor，否則只有 decor
 * - event：可由盆推得（該 type 只有一款）→ pot / decor（沒有苗階段），否則只有 decor
 * - rare：沒有稀有盆，只有 decor；category 未解鎖 → 無
 */
export const variantStatuses = (category: Category, variant: CategoryVariant): PikminStatus[] => {
  const sameType = category.variants.filter(v => v.type === variant.type)
  switch (variant.kind) {
    case 'rare':
      return category.locked ? [] : ['decor']
    case 'event':
      return sameType.length === 1 ? ['pot', 'decor'] : ['decor']
    case 'normal': {
      const sameTypeColor = sameType.filter(v => v.color === variant.color)
      return category.potShowsType && sameTypeColor.length === 1 ? ['pot', 'sprout', 'decor'] : ['decor']
    }
  }
}

const kindIndex = (v: CategoryVariant) => VARIANT_KINDS.indexOf(v.kind)

/**
 * 依 CLAUDE.md「batch 新增」推導表單的列（萬步盆、一般盆只看 normal variant）：
 * - 只能推得唯一值時自動帶入：只有一個 normal type 時帶入 type，只有一種顏色時帶入顏色
 * - event 的盆：該 type 有兩款以上時一列，帶入 type，只有一種顏色時帶入顏色
 * - variant 可由盆推得 = pot_shows_type 為 true，且該 type 的該顏色只有一款
 * - 萬步盆列與某個一般盆列的 key 相同時合併
 */
export const batchLayout = (category: Category): BatchLayout => {
  const normal = category.variants.filter(v => v.kind === 'normal')
  const normalTypes = unique(normal.map(v => v.type))
  const normalColors = unique(normal.map(v => v.color))
  const autoType = normalTypes.length === 1 ? normalTypes[0]! : null
  const autoColor = normalColors.length === 1 ? normalColors[0]! : null
  const sameTypeColor = (type: string, color: ColorCode) =>
    normal.filter(v => v.type === type && v.color === color).length

  // 一般盆列
  const potRows: BatchRow[] = []
  if (category.potShowsType) {
    for (const type of normalTypes) {
      for (const color of unique(normal.filter(v => v.type === type).map(v => v.color))) {
        if (sameTypeColor(type, color) > 1) potRows.push(makeRow('pot', { type, color, variantId: null }, ['pot', 'sprout']))
      }
    }
  } else {
    for (const color of normalColors) {
      potRows.push(makeRow('pot', { type: autoType, color, variantId: null }, ['pot', 'sprout']))
    }
  }

  // 萬步盆列：與一般盆列的 key 相同時合併
  const walk = makeRow('walk', { type: autoType, color: autoColor, variantId: null }, ['pot'])
  const merged = potRows.findIndex(r => r.id === walk.id)
  const keyRows = merged === -1
    ? [walk, ...potRows]
    : potRows.map((r, i) => (i === merged ? { ...r, kind: 'unknown' as const } : r))

  // event 盆列：該 type 有兩款以上時（只有一款時 variant 列即可填 pot）
  const eventPotRows: BatchRow[] = []
  const events = category.variants.filter(v => v.kind === 'event')
  for (const type of unique(events.map(v => v.type))) {
    const variants = events.filter(v => v.type === type)
    if (variants.length < 2) continue
    const colors = unique(variants.map(v => v.color))
    eventPotRows.push(makeRow('eventPot', { type, color: colors.length === 1 ? colors[0]! : null, variantId: null }, ['pot']))
  }

  // variant 列（rare 只在已解鎖時出現；event 一律出現）
  const visible = category.variants.filter(v => v.kind !== 'rare' || !category.locked)
  const variantRows = visible.map(v =>
    makeRow('variant', { type: v.type, color: v.color, variantId: v.id }, variantStatuses(category, v), v))

  // sort 為穩定排序，同 kind 維持 YAML 中的順序
  const types = unique([...visible].sort((a, b) => kindIndex(a) - kindIndex(b)).map(v => v.type))
  const rowsByType = new Map(types.map(type => [type, [
    ...byColor(keyRows.filter(r => r.key.type === type)),
    ...eventPotRows.filter(r => r.key.type === type),
    ...byColor(variantRows.filter(r => r.key.type === type))
  ]]))
  const topRows = [
    ...keyRows.filter(r => r.kind === 'walk' && r.key.type === null),
    ...byColor(keyRows.filter(r => r.kind !== 'walk' && r.key.type === null))
  ]
  return { topRows, types, rowsByType }
}

/** 各 key 目前的庫存（未刪除、未野放），以 batchKeyId 為索引 */
export const inventoryByKey = (pikmins: Iterable<Pikmin>, categoryId: string): Map<string, StatusCounts> => {
  const map = new Map<string, StatusCounts>()
  for (const p of pikmins) {
    if (p.categoryId !== categoryId || !isInInventory(p)) continue
    const id = batchKeyId(p)
    const counts = map.get(id) ?? { pot: 0, sprout: 0, decor: 0 }
    counts[p.status]++
    map.set(id, counts)
  }
  return map
}
