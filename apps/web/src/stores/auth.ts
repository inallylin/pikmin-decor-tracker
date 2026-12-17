import { defineStore } from 'pinia'
import { ref } from 'vue'
import { z } from 'zod'
import type { MeResponse } from '@pikmin/shared'
import {
  ApiError,
  NetworkError,
  configureAuth,
  fetchMe,
  postGoogleLogin,
  postLogout,
  postRefresh
} from '@/api/client'
import { codeChallenge, googleAuthUrl, randomToken } from '@/lib/pkce'
import { safeReturnTo } from '@/lib/returnTo'

/** refresh token：localStorage（重新整理、多分頁共用）；access token 只放記憶體 */
const REFRESH_TOKEN_KEY = 'pikmin.refreshToken'
/** 登入流程中的 PKCE 狀態：sessionStorage（只屬於發起登入的分頁） */
const LOGIN_STATE_KEY = 'pikmin.login'
/** access token 到期前多久換發 */
const EARLY_REFRESH_MS = 60_000

const LoginStateSchema = z.object({
  codeVerifier: z.string(),
  state: z.string(),
  nonce: z.string(),
  returnTo: z.string()
})

export type LoginErrorCode = 'cancelled' | 'expired' | 'invalid_state' | 'verification_failed' | 'network'

export class LoginError extends Error {
  constructor(readonly code: LoginErrorCode) {
    super(code)
  }
}

const describeError = (e: unknown): string => {
  if (e instanceof NetworkError) return '無法連線到伺服器'
  if (e instanceof ApiError) return `伺服器錯誤（${e.status}）`
  return String(e)
}

export const useAuthStore = defineStore('auth', () => {
  const me = ref<MeResponse | null>(null)
  /** 啟動時的登入狀態確認已完成 */
  const ready = ref(false)
  /** 啟動時載入失敗（斷線等）的訊息 */
  const loadError = ref<string | null>(null)

  let accessToken: string | null = null
  let expiresAt = 0
  let refreshTimer: ReturnType<typeof setTimeout> | undefined
  let refreshing: Promise<string | null> | null = null

  const setAccessToken = (token: string, expiresIn: number) => {
    accessToken = token
    expiresAt = Date.now() + expiresIn * 1000
    clearTimeout(refreshTimer)
    refreshTimer = setTimeout(() => {
      // 失敗時不處理：下一次 API 呼叫會再換發
      refresh().catch(() => {})
    }, Math.max(0, expiresIn * 1000 - EARLY_REFRESH_MS))
  }

  /** 只清除這個分頁的狀態 */
  const clearLocal = () => {
    accessToken = null
    expiresAt = 0
    clearTimeout(refreshTimer)
    me.value = null
  }

  /** 清除 refresh token（所有分頁都會登出） */
  const clearSession = () => {
    localStorage.removeItem(REFRESH_TOKEN_KEY)
    clearLocal()
  }

  /**
   * 換發 access token；同時只會有一個請求。
   * refresh token 無效（401）時清除登入狀態並回傳 null；斷線時丟出 NetworkError。
   */
  const refresh = (): Promise<string | null> => {
    if (refreshing) return refreshing
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY)
    if (!refreshToken) {
      clearLocal()
      return Promise.resolve(null)
    }
    refreshing = (async () => {
      try {
        const res = await postRefresh(refreshToken)
        setAccessToken(res.accessToken, res.expiresIn)
        return res.accessToken
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          // 其他分頁可能剛換成新登入的 refresh token，只在仍是同一支時清除
          if (localStorage.getItem(REFRESH_TOKEN_KEY) === refreshToken) clearSession()
          else clearLocal()
          return null
        }
        throw e
      } finally {
        refreshing = null
      }
    })()
    return refreshing
  }

  const getAccessToken = async (): Promise<string | null> => {
    if (accessToken && Date.now() < expiresAt - 5_000) return accessToken
    return refresh()
  }

  configureAuth({ getAccessToken, refreshAccessToken: refresh })

  /** 啟動時：有 refresh token 就先換發，再取得使用者 */
  const init = async () => {
    loadError.value = null
    try {
      if (localStorage.getItem(REFRESH_TOKEN_KEY) && await refresh()) {
        me.value = await fetchMe()
      }
    } catch (e) {
      loadError.value = describeError(e)
    } finally {
      ready.value = true
    }
  }

  /** 開始 Google 登入：產生 PKCE 狀態存入 sessionStorage，整頁導向 Google */
  const login = async (returnTo: string) => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
    if (!clientId) throw new Error('VITE_GOOGLE_CLIENT_ID 尚未設定（apps/web/.env.local）')
    const codeVerifier = randomToken()
    const state = randomToken(16)
    const nonce = randomToken(16)
    sessionStorage.setItem(LOGIN_STATE_KEY, JSON.stringify({ codeVerifier, state, nonce, returnTo: safeReturnTo(returnTo) }))
    window.location.assign(googleAuthUrl({
      clientId,
      redirectUri: new URL('/auth/callback/google', window.location.origin).href,
      codeChallenge: await codeChallenge(codeVerifier),
      state,
      nonce
    }))
  }

  /**
   * Google 導回 /auth/callback/google 後呼叫：檢查 state，交給後端換 token。
   * 成功時回傳要導回的站內路徑；失敗時丟出 LoginError。
   */
  const completeLogin = async (query: { code?: string, state?: string, error?: string }): Promise<string> => {
    const raw = sessionStorage.getItem(LOGIN_STATE_KEY)
    sessionStorage.removeItem(LOGIN_STATE_KEY)

    if (query.error) throw new LoginError(query.error === 'access_denied' ? 'cancelled' : 'verification_failed')
    let saved
    try {
      saved = LoginStateSchema.parse(JSON.parse(raw ?? 'null'))
    } catch {
      throw new LoginError('expired')
    }
    if (!query.code || query.state !== saved.state) throw new LoginError('invalid_state')

    try {
      const res = await postGoogleLogin({ code: query.code, codeVerifier: saved.codeVerifier, nonce: saved.nonce })
      localStorage.setItem(REFRESH_TOKEN_KEY, res.refreshToken)
      setAccessToken(res.accessToken, res.expiresIn)
      me.value = await fetchMe()
    } catch (e) {
      if (e instanceof NetworkError) throw new LoginError('network')
      if (e instanceof ApiError && e.status === 401) throw new LoginError('verification_failed')
      throw e
    }
    loadError.value = null
    ready.value = true
    return safeReturnTo(saved.returnTo)
  }

  /** 先清除本機狀態，再請後端撤銷 refresh token（斷線時無法撤銷，閒置 90 天後失效） */
  const logout = async () => {
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY)
    clearSession()
    if (refreshToken) await postLogout(refreshToken).catch(() => {})
  }

  // 其他分頁登入或登出時同步
  window.addEventListener('storage', (e) => {
    if (e.key !== REFRESH_TOKEN_KEY && e.key !== null) return
    if (!localStorage.getItem(REFRESH_TOKEN_KEY)) clearLocal()
    else if (!me.value) void init()
  })
  // 斷線恢復後重新載入
  window.addEventListener('online', () => {
    if (loadError.value) void init()
  })

  return { me, ready, loadError, init, login, completeLogin, logout }
})
