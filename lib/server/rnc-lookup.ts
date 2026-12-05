/**
 * Direct server-side Megaplus RNC lookup — the server's RncFetcher.
 *
 * The browser path goes through /api/rnc (a CORS proxy). On the server there's
 * no CORS limit, so we call Megaplus directly and skip the extra hop. Same
 * response shape and the same contract as the proxy fetcher used by the UI:
 * resolve the parsed JSON record, or null on timeout / connection error /
 * non-JSON body — which the registry checks surface as a non-blocking
 * "couldn't verify" note (graceful degradation; never fails the request).
 */
import type { RNCApiResponse, RncFetcher } from '@/lib/validators/registry-checks'

const MEGAPLUS_URL = 'https://rnc.megaplus.com.do/api/consulta'

export const fetchRncDirect: RncFetcher = async (rnc, timeoutMs) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(`${MEGAPLUS_URL}?rnc=${encodeURIComponent(rnc)}`, {
      signal: controller.signal,
    })
    // Megaplus reports its real status inside the JSON body (e.g. codigo_http
    // 404 for not-found) with HTTP 200, so parse the body rather than gating on
    // res.ok. A non-JSON body (gateway/error page) resolves to null.
    try {
      return (await res.json()) as RNCApiResponse
    } catch {
      return null
    }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
