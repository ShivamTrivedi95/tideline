import { describe, expect, it } from 'vitest'
import { Engine } from '../src/engine/engine'
import { eventsIn, isDocument } from '../src/engine/formats'
import { parseQuery, suggest, withTerm } from '../src/engine/query'

const read = (...lines: string[]) => {
  const e = new Engine(1024, 1000, true)
  for (const line of lines) e.append(line)
  const file = e.settle('test.log')
  return { e, file, rows: e.rows(0, 1000) }
}
const one = (line: string) => read(line).rows[0]
const T = Date.UTC(2026, 11, 22, 13, 0, 1, 250)

describe("someone's own logs", () => {
  it('reads JSON from different loggers', () => {
    expect(one('{"level":50,"time":1797944401250,"name":"checkout","req":{"method":"post","url":"/pay"},"res":{"statusCode":502},"responseTime":1240,"msg":"Card declined"}'))
      .toMatchObject({ ts: T, level: 'error', service: 'checkout', method: 'POST', path: '/pay', status: 502, latency: 1240, message: 'Card declined' })
    expect(one('{"@timestamp":"2026-12-22T13:00:01.250Z","severity":"WARNING","service":{"name":"api"},"trace_id":"4bf92f3577b34da6a3ce929d0e0e4736","message":"Slow","duration":"1.5s"}'))
      .toMatchObject({ ts: T, level: 'warn', service: 'api', latency: 1500, trace: '4bf92f3577b34da6a3ce929d0e0e4736' })
  })

  it('reads logfmt, access logs, syslog and plain text', () => {
    expect(one('time="2026-12-22T14:00:01.25+01:00" level=info msg="Order \\"42\\" sent" duration_us=2400 app=shop'))
      .toMatchObject({ ts: T, level: 'info', service: 'shop', latency: 2, message: 'Order "42" sent' })
    expect(one('10.0.0.1 - bob [22/Dec/2026:13:00:01 +0000] "GET /cart?id=1 HTTP/1.1" 404 512 "-" "Mozilla/5.0"'))
      .toMatchObject({ ts: T - 250, level: 'warn', method: 'GET', path: '/cart?id=1', status: 404, latency: -1 })
    expect(one('Dec 22 13:00:01 web-1 nginx[812]: worker process exited')).toMatchObject({ service: 'nginx', message: 'worker process exited' })
    expect(one('2026-12-22 13:00:01,250 ERROR Could not connect status=503')).toMatchObject({
      ts: new Date(2026, 11, 22, 13, 0, 1, 250).getTime(), level: 'error', status: 503, message: 'Could not connect status=503',
    })
    expect(one('[2026-12-22T13:00:01.250Z] [warn] Disk almost full')).toMatchObject({ ts: T, level: 'warn' })
  })

  it('does not invent what a line does not say', () => {
    expect(one('finished with no error, all good')).toMatchObject({ level: 'info', status: 0, latency: -1, service: '', message: 'finished with no error, all good' })
    expect(one('{"status":"active","msg":"hi"}')).toMatchObject({ status: 0, message: 'hi' })
    expect(one('{broken json')).toMatchObject({ message: '{broken json' })
    const { file } = read('hello', 'world')
    expect(file).toMatchObject({ timed: false, events: 2 })
    expect(file.empty).toEqual(['ts', 'service', 'region', 'method', 'path', 'status', 'latency'])
  })

  it('keeps stack traces with their event, and gives undated lines the time around them', () => {
    const { rows } = read('Starting up', '2026-12-22T13:00:01.250Z ERROR Boom', '    at pay (cart.js:10)', 'Caused by: timeout', 'plain line after')
    expect(rows).toHaveLength(3)
    expect(rows.map((r) => r.ts)).toEqual([T, T, T])
    expect(rows[1].line).toBe('2026-12-22T13:00:01.250Z ERROR Boom\n    at pay (cart.js:10)\nCaused by: timeout')
  })

  it('filters by learned names, missing values and any word in the line', () => {
    const { e, file } = read(
      '{"service":"my shop","msg":"a","status":200,"user":"ana"}', '{"service":"billing","msg":"b","latency":50}', '{"msg":"c"}',
    )
    const count = (q: string) => {
      const { terms, errors } = parseQuery(q, file.names)
      expect(errors).toEqual([])
      e.setTerms(terms)
      return e.frame(0, 0).count
    }
    expect(count('service:"my shop"')).toBe(1)
    expect(count('status<400')).toBe(1)
    expect(count('latency<100')).toBe(1)
    expect(count('ANA')).toBe(1)
    expect(suggest('service:', 8, file.names).items.map((i) => i.insert)).toEqual(['service:"my shop"', 'service:billing'])
    expect(withTerm('', 'service', 'my shop')).toBe('service:"my shop"')
  })

  it('spreads the whole file over the timeline, sorts merged files by time, and keeps the newest that fit', () => {
    const line = (i: number) => `{"time":${T + i * 3_600_000},"msg":"m${i}"}`
    const { e, file } = read(line(47), line(0), line(24))
    expect(file.days).toBe(true)
    const { bins } = e.frame(0, 0)
    expect(bins.counts.reduce((a, b) => a + b)).toBe(3)
    expect(bins.counts[0]).toBe(1)
    expect(bins.counts[59 * 3]).toBe(1)
    e.setSort({ id: 'ts', desc: false })
    expect(e.rows(0, 3).map((r) => r.message)).toEqual(['m0', 'm24', 'm47'])
    e.setSort(null)
    e.setRange({ from: bins.start, to: bins.start + bins.ms })
    expect(e.rows(0, 3).map((r) => r.message)).toEqual(['m0'])
    const big = read(...Array.from({ length: 2500 }, (_, i) => line(i)))
    expect(big.file).toMatchObject({ events: 2500, kept: 1000 })
    expect(big.rows.at(-1)!.message).toBe('m2499')
  })

  it('finds the events inside a saved API response', () => {
    const response = { total: 2, data: { items: [{ msg: 'a' }, { msg: 'b' }] } }
    expect(isDocument(JSON.stringify(response, null, 2), true)).toBe(true)
    expect(isDocument('{"msg":"a"}\n{"msg":"b"}', true)).toBe(false)
    expect(isDocument('[2026-12-22 13:00:01] hello', true)).toBe(false)
    expect(eventsIn(response)).toEqual(['{"msg":"a"}', '{"msg":"b"}'])
    expect(eventsIn({ msg: 'just one' })).toBeNull()
  })
})
