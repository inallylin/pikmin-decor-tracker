import { fileURLToPath } from 'node:url';
import { CatalogError, loadCatalog } from './catalog';

// 不連資料庫，只驗證 catalog.yaml 的格式與規則
const path = fileURLToPath(new URL('../catalog.yaml', import.meta.url));
loadCatalog(path)
  .then((cats) => {
    const subs = cats.reduce((n, c) => n + c.subcategories.length, 0);
    console.log(`OK：${cats.length} 個大類別、${subs} 個小類別`);
  })
  .catch((err) => {
    console.error(err instanceof CatalogError ? err.message : err);
    process.exit(1);
  });
