import { LEVELS, METHODS, REGIONS, SERVICES, type LogRow } from './schema'

/** Gives each distinct string a small number, so rows store numbers instead of strings. */
export class Pool {
  readonly values: string[] = []
  private ids = new Map<string, number>()
  private limit: number
  constructor(limit = 0xffff, start: readonly string[] = []) {
    this.limit = limit
    for (const value of start) this.id(value)
  }
  id(value: string): number {
    let id = this.ids.get(value)
    if (id === undefined) {
      if (this.values.length >= this.limit && value !== '(other)') return this.id('(other)')
      id = this.values.push(value) - 1
      this.ids.set(value, id)
    }
    return id
  }
}

/** The widths of the arrays below, added up. */
export const BYTES_PER_EVENT = 33

/**
 * A ring buffer stored by column in typed arrays: 33 bytes an event and nothing for the
 * garbage collector to chase. An event with sequence number `seq` lives at `seq & mask`.
 */
export class Columns {
  readonly mask: number
  readonly ts: Float64Array
  readonly level: Uint8Array
  readonly service: Uint16Array
  readonly region: Uint16Array
  readonly method: Uint16Array
  /** 0 when the line has no status. */
  readonly status: Uint16Array
  /** -1 when the line has no duration. */
  readonly latency: Int32Array
  readonly path: Uint32Array
  readonly message: Uint32Array
  readonly trace: Uint32Array
  readonly services: Pool
  readonly regions: Pool
  readonly methods: Pool
  readonly paths: Pool
  readonly messages: Pool
  /** Someone's own logs keep every line as it was written, and traces of any shape. */
  readonly original: { lines: string[]; traces: string[] } | null

  constructor(size: number, from?: Columns | 'own logs') {
    const pools = from instanceof Columns ? from : undefined
    const own = from === 'own logs'
    if (size & (size - 1)) throw new Error('Ring size must be a power of two')
    this.mask = size - 1
    this.ts = new Float64Array(size)
    this.level = new Uint8Array(size)
    this.service = new Uint16Array(size)
    this.region = new Uint16Array(size)
    this.method = new Uint16Array(size)
    this.status = new Uint16Array(size)
    this.latency = new Int32Array(size)
    this.path = new Uint32Array(size)
    this.message = new Uint32Array(size)
    this.trace = new Uint32Array(size)
    // The demo's services are known up front. Anyone else's are learned while reading.
    this.services = pools?.services ?? new Pool(0xffff, own ? [] : SERVICES)
    this.regions = pools?.regions ?? new Pool(0xffff, own ? [] : REGIONS)
    this.methods = pools?.methods ?? new Pool(0xffff, own ? [] : METHODS)
    this.paths = pools?.paths ?? new Pool(2 ** 24)
    this.messages = pools?.messages ?? new Pool(2 ** 24)
    this.original = own ? { lines: [], traces: [] } : null
  }

  copyFrom(other: Columns) {
    this.ts.set(other.ts)
    this.level.set(other.level)
    this.service.set(other.service)
    this.region.set(other.region)
    this.method.set(other.method)
    this.status.set(other.status)
    this.latency.set(other.latency)
    this.path.set(other.path)
    this.message.set(other.message)
    this.trace.set(other.trace)
  }

  row(seq: number): LogRow {
    const i = seq & this.mask
    return {
      seq,
      ts: this.ts[i],
      level: LEVELS[this.level[i]],
      service: this.services.values[this.service[i]],
      region: this.regions.values[this.region[i]],
      method: this.methods.values[this.method[i]],
      path: this.paths.values[this.path[i]],
      status: this.status[i],
      latency: this.latency[i],
      trace: this.original ? this.original.traces[i] : this.trace[i].toString(16).padStart(8, '0'),
      message: this.messages.values[this.message[i]],
      line: this.original?.lines[i],
    }
  }
}
