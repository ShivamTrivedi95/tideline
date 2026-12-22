export const LEVELS = ['debug', 'info', 'warn', 'error'] as const
export const SERVICES = ['api', 'auth', 'payments', 'search', 'media', 'worker'] as const
export const REGIONS = ['fra', 'iad', 'sin', 'dxb'] as const
export const METHODS = ['GET', 'POST', 'PUT', 'DELETE', 'JOB'] as const

export type Level = (typeof LEVELS)[number]

export type LogRow = {
  seq: number
  ts: number
  level: Level
  service: string
  region: string
  method: string
  path: string
  status: number
  latency: number
  trace: string
  message: string
}

export type SortKey = 'ts' | 'level' | 'service' | 'region' | 'method' | 'path' | 'status' | 'latency'
export type Sort = { id: SortKey; desc: boolean }
export type TimeRange = { from: number; to: number }

export const BIN_COUNT = 60
export const BIN_MS = 1000

export type Bins = {
  /** Start of the first bin, epoch ms. */
  start: number
  /** Three counts per bin: other, warn, error. */
  counts: number[]
}

export type Frame = {
  live: boolean
  /** Bumped whenever cached rows stop being valid (freeze, filter, sort, range). */
  view: number
  count: number
  /** Sequence number after the last event in this frame. Freeze on it to keep the exact same rows. */
  head: number
  tail: LogRow[]
  bins: Bins
  /** Events before this time have left the buffer. */
  oldest: number
  /** Matching events that arrived since the view was frozen. */
  fresh: number
  /** Events in the buffer, matching or not. */
  held: number
  received: number
  /** Milliseconds the worker spent taking in the last second of events. */
  busy: number
  p95: number
  errorRate: number
  skipped: number
}
