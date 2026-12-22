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
  /** The line as it was written, for someone's own logs. */
  line?: string
}

/** The names a filter may use. Known up front for the demo, learned from the file for anyone's own logs. */
export type Names = Record<'service' | 'region' | 'method', readonly string[]>
export const DEMO_NAMES: Names = { service: SERVICES, region: REGIONS, method: METHODS }

export type FileInfo = {
  name: string
  /** Events found, and how many of them fit in memory. The newest are kept. */
  events: number
  kept: number
  /** False when no line had a time, so there is nothing to put on a timeline. */
  timed: boolean
  /** Longer than a day, so a time alone would be ambiguous. */
  days: boolean
  names: Names
  /** Columns no line had anything for. */
  empty: string[]
}

export type SortKey = 'ts' | 'level' | 'service' | 'region' | 'method' | 'path' | 'status' | 'latency'
export type Sort = { id: SortKey; desc: boolean }
export type TimeRange = { from: number; to: number }

export const BIN_COUNT = 60
export const BIN_MS = 1000

export type Bins = {
  /** Start of the first bin, epoch ms. */
  start: number
  /** How long each bin lasts. */
  ms: number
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
  /** Null when none of the events say how long they took. */
  p95: number | null
  errorRate: number
  skipped: number
}
