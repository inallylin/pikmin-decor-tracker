import type { ColorCode } from '@pikmin/shared'

/** 各色皮克敏在介面上的顯示色（只用於 UI，與資料無關） */
export const COLOR_SWATCHES: Record<ColorCode, { color: string, textColor: string }> = {
  red: { color: '#e53935', textColor: '#fff' },
  yellow: { color: '#fdd835', textColor: '#333' },
  blue: { color: '#1e88e5', textColor: '#fff' },
  purple: { color: '#8e24aa', textColor: '#fff' },
  white: { color: '#f5f5f5', textColor: '#333' },
  winged: { color: '#ec407a', textColor: '#fff' },
  rock: { color: '#757575', textColor: '#fff' },
  ice: { color: '#4dd0e1', textColor: '#333' }
}
