import { LEVELS, METHODS, REGIONS, SERVICES, type LogRow } from './schema'

/** Gives each distinct string a small number, so rows store numbers instead of strings. */
export class Pool {
  readonly values: string[] = []
  private ids = new Map<string, number>()
  id(value: string): number {
    let id = this.ids.get(value)
    if (id === undefined) {
      if (this.values.length > 0xfffe) return this.id('(other)')
      id = this.values.push(value) - 1
      this.ids.set(value, id)
    }
    return id
  }
}

/** The widths of the arrays below, added up. */
export const BYTES_PER_EVENT = 24

/**
 * A ring buffer stored by column in typed arrays: 24 bytes an event and nothing for the
 * garbage collector to chase. An event with sequence number `seq` lives at `seq & mask`.
 */
export class Columns {
  readonly mask: number
  readonly ts: Float64Array
  readonly level: Uint8Array
  readonly service: Uint8Array
  readonly region: Uint8Array
  readonly method: Uint8Array
  readonly status: Uint16Array
  readonly latency: Uint16Array
  readonly path: Uint16Array
  readonly message: Uint16Array
  readonly trace: Uint32Array
  readonly paths: Pool
  readonly messages: Pool

  constructor(size: number, pools?: Columns) {
    if (size & (size - 1)) throw new Error('Ring size must be a power of two')
    this.mask = size - 1
    this.ts = new Float64Array(size)
    this.level = new Uint8Array(size)
    this.service = new Uint8Array(size)
    this.region = new Uint8Array(size)
    this.method = new Uint8Array(size)
    this.status = new Uint16Array(size)
    this.latency = new Uint16Array(size)
    this.path = new Uint16Array(size)
    this.message = new Uint16Array(size)
    this.trace = new Uint32Array(size)
    this.paths = pools?.paths ?? new Pool()
    this.messages = pools?.messages ?? new Pool()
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
      service: SERVICES[this.service[i]],
      region: REGIONS[this.region[i]],
      method: METHODS[this.method[i]],
      path: this.paths.values[this.path[i]],
      status: this.status[i],
      latency: this.latency[i],
      trace: this.trace[i].toString(16).padStart(8, '0'),
      message: this.messages.values[this.message[i]],
    }
  }
}
