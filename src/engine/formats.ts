import type { Columns } from './columns'

/**
 * Reads log lines nobody prepared for us: JSON, logfmt, web server access logs, syslog and plain text.
 * Whatever a line doesn't say stays empty. The original line is always kept, so nothing is lost.
 */

type Slot = 'ts' | 'level' | 'service' | 'region' | 'method' | 'path' | 'status' | 'latency' | 'trace' | 'message'
type Found = Partial<Record<Slot, unknown>>

/** Names different loggers use for the same thing, best first. Compared without case, "_", "-" or "@". */
const NAMES: Record<Slot, string[]> = {
  ts: ['timestamp', 'time', 'ts', 'datetime', 'date', 'eventtime', 'createdat', 't'],
  level: ['level', 'severity', 'lvl', 'loglevel', 'log.level', 'levelname', 'severitytext'],
  service: ['service', 'service.name', 'servicename', 'app', 'application', 'component', 'logger', 'name'],
  region: ['region', 'cloud.region', 'awsregion', 'zone'],
  method: ['method', 'http.method', 'httpmethod', 'http.request.method', 'req.method', 'request.method', 'verb'],
  path: ['path', 'url.path', 'http.target', 'http.path', 'http.route', 'route', 'uri', 'url', 'http.url', 'req.url', 'request.path', 'request.url', 'endpoint'],
  status: ['status', 'statuscode', 'http.status', 'http.statuscode', 'http.response.statuscode', 'res.statuscode', 'response.status', 'httpstatus'],
  latency: ['latencyms', 'durationms', 'dur', 'elapsedms', 'responsetimems', 'latency', 'duration', 'elapsed', 'responsetime', 'took', 'latencys', 'durations', 'latencyseconds', 'durationseconds', 'elapsedseconds', 'latencyus', 'durationus', 'latencyns', 'durationns'],
  trace: ['trace', 'traceid', 'trace.id', 'requestid', 'reqid', 'req.id', 'request.id', 'correlationid'],
  message: ['msg', 'message', 'body', 'event', 'text', 'err.message', 'error.message', 'error', 'err'],
}
const LOOKUP = new Map(Object.entries(NAMES).flatMap(([slot, names]) => names.map((n, rank) => [n, [slot as Slot, rank] as const] as const)))

function collect() {
  const found: Found = {}
  const ranks: Partial<Record<Slot, number>> = {}
  return {
    found,
    add(key: string, value: unknown) {
      const name = key.toLowerCase().replace(/[_@-]/g, '')
      const hit = LOOKUP.get(name)
      if (!hit || value === null || value === '') return
      const [slot, rank] = hit
      if (rank >= (ranks[slot] ?? Infinity)) return
      ranks[slot] = rank
      found[slot] = slot === 'latency' ? milliseconds(value, name) : value
    },
  }
}

