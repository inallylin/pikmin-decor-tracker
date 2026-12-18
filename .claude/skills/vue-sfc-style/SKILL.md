---
name: vue-sfc-style
description: 本專案 Vue 單檔元件 `<script setup>` 的撰寫慣例：import 分組順序、區段註解（define、refs、state、computed、methods、watch、mounted 等）與區段順序。在 apps/web 新增或修改任何 .vue 檔的 script 時使用。
---

# Vue `<script setup>` 撰寫慣例

適用於 `apps/web/src/**/*.vue`。ESLint 管不到的排版規則都在這裡；ESLint 已強制的規則（無分號、單引號、arrow function、`@/` 絕對路徑、`<script>` → `<template>` → `<style>`）見 CLAUDE.md，修改後仍要執行 `pnpm lint`。

## 1. import 順序

依下列四組排列，組與組之間不空行：

1. 元件的 default import：`import CategoryCard from '@/components/CategoryCard.vue'`
2. 其他 default import（工具、函式庫）：`import dayjs from 'dayjs'`
3. 具名 import：`import { computed, ref } from 'vue'`、`import { NCard } from 'naive-ui'`、`import { IconBox } from '@tabler/icons-vue'`、`import { colorRows } from '@/lib/variantGroups'`
4. 只有型別的 import：`import type { Category } from '@pikmin/shared'`

- 具名 import 中夾帶型別時可以寫成 inline `type`（例如 `import { computed, type Component } from 'vue'`），仍放在第 3 組。
- 同一組內的順序不限。
- imports 不需要區段註解。

## 2. imports 之後：local types、utils 初始化

imports 之後空一行，接著寫 local types，再寫 utils 的初始化（store、router、`useMessage()` 等）。這部分不需要區段註解。type 與 const 之間空一行：

```ts
type LocalTypes = 'test' | 'foo' | 'bar'

const utils = useUtilsA()
```

## 3. 區段註解

之後的程式依用途分區段，每個區段以下列註解開頭（同 VS Code snippet `vreg`）：

```ts
// =================
//
// computed
//
```

區段註解前後各空一行；區段內的每個宣告之間也空一行。

一般順序（只寫有用到的區段）：

1. `define`：`defineProps`、`defineEmits`、`defineModel` 等
2. `refs`：template ref（`useTemplateRef`）
3. `state`：`ref`、`reactive`，以及元件內使用的常數
4. `computed`
5. `methods`
6. `watch`
7. `created`：setup 階段直接執行的初始化（例如載入資料）
8. `mounted`：`onMounted`
9. `unmounted`：`onUnmounted`、`onBeforeUnmount`
10. `expose`：`defineExpose`

- 可以自訂區段名稱，不限於上述（例如 `// events`、`// visibility`），放在最合理的位置。
- 有特殊情境時（例如 watch 依賴某個 method 必須先定義，arrow function 不會 hoist）可以不照上述順序，必要時加一行註解說明原因。

## 範例

`apps/web/src/components/PikminSummary.vue` 已依此慣例整理。下面是同一個元件補上 local types、utils 初始化的完整示意：

```vue
<script setup lang="ts">
import { computed, ref, watch, type Component } from 'vue'
import { IconBox, IconLeaf, IconFlare } from '@tabler/icons-vue'
import { COLOR_SWATCHES } from '@/constants/colors'
import type { CategoryVariant, PikminStatus, StatusCounts } from '@pikmin/shared'

type LocalTypes = 'test' | 'foo' | 'bar'

const utils = useUtilsA()

// =================
//
// define
//

const props = defineProps<{
  variant: CategoryVariant
  /** 沒有任何 pikmin 時為 undefined */
  counts: StatusCounts | undefined
  /** rare variant 且 category 未解鎖 */
  locked?: boolean
}>()

// =================
//
// state
//

/** 各階段的 icon；label 暫用 status，加入翻譯時再換 */
const STATUS_ICONS: { status: PikminStatus, icon: Component }[] = [
  { status: 'pot', icon: IconBox },
  { status: 'sprout', icon: IconLeaf },
  { status: 'decor', icon: IconFlare }
]

const imageFailed = ref(false)

// =================
//
// computed
//

const swatch = computed(() => COLOR_SWATCHES[props.variant.color])

const showImage = computed(() => !!props.variant.imageUrl && !imageFailed.value)

// =================
//
// watch
//

// 沒有圖片或載入失敗時退回顯示顏色
watch(() => props.variant.imageUrl, () => {
  imageFailed.value = false
})
</script>
```
