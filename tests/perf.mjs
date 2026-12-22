// Measures the built app (npm run build && npm run preview -- --port 4317). Run it with nothing else busy.
import { chromium } from '@playwright/test'

const throttle = Number(process.argv[2] ?? 1)
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const cdp = await page.context().newCDPSession(page)
await page.addInitScript(() => {
  const log = { frames: [], tasks: [], inputs: [] }
  window.__perf = log
  new PerformanceObserver((l) => log.tasks.push(...l.getEntries().map((e) => e.duration))).observe({ type: 'longtask' })
  new PerformanceObserver((l) => log.inputs.push(...l.getEntries().filter((e) => e.interactionId).map((e) => e.duration))).observe({ type: 'event', durationThreshold: 16 })
  let last = 0
  const step = (t) => (last && log.frames.push(t - last), (last = t), requestAnimationFrame(step))
  requestAnimationFrame(step)
})
await page.goto('http://localhost:4317/')
await page.waitForSelector('[data-seq]')
await page.waitForTimeout(5000)
await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle })

async function measure(name, run) {
  await page.evaluate(() => Object.values(window.__perf).forEach((a) => (a.length = 0)))
  await run()
  await page.waitForTimeout(100)
  const { frames, tasks, inputs } = await page.evaluate(() => window.__perf)
  const sorted = [...frames].sort((a, b) => a - b)
  const at = (q) => sorted[Math.floor((sorted.length - 1) * q)].toFixed(1)
  console.log(JSON.stringify({
    name, throttle, fps: Math.round(1000 / (frames.reduce((a, b) => a + b, 0) / frames.length)),
    frameP95: at(0.95), frameP99: at(0.99), frameMax: at(1), over50ms: tasks.length, worstTask: Math.max(0, ...tasks), worstInput: Math.max(0, ...inputs),
  }))
}
await measure('live stream', () => page.waitForTimeout(10_000))
console.log(await page.evaluate(() => document.querySelector('main').innerText.match(/.*matching.*/)[0] + ', DOM rows ' + document.querySelectorAll('[data-seq]').length))
await measure('typing a filter, live', async () => { await page.keyboard.press('/'); await page.keyboard.type('level:error,warn latency>300 ', { delay: 80 }) })
await measure('scrolling while paused', async () => {
  await page.getByRole('combobox').fill('')
  await page.mouse.move(700, 600)
  for (let i = 0; i < 100; i++) { await page.mouse.wheel(0, i < 80 ? -700 : 1500); await page.waitForTimeout(40) }
})
await measure('sort and language switch', async () => {
  await page.getByRole('button', { name: 'Latency' }).click(); await page.waitForTimeout(500)
  await page.locator('[data-testid=scroller]').focus()
  for (let i = 0; i < 4; i++) { await page.keyboard.press('l'); await page.waitForTimeout(300) }
})
const usedJSHeapSize = await page.evaluate(() => performance.memory.usedJSHeapSize)
console.log('main thread heap MB', Math.round(usedJSHeapSize / 1e6))
await browser.close()
