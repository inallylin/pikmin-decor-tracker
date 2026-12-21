import { IconBowlFilled, IconCrownFilled, IconLeafFilled } from '@tabler/icons-vue'
import type { Component } from 'vue'
import type { PikminStatus } from '@pikmin/shared'

/** 各階段的 icon（依 pot → sprout → decor 順序）；label 暫用 status，加入翻譯時再換 */
export const STATUS_ICONS: readonly { status: PikminStatus, icon: Component }[] = [
  { status: 'pot', icon: IconBowlFilled },
  { status: 'sprout', icon: IconLeafFilled },
  { status: 'decor', icon: IconCrownFilled }
]
