import { HTTPException } from 'hono/http-exception';
import * as oidc from 'openid-client';
import type { Bindings } from '../env';

const GOOGLE_ISSUER = new URL('https://accounts.google.com');

/**
 * Discovery 結果快取在 isolate 內，冷啟動時才多一次請求。
 * 只快取「已完成」的結果：Workers 不允許跨請求共用尚未完成的 Promise。
 */
let cached: { clientId: string; config: oidc.Configuration } | undefined;

async function getConfig(env: Bindings): Promise<oidc.Configuration> {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw new HTTPException(500, { message: 'Google OAuth 尚未設定（GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET）' });
  }
  if (cached?.clientId === env.GOOGLE_CLIENT_ID) return cached.config;
  const config = await oidc.discovery(GOOGLE_ISSUER, env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET);
  cached = { clientId: env.GOOGLE_CLIENT_ID, config };
  return config;
}

/** 前端與 API 同源（開發時由 Vite proxy、正式環境由 Pages 轉送），callback 掛在前端網址下 */
export function redirectUri(env: Bindings): string {
  return new URL('/api/auth/google/callback', env.WEB_ORIGIN).href;
}

/** 登入流程中暫存在 cookie 的資料，callback 時用來驗證 */
export interface LoginState {
  state: string;
  nonce: string;
  codeVerifier: string;
  /** 登入完成後導回的前端路徑 */
  returnTo: string;
}

export async function startLogin(
  env: Bindings,
  returnTo: string,
): Promise<{ url: URL; loginState: LoginState }> {
  const config = await getConfig(env);
  const codeVerifier = oidc.randomPKCECodeVerifier();
  const loginState: LoginState = {
    state: oidc.randomState(),
    nonce: oidc.randomNonce(),
    codeVerifier,
    returnTo,
  };
  const url = oidc.buildAuthorizationUrl(config, {
    redirect_uri: redirectUri(env),
    scope: 'openid email profile',
    code_challenge: await oidc.calculatePKCECodeChallenge(codeVerifier),
    code_challenge_method: 'S256',
    state: loginState.state,
    nonce: loginState.nonce,
    prompt: 'select_account',
  });
  return { url, loginState };
}

export interface GoogleIdentity {
  sub: string;
  email: string | null;
  name: string | null;
}

/** 以授權碼換取 token，並驗證 state、nonce、PKCE 與 id_token 的 claims */
export async function finishLogin(
  env: Bindings,
  callbackUrl: URL,
  loginState: LoginState,
): Promise<GoogleIdentity> {
  const config = await getConfig(env);
  // 以設定的 redirect_uri 重組網址，避免經過 proxy 後 host 不同而驗證失敗
  const currentUrl = new URL(redirectUri(env));
  currentUrl.search = callbackUrl.search;

  const tokens = await oidc.authorizationCodeGrant(config, currentUrl, {
    pkceCodeVerifier: loginState.codeVerifier,
    expectedState: loginState.state,
    expectedNonce: loginState.nonce,
    idTokenExpected: true,
  });
  const claims = tokens.claims();
  if (!claims) throw new Error('Google 沒有回傳 id_token');

  return {
    sub: claims.sub,
    email: typeof claims.email === 'string' && claims.email_verified === true ? claims.email : null,
    name: typeof claims.name === 'string' ? claims.name : null,
  };
}
