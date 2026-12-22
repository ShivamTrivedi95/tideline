import { describe, expect, it } from 'vitest'
import { Engine } from '../src/engine/engine'
import { parseQuery, suggest, withTerm } from '../src/engine/query'
import { createSource } from '../src/engine/source'

const T0 = 1_800_000_000_000
const make = (n: number, from = 0, stepMs = 10, seed = 7) => {
  const line = createSource(seed)
  return Array.from({ length: n }, (_, i) => line(T0 + (from + i) * stepMs, 'normal'))
}
const engineWith = (n: number, capacity = 4000) => {
  const e = new Engine(4096 * 2, capacity)
  e.ingest(make(n), T0 + n * 10)
  return e
}
const terms = (q: string) => parseQuery(q).terms

describe('engine', () => {
  it('keeps only the newest events once full', () => {
    const e = engineWith(10_000, 4000)
    const f = e.frame(5, T0 + 100_000)
    expect(f.count).toBe(4000)
    expect(f.tail.at(-1)!.seq).toBe(9999)
    expect(e.rows(0, 1)[0].seq).toBe(6000)
  })

  it('freezes on exactly the rows that were on screen, even if more arrived meanwhile', () => {
    const e = engineWith(6000)
    e.setTerms(terms('service:api'))
    const seen = e.frame(20, T0 + 60_000)
    e.ingest(make(1000, 6000, 10, 8), T0 + 70_000)
    e.freeze(seen.head, T0 + 70_000)
    const frozen = e.frame(20, T0 + 70_000)
    expect(frozen.count).toBe(seen.count)
    expect(e.rows(frozen.count - 20, frozen.count)).toEqual(seen.tail)
    expect(frozen.fresh).toBeGreaterThan(0)
  })

  it('does not move or lose frozen rows while the live ring wraps past them', () => {
    const e = engineWith(3000)
    e.freeze(3000, T0 + 30_000)
    const before = e.rows(0, 3000)
    for (let i = 0; i < 5; i++) e.ingest(make(5000, 3000 + i * 5000), T0 + 30_000)
    expect(e.rows(0, 3000)).toEqual(before)
    expect(e.frame(0, T0 + 30_000).fresh).toBe(25_000)
    e.resume()
    expect(e.frame(1, T0).tail[0].seq).toBe(27_999)
  })

  it('gives the same matches whether the filter came before or after the events', () => {
    const q = 'level:warn,error latency>100 -service:media'
    const before = new Engine(8192, 4000)
    before.setTerms(terms(q))
    before.ingest(make(5000), T0 + 50_000)
    const after = engineWith(5000)
    after.setTerms(terms(q))
    const a = before.rows(0, 5000)
    expect(a.length).toBeGreaterThan(10)
    expect(after.rows(0, 5000)).toEqual(a)
    expect(a.every((r) => (r.level === 'warn' || r.level === 'error') && r.latency > 100 && r.service !== 'media')).toBe(true)
  })

  it('counts new matches again when the filter changes while frozen', () => {
    const e = engineWith(1000)
    e.freeze(1000, T0 + 10_000)
    e.ingest(make(1000, 1000), T0 + 20_000)
    e.setTerms(terms('service:api'))
    const { fresh } = e.frame(0, T0 + 20_000)
    e.resume()
    expect(fresh).toBe(e.rows(0, 5000).filter((r) => r.seq >= 1000).length)
  })

  it('sorts stably both ways and narrows to a time range', () => {
    const e = engineWith(3000)
    e.freeze(3000, T0 + 30_000)
    for (const desc of [false, true]) {
      e.setSort({ id: 'latency', desc })
      const rows = e.rows(0, 3000)
      const expected = [...rows].sort((a, b) => (desc ? b.latency - a.latency : a.latency - b.latency) || a.seq - b.seq)
      expect(rows).toEqual(expected)
    }
    e.setSort({ id: 'path', desc: false })
    const paths = e.rows(0, 3000).map((r) => r.path)
    expect(paths).toEqual([...paths].sort())
    e.setSort(null)
    e.setRange({ from: T0 + 5000, to: T0 + 6000 })
    expect(e.frame(0, T0).count).toBe(100)
  })

  it('puts every matching event in the last minute into a bin, live and frozen', () => {
    const e = engineWith(4000)
    const now = T0 + 40_000
    const sum = (f = e.frame(0, now)) => f.bins.counts.reduce((a, b) => a + b, 0)
    expect(sum()).toBe(4000)
    e.freeze(4000, now)
    expect(sum()).toBe(4000)
  })

  it('skips malformed lines and reports what it had no time to read', () => {
    const e = new Engine(1024, 1000)
    e.ingest(['nonsense', 'ts=abc level=info', 'ts=1 level=info msg="never closed', ...make(3)], T0, 100)
    const f = e.frame(10, T0)
    expect(f.count).toBe(3)
    expect(f.skipped).toBe(94)
  })
})

describe('filter language', () => {
  const codes = (q: string) => parseQuery(q).errors.map((e) => e.code)

  it('names what is wrong and keeps the good terms', () => {
    expect(codes('lvl:error')).toEqual(['unknownField'])
    expect(codes('level:eror')).toEqual(['unknownValue'])
    expect(codes('latency>fast')).toEqual(['needsNumber'])
    expect(codes('level:')).toEqual(['needsValue'])
    expect(codes('service>api')).toEqual(['noCompare'])
    expect(codes('"open quote')).toEqual(['openQuote'])
    expect(parseQuery('level:eror service:api').terms).toHaveLength(1)
  })

  it('understands groups, units, quotes and Arabic digits', () => {
    expect(terms('status:5xx')).toMatchObject([{ ranges: [[500, 599]] }])
    expect(terms('latency>1.5s')).toMatchObject([{ ranges: [[1500, 1500]] }])
    expect(terms('latency>٣٠٠')).toEqual(terms('latency>300'))
    expect(terms('"timed out"')).toMatchObject([{ text: 'timed out' }])
  })

  it('compares against the edges of a status group', () => {
    const e = engineWith(4000)
    e.setTerms(terms('status>=4xx'))
    const rows = e.rows(0, 4000)
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((r) => r.status >= 400)).toBe(true)
  })

  it('suggests fields, then values, and replaces only the word at the caret', () => {
    expect(suggest('le', 2).items[0].insert).toBe('level:')
    expect(suggest('service:api level:e', 19)).toMatchObject({ from: 12, to: 19, items: [{ insert: 'level:error' }] })
    expect(suggest('level:warn,e', 12).items.map((i) => i.insert)).toEqual(['level:warn,error'])
    expect(suggest('-serv', 5).items[0].insert).toBe('-service:')
  })

  it('replaces an existing term instead of stacking a contradiction', () => {
    expect(withTerm('service:api latency>300', 'service', 'auth')).toBe('latency>300 service:auth')
  })
})
