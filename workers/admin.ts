import { createRemoteJWKSet, jwtVerify } from 'jose'
import api from './api'

type AdminEnv = Parameters<typeof api.fetch>[1] & {
  ADMIN_HOST: string
  ACCESS_ISSUER: string
  ACCESS_AUD: string
  ADMIN_EMAIL: string
}

let keys: ReturnType<typeof createRemoteJWKSet> | undefined
const deny = (status = 403) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })

export default {
  async fetch(request: Request, env: AdminEnv, ctx: ExecutionContext) {
    const url = new URL(request.url)
    const assertion = request.headers.get('Cf-Access-Jwt-Assertion')
    if (url.host !== env.ADMIN_HOST || !assertion || !env.ACCESS_AUD || !env.ACCESS_ISSUER || !env.ADMIN_EMAIL)
      return deny()
    try {
      keys ??= createRemoteJWKSet(new URL('/cdn-cgi/access/certs', env.ACCESS_ISSUER))
      const { payload } = await jwtVerify(assertion, keys, {
        issuer: env.ACCESS_ISSUER, audience: env.ACCESS_AUD, algorithms: ['RS256'], requiredClaims: ['exp','email'],
      })
      if (typeof payload.email !== 'string' || payload.email.toLowerCase() !== env.ADMIN_EMAIL.toLowerCase())
        return deny()
    } catch {
      return deny()
    }
    const path = url.pathname
    if (request.method !== 'GET' && request.method !== 'HEAD' && request.headers.get('Origin') !== url.origin)
      return deny()
    if (path.startsWith('/api/')) {
      const mediaRead = path.startsWith('/api/media/') && request.method === 'GET'
      if (!mediaRead && !path.startsWith('/api/admin/')) return deny(404)
      if (!env.ADMIN_JWT_SECRET || !env.ADMIN_WALLETS) return deny(503)
      if ((path === '/api/admin/nonce' || path === '/api/admin/login') &&
          !(await env.ABUSE_LIMIT.limit({ key: 'admin-login' })).success) return deny(429)
    }
    const response = await api.fetch(request, env, ctx)
    const result = new Response(response.body, response)
    result.headers.set('Cache-Control', 'private, no-store')
    result.headers.set('X-Frame-Options', 'DENY')
    result.headers.set('X-Robots-Tag', 'noindex, nofollow')
    result.headers.set('Referrer-Policy', 'no-referrer')
    return result
  },
}
