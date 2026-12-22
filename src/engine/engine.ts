import { Columns } from './columns'
import { continues, readInto } from './formats'
import { parseInto } from './logfmt'
import { compileQuery, type Predicate, type Term } from './query'
import { BIN_COUNT, BIN_MS, type Bins, type FileInfo, type Frame, type LogRow, type Sort, type TimeRange } from './schema'

const BIN_RING = 128
const STAT_MS = 10_000
const STAT_MAX = 8192

/**
 * Everything the console knows, with no browser APIs, so it can be tested directly.
 *
 * Live: events go into a ring, and the sequence numbers that match the filter go into a second ring.
 * Frozen: a photograph. The columns are copied, so nothing can move or disappear under the reader
 * while the live ring carries on behind it.
 */
export class Engine {
  private cols: Columns
  private photo: Columns | null = null
  private head = 0
  private matches: Uint32Array
  private mHead = 0
  private mTail = 0
  private bins = new Uint32Array(BIN_RING * 3)
  private binSecond = new Float64Array(BIN_RING)
  private test: Predicate = () => true

  private frozenHead = -1
  private frozenIndex = new Uint32Array(0)
  private frozenBins: Bins | null = null
  private frozenNow = 0
  private range: TimeRange | null = null
  private sort: Sort | null = null
  private fresh = 0

  private view = 0
  private arrivals: [at: number, events: number, ms: number][] = []
  private skippedTotal = 0
  private capacity: number
  /** Set for someone's own logs: the whole file, cut into even bins. */
  private span: { start: number; ms: number } | null = null
  private lastTime = 0

  constructor(ringSize: number, capacity: number, own = false) {
    this.cols = new Columns(ringSize, own ? 'own logs' : undefined)
    this.matches = new Uint32Array(ringSize)
    this.capacity = Math.min(capacity, ringSize)
  }

  get frozen() {
    return this.frozenHead >= 0
  }

  ingest(lines: Iterable<string>, now: number, offered?: number) {
    const began = performance.now()
    const { cols } = this
    const { mask } = cols
    let taken = 0
    for (const line of lines) {
      const slot = this.head & mask
      taken++
      if (!parseInto(line, cols, slot)) continue
      const seq = this.head++
      if (!this.test(cols, slot)) continue
      this.addMatch(seq, slot)
      if (this.frozen) this.fresh++
    }
    const low = this.low(this.head)
    // One batch can be bigger than the ring, in which case its oldest matches are already overwritten.
    this.mTail = Math.max(this.mTail, this.mHead - this.matches.length)
    while (this.mTail < this.mHead && this.matches[this.mTail & mask] < low) this.mTail++
    this.skippedTotal += Math.max(0, (offered ?? taken) - taken)
    this.arrivals.push([now, taken, performance.now() - began])
    while (this.arrivals.length && this.arrivals[0][0] <= now - 1000) this.arrivals.shift()
  }

  /** One line of someone's own logs. */
  append(line: string) {
    if (!line.trim()) return
    const { cols } = this
    if (this.head > 0 && continues(line)) {
      cols.original!.lines[(this.head - 1) & cols.mask] += '\n' + line
      return
    }
    this.lastTime = readInto(line, cols, this.head & cols.mask, this.lastTime)
    this.head++
  }

  /** The file has been read. It never changes again, so it can be its own photograph. */
  settle(name: string): FileInfo {
    const { cols, head } = this
    const low = this.low(head)
    const slots = Array.from({ length: head - low }, (_, i) => (low + i) & cols.mask)
    const first = slots.find((s) => cols.ts[s] > 0)
    const timed = first !== undefined
    let start = Infinity
    let end = -Infinity
    if (timed) {
      for (const s of slots) {
        // Lines before the first time, such as a banner, happened no later than it.
        const ts = (cols.ts[s] ||= cols.ts[first])
        if (ts < start) start = ts
        if (ts > end) end = ts
      }
      this.span = { start, ms: Math.ceil((end - start + 1) / BIN_COUNT) }
    }
    this.photo = cols
    this.frozenHead = head
    this.buildPhoto()
    this.view++
    const filled = {
      ts: timed,
      service: slots.some((s) => cols.services.values[cols.service[s]]),
      region: slots.some((s) => cols.regions.values[cols.region[s]]),
      method: slots.some((s) => cols.methods.values[cols.method[s]]),
      path: slots.some((s) => cols.paths.values[cols.path[s]]),
      status: slots.some((s) => cols.status[s] > 0),
      latency: slots.some((s) => cols.latency[s] >= 0),
    }
    return {
      name,
      events: head,
      kept: slots.length,
      timed,
      days: timed && new Date(start).toDateString() !== new Date(end).toDateString(),
      names: { service: cols.services.values, region: cols.regions.values, method: cols.methods.values },
      empty: Object.entries(filled).flatMap(([id, has]) => (has ? [] : id)),
    }
  }

