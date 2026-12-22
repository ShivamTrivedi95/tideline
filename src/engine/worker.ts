import { Engine } from './engine'
import type { FromWorker, ToWorker } from './protocol'
import { createSource, type Scenario } from './source'

const RING = 2 ** 20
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

/** Reads recent history first, in small steps so frames and messages still get through. */
function backfill(from: number) {
  const until = performance.now() + BUDGET_MS
  let at = from
  while (at < Date.now() && performance.now() < until) {
    const n = Math.round((source.rate * swell(at) * TICK_MS) / 1000)
    const lines: string[] = []
    for (let i = 0; i < n; i++) lines.push(line(Math.floor(at + (TICK_MS * i) / n), 'normal'))
    at += TICK_MS
    engine!.ingest(lines, at)
  }
  if (at < Date.now()) return setTimeout(backfill, 8, at)
  last = at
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

onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === 'start') {
    engine = new Engine(RING, data.capacity)
    backfill(Date.now() - Math.min(55_000, (data.capacity / source.rate) * 1000))
    setInterval(() => visible && sendFrame(), data.frameMs)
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
