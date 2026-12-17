import { describe, expect, it } from 'vitest'
import { codeChallenge, googleAuthUrl, randomToken } from '@/lib/pkce'

describe('pkce', () => {
  it('code_challenge 符合 RFC 7636 附錄 B 的範例', async () => {
    expect(await codeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'))
      .toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
  })

  it('randomToken：43 字元 base64url，每次不同', () => {
    const a = randomToken()
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(randomToken()).not.toBe(a)
  })

  it('googleAuthUrl 帶齊 PKCE、state、nonce', () => {
    const url = new URL(googleAuthUrl({
      clientId: 'cid',
      redirectUri: 'http://localhost:5173/auth/callback/google',
      codeChallenge: 'cc',
      state: 'st',
      nonce: 'nn'
    }))
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'cid',
      redirect_uri: 'http://localhost:5173/auth/callback/google',
      response_type: 'code',
      scope: 'openid email profile',
      code_challenge: 'cc',
      code_challenge_method: 'S256',
      state: 'st',
      nonce: 'nn'
    })
  })
})