  setTerms(terms: Term[]) {
    this.test = compileQuery(terms)
    this.bins.fill(0)
    this.binSecond.fill(0)
    this.mHead = this.mTail = 0
    this.fresh = 0
    for (let seq = this.low(this.head); seq < this.head; seq++) {
      const slot = seq & this.cols.mask
      if (!this.test(this.cols, slot)) continue
      this.addMatch(seq, slot)
      if (this.frozen && seq >= this.frozenHead) this.fresh++
    }
    if (this.frozen) this.buildPhoto()
    this.view++
  }

  /** `asOf` is the head of the frame on screen, so the frozen rows are exactly the ones being looked at. */
  freeze(asOf: number, now: number) {
    if (this.frozen) return
    this.photo ??= new Columns(this.cols.mask + 1, this.cols)
    this.photo.copyFrom(this.cols)
    this.frozenHead = Math.min(asOf, this.head)
    this.frozenNow = now
    this.fresh = 0
    for (let i = this.mHead - 1; i >= this.mTail && this.matches[i & this.cols.mask] >= this.frozenHead; i--) this.fresh++
    this.buildPhoto()
    this.view++
  }

  resume() {
    this.frozenHead = -1
    this.frozenIndex = new Uint32Array(0)
    this.frozenBins = null
    this.range = null
    this.sort = null
    this.fresh = 0
    this.view++
  }

  setRange(range: TimeRange | null) {
    if (!this.frozen) return
    this.range = range
    this.buildIndex()
    this.view++
  }

  setSort(sort: Sort | null) {
    if (!this.frozen) return
    this.sort = sort
    this.buildIndex()
    this.view++
  }

  rows(from: number, to: number): LogRow[] {
    const out: LogRow[] = []
    if (this.frozen) {
      const end = Math.min(to, this.frozenIndex.length)
      for (let i = Math.max(0, from); i < end; i++) out.push(this.photo!.row(this.frozenIndex[i]))
    } else {
      const end = Math.min(this.mTail + to, this.mHead)
      for (let i = this.mTail + Math.max(0, from); i < end; i++) out.push(this.cols.row(this.matches[i & this.cols.mask]))
    }
    return out
  }

  frame(tailSize: number, now: number): Frame {
    const live = !this.frozen
    const count = live ? this.mHead - this.mTail : this.frozenIndex.length
    const low = live ? this.low(this.head) : this.low(this.frozenHead)
    const source = live ? this.cols : this.photo!
    const recent = this.arrivals.filter(([at]) => at > now - 1000)
    return {
      live,
      view: this.view,
      count,
      head: live ? this.head : this.frozenHead,
      tail: live ? this.rows(count - tailSize, count) : [],
      bins: this.frozenBins ?? this.liveBins(now),
      oldest: (live ? this.head : this.frozenHead) > low ? source.ts[low & source.mask] : now,
      fresh: this.fresh,
      held: (live ? this.head : this.frozenHead) - low,
      received: recent.reduce((sum, [, n]) => sum + n, 0),
      busy: recent.reduce((sum, [, , ms]) => sum + ms, 0),
      skipped: this.skippedTotal,
      ...this.stats(live ? now : this.frozenNow),
    }
  }

  private low(head: number) {
    return Math.max(0, head - this.capacity)
  }

  private addMatch(seq: number, slot: number) {
    this.matches[this.mHead++ & this.cols.mask] = seq
    const second = Math.floor(this.cols.ts[slot] / BIN_MS)
    const bin = second % BIN_RING
    if (this.binSecond[bin] !== second) {
      this.binSecond[bin] = second
      this.bins.fill(0, bin * 3, bin * 3 + 3)
    }
    this.bins[bin * 3 + group(this.cols.level[slot])]++
  }

  private liveBins(now: number): Bins {
    const last = Math.floor(now / BIN_MS)
    const first = last - BIN_COUNT + 1
    const counts = new Array<number>(BIN_COUNT * 3).fill(0)
    for (let i = 0; i < BIN_COUNT; i++) {
      const bin = (first + i) % BIN_RING
      if (this.binSecond[bin] !== first + i) continue
      for (let g = 0; g < 3; g++) counts[i * 3 + g] = this.bins[bin * 3 + g]
    }
    return { start: first * BIN_MS, ms: BIN_MS, counts }
  }