/** A bare number is taken as milliseconds, unless its name or its own unit says otherwise. */
function milliseconds(value: unknown, name: string): number {
  const m = /^(\d+(?:\.\d+)?(?:e[+-]?\d+)?)\s*(ns|us|µs|μs|ms|s|m)?$/i.exec(String(value))
  if (!m) return -1
  const unit = m[2]?.toLowerCase() ?? (/seconds$|(latency|duration)s$/.test(name) ? 's' : /us$/.test(name) ? 'us' : /ns$/.test(name) ? 'ns' : 'ms')
  return Number(m[1]) * ({ ns: 1e-6, us: 1e-3, ms: 1, s: 1000, m: 60_000 }[unit] ?? 1e-3)
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const ISO = /^\[?(\d{4})[-/](\d\d)[-/](\d\d)[T ](\d\d):(\d\d)(?::(\d\d)(?:[.,](\d{1,9}))?)?(?: ?(Z|UTC|GMT|[+-]\d\d:?\d\d)(?![\d:]))?\]?/
const APACHE = /^\[?(\d\d)\/([A-Z][a-z]{2})\/(\d{4}):(\d\d):(\d\d):(\d\d)(?: ([+-]\d{4}))?\]?/
const SYSLOG = /^([A-Z][a-z]{2}) {1,2}(\d{1,2}) (\d\d):(\d\d):(\d\d)(?= )/

function moment(y: number, mo: number, d: number, h: number, mi: number, s: number, ms: number, zone?: string) {
  // No zone in the log means the clock of whoever wrote it. The reader's own is the best guess there is.
  if (!zone) return new Date(y, mo, d, h, mi, s, ms).getTime()
  const z = /([+-])(\d\d):?(\d\d)/.exec(zone)
  const offset = z ? (z[1] === '-' ? -1 : 1) * (Number(z[2]) * 60 + Number(z[3])) : 0
  return Date.UTC(y, mo, d, h, mi, s, ms) - offset * 60_000
}

/** The time at the start of some text, and how many characters it took. */
function leadingTime(text: string): [ts: number, length: number] | null {
  let m = ISO.exec(text)
  if (m) return [moment(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0), Math.floor(Number(`0.${m[7] ?? 0}`) * 1000), m[8]), m[0].length]
  m = APACHE.exec(text)
  if (m) return [moment(+m[3], MONTHS.indexOf(m[2].toLowerCase()), +m[1], +m[4], +m[5], +m[6], 0, m[7]), m[0].length]
  m = SYSLOG.exec(text)
  if (m && MONTHS.includes(m[1].toLowerCase())) {
    // Syslog leaves the year out. A date in the future must be from last year.
    const year = new Date().getFullYear()
    const at = (y: number) => moment(y, MONTHS.indexOf(m![1].toLowerCase()), +m![2], +m![3], +m![4], +m![5], 0)
    return [at(year) > Date.now() + 86_400_000 ? at(year - 1) : at(year), m[0].length]
  }
  return null
}

function readTime(value: unknown): number {
  const n = typeof value === 'number' ? value : /^\d+(\.\d+)?$/.test(String(value)) ? Number(value) : NaN
  if (Number.isFinite(n)) {
    if (n < 1e8) return NaN
    // Seconds, milliseconds, microseconds or nanoseconds: the size gives it away.
    return Math.floor(n < 1e11 ? n * 1000 : n < 1e14 ? n : n < 1e17 ? n / 1000 : n / 1e6)
  }
  const text = String(value)
  return leadingTime(text)?.[0] ?? (/^[A-Z][a-z]{2}, \d/.test(text) ? Date.parse(text) : NaN)
}

/** 0 debug, 1 info, 2 warning, 3 error, or -1 when it isn't a level at all. */
function readLevel(value: unknown): number {
  const text = String(value).toLowerCase()
  if (/^\d+$/.test(text)) {
    const n = Number(text)
    // Ten and up is how Pino and Bunyan count. Below that is syslog, where smaller is worse.
    return n >= 50 ? 3 : n >= 40 ? 2 : n >= 30 ? 1 : n >= 10 ? 0 : n <= 3 ? 3 : n === 4 ? 2 : n === 7 ? 0 : 1
  }
  if (/^(e|err|error|f|fatal|crit|critical|panic|alert|emerg|emergency|severe)$/.test(text)) return 3
  if (/^(w|warn|warning)$/.test(text)) return 2
  if (/^(i|info|information|informational|notice|log)$/.test(text)) return 1
  if (/^(d|debug|trace|verbose|fine)$/.test(text)) return 0
  return -1
}

function readJson(line: string): Found | null {
  let data: unknown
  try {
    data = JSON.parse(line)
  } catch {
    return null
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const { found, add } = collect()
  const walk = (object: object, prefix: string, depth: number) => {
    for (const [key, value] of Object.entries(object)) {
      if (value && typeof value === 'object') {
        if (depth < 3 && !Array.isArray(value)) walk(value, `${prefix}${key}.`, depth + 1)
      } else add(prefix + key, value)
    }
  }
  walk(data, '', 0)
  return found
}

const ACCESS = /^(\S+) \S+ \S+ (\[[^\]]+\]) "([A-Z]+) (\S+)[^"]*" (\d{3})\b/
/** Only words that are clearly a level: in capitals, in brackets, or before a colon. "No error" is not one. */
const LEVEL_WORD = /^\W{0,3}(TRACE|DEBUG|INFO|NOTICE|WARN|WARNING|ERROR|ERR|FATAL|CRITICAL|PANIC|SEVERE)\b\W{0,2}\s*|^.{0,40}?(?:\[(trace|debug|info|notice|warn|warning|error|fatal|critical)\]|\b(TRACE|DEBUG|INFO|NOTICE|WARN|WARNING|ERROR|FATAL|CRITICAL|PANIC|SEVERE)\b)|^(trace|debug|info|notice|warn|warning|error|fatal): /
const PAIR = /([\w.@-]+)=("(?:\\.|[^"\\])*"|[^\s"]\S*)/g

