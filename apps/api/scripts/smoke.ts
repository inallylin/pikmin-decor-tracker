import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { sign } from 'hono/jwt'
import pg from 'pg'
import { databaseUrl, jwtSecret } from './env'

/*
 * API smoke test：對執行中的 API（預設 wrangler dev，:8787）逐一呼叫並檢查回應。
 * - 直接在資料庫建立兩個暫時使用者與 refresh token、以 JWT_SECRET 簽發 access token，結束時刪除（不會動到真實帳號）。
 * - 依賴 seed/catalog.yaml 的範例主資料（forest、bakery、sushi-restaurant、university-college、rainy-day、appliances-store、park、station）。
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
  check('未登入 categories：全部 locked、包含 rare variant', r.status === 200 && r.body.every((c: any) => c.locked) && forest.variants.some((v: any) => v.kind === 'rare'), r.body?.length)
  const acornRed = forest.variants.find((v: any) => v.id === 'forest-acorn-red')
  check('variant 有自動組成的 id 與 type / kind / color，沒有 name', acornRed?.type === 'acorn' && acornRed.kind === 'normal' && acornRed.color === 'red' && !('rare' in acornRed) && !('name' in acornRed) && !('name' in forest), acornRed)
  check('rare type 在 YAML 中排在前面、id 為 <type>-rare', forest.variants[0].id === 'forest-stag-beetle-rare-red' && forest.variants[0].kind === 'rare', forest.variants[0])
  check('顏色 rock、winged', forest.variants.some((v: any) => v.color === 'rock' && v.id === 'forest-acorn-rock') && forest.variants.some((v: any) => v.color === 'winged' && v.id === 'forest-acorn-winged'))
  const station = r.body.find((c: any) => c.id === 'station')
  check('event：車站的 gold-ticket', station.variants.filter((v: any) => v.kind === 'event').map((v: any) => v.id).join() === 'station-gold-ticket-red', station.variants)
  const park = r.body.find((c: any) => c.id === 'park')
  const shrine = r.body.find((c: any) => c.id === 'shrine-temple')
  check('potShowsType：森林 true、公園與神社 false', forest.potShowsType === true && park?.potShowsType === false && shrine?.potShowsType === false, { forest: forest.potShowsType, park: park?.potShowsType })
  const rainy = r.body.find((c: any) => c.id === 'rainy-day')
  check('只有一種的 category：type 為官方名稱、同色加序號', rainy.variants.map((v: any) => v.id).join() === 'rainy-day-leaf-hat-blue,rainy-day-leaf-hat-blue-2,rainy-day-leaf-hat-blue-3' && rainy.variants.every((v: any) => v.type === 'leaf-hat'), rainy.variants)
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
  r = await call(A, 'POST', '/api/pikmins', { id: 'nope', categoryId: 'university-college', status: 'pot', foundAt: now })
  check('id 非 UUID：400 invalid_request', r.status === 400 && r.body.error === 'invalid_request', r.body)
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'no-such', status: 'pot' }))
  check('不存在的 category：422', r.status === 422 && r.body.error === 'unprocessable', r.body)
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'university-college', variantId: 'forest-acorn-red', status: 'pot' }))
  check('variant 不屬於 category：422', r.status === 422, r.body)
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'university-college', variantId: 'university-college-college-crest-patch-red', color: 'blue', status: 'pot' }))
  check('color 與 variant 不一致：422', r.status === 422, r.body)
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'sushi-restaurant', color: 'ice', status: 'pot' }))
  check('category 中沒有該顏色（壽司沒有冰）：422', r.status === 422, r.body)
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'university-college', color: 'red', status: 'decor' }))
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
  const rain = newPikmin({ categoryId: 'rainy-day', color: 'blue', status: 'sprout' })
  r = await call(A, 'POST', '/api/pikmins', rain)
  check('雨天（只有顏色）：201', r.status === 201 && r.body.pikmin.color === 'blue', r.body)
  r = await call(A, 'PUT', `/api/pikmins/${rain.id}`, { status: 'decor', variantId: 'rainy-day-leaf-hat-blue-2', foundAt: now })
  check('PUT 指定 variant 並變裝飾：color 以 variant 回寫', r.status === 200 && r.body.pikmin.variantId === 'rainy-day-leaf-hat-blue-2' && r.body.pikmin.color === 'blue' && r.body.pikmin.status === 'decor', r.body)
  r = await call(A, 'PUT', `/api/pikmins/${rain.id}`, { status: 'decor', variantId: 'rainy-day-leaf-hat-blue-2', foundAt: now, categoryId: 'forest' })
  check('PUT 修改 categoryId：422', r.status === 422, r.body)
  r = await call(B, 'PUT', `/api/pikmins/${rain.id}`, { status: 'pot', foundAt: now })
  check('PUT 其他使用者的 pikmin：404', r.status === 404 && r.body.error === 'not_found', r.body)

  // ---------- 學院：解鎖、鎖回 ----------
  const ac: Record<string, ReturnType<typeof newPikmin>> = {}
  for (const color of ['red', 'yellow']) {
    ac[color] = newPikmin({ categoryId: 'university-college', variantId: `university-college-college-crest-patch-${color}`, status: 'decor' })
    r = await call(A, 'POST', '/api/pikmins', ac[color])
  }
  check('學院還差藍：仍 locked', r.status === 201 && r.body.category.locked === true, r.body)
  ac.blue = newPikmin({ categoryId: 'university-college', variantId: 'university-college-college-crest-patch-blue', status: 'decor' })
  r = await call(A, 'POST', '/api/pikmins', ac.blue)
  check('學院三色都有裝飾：解鎖', r.status === 201 && r.body.category.locked === false, r.body)
  r = await call(A, 'GET', '/api/categories', null, { 'If-None-Match': etagA0! })
  check('寫入後 ETag 改變：200 且學院已解鎖', r.status === 200 && locked(r, 'university-college') === false && locked(r, 'forest') === true, r.status)

  // 第二隻紅色裝飾；改回第一隻 → 不鎖回
  const red2 = newPikmin({ categoryId: 'university-college', variantId: 'university-college-college-crest-patch-red', status: 'decor' })
  await call(A, 'POST', '/api/pikmins', red2)
  r = await call(A, 'PUT', `/api/pikmins/${ac.red!.id}`, { variantId: 'university-college-college-crest-patch-red', status: 'sprout', foundAt: now })
  check('紅色還有其他裝飾：改回苗不鎖回', r.status === 200 && r.body.category.locked === false, r.body)
  r = await call(A, 'PUT', `/api/pikmins/${ac.yellow!.id}`, { variantId: 'university-college-college-crest-patch-yellow', status: 'decor', foundAt: now, releasedAt: now, name: '已野放' })
  check('野放：不影響解鎖', r.status === 200 && r.body.pikmin.releasedAt !== null && r.body.category.locked === false, r.body)
  r = await call(A, 'DELETE', `/api/pikmins/${red2.id}`)
  check('刪除紅色最後一隻裝飾：鎖回', r.status === 200 && r.body.pikmin.deletedAt !== null && r.body.category.locked === true, r.body)
  r = await call(A, 'DELETE', `/api/pikmins/${red2.id}`)
  check('重複刪除：404 not_found', r.status === 404 && r.body.error === 'not_found', r.body)
  r = await call(A, 'PUT', `/api/pikmins/${red2.id}`, { status: 'pot', foundAt: now })
  check('PUT 已刪除的 pikmin：404', r.status === 404, r.body)
  r = await call(A, 'POST', '/api/pikmins', red2)
  check('已刪除的 id 再建立：409 id_conflict', r.status === 409 && r.body.error === 'id_conflict', r.body)
  r = await call(A, 'PUT', `/api/pikmins/${ac.red!.id}`, { variantId: 'university-college-college-crest-patch-red', status: 'decor', foundAt: now })
  check('再次補齊：重新解鎖', r.status === 200 && r.body.category.locked === false, r.body)

  // ---------- 麵包店：rare 規則 ----------
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'bakery', variantId: 'bakery-baguette-rare-red', status: 'pot' }))
  check('未解鎖時建立 rare pikmin：409 category_locked', r.status === 409 && r.body.error === 'category_locked' && r.body.categoryId === 'bakery', r.body)
  const bakery = (await call(null, 'GET', '/api/categories')).body.find((c: any) => c.id === 'bakery')
  const bakeryPk: Record<string, ReturnType<typeof newPikmin>> = {}
  for (const v of bakery.variants.filter((v: any) => v.kind === 'normal')) {
    bakeryPk[v.id] = newPikmin({ categoryId: 'bakery', variantId: v.id, status: 'decor' })
    r = await call(A, 'POST', '/api/pikmins', bakeryPk[v.id])
  }
  check('麵包店所有 normal variant 都有裝飾：解鎖', r.status === 201 && r.body.category.locked === false, r.body)
  const rare = newPikmin({ categoryId: 'bakery', variantId: 'bakery-baguette-rare-red', status: 'pot' })
  r = await call(A, 'POST', '/api/pikmins', rare)
  check('解鎖後建立 rare pikmin：201', r.status === 201, r.body)
  const pastryRed = bakeryPk['bakery-pastry-red']!
  r = await call(A, 'PUT', `/api/pikmins/${pastryRed.id}`, { variantId: 'bakery-pastry-red', status: 'sprout', foundAt: now })
  check('會鎖回但有 rare pikmin：409 rare_pikmins_exist 並列出 id', r.status === 409 && r.body.error === 'rare_pikmins_exist' && r.body.pikminIds.includes(rare.id), r.body)
  r = await call(A, 'GET', '/api/pikmins')
  check('409 時整筆回滾：糕點紅仍為裝飾', r.body.pikmins.find((p: any) => p.id === pastryRed.id).status === 'decor')
  r = await call(A, 'PUT', `/api/pikmins/${pastryRed.id}`, { variantId: 'bakery-pastry-yellow', status: 'decor', foundAt: now })
  check('唯一的糕點紅改成糕點黃（同 status）：紅失去最後一隻 → 有 rare，409', r.status === 409 && r.body.error === 'rare_pikmins_exist', r.body)
  r = await call(A, 'PUT', `/api/pikmins/${pastryRed.id}`, { variantId: 'bakery-baguette-rare-blue', status: 'decor', foundAt: now })
  check('把一般裝飾改成 rare（造成鎖回且寫入後有 rare）：409', r.status === 409 && r.body.error === 'rare_pikmins_exist', r.body)
  r = await call(A, 'DELETE', `/api/pikmins/${rare.id}`)
  check('刪除 rare pikmin：不影響解鎖', r.status === 200 && r.body.category.locked === false, r.body)
  r = await call(A, 'PUT', `/api/pikmins/${pastryRed.id}`, { variantId: 'bakery-pastry-yellow', status: 'decor', foundAt: now })
  check('沒有 rare 後，紅改成黃：鎖回', r.status === 200 && r.body.category.locked === true, r.body)

  // ---------- type ----------
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'forest', variantId: 'forest-stag-beetle-red', status: 'pot' }))
  check('帶 variant：type 以 variant 回寫', r.status === 201 && r.body.pikmin.type === 'stag-beetle' && r.body.pikmin.color === 'red', r.body)
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'forest', type: 'acorn', variantId: 'forest-stag-beetle-red', status: 'pot' }))
  check('type 與 variant 不一致：422', r.status === 422, r.body)
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'forest', type: 'acorn-rare', color: 'red', status: 'pot' }))
  check('沒有 variant 時 type 為 rare：422', r.status === 422, r.body)
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'forest', type: 'nope', status: 'pot' }))
  check('不存在的 type：422', r.status === 422, r.body)
  r = await call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'airport', type: 'toy-airplane', color: 'ice', status: 'pot' }))
  check('該 type 沒有這個顏色（機場只有 luggage-tag 有冰）：422', r.status === 422, r.body)
  const battery = newPikmin({ categoryId: 'appliances-store', type: 'battery', color: 'yellow', status: 'sprout' })
  r = await call(A, 'POST', '/api/pikmins', battery)
  check('已知 type、variant 未知（電器行 battery）：201', r.status === 201 && r.body.pikmin.type === 'battery' && r.body.pikmin.variantId === null, r.body)
  r = await call(A, 'PUT', `/api/pikmins/${battery.id}`, { type: 'battery', variantId: null, color: 'yellow', status: 'pot', foundAt: now })
  check('PUT 保留 type', r.status === 200 && r.body.pikmin.type === 'battery', r.body)

  // ---------- event（車站的 gold-ticket）----------
  const gold = newPikmin({ categoryId: 'station', type: 'gold-ticket', status: 'pot' })
  r = await call(A, 'POST', '/api/pikmins', gold)
  check('event 的盆（只有 type）：未解鎖也可建立、不解鎖', r.status === 201 && r.body.pikmin.type === 'gold-ticket' && r.body.category.locked === true, r.body)
  r = await call(A, 'PUT', `/api/pikmins/${gold.id}`, { type: 'gold-ticket', status: 'sprout', foundAt: now })
  check('event type 不可為 sprout（沒有 variant）：422', r.status === 422 && r.body.error === 'unprocessable', r.body)
  r = await call(A, 'PUT', `/api/pikmins/${gold.id}`, { variantId: 'station-gold-ticket-red', status: 'sprout', foundAt: now })
  check('event variant 不可為 sprout：422', r.status === 422, r.body)
  r = await call(A, 'PUT', `/api/pikmins/${gold.id}`, { variantId: 'station-gold-ticket-red', status: 'decor', foundAt: now })
  check('event 的盆直接變裝飾：仍未解鎖', r.status === 200 && r.body.pikmin.status === 'decor' && r.body.category.locked === true, r.body)
  const stationCat = (await call(null, 'GET', '/api/categories')).body.find((c: any) => c.id === 'station')
  r = await call(A, 'POST', '/api/pikmins/batch', {
    items: stationCat.variants.filter((v: any) => v.kind === 'normal').map((v: any) => ({ categoryId: 'station', type: null, color: null, variantId: v.id, pot: 0, sprout: 0, decor: 1 }))
  })
  check('車站所有 normal 都有裝飾（event 不計）：解鎖', r.status === 201 && r.body.categories[0].locked === false, r.body)
  r = await call(A, 'DELETE', `/api/pikmins/${gold.id}`)
  check('刪除 event 唯一的裝飾：不鎖回', r.status === 200 && r.body.category.locked === false, r.body)
  r = await call(A, 'POST', '/api/pikmins/batch', { items: [{ categoryId: 'station', type: 'gold-ticket', color: null, variantId: null, pot: 0, sprout: 1, decor: 0 }] })
  check('batch：event 的 sprout → 422', r.status === 422, r.body)

  // ---------- batch 新增 ----------
  const counts = async (u: User) => (await call(u, 'GET', '/api/pikmins')).body.pikmins as any[]
  const ofKey = (list: any[], k: { categoryId: string, type: string | null, color: string | null, variantId: string | null }) =>
    list.filter(p => p.categoryId === k.categoryId && p.type === k.type && p.color === k.color && p.variantId === k.variantId && !p.releasedAt)
  const blue = { categoryId: 'forest', type: null, color: null, variantId: 'forest-acorn-blue' }
  const walkKey = { categoryId: 'forest', type: null, color: null, variantId: null }
  r = await call(B, 'POST', '/api/pikmins/batch', { items: [{ ...blue, pot: 1, sprout: 3, decor: 2 }, { ...walkKey, pot: 2, sprout: 0, decor: 0 }] })
  check('batch：201，建立 1+3+2+2 隻，type / color 以 variant 回寫', r.status === 201 && r.body.pikmins.length === 8 && r.body.pikmins.filter((p: any) => p.variantId === 'forest-acorn-blue').every((p: any) => p.type === 'acorn' && p.color === 'blue') && r.body.categories.length === 1 && r.body.categories[0].id === 'forest' && r.body.categories[0].locked === true, r.body)
  r = await call(B, 'POST', '/api/pikmins/batch', { items: [{ ...blue, pot: 1, sprout: 3, decor: 2 }, { ...walkKey, pot: 2, sprout: 0, decor: 0 }] })
  check('batch 重送相同目標：201、不重複建立', r.status === 201 && r.body.pikmins.length === 0 && (await counts(B)).length === 8, r.body)
  r = await call(B, 'POST', '/api/pikmins/batch', { items: [{ ...blue, pot: 0, sprout: 5, decor: 0 }] })
  check('batch 目標低於目前：不刪除，只建立差額', r.status === 201 && r.body.pikmins.length === 2 && r.body.pikmins.every((p: any) => p.status === 'sprout') && (await counts(B)).length === 10, r.body)
  const blueDecor = (await counts(B)).find(p => p.variantId === 'forest-acorn-blue' && p.status === 'decor')
  await call(B, 'PUT', `/api/pikmins/${blueDecor.id}`, { variantId: 'forest-acorn-blue', status: 'decor', foundAt: now, releasedAt: now })
  r = await call(B, 'POST', '/api/pikmins/batch', { items: [{ ...blue, pot: 0, sprout: 0, decor: 2 }] })
  check('batch：已野放的不算庫存，補建 1 隻', r.status === 201 && r.body.pikmins.length === 1 && ofKey(await counts(B), { ...blue, type: 'acorn', color: 'blue' }).filter(p => p.status === 'decor').length === 2, r.body)
  r = await call(B, 'POST', '/api/pikmins/batch', { items: [{ categoryId: 'forest', type: null, color: null, variantId: 'forest-acorn-red', pot: 1, sprout: 0, decor: 0 }, { categoryId: 'forest', type: 'acorn', color: 'red', variantId: 'forest-acorn-red', pot: 2, sprout: 0, decor: 0 }] })
  check('batch：回寫後 key 重複 → 400', r.status === 400 && r.body.error === 'invalid_request', r.body)
  r = await call(B, 'POST', '/api/pikmins/batch', { items: [{ ...walkKey, pot: 0, sprout: 0, decor: 1 }] })
  check('batch：沒有 variant 卻有 decor → 400', r.status === 400, r.body)
  r = await call(B, 'POST', '/api/pikmins/batch', { items: Array.from({ length: 6 }, (_, i) => ({ categoryId: 'forest', type: null, color: null, variantId: `forest-acorn-${['red', 'yellow', 'purple', 'white', 'winged', 'rock'][i]}`, pot: 99, sprout: 0, decor: 0 })) })
  check('batch：合計超過 500 → 400', r.status === 400, r.body)
  r = await call(B, 'POST', '/api/pikmins/batch', { items: [] })
  check('batch：items 為空 → 400', r.status === 400, r.body)
  const beforeLocked = (await counts(B)).length
  r = await call(B, 'POST', '/api/pikmins/batch', { items: [{ ...walkKey, pot: 5, sprout: 0, decor: 0 }, { categoryId: 'forest', type: null, color: null, variantId: 'forest-acorn-rare-red', pot: 0, sprout: 0, decor: 1 }] })
  check('batch：未解鎖時建立 rare → 409 category_locked，整批回滾', r.status === 409 && r.body.error === 'category_locked' && (await counts(B)).length === beforeLocked, r.body)
  r = await call(B, 'POST', '/api/pikmins/batch', { items: [{ categoryId: 'forest', type: null, color: null, variantId: 'forest-acorn-rare-red', pot: 0, sprout: 0, decor: 0 }] })
  check('batch：rare 目標為 0（不建立）不受解鎖限制', r.status === 201 && r.body.pikmins.length === 0, r.body)
  r = await call(B, 'POST', '/api/pikmins/batch', { items: [{ categoryId: 'park', type: 'nope', color: null, variantId: null, pot: 1, sprout: 0, decor: 0 }] })
  check('batch：不存在的 type → 422', r.status === 422, r.body)
  const elec = (await call(null, 'GET', '/api/categories')).body.find((c: any) => c.id === 'appliances-store')
  r = await call(B, 'POST', '/api/pikmins/batch', {
    items: [
      ...elec.variants.map((v: any) => ({ categoryId: 'appliances-store', type: null, color: null, variantId: v.id, pot: 0, sprout: 0, decor: 1 })),
      { categoryId: 'appliances-store', type: 'battery', color: 'yellow', variantId: null, pot: 1, sprout: 2, decor: 0 },
      { categoryId: 'park', type: null, color: 'red', variantId: null, pot: 1, sprout: 1, decor: 0 }
    ]
  })
  const cat = (id: string) => r.body.categories?.find((c: any) => c.id === id)
  check('batch：跨 category、電器行補齊 → 解鎖；公園照常', r.status === 201 && r.body.pikmins.length === elec.variants.length + 5 && cat('appliances-store')?.locked === false && cat('park')?.locked === true, r.body)
  r = await call(null, 'POST', '/api/pikmins/batch', { items: [{ ...walkKey, pot: 1, sprout: 0, decor: 0 }] })
  check('batch：未登入 401', r.status === 401, r.status)

  // ---------- 列表 ----------
  const list = (await call(A, 'GET', '/api/pikmins')).body
  check('列表不含已刪除', list.pikmins.every((p: any) => p.deletedAt === null) && !list.pikmins.some((p: any) => p.id === red2.id))

  // ---------- 並行：寫入依序執行 ----------
  const progress = async () => Number((await db.query('SELECT progress_rev FROM users WHERE id = $1', [A.id])).rows[0].progress_rev)
  const before = await progress()
  const par = await Promise.all(Array.from({ length: 5 }, () =>
    call(A, 'POST', '/api/pikmins', newPikmin({ categoryId: 'sushi-restaurant', color: 'red', status: 'pot' }))))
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