  private buildPhoto() {
    const photo = this.photo!
    const minute = { start: (Math.floor(this.frozenNow / BIN_MS) - BIN_COUNT + 1) * BIN_MS, ms: BIN_MS }
    const { start, ms } = this.span ?? minute
    const counts = new Array<number>(BIN_COUNT * 3).fill(0)
    for (let seq = this.low(this.frozenHead); seq < this.frozenHead; seq++) {
      const slot = seq & photo.mask
      const bin = Math.floor((photo.ts[slot] - start) / ms)
      if (bin >= 0 && bin < BIN_COUNT && this.test(photo, slot)) counts[bin * 3 + group(photo.level[slot])]++
    }
    this.frozenBins = { start, ms, counts }
    this.buildIndex()
  }

  private buildIndex() {
    const photo = this.photo!
    const { range, sort } = this
    const low = this.low(this.frozenHead)
    const index = new Uint32Array(this.frozenHead - low)
    let n = 0
    for (let seq = low; seq < this.frozenHead; seq++) {
      const slot = seq & photo.mask
      if (range && (photo.ts[slot] < range.from || photo.ts[slot] >= range.to)) continue
      if (this.test(photo, slot)) index[n++] = seq
    }
    this.frozenIndex = index.slice(0, n)
    if (sort) this.sortIndex(sort)
  }

  /** Packs value and position into one float so the engine's native numeric sort does the work, stably. */
  private sortIndex({ id, desc }: Sort) {
    const photo = this.photo!
    const index = this.frozenIndex
    if (id === 'ts') {
      // A stream arrives in order. A file, especially a merged one, might not be.
      if (photo.original) index.sort((a, b) => photo.ts[a & photo.mask] - photo.ts[b & photo.mask] || a - b)
      if (desc) index.reverse()
      return
    }
    const column = photo[id]
    let rank: number[] | null = null
    if (id === 'path' || (photo.original && (id === 'service' || id === 'region' || id === 'method'))) {
      const names = { path: photo.paths, service: photo.services, region: photo.regions, method: photo.methods }[id].values
      rank = []
      names.map((_, i) => i).sort((a, b) => (names[a] < names[b] ? -1 : 1)).forEach((p, r) => (rank![p] = r))
    }
    const size = photo.mask + 1
    const keys = new Float64Array(index.length)
    for (let i = 0; i < index.length; i++) {
      const raw = column[index[i] & photo.mask]
      const value = rank ? rank[raw] : raw
      keys[i] = (desc ? 2 ** 31 - value : value + 1) * size + i
    }
    keys.sort()
    this.frozenIndex = Uint32Array.from(keys, (k) => index[k % size])
  }

  /** A file has no "now", so these describe every event in the list. */
  private fileStats() {
    const { cols, frozenIndex } = this
    let errors = 0
    let n = 0
    const latencies = new Int32Array(frozenIndex.length)
    for (const seq of frozenIndex) {
      const slot = seq & cols.mask
      if (cols.level[slot] === 3) errors++
      if (cols.latency[slot] >= 0) latencies[n++] = cols.latency[slot]
    }
    const sorted = latencies.subarray(0, n).sort()
    return { p95: n ? sorted[Math.floor((n - 1) * 0.95)] : null, errorRate: frozenIndex.length ? errors / frozenIndex.length : 0 }
  }

  private stats(now: number): { p95: number | null; errorRate: number } {
    if (this.span || this.cols.original) return this.fileStats()
    const { mask } = this.cols
    const source = this.frozen ? this.photo! : this.cols
    const latencies: number[] = []
    let errors = 0
    const visit = (seq: number) => {
      const slot = seq & mask
      if (source.ts[slot] < now - STAT_MS || latencies.length >= STAT_MAX) return false
      latencies.push(source.latency[slot])
      if (source.level[slot] === 3) errors++
      return true
    }
    if (this.frozen) {
      // Newest first by sequence, whatever the table is sorted by.
      for (let seq = this.frozenHead - 1; seq >= this.low(this.frozenHead); seq--) {
        if (this.test(source, seq & mask) && !visit(seq)) break
      }
    } else {
      for (let i = this.mHead - 1; i >= this.mTail; i--) if (!visit(this.matches[i & mask])) break
    }
    if (!latencies.length) return { p95: 0, errorRate: 0 }
    const sorted = Int32Array.from(latencies).sort()
    return { p95: sorted[Math.floor((sorted.length - 1) * 0.95)], errorRate: errors / latencies.length }
  }
}

const group = (level: number) => (level === 3 ? 2 : level === 2 ? 1 : 0)
