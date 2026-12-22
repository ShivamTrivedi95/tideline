import type { Columns } from './columns'
import { DEMO_NAMES, LEVELS, type Names } from './schema'

export type Op = ':' | '>' | '>=' | '<' | '<='
type EnumField = 'level' | 'service' | 'region' | 'method'
type NumberField = 'status' | 'latency'
export type Field = EnumField | NumberField | 'path' | 'trace'

export type Term =
  | { kind: 'enum'; field: EnumField; values: number[]; not: boolean }
  | { kind: 'number'; field: NumberField; op: Op; ranges: [number, number][]; not: boolean }
  | { kind: 'text'; field: 'any' | 'path'; text: string; not: boolean }
  | { kind: 'trace'; value: string; not: boolean }

export type QueryErrorCode = 'unknownField' | 'unknownValue' | 'needsNumber' | 'needsValue' | 'noCompare' | 'openQuote'
export type QueryError = { code: QueryErrorCode; from: number; to: number; text: string }
export type Query = { terms: Term[]; errors: QueryError[] }

export const FIELDS: Field[] = ['level', 'service', 'latency', 'status', 'path', 'region', 'method', 'trace']
const isEnum = (f: string): f is EnumField => f === 'level' || f in DEMO_NAMES
const valuesOf = (field: EnumField, names: Names) => (field === 'level' ? LEVELS : names[field])
const isNumber = (f: string): f is NumberField => f === 'status' || f === 'latency'

/** Someone typing with an Arabic keyboard writes ٣٠٠, and it should mean 300. */
export const latinDigits = (s: string) =>
  s.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 15))

type Token = { text: string; from: number; to: number; open: boolean }

function tokenize(input: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < input.length) {
    if (/\s/.test(input[i])) {
      i++
      continue
    }
    const from = i
    let quoted = false
    while (i < input.length && (quoted || !/\s/.test(input[i]))) {
      if (input[i] === '"') quoted = !quoted
      i++
    }
    tokens.push({ text: input.slice(from, i), from, to: i, open: quoted })
  }
  return tokens
}

function numberValue(field: NumberField, raw: string): [number, number] | null {
  const value = latinDigits(raw).toLowerCase()
  const group = field === 'status' && /^([1-5])xx$/.exec(value)
  if (group) return [Number(group[1]) * 100, Number(group[1]) * 100 + 99]
  const m = /^(\d+(?:\.\d+)?)(ms|s)?$/.exec(value)
  if (!m || (m[2] && field !== 'latency')) return null
  const n = Number(m[1]) * (m[2] === 's' ? 1000 : 1)
  return [n, n]
}

const unquote = (s: string) => s.replaceAll('"', '')

/** Broken terms are reported and skipped, so the rest of the filter keeps working while you type. */
export function parseQuery(input: string, known: Names = DEMO_NAMES): Query {
  const terms: Term[] = []
  const errors: QueryError[] = []
  for (const token of tokenize(input)) {
    const fail = (code: QueryErrorCode, text: string) => errors.push({ code, from: token.from, to: token.to, text })
    if (token.open) {
      fail('openQuote', token.text)
      continue
    }
    const not = token.text.length > 1 && token.text[0] === '-'
    const body = not ? token.text.slice(1) : token.text
    const m = /^([a-z]+)(:|>=|<=|>|<)(.*)$/i.exec(body)
    if (!m) {
      const text = unquote(body).toLowerCase()
      if (text) terms.push({ kind: 'text', field: 'any', text, not })
      continue
    }
    const field = m[1].toLowerCase()
    const op = m[2] as Op
    const raw = m[3]
    if (!(FIELDS as string[]).includes(field)) {
      fail('unknownField', m[1])
      continue
    }
    if (!unquote(raw)) {
      fail('needsValue', field)
      continue
    }
    if (!isNumber(field) && op !== ':') {
      fail('noCompare', field)
      continue
    }
    if (isEnum(field)) {
      const names = unquote(raw).split(',').filter(Boolean)
      const values = names.map((n) => valuesOf(field, known).findIndex((v) => v.toLowerCase() === n.toLowerCase()))
      const bad = values.indexOf(-1)
      if (bad >= 0) fail('unknownValue', names[bad])
      else terms.push({ kind: 'enum', field, values, not })
    } else if (isNumber(field)) {
      const parts = raw.split(',').filter(Boolean)
      const ranges = parts.map((p) => numberValue(field, p))
      const bad = ranges.indexOf(null)
      if (bad >= 0) fail('needsNumber', parts[bad])
      else terms.push({ kind: 'number', field, op, ranges: ranges as [number, number][], not })
    } else if (field === 'path') {
      terms.push({ kind: 'text', field: 'path', text: unquote(raw).toLowerCase(), not })
    } else {
      terms.push({ kind: 'trace', value: unquote(raw).toLowerCase(), not })
    }
  }
  return { terms, errors }
}

