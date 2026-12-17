import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { sign } from 'hono/jwt'
import pg from 'pg'
import { databaseUrl, jwtSecret } from './env'

/*
 * API smoke test：對執行中的 API（預設 wrangler dev，:8787）逐一呼叫並檢查回應。
 * - 直接在資料庫建立兩個暫時使用者與 refresh token、以 JWT_SECRET 簽發 access token，結束時刪除（不會動到真實帳號）。
 * - 依賴 seed/catalog.yaml 的範例主資料（forest、bakery、sushi、academy、weather-rainy）。
 * 用法：先 `pnpm dev:api`，再 `pnpm smoke`（可用 SMOKE_API 指定其他位址）。
 */

type Res = { status: number, etag: string | null, body: any }
type User = { id: string, token: string, refreshToken: string }

const API = process.env.SMOKE_API ?? 'http://localhost:8787'
const db = new pg.Client({ connectionString: databaseUrl() })
await db.connect()

const secret = jwtSecret()
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

/** 與後端相同格式的 access token；exp 可指定成過去的時間來測試過期 */
const accessToken = async (userId: string, ttlSeconds = 15 * 60): Promise<string> => {
  const iat = Math.floor(Date.now() / 1000)
  return sign({ sub: userId, iat, exp: iat + ttlSeconds }, secret, 'HS256')
}

const insertRefreshToken = async (userId: string, lastUsed = 'now()'): Promise<string> => {
  const refreshToken = randomBytes(32).toString('base64url')
  await db.query(
    `INSERT INTO refresh_tokens (id, user_id, last_used_at) VALUES ($1, $2, ${lastUsed})`,
    [sha256(refreshToken), userId]
  )
  return refreshToken
}

const makeUser = async (label: string): Promise<User> => {
  const { rows: [u] } = await db.query<{ id: string }>(
    'INSERT INTO users (google_sub, display_name) VALUES (\'test:smoke-\' || gen_random_uuid(), $1) RETURNING id',
    [label]
  )
  return { id: u!.id, token: await accessToken(u!.id), refreshToken: await insertRefreshToken(u!.id) }
}

let pass = 0
let fail = 0
const check = (name: string, cond: boolean, extra?: unknown) => {
  if (cond) pass++
  else fail++
  const detail = !cond && extra !== undefined ? `  → ${JSON.stringify(extra)?.slice(0, 400)}` : ''
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail}`)
}

const call = async (user: User | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Res> => {
  const res = await fetch(API + path, {
    method,
    headers: {
      ...(user ? { authorization: `Bearer ${user.token}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...headers
    },
    body: body ? JSON.stringify(body) : undefined
  })
  return { status: res.status, etag: res.headers.get('etag'), body: await res.json().catch(() => null) }
}

const now = new Date().toISOString()
const newPikmin = (o: Record<string, unknown>) => ({ id: randomUUID(), foundAt: now, ...o })
const locked = (r: Res, id: string): boolean => r.body.find((c: any) => c.id === id).locked

