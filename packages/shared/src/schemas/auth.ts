import { z } from 'zod'

/** POST /api/auth/google：前端以 PKCE 取得的授權碼換登入 */
export const GoogleLoginBodySchema = z.object({
  code: z.string().min(1).max(2048),
  codeVerifier: z.string().min(43).max(128),
  nonce: z.string().min(1).max(256)
})
export type GoogleLoginBody = z.infer<typeof GoogleLoginBodySchema>

/** POST /api/auth/refresh、POST /api/auth/logout */
export const RefreshTokenBodySchema = z.object({
  refreshToken: z.string().min(1).max(256)
})
export type RefreshTokenBody = z.infer<typeof RefreshTokenBodySchema>

/** POST /api/auth/refresh 的回應；expiresIn 為秒 */
export const AccessTokenResponseSchema = z.object({
  accessToken: z.string(),
  expiresIn: z.number().int().positive()
})
export type AccessTokenResponse = z.infer<typeof AccessTokenResponseSchema>

/** POST /api/auth/google 的回應 */
export const LoginResponseSchema = AccessTokenResponseSchema.extend({
  refreshToken: z.string()
})
export type LoginResponse = z.infer<typeof LoginResponseSchema>