export type Predicate = (cols: Columns, slot: number) => boolean

/** Text is matched once per distinct string, not once per event. */
function textLookup(text: string) {
  const known: boolean[] = []
  return (values: string[], id: number) => (known[id] ??= values[id].toLowerCase().includes(text))
}

function compileTerm(term: Term): Predicate {
  switch (term.kind) {
    case 'enum': {
      const { field, not } = term
      const wanted: boolean[] = []
      for (const v of term.values) wanted[v] = true
      return (c, i) => (wanted[c[field][i]] === true) !== not
    }
    case 'number': {
      const { field, op, ranges, not } = term
      // An event without a status isn't "below 400", it just doesn't have one.
      const missing = field === 'status' ? 0 : -1
      const test = (n: number) =>
        n !== missing && ranges.some(([lo, hi]) =>
          op === ':' ? n >= lo && n <= hi : op === '>' ? n > hi : op === '>=' ? n >= lo : op === '<' ? n < lo : n <= hi,
        )
      return (c, i) => test(c[field][i]) !== not
    }
    case 'text': {
      const inPath = textLookup(term.text)
      const inMessage = textLookup(term.text)
      const { field, not } = term
      // In someone's own logs a word can sit in a field we have no column for, so look at the whole line.
      const anywhere = new RegExp(term.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
      return (c, i) =>
        (field === 'any' && c.original ? anywhere.test(c.original.lines[i]) : inPath(c.paths.values, c.path[i]) || (field === 'any' && inMessage(c.messages.values, c.message[i]))) !== not
    }
    case 'trace': {
      const { value, not } = term
      return (c, i) => (c.original ? c.original.traces[i].toLowerCase() : c.trace[i].toString(16).padStart(8, '0')).startsWith(value) !== not
    }
  }
}

export function compileQuery(terms: Term[]): Predicate {
  const tests = terms.map(compileTerm)
  if (tests.length === 0) return () => true
  if (tests.length === 1) return tests[0]
  return (c, i) => {
    for (let t = 0; t < tests.length; t++) if (!tests[t](c, i)) return false
    return true
  }
}

export type Suggestion = { insert: string; kind: 'field' | 'value' }
export type Suggestions = { from: number; to: number; items: Suggestion[] }

const VALUE_HINTS: Partial<Record<Field, string[]>> = {
  status: ['2xx', '4xx', '5xx', '404', '500'],
  latency: ['100', '300', '1000'],
}

export function suggest(input: string, caret: number, known: Names = DEMO_NAMES): Suggestions {
  const token = tokenize(input).find((t) => caret >= t.from && caret <= t.to)
  const from = token?.from ?? caret
  const to = token?.to ?? caret
  const typed = input.slice(from, caret)
  const minus = typed.startsWith('-') ? '-' : ''
  const body = typed.slice(minus.length)
  const m = /^([a-z]+)(:|>=|<=|>|<)(.*)$/i.exec(body)
  if (!m) {
    const prefix = body.toLowerCase()
    return {
      from,
      to,
      items: FIELDS.filter((f) => f.startsWith(prefix)).map((f) => ({
        insert: minus + f + (f === 'latency' ? '>' : ':'),
        kind: 'field',
      })),
    }
  }
  const field = m[1].toLowerCase()
  const parts = m[3].split(',')
  const last = latinDigits(parts.pop() ?? '').toLowerCase()
  const kept = parts.length ? parts.join(',') + ',' : ''
  const pool = isEnum(field) ? valuesOf(field, known).filter(Boolean) : (VALUE_HINTS[field as Field] ?? [])
  return {
    from,
    to,
    items: pool
      .filter((v) => v.toLowerCase().startsWith(last) && v.toLowerCase() !== last && !parts.includes(v))
      .map((v) => ({ insert: `${minus}${m[1]}${m[2]}${kept}${quote(v)}`, kind: 'value' })),
  }
}

const quote = (value: string) => (/\s/.test(value) ? `"${value.replaceAll('"', '')}"` : value)

/** Adds `field:value` to a query, replacing an existing plain term for the same field. */
export function withTerm(input: string, field: Field, value: string) {
  const kept = tokenize(input)
    .map((t) => t.text)
    .filter((t) => !t.toLowerCase().startsWith(field + ':'))
  return [...kept, `${field}:${quote(value)}`].join(' ')
}
