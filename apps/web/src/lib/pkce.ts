/** 前端主導的 Google 登入（PKCE）所需的純函式 */

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth'

const base64url = (bytes: Uint8Array): string => {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

/** 隨機字串（base64url）；32 bytes 得到 43 字元，符合 PKCE code_verifier 的長度要求 */
export const randomToken = (bytes = 32): string => {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)))
}

/** code_challenge = base64url(SHA-256(code_verifier))（S256） */
export const codeChallenge = async (codeVerifier: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codeVerifier))
  return base64url(new Uint8Array(digest))
}

export interface GoogleAuthParams {
  clientId: string
  redirectUri: string
  codeChallenge: string
  state: string
  nonce: string
}

export const googleAuthUrl = (p: GoogleAuthParams): string => {
  const url = new URL(GOOGLE_AUTH_ENDPOINT)
  url.search = new URLSearchParams({
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    code_challenge: p.codeChallenge,
    code_challenge_method: 'S256',
    state: p.state,
    nonce: p.nonce,
    prompt: 'select_account'
  }).toString()
  return url.href
}
