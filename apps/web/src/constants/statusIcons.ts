import { IconBowlFilled, IconCrownFilled, IconGhost, IconLeafFilled } from '@tabler/icons-vue'
import type { Component } from 'vue'
import type { CategoryVariant, PikminStatus } from '@pikmin/shared'

/** 各階段的 icon（依 pot → sprout → decor 順序）；label 暫用 status，加入翻譯時再換 */
export const STATUS_ICONS: readonly { status: PikminStatus, icon: Component }[] = Object.freeze([
  { status: 'pot', icon: IconBowlFilled },
  { status: 'sprout', icon: IconLeafFilled },
  { status: 'decor', icon: IconCrownFilled }
])

export const getPikminDefaultImage = (color: CategoryVariant['color']) => {
  return `https://www.pikminwiki.com/images/8/8d/P4_Yellow_Pikmin.png?88f07#${color}`
}

export const getIcon = (iconName: 'ghost') => {
  return {
    ghost: IconGhost
  }[iconName]
}
