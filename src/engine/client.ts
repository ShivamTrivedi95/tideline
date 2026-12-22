import type { FromWorker, ToWorker } from './protocol'
import type { Term } from './query'
import type { Frame, LogRow, Sort, TimeRange } from './schema'
import type { Scenario } from './source'

const PAGE = 100
const MAX_PAGES = 60

export type SourceState = { rate: number; scenario: Scenario; connected: boolean }
export type Snapshot = {
  frame: Frame | null
  /** Bumped when a page of rows arrives, so readers know to look again. */
  pages: number
  failed: boolean
  source: SourceState
  range: TimeRange | null
  sort: Sort | null
  /** True from the moment the reader pauses, before the worker has answered. */
  paused: boolean
}

type Options = { capacity: number; frameMs: number }

/** The main thread's side of the worker: one immutable snapshot, read with useSyncExternalStore. */
export class StreamClient {
  private worker: Worker | null = null
  private listeners = new Set<() => void>()
  private cache = new Map<number, LogRow[]>()
  private asked = new Set<number>()
  private view = -1
  private terms: Term[] = []
  private options: Options
  private snapshot: Snapshot = {
    frame: null,
    pages: 0,
    failed: false,
    source: { rate: 10_000, scenario: 'normal', connected: true },
    range: null,
    sort: null,
    paused: false,
  }

  constructor(options: Options) {
    this.options = options
    this.start()
    document.addEventListener('visibilitychange', () => this.send({ type: 'visible', visible: !document.hidden }))
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
  getSnapshot = () => this.snapshot

  restart = () => {
    this.worker?.terminate()
    this.start()
  }

  setTerms = (terms: Term[]) => {
    this.terms = terms
    this.send({ type: 'terms', terms })
  }

  pause = () => {
    const { frame, paused } = this.snapshot
    if (paused || !frame) return
    this.send({ type: 'freeze', asOf: frame.head })
    // The rows on screen are already the right ones, so keep showing them while the worker copies.
    this.set({ paused: true })
  }

  resume = () => {
    if (!this.snapshot.paused) return
    this.send({ type: 'resume' })
    this.set({ paused: false, range: null, sort: null })
  }

  setRange = (range: TimeRange | null) => {
    this.pause()
    this.send({ type: 'range', range })
    this.set({ range })
  }

  setSort = (sort: Sort | null) => {
    this.pause()
    this.send({ type: 'sort', sort })
    this.set({ sort })
  }

  setSource = (patch: Partial<SourceState>) => {
    const source = { ...this.snapshot.source, ...patch }
    this.send({ type: 'source', ...source })
    this.set({ source })
  }

  /** The row at an index, or undefined while its page is on the way. */
  row = (index: number): LogRow | undefined => {
    const { frame } = this.snapshot
    if (!frame) return undefined
    const tailStart = frame.count - frame.tail.length
    if (frame.live) return index >= tailStart ? frame.tail[index - tailStart] : undefined
    return this.cache.get(Math.floor(index / PAGE))?.[index % PAGE]
  }

  /** Asks for the pages around a range of rows. Safe to call on every scroll. */
  need = (first: number, last: number) => {
    const { frame } = this.snapshot
    if (!frame || frame.live || frame.count === 0) return
    const end = Math.floor((frame.count - 1) / PAGE)
    const a = Math.max(0, Math.floor(first / PAGE) - 1)
    const b = Math.min(end, Math.floor(last / PAGE) + 1)
    for (let page = a; page <= b; page++) {
      if (this.cache.has(page) || this.asked.has(page)) continue
      this.asked.add(page)
      this.send({ type: 'rows', view: frame.view, from: page * PAGE, to: (page + 1) * PAGE })
    }
    for (const page of this.cache.keys()) {
      if (this.cache.size <= MAX_PAGES) break
      if (page < a || page > b) this.cache.delete(page)
    }
  }

  private start() {
    this.cache.clear()
    this.asked.clear()
    this.view = -1
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    this.worker = worker
    worker.onmessage = ({ data }: MessageEvent<FromWorker>) => this.receive(data)
    worker.onerror = () => {
      worker.terminate()
      this.set({ failed: true })
    }
    // The source goes first: the reader needs its rate to know how far back it can read.
    this.send({ type: 'source', ...this.snapshot.source })
    this.send({ type: 'start', ...this.options })
    if (this.terms.length) this.send({ type: 'terms', terms: this.terms })
    this.set({ frame: null, failed: false, paused: false, range: null, sort: null })
  }

  private receive(message: FromWorker) {
    if (message.type === 'rows') {
      if (message.view !== this.view) return
      const page = message.from / PAGE
      this.asked.delete(page)
      this.cache.set(page, message.rows)
      this.set({ pages: this.snapshot.pages + 1 })
      return
    }
    const { frame } = message
    const { paused, frame: shown } = this.snapshot
    // A live frame that was already in flight when the reader paused would shift the rows.
    if (paused && frame.live) return
    if (!paused && !frame.live) return
    if (frame.view !== this.view) {
      this.view = frame.view
      this.cache.clear()
      this.asked.clear()
      // Coming from live, the last rows are already here. Seed them so nothing blinks.
      this.held = null
      if (!frame.live && shown?.live && shown.count === frame.count) this.seed(shown)
    }
    this.set({ frame })
  }

  private seed(shown: Frame) {
    const start = shown.count - shown.tail.length
    const page = Math.floor((shown.count - 1) / PAGE)
    // Only a page we hold completely may be cached.
    if (page * PAGE >= start) this.cache.set(page, shown.tail.slice(page * PAGE - start))
    this.held = { start, rows: shown.tail }
  }
  private held: { start: number; rows: LogRow[] } | null = null

  /** Rows left over from the last live frame, for the instant before their page arrives. */
  heldRow = (index: number) => {
    const { frame, sort, range } = this.snapshot
    if (!this.held || !frame || frame.live || sort || range) return undefined
    return this.held.start + this.held.rows.length === frame.count ? this.held.rows[index - this.held.start] : undefined
  }

  private send(message: ToWorker) {
    this.worker?.postMessage(message)
  }

  private set(patch: Partial<Snapshot>) {
    this.snapshot = { ...this.snapshot, ...patch }
    for (const listener of this.listeners) listener()
  }
}
