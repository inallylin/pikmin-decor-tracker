import { HTTPException } from 'hono/http-exception'
import * as oidc from 'openid-client'
import type { GoogleLoginBody } from '@pikmin/shared'
import type { Bindings } from '../env'

const GOOGLE_ISSUER = new URL('https://accounts.google.com')

/**
 * Discovery 結果快取在 isolate 內，冷啟動時才多一次請求。
 * 只快取「已完成」的結果：Workers 不允許跨請求共用尚未完成的 Promise。
 */
let cached: { clientId: string, config: oidc.Configuration } | undefined

const getConfig = async (env: Bindings): Promise<oidc.Configuration> => {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw new HTTPException(500, { message: 'Google OAuth 尚未設定（GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET）' })
  }
  if (cached?.clientId === env.GOOGLE_CLIENT_ID) return cached.config
  const config = await oidc.discovery(GOOGLE_ISSUER, env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET)
  cached = { clientId: env.GOOGLE_CLIENT_ID, config }
  return config
}

/** Google 導回前端頁面（前端主導 PKCE），必須與前端導向 Google 時帶的 redirect_uri 相同 */
export const redirectUri = (env: Bindings): string => {
  return new URL('/auth/callback/google', env.WEB_ORIGIN).href
}

export interface GoogleIdentity {
  sub: string
  /** 只保留 Google 確認過（email_verified）的 email */
  email: string | null
  name: string | null
}

/**
 * 以前端交來的授權碼換取 token，並驗證 PKCE、nonce 與 id_token 的 claims。
 * state 由前端在導回時檢查，伺服器不保存登入狀態。
 */
export const exchangeCode = async (env: Bindings, body: GoogleLoginBody): Promise<GoogleIdentity> => {
  const config = await getConfig(env)
  // openid-client 以「導回網址」為輸入；以設定的 redirect_uri 組出，只帶 code。
  // 唯一的 IdP 是 Google，iss 直接帶入 issuer（部分 IdP 要求導回時附 iss）。
  const callbackUrl = new URL(redirectUri(env))
  callbackUrl.searchParams.set('code', body.code)
  callbackUrl.searchParams.set('iss', config.serverMetadata().issuer)

  const tokens = await oidc.authorizationCodeGrant(config, callbackUrl, {
    pkceCodeVerifier: body.codeVerifier,
    expectedNonce: body.nonce,
    idTokenExpected: true
  })
  const claims = tokens.claims()
  if (!claims) throw new Error('Google 沒有回傳 id_token')

  return {
    sub: claims.sub,
    email: typeof claims.email === 'string' && claims.email_verified === true ? claims.email : null,
    name: typeof claims.name === 'string' ? claims.name : null
  }
}