function readText(line: string): Found {
  const access = ACCESS.exec(line)
  if (access) return { ts: access[2], method: access[3], path: access[4], status: access[5], message: `${access[3]} ${access[4]}` }

  const { found, add } = collect()
  let rest = line
  const time = leadingTime(line)
  if (time) {
    rest = line.slice(time[1]).trimStart()
    if (SYSLOG.test(line)) {
      const m = /^\S+ ([\w./-]+?)(?:\[\d+\])?: /.exec(rest)
      if (m) {
        found.service = m[1]
        rest = rest.slice(m[0].length)
      }
    }
  }
  const word = LEVEL_WORD.exec(rest)
  if (word) {
    found.level = word[1] ?? word[2] ?? word[3] ?? word[4]
    // Cut the level out only when it leads. In the middle of a line it is part of the text.
    if (word[1] ?? word[4]) rest = rest.slice(word[0].length)
  }
  if (rest.includes('=')) {
    for (const [, key, value] of rest.matchAll(PAIR)) {
      add(key, value[0] === '"' ? value.slice(1, -1).replace(/\\(.)/g, '$1') : value)
    }
  }
  if (time) found.ts = time[0]
  found.message ??= rest.trim() || line
  return found
}

/** Stack traces and wrapped lines belong to the event above them. */
export const continues = (line: string) => /^(\s+\S|Caused by: |\}|\))/.test(line)

/** Puts one line into a slot. Returns its time, or the one it was given when the line has none. */
export function readInto(line: string, cols: Columns, slot: number, lastTime: number): number {
  const found = (line[0] === '{' && readJson(line)) || readText(line)
  const text = (value: unknown) => (value === undefined ? '' : String(value))
  const time = found.ts === undefined ? NaN : readTime(found.ts)
  const ts = Number.isFinite(time) ? time : lastTime
  const status = Number(found.status)
  const code = Number.isInteger(status) && status >= 100 && status <= 599 ? status : 0
  let level = found.level === undefined ? -1 : readLevel(found.level)
  if (level < 0) level = code >= 500 ? 3 : code >= 400 ? 2 : 1

  cols.ts[slot] = ts
  cols.level[slot] = level
  cols.service[slot] = cols.services.id(text(found.service))
  cols.region[slot] = cols.regions.id(text(found.region))
  cols.method[slot] = cols.methods.id(text(found.method).toUpperCase())
  cols.status[slot] = code
  cols.latency[slot] = found.latency === undefined ? -1 : Math.min(2 ** 31 - 1, Math.round(found.latency as number))
  cols.path[slot] = cols.paths.id(text(found.path))
  cols.message[slot] = cols.messages.id(text(found.message ?? line))
  cols.original!.lines[slot] = line
  cols.original!.traces[slot] = text(found.trace)
  return ts
}

/** A whole file that is one JSON document, such as a saved API response: finds its list of events. */
export function eventsIn(document: unknown, depth = 0): string[] | null {
  if (Array.isArray(document)) {
    return document.length && document.every((x) => x && typeof x === 'object') ? document.map((x) => JSON.stringify(x)) : null
  }
  if (!document || typeof document !== 'object' || depth > 2) return null
  for (const value of Object.values(document)) {
    const list = value && typeof value === 'object' ? eventsIn(value, depth + 1) : null
    if (list) return list
  }
  return null
}

const parses = (text: string) => {
  try {
    JSON.parse(text)
    return true
  } catch {
    return false
  }
}
/** Whether the beginning of a file looks like one JSON document instead of one event on each line. */
export function isDocument(start: string, isAll: boolean) {
  const text = start.trimStart()
  if (/^\[\s*\{/.test(text)) return true
  if (text[0] !== '{') return false
  const end = text.indexOf('\n')
  return end < 0 || !text.slice(end).trim() ? isAll : !parses(text.slice(0, end))
}
