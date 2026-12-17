import { Capacitor } from '@capacitor/core'

// Google sign-in from the iOS app comes back through the app's URL scheme
// (Universal Links need a paid developer account). Any app can claim a URL
// scheme, so like PKCE we keep a secret here, send only its SHA-256 when
// signing in, and show the secret when exchanging the token we get back.

const VERIFIER_KEY = 'runscope.signInVerifier'

export const usesAppScheme = () => Capacitor.getPlatform() === 'ios'

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

// A fresh secret for this sign-in; returns the challenge to send
export const beginAppSignIn = async (): Promise<string> => {
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)))
  localStorage.setItem(VERIFIER_KEY, verifier)
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64Url(new Uint8Array(hash))
}

// The secret to exchange with, used once
export const takeAppSignInVerifier = (): string | null => {
  const verifier = localStorage.getItem(VERIFIER_KEY)
  localStorage.removeItem(VERIFIER_KEY)
  return verifier
}

// The in-app route for a link that opened the app: https App Links on
// Android, net.stablesea.runscope://auth/callback?... on iOS (where the URL
// parser reads "auth" as the host)
export const deepLinkPath = (link: string): string => {
  const url = new URL(link)
  if (url.protocol === 'http:' || url.protocol === 'https:') return url.pathname + url.search
  return `/${url.host}${url.pathname}`.replace(/\/{2,}/g, '/') + url.search
}
