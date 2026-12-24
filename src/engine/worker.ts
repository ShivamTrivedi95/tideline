import { Engine } from './engine'
import { eventsIn, isDocument } from './formats'
import type { FromWorker, ToWorker } from './protocol'
import { createSource, type Scenario } from './source'

const RING = 2 ** 20
/** Room for the most a list can show, and no more: a file is not streaming past. */
const FILE_RING = 2 ** 19
const TICK_MS = 100
/** Reading may use this much of each tick. Past it, events are skipped and counted, never queued. */
const BUDGET_MS = 40
const TAIL = 80
const OVERLOAD_RATE = 1_000_000

let engine: Engine | null = null
let source: { rate: number; scenario: Scenario; connected: boolean } = { rate: 10_000, scenario: 'normal', connected: true }
let visible = true
const line = createSource(Date.now())
const post = (message: FromWorker) => postMessage(message)

let shownAt = Date.now()
function sendFrame() {
  if (!engine) return
  if (!engine.frozen) shownAt = Date.now()
  post({ type: 'frame', frame: engine.frame(TAIL, Date.now()) })
}

let last = Date.now()
let owed = 0

/** Traffic breathes. Two slow waves that don't line up, averaging out to the chosen rate. */
const swell = (ts: number) => 1 + 0.22 * Math.sin(ts / 6800) + 0.12 * Math.sin(ts / 2100)

/** On a slow device, a gap in the made-up history is better than a stream that is still catching up. */
const HISTORY_MS = 2500

/** Reads recent history first, in small steps so frames and messages still get through. */
function backfill(from: number, began = performance.now()) {
  const until = performance.now() + BUDGET_MS
  let at = from
  while (at < Date.now() && performance.now() < until) {
    const n = Math.round((source.rate * swell(at) * TICK_MS) / 1000)
    const lines: string[] = []
    for (let i = 0; i < n; i++) lines.push(line(Math.floor(at + (TICK_MS * i) / n), 'normal'))
    at += TICK_MS
    engine!.ingest(lines, at)
  }
  if (at < Date.now() && performance.now() - began < HISTORY_MS) return setTimeout(backfill, 8, at, began)
  last = Math.max(at, Date.now() - TICK_MS)
  setInterval(tick, TICK_MS)
}
function tick() {
  const now = Date.now()
  // After a sleep or a suspended tab, carry on from now instead of replaying the gap.
  const elapsed = Math.max(0, Math.min(now - last, TICK_MS * 3))
  last = now
  if (!engine) return
  if (!source.connected) {
    engine.ingest([], now)
    return
  }
  owed += ((source.scenario === 'overload' ? OVERLOAD_RATE : source.rate * swell(now)) * elapsed) / 1000
  const offered = Math.floor(owed)
  owed -= offered
  const deadline = performance.now() + BUDGET_MS
  function* read() {
    for (let i = 0; i < offered; i++) {
      if ((i & 255) === 255 && performance.now() > deadline) return
      yield line(Math.floor(now - elapsed + (elapsed * (i + 1)) / offered), source.scenario)
    }
  }
  engine.ingest(read(), now, offered)
}

/** Reads a file piece by piece, so even a big one never has to fit in memory twice. */
async function load(blob: Blob, name: string, capacity: number) {
  const zipped = name.toLowerCase().endsWith('.gz')
  let done = 0
  let told = 0
  const counted = blob.stream().pipeThrough(
    new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform(chunk, out) {
        done += chunk.length
        if (performance.now() - told > 100) {
          told = performance.now()
          post({ type: 'progress', done: done / blob.size })
        }
        out.enqueue(chunk)
      },
    }),
  )
  const reader = (zipped ? counted.pipeThrough(new DecompressionStream('gzip')) : counted).pipeThrough(new TextDecoderStream()).getReader()
  const file = new Engine(FILE_RING, capacity, true)
  // Colours for a terminal mean nothing here.
  // oxlint-disable-next-line no-control-regex
  const add = (line: string) => file.append(line.includes('\x1b') ? line.replace(/\x1b\[[\d;]*m/g, '') : line)

  let rest = ''
  let first = true
  let whole = false
  for (;;) {
    const { value = '', done: end } = await reader.read()
    rest += value
    if (first && (end || rest.length > 16_384)) {
      first = false
      if (rest.includes('\0')) return post({ type: 'problem', problem: 'binary' })
      whole = isDocument(rest, end)
    }
    if (end) break
    if (first || whole) continue
    const lines = rest.split(/\r?\n/)
    rest = lines.pop()!
    lines.forEach(add)
  }
  let events: string[] | null = null
  if (whole) {
    try {
      events = eventsIn(JSON.parse(rest))
    } catch {
      // It only looked like JSON. Read it as ordinary lines.
    }
  }
  for (const line of events ?? rest.split(/\r?\n/)) add(line)
  const info = file.settle(name)
  if (!info.events) return post({ type: 'problem', problem: 'empty' })
  engine = file
  post({ type: 'loaded', file: info })
  sendFrame()
}

onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === 'start') {
    engine = new Engine(RING, data.capacity)
    backfill(Date.now() - Math.min(55_000, (data.capacity / source.rate) * 1000))
    // The first rows go out now. The rest of the history fills in behind them.
    sendFrame()
    setInterval(() => visible && sendFrame(), data.frameMs)
    return
  }
  if (data.type === 'load') {
    load(data.blob, data.name, data.capacity).catch(() => post({ type: 'problem', problem: 'unreadable' }))
    return
  }
  if (data.type === 'source') {
    source = data
    return
  }
  if (!engine) return
  switch (data.type) {
    case 'terms': engine.setTerms(data.terms); return sendFrame()
    case 'freeze': engine.freeze(data.asOf, shownAt); return sendFrame()
    case 'resume': engine.resume(); return sendFrame()
    case 'range': engine.setRange(data.range); return sendFrame()
    case 'sort': engine.setSort(data.sort); return sendFrame()
    case 'rows': return post({ type: 'rows', view: data.view, from: data.from, rows: engine.rows(data.from, data.to) })
    case 'visible': visible = data.visible; if (visible) sendFrame()
  }
}