const users: User[] = []
try {
  const A = await makeUser('smoke A')
  const B = await makeUser('smoke B')
  users.push(A, B)

  // ---------- 登入 token ----------
  let r = await call(A, 'GET', '/api/me')
  check('access token：GET /api/me', r.status === 200 && r.body.id === A.id && r.body.displayName === 'smoke A', r.body)
  r = await call(null, 'GET', '/api/me', null, { authorization: `Bearer ${await accessToken(A.id, -60)}` })
  check('過期的 access token：401', r.status === 401 && r.body.error === 'unauthorized', r)
  r = await call(null, 'GET', '/api/me', null, { authorization: `Bearer ${(await sign({ sub: A.id, iat: 0, exp: 9999999999 }, 'wrong-secret', 'HS256'))}` })
  check('簽章錯誤的 access token：401', r.status === 401, r)
  r = await call(null, 'GET', '/api/me', null, { authorization: 'Basic abc' })
  check('非 Bearer 的 Authorization：401', r.status === 401, r)
  r = await call(null, 'GET', '/api/categories', null, { authorization: 'Bearer nope' })
  check('categories 帶無效 token：401（不當成未登入）', r.status === 401, r)
  r = await call(null, 'GET', '/api/me', null, { cookie: 'sid=whatever' })
  check('cookie 不再有效：401', r.status === 401, r)

  r = await call(null, 'POST', '/api/auth/refresh', { refreshToken: A.refreshToken })
  check('refresh：回應 accessToken、expiresIn，不輪替', r.status === 200 && typeof r.body.accessToken === 'string' && r.body.expiresIn === 900 && !('refreshToken' in r.body), r.body)
  const refreshed = r.body.accessToken as string
  r = await call(null, 'GET', '/api/me', null, { authorization: `Bearer ${refreshed}` })
  check('換發的 access token 可用', r.status === 200 && r.body.id === A.id, r.body)
  r = await call(null, 'POST', '/api/auth/refresh', { refreshToken: A.refreshToken })
  check('同一支 refresh token 可重複換發', r.status === 200, r.status)
  r = await call(null, 'POST', '/api/auth/refresh', { refreshToken: 'nope' })
  check('不存在的 refresh token：401', r.status === 401 && r.body.error === 'unauthorized', r)
  r = await call(null, 'POST', '/api/auth/refresh', {})
  check('refresh 缺少 refreshToken：400', r.status === 400 && r.body.error === 'invalid_request', r.body)
  const stale = await insertRefreshToken(A.id, 'now() - interval \'91 days\'')
  r = await call(null, 'POST', '/api/auth/refresh', { refreshToken: stale })
  const staleRows = (await db.query('SELECT 1 FROM refresh_tokens WHERE id = $1', [sha256(stale)])).rowCount
  check('閒置超過 90 天：401 並刪除', r.status === 401 && staleRows === 0, { status: r.status, staleRows })
  const device2 = await insertRefreshToken(A.id)
  r = await call(null, 'POST', '/api/auth/logout', { refreshToken: device2 })
  check('logout：204', r.status === 204, r.status)
  r = await call(null, 'POST', '/api/auth/refresh', { refreshToken: device2 })
  check('logout 後無法換發', r.status === 401, r.status)
  r = await call(null, 'POST', '/api/auth/refresh', { refreshToken: A.refreshToken })
  check('其他裝置的 refresh token 不受影響', r.status === 200, r.status)
  r = await call(null, 'POST', '/api/auth/logout', { refreshToken: device2 })
  check('重複 logout：仍 204', r.status === 204, r.status)
  r = await call(null, 'POST', '/api/auth/google', { code: 'x', codeVerifier: 'short', nonce: 'n' })
  check('google 登入 codeVerifier 太短：400', r.status === 400, r.body)

  // ---------- categories ----------
  r = await call(null, 'GET', '/api/categories')
  const forest = r.body.find((c: any) => c.id === 'forest')
  check('未登入 categories：全部 locked、包含 rare variant', r.status === 200 && r.body.every((c: any) => c.locked) && forest.variants.some((v: any) => v.rare), r.body?.length)
  check('variant 有自動組成的 id 與 type / rare / color，沒有 name', forest.variants[0].id === 'forest-acorn-red' && forest.variants[0].type === 'acorn' && forest.variants[0].rare === false && forest.variants[0].color === 'red' && !('name' in forest.variants[0]) && !('name' in forest), forest.variants[0])
  check('顏色 rock', forest.variants.some((v: any) => v.color === 'rock' && v.id === 'forest-acorn-rock'))
  const rainy = r.body.find((c: any) => c.id === 'weather-rainy')
  check('不細分的 category：type 為 default、同色加序號', rainy.variants.map((v: any) => v.id).join() === 'weather-rainy-default-blue,weather-rainy-default-blue-2,weather-rainy-default-blue-3' && rainy.variants.every((v: any) => v.type === 'default'), rainy.variants)
  r = await call(A, 'GET', '/api/categories')
  const etagA0 = r.etag
  check('登入 categories：全部 locked、有 ETag', r.status === 200 && r.body.every((c: any) => c.locked) && !!etagA0, r.etag)
  r = await call(A, 'GET', '/api/categories', null, { 'If-None-Match': etagA0! })
  check('ETag 相同：304', r.status === 304, r.status)
  r = await call(B, 'GET', '/api/categories', null, { 'If-None-Match': etagA0! })
  check('其他使用者帶 A 的 ETag：不可 304', r.status === 200, r.status)

  // ---------- 驗證 ----------
  r = await call(A, 'GET', '/api/pikmins')
  check('pikmins 列表：空，回應只有 pikmins', r.status === 200 && r.body.pikmins.length === 0 && Object.keys(r.body).join() === 'pikmins', r.body)
  r = await call(null, 'GET', '/api/pikmins')
  check('未登入：401 unauthorized', r.status === 401 && r.body.error === 'unauthorized', r)
  r = await call(A, 'POST', '/api/pikmins', { id: 'nope', categoryId: 'academy', status: 'pot', foundAt: now })
  check('id 非 UUID：400 invalid_request', r.status === 400 && r.body.error === 'invalid_request', r.body)
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'no-such', status: 'pot' }))
  check('不存在的 category：422', r.status === 422 && r.body.error === 'unprocessable', r.body)
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'academy', variantId: 'forest-acorn-red', status: 'pot' }))
  check('variant 不屬於 category：422', r.status === 422, r.body)
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'academy', variantId: 'academy-default-red', color: 'blue', status: 'pot' }))
  check('color 與 variant 不一致：422', r.status === 422, r.body)
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'sushi', color: 'ice', status: 'pot' }))
  check('category 中沒有該顏色（壽司沒有冰）：422', r.status === 422, r.body)
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'academy', color: 'red', status: 'decor' }))
  check('decor 沒有 variant：422', r.status === 422, r.body)

  // ---------- 建立、id 重複、萬步盆、雨天 ----------
  const walk = newPikmin({ categoryId: 'forest', status: 'pot', name: '萬步盆' })
  r = await call(A, 'POST', '/api/pikmins', walk)
  check('萬步盆（只有 category）：201、color/variant 為 null、預設值', r.status === 201 && r.body.pikmin.color === null && r.body.pikmin.variantId === null && r.body.pikmin.remark === '' && r.body.category.locked === true, r.body)
  r = await call(A, 'POST', '/api/pikmins', walk)
  check('同一個 id 重送：409 id_conflict（只有 error、message）', r.status === 409 && Object.keys(r.body).join() === 'error,message' && r.body.error === 'id_conflict' && r.body.message === 'id already exists', r.body)
  r = await call(A, 'POST', '/api/pikmins', { ...walk, categoryId: 'nope' })
  check('id 重複優先於其他檢查：409 而非 422', r.status === 409 && r.body.error === 'id_conflict', r.body)
  r = await call(A, 'GET', '/api/pikmins')
  check('重送沒有重複建立', r.body.pikmins.filter((p: any) => p.id === walk.id).length === 1, r.body.pikmins.length)
  r = await call(B, 'POST', '/api/pikmins', walk)
  check('其他使用者用同一個 id：409 id_conflict', r.status === 409 && r.body.error === 'id_conflict', r.body)
  const rain = newPikmin({ categoryId: 'weather-rainy', color: 'blue', status: 'sprout' })
  r = await call(A, 'POST', '/api/pikmins', rain)
  check('雨天（只有顏色）：201', r.status === 201 && r.body.pikmin.color === 'blue', r.body)
  r = await call(A, 'PUT', `/api/pikmins/${rain.id}`, { status: 'decor', variantId: 'weather-rainy-default-blue-2', foundAt: now })
  check('PUT 指定 variant 並變裝飾：color 以 variant 回寫', r.status === 200 && r.body.pikmin.variantId === 'weather-rainy-default-blue-2' && r.body.pikmin.color === 'blue' && r.body.pikmin.status === 'decor', r.body)
  r = await call(A, 'PUT', `/api/pikmins/${rain.id}`, { status: 'decor', variantId: 'weather-rainy-default-blue-2', foundAt: now, categoryId: 'forest' })
  check('PUT 修改 categoryId：422', r.status === 422, r.body)
  r = await call(B, 'PUT', `/api/pikmins/${rain.id}`, { status: 'pot', foundAt: now })
  check('PUT 其他使用者的 pikmin：404', r.status === 404 && r.body.error === 'not_found', r.body)

  // ---------- 學院：解鎖、鎖回 ----------
  const ac: Record<string, ReturnType<typeof newPikmin>> = {}
  for (const color of ['red', 'yellow']) {
    ac[color] = newPikmin({ categoryId: 'academy', variantId: `academy-default-${color}`, status: 'decor' })
    r = await call(A, 'POST', '/api/pikmins', ac[color])
  }
  check('學院還差藍：仍 locked', r.status === 201 && r.body.category.locked === true, r.body)
  ac.blue = newPikmin({ categoryId: 'academy', variantId: 'academy-default-blue', status: 'decor' })
  r = await call(A, 'POST', '/api/pikmins', ac.blue)
  check('學院三色都有裝飾：解鎖', r.status === 201 && r.body.category.locked === false, r.body)
  r = await call(A, 'GET', '/api/categories', null, { 'If-None-Match': etagA0! })
  check('寫入後 ETag 改變：200 且學院已解鎖', r.status === 200 && locked(r, 'academy') === false && locked(r, 'forest') === true, r.status)

  // 第二隻紅色裝飾；改回第一隻 → 不鎖回
  const red2 = newPikmin({ categoryId: 'academy', variantId: 'academy-default-red', status: 'decor' })
  await call(A, 'POST', '/api/pikmins', red2)
  r = await call(A, 'PUT', `/api/pikmins/${ac.red!.id}`, { variantId: 'academy-default-red', status: 'sprout', foundAt: now })
  check('紅色還有其他裝飾：改回苗不鎖回', r.status === 200 && r.body.category.locked === false, r.body)
  r = await call(A, 'PUT', `/api/pikmins/${ac.yellow!.id}`, { variantId: 'academy-default-yellow', status: 'decor', foundAt: now, releasedAt: now, name: '已野放' })
  check('野放：不影響解鎖', r.status === 200 && r.body.pikmin.releasedAt !== null && r.body.category.locked === false, r.body)
  r = await call(A, 'DELETE', `/api/pikmins/${red2.id}`)
  check('刪除紅色最後一隻裝飾：鎖回', r.status === 200 && r.body.pikmin.deletedAt !== null && r.body.category.locked === true, r.body)
  r = await call(A, 'DELETE', `/api/pikmins/${red2.id}`)
  check('重複刪除：404 not_found', r.status === 404 && r.body.error === 'not_found', r.body)
  r = await call(A, 'PUT', `/api/pikmins/${red2.id}`, { status: 'pot', foundAt: now })
  check('PUT 已刪除的 pikmin：404', r.status === 404, r.body)
  r = await call(A, 'POST', '/api/pikmins', red2)
  check('已刪除的 id 再建立：409 id_conflict', r.status === 409 && r.body.error === 'id_conflict', r.body)
  r = await call(A, 'PUT', `/api/pikmins/${ac.red!.id}`, { variantId: 'academy-default-red', status: 'decor', foundAt: now })
  check('再次補齊：重新解鎖', r.status === 200 && r.body.category.locked === false, r.body)

  // ---------- 麵包店：rare 規則 ----------
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'bakery', variantId: 'bakery-rare-baguette-red', status: 'pot' }))
  check('未解鎖時建立 rare pikmin：409 category_locked', r.status === 409 && r.body.error === 'category_locked' && r.body.categoryId === 'bakery', r.body)
  const bakery = (await call(null, 'GET', '/api/categories')).body.find((c: any) => c.id === 'bakery')
  const bakeryPk: Record<string, ReturnType<typeof newPikmin>> = {}
  for (const v of bakery.variants.filter((v: any) => !v.rare)) {
    bakeryPk[v.id] = newPikmin({ categoryId: 'bakery', variantId: v.id, status: 'decor' })
    r = await call(A, 'POST', '/api/pikmins', bakeryPk[v.id])
  }
  check('麵包店所有非 rare variant 都有裝飾：解鎖', r.status === 201 && r.body.category.locked === false, r.body)
  const rare = newPikmin({ categoryId: 'bakery', variantId: 'bakery-rare-baguette-red', status: 'pot' })
  r = await call(A, 'POST', '/api/pikmins', rare)
  check('解鎖後建立 rare pikmin：201', r.status === 201, r.body)
  const pastryRed = bakeryPk['bakery-pastry-red']!
  r = await call(A, 'PUT', `/api/pikmins/${pastryRed.id}`, { variantId: 'bakery-pastry-red', status: 'sprout', foundAt: now })
  check('會鎖回但有 rare pikmin：409 rare_pikmins_exist 並列出 id', r.status === 409 && r.body.error === 'rare_pikmins_exist' && r.body.pikminIds.includes(rare.id), r.body)
  r = await call(A, 'GET', '/api/pikmins')
  check('409 時整筆回滾：糕點紅仍為裝飾', r.body.pikmins.find((p: any) => p.id === pastryRed.id).status === 'decor')
  r = await call(A, 'PUT', `/api/pikmins/${pastryRed.id}`, { variantId: 'bakery-pastry-yellow', status: 'decor', foundAt: now })
  check('唯一的糕點紅改成糕點黃（同 status）：紅失去最後一隻 → 有 rare，409', r.status === 409 && r.body.error === 'rare_pikmins_exist', r.body)
  r = await call(A, 'PUT', `/api/pikmins/${pastryRed.id}`, { variantId: 'bakery-rare-baguette-blue', status: 'decor', foundAt: now })
  check('把一般裝飾改成 rare（造成鎖回且寫入後有 rare）：409', r.status === 409 && r.body.error === 'rare_pikmins_exist', r.body)
  r = await call(A, 'DELETE', `/api/pikmins/${rare.id}`)
  check('刪除 rare pikmin：不影響解鎖', r.status === 200 && r.body.category.locked === false, r.body)
  r = await call(A, 'PUT', `/api/pikmins/${pastryRed.id}`, { variantId: 'bakery-pastry-yellow', status: 'decor', foundAt: now })
  check('沒有 rare 後，紅改成黃：鎖回', r.status === 200 && r.body.category.locked === true, r.body)

  // ---------- 列表 ----------
  const list = (await call(A, 'GET', '/api/pikmins')).body
  check('列表不含已刪除', list.pikmins.every((p: any) => p.deletedAt === null) && !list.pikmins.some((p: any) => p.id === red2.id))

  // ---------- 並行：寫入依序執行 ----------
  const progress = async () => Number((await db.query('SELECT progress_rev FROM users WHERE id = $1', [A.id])).rows[0].progress_rev)
  const before = await progress()
  const par = await Promise.all(Array.from({ length: 5 }, () =>
    call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'sushi', color: 'red', status: 'pot' }))))
  check('5 個並行建立：全部 201、progress_rev 加 5', par.every(p => p.status === 201) && (await progress()) === before + 5, par.map(p => p.status))

  // ---------- 其他 ----------
  r = await call(A, 'GET', '/api/nope')
  check('未知路徑：404 not_found', r.status === 404 && r.body.error === 'not_found', r)
  r = await call(A, 'GET', '/api/export')
  check('export 尚未實作：501', r.status === 501, r.status)
} catch (err) {
  fail++
  console.error(err instanceof TypeError && /fetch failed/.test(err.message) ? `連不上 ${API}，請先執行 pnpm dev:api` : err)
} finally {
  const ids = users.map(u => u.id)
  await db.query('DELETE FROM users WHERE id = ANY($1)', [ids])
  await db.end()
  console.log(`\n${pass} passed, ${fail} failed；暫時使用者已刪除`)
  process.exitCode = fail ? 1 : 0
}
