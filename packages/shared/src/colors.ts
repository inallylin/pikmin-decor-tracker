/** 皮克敏顏色固定 8 種，順序即 sort_order，id 為順序 + 1（與 pikmin_colors 表一致）。 */
export const COLOR_CODES = [
  'red',
  'yellow',
  'blue',
  'purple',
  'white',
  'pink',
  'gray',
  'ice',
] as const;

export type ColorCode = (typeof COLOR_CODES)[number];

export const COLOR_NAMES: Record<ColorCode, string> = {
  red: '紅',
  yellow: '黃',
  blue: '藍',
  purple: '紫',
  white: '白',
  pink: '粉',
  gray: '灰',
  ice: '冰',
};

export interface PikminColor {
  id: number;
  code: ColorCode;
  name: string;
  sortOrder: number;
}

export const PIKMIN_COLORS: readonly PikminColor[] = COLOR_CODES.map((code, i) => ({
  id: i + 1,
  code,
  name: COLOR_NAMES[code],
  sortOrder: i + 1,
}));

export function colorIdOf(code: ColorCode): number {
  return COLOR_CODES.indexOf(code) + 1;
}

export function colorCodeOf(id: number): ColorCode {
  const code = COLOR_CODES[id - 1];
  if (!code) throw new Error(`Unknown color id: ${id}`);
  return code;
}
