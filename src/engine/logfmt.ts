import type { Columns } from './columns'
import { LEVELS, METHODS, REGIONS, SERVICES } from './schema'

const at = (list: readonly string[], value: string) => list.indexOf(value)

/**
 * Parses one logfmt line into a ring slot. Returns false, leaving the slot free to reuse, when the
 * line is malformed: a log viewer that crashes on a bad log line isn't much use.
 */
export function parseInto(line: string, cols: Columns, slot: number): boolean {
  let ts = NaN
  let level = -1
  let service = -1
  let region = -1
  let method = -1
  let status = 0
  let latency = 0
  let trace = 0
  let path = ''
  let message = ''

  let i = 0
  while (i < line.length) {
    const eq = line.indexOf('=', i)
    if (eq < 0) return false
    const key = line.slice(i, eq)
    let value: string
    if (line.charCodeAt(eq + 1) === 34) {
      let end = eq + 2
      while (end < line.length && line.charCodeAt(end) !== 34) end += line.charCodeAt(end) === 92 ? 2 : 1
      if (end >= line.length) return false
      value = line.slice(eq + 2, end)
      if (value.includes('\\')) value = value.replace(/\\(.)/g, '$1')
      i = end + 2
    } else {
      let end = line.indexOf(' ', eq)
      if (end < 0) end = line.length
      value = line.slice(eq + 1, end)
      i = end + 1
    }
    switch (key) {
      case 'ts': ts = Number(value); break
      case 'level': level = at(LEVELS, value); break
      case 'service': service = at(SERVICES, value); break
      case 'region': region = at(REGIONS, value); break
      case 'method': method = at(METHODS, value); break
      case 'status': status = Number(value); break
      case 'dur': latency = Number(value); break
      case 'trace': trace = parseInt(value, 16); break
      case 'path': path = value; break
      case 'msg': message = value; break
    }
  }
  if (!Number.isFinite(ts) || level < 0 || service < 0 || region < 0 || method < 0) return false
  if (!Number.isFinite(status) || !Number.isFinite(latency)) return false

  cols.ts[slot] = ts
  cols.level[slot] = level
  cols.service[slot] = service
  cols.region[slot] = region
  cols.method[slot] = method
  cols.status[slot] = status
  cols.latency[slot] = Math.min(65535, Math.max(0, latency))
  cols.trace[slot] = trace
  cols.path[slot] = cols.paths.id(path)
  cols.message[slot] = cols.messages.id(message)
  return true
}
