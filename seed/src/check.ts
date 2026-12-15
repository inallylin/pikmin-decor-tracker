import { fileURLToPath } from 'node:url'
import { CatalogError, loadCatalog } from './catalog'

// 不連資料庫，只驗證 seed/*.yaml 的格式與規則，並列出每個 decorType 的 variant 數與顏色分布供目視核對
const dir = fileURLToPath(new URL('..', import.meta.url))
loadCatalog(dir)
  .then((cats) => {
    let types = 0
    let variants = 0
    for (const c of cats) {
      console.log(`${c.id}（${c.name}）`)
      for (const t of c.decorTypes) {
        types++
        variants += t.variants.length
        const byColor = new Map<string, number>()
        for (const v of t.variants) byColor.set(v.color, (byColor.get(v.color) ?? 0) + 1)
        const dist = [...byColor].map(([color, n]) => (n > 1 ? `${color}×${n}` : color)).join(' ')
        const label = t.name ?? '（未命名）'
        console.log(`  ${t.role === 'special' ? '★' : '·'} ${t.id} ${label}：${t.variants.length} 款 [${dist}]`)
      }
    }
    console.log(`\nOK：${cats.length} 個 category、${types} 個 decorType、${variants} 個 variant`)
  })
  .catch((err) => {
    console.error(err instanceof CatalogError ? err.message : err)
    process.exit(1)
  })
