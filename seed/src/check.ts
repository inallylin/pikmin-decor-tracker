import { fileURLToPath } from 'node:url'
import { CatalogError, loadCatalog } from './catalog'

const KIND_MARK = { normal: '·', rare: '★', event: '◆' } as const

// 不連資料庫，只驗證 seed/*.yaml 的格式與規則，並列出每個 type 的 variant 數與顏色分布供目視核對
const dir = fileURLToPath(new URL('..', import.meta.url))
loadCatalog(dir)
  .then((cats) => {
    let variants = 0
    for (const c of cats) {
      console.log(c.id)
      // 依 type 分組（YAML 中 type 的順序），列出 id 範圍供核對
      const groups = new Map<string, typeof c.variants>()
      for (const v of c.variants) {
        const key = `${KIND_MARK[v.kind]} ${v.type}`
        groups.set(key, [...(groups.get(key) ?? []), v])
      }
      for (const [label, vs] of groups) {
        variants += vs.length
        const byColor = new Map<string, number>()
        for (const v of vs) byColor.set(v.color, (byColor.get(v.color) ?? 0) + 1)
        const dist = [...byColor].map(([color, n]) => (n > 1 ? `${color}×${n}` : color)).join(' ')
        console.log(`  ${label}：${vs.length} 款 [${dist}]`)
        for (const v of vs) console.log(`      ${v.id}${v.imageUrl ? '（有圖）' : ''}`)
      }
    }
    console.log(`\nOK：${cats.length} 個 category、${variants} 個 variant`)
  })
  .catch((err) => {
    console.error(err instanceof CatalogError ? err.message : err)
    process.exit(1)
  })
