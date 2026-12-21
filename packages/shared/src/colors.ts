/** 皮克敏顏色固定 8 種，順序即 sort_order，id 為順序 + 1（與 pikmin_colors 表一致）。顯示名稱由前端翻譯。 */
export const COLOR_CODES = [
  'red',
  'yellow',
  'blue',
  'purple',
  'white',
  'winged',
  'rock',
  'ice'
] as const

export type ColorCode = (typeof COLOR_CODES)[number]

export interface PikminColor {
  id: number
  code: ColorCode
  sortOrder: number
}

export const PIKMIN_COLORS: readonly PikminColor[] = COLOR_CODES.map((code, i) => ({
  id: i + 1,
  code,
  sortOrder: i + 1
}))

export const colorIdOf = (code: ColorCode): number => {
  return COLOR_CODES.indexOf(code) + 1
}

export const colorCodeOf = (id: number): ColorCode => {
  const code = COLOR_CODES[id - 1]
  if (!code) throw new Error(`Unknown color id: ${id}`)
  return code
}
