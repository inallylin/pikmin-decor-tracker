import { sign, verify } from 'hono/jwt'

/** access token 效期（秒） */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60

/** refresh token 超過此天數未換發即失效（沒有絕對期限） */
export const REFRESH_TOKEN_IDLE_DAYS = 90

const ALG = 'HS256'

/** 32 bytes 隨機字串（base64url），只交給前端；資料庫只存雜湊 */
export const generateRefreshToken = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

/** refresh_tokens.id：token 的 SHA-256（hex） */
export const hashRefreshToken = async (token: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}

const requireSecret = (secret: string): string => {
  if (!secret) throw new Error('JWT_SECRET 尚未設定')
  return secret
}

/** access token 只含 sub（userId）、iat、exp */
export const signAccessToken = async (secret: string, userId: string): Promise<string> => {
  const iat = Math.floor(Date.now() / 1000)
  return sign({ sub: userId, iat, exp: iat + ACCESS_TOKEN_TTL_SECONDS }, requireSecret(secret), ALG)
}

/** 驗證簽章與期限，不查資料庫；無效或過期時回傳 null */
export const verifyAccessToken = async (secret: string, token: string): Promise<string | null> => {
  try {
    const payload = await verify(token, requireSecret(secret), ALG)
    return typeof payload.sub === 'string' ? payload.sub : null
  } catch {
    return null
  }
}
