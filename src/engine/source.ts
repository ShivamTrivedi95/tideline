import { REGIONS } from './schema'

/**
 * A pretend fleet of services writing logfmt lines. It stands in for a real socket: everything after
 * it only ever sees text.
 */
export type Scenario = 'normal' | 'incident' | 'overload'

type Route = [service: string, method: string, path: string, typical: number, ok: string, slow: string, bad: string]

const ROUTES: Route[] = [
  ['api', 'GET', '/v1/orders', 42, 'Orders listed', 'Orders list took longer than usual', 'Orders query failed: connection reset'],
  ['api', 'POST', '/v1/orders', 88, 'Order created', 'Order created after retry', 'Order rejected: stock service unavailable'],
  ['api', 'GET', '/v1/orders/:id', 24, 'Order read', 'Order read from replica', 'Order read failed: replica lagging'],
  ['auth', 'POST', '/session', 61, 'Signed in', 'Sign-in slowed by rate limit', 'Token signature did not verify'],
  ['auth', 'DELETE', '/session', 18, 'Signed out', 'Session already expired', 'Session store unreachable'],
  ['payments', 'POST', '/charge', 210, 'Card charged', 'Card provider responded slowly', 'Card provider timed out'],
  ['payments', 'POST', '/refund', 180, 'Refund sent', 'Refund queued for retry', 'Refund failed: duplicate request'],
  ['search', 'GET', '/search', 35, 'Search served from cache', 'Search missed the cache', 'Search index shard is offline'],
  ['media', 'PUT', '/uploads', 320, 'Image stored', 'Image larger than recommended', 'Image could not be decoded'],
  ['worker', 'JOB', 'emails.send', 140, 'Email handed over', 'Email delayed: queue is long', 'Email bounced'],
  ['worker', 'JOB', 'reports.build', 900, 'Report built', 'Report took more than one pass', 'Report ran out of memory'],
]

/** Small seeded generator, so tests see the same stream every time. */
export function createSource(seed = 1) {
  let state = seed >>> 0
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  return function line(ts: number, scenario: Scenario): string {
    const incident = scenario === 'incident'
    // During an incident payments retry, so they also get louder.
    const route = incident && random() < 0.25 ? ROUTES[5] : ROUTES[Math.floor(random() * ROUTES.length)]
    const [service, method, path, typical, ok, slow, bad] = route
    const failing = incident && service === 'payments'
    const roll = random()
    const badRate = failing ? 0.45 : 0.008
    const slowRate = failing ? 0.3 : 0.05
    const kind = roll < badRate ? 'error' : roll < badRate + slowRate ? 'warn' : random() < 0.12 ? 'debug' : 'info'
    const stretch = kind === 'error' ? 6 : kind === 'warn' ? 3.5 : 1
    // Skewed like real latency: mostly typical, with a long tail.
    const latency = Math.round(typical * stretch * (0.5 + -Math.log(1 - random() * 0.999) * 0.6))
    const status = kind === 'error' ? (random() < 0.7 ? 503 : 500) : kind === 'warn' && random() < 0.4 ? 429 : method === 'POST' ? 201 : 200
    const trace = Math.floor(random() * 4294967296).toString(16).padStart(8, '0')
    const region = REGIONS[Math.floor(random() * REGIONS.length)]
    const message = kind === 'error' ? bad : kind === 'warn' ? slow : ok
    return `ts=${ts} level=${kind} service=${service} region=${region} method=${method} path=${path} status=${status} dur=${latency} trace=${trace} msg="${message}"`
  }
}
