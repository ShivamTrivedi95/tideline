import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const rows = (page: Page) => page.locator('[data-seq]')
/** Which event sits where on screen, for the rows fully inside the list. */
const onScreen = (page: Page) =>
  page.evaluate(() => {
    const box = document.querySelector('[data-testid=scroller]')!.getBoundingClientRect()
    return [...document.querySelectorAll<HTMLElement>('[data-seq]')]
      .map((el) => ({ seq: Number(el.dataset.seq), top: Math.round(el.getBoundingClientRect().top) }))
      .filter((r) => r.top >= box.top && r.top < box.bottom - 40)
      .sort((a, b) => a.top - b.top)
  })
const filter = (page: Page) => page.getByRole('combobox')

let problems: string[] = []
test.beforeEach(async ({ page }) => {
  problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  await page.goto('/')
  await expect(rows(page).first()).toBeVisible()
  await page.waitForTimeout(1500)
})
test.afterEach(() => expect(problems).toEqual([]))

test('pausing keeps every row exactly where it was, while events keep arriving', async ({ page }) => {
  await page.keyboard.press('Space')
  const first = await onScreen(page)
  expect(first.length).toBeGreaterThan(10)
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(250)
    expect(await onScreen(page)).toEqual(first)
  }
  await expect(page.getByRole('button', { name: /\d new/ })).toBeVisible()
})

test('scrolling up pauses, the pill counts and jumps back to live', async ({ page }) => {
  await page.mouse.move(600, 550)
  await page.mouse.wheel(0, -900)
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible()
  await page.waitForTimeout(400)
  const seen = await onScreen(page)
  await page.waitForTimeout(600)
  expect(await onScreen(page)).toEqual(seen)
  await page.getByRole('button', { name: /\d new/ }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await page.waitForTimeout(500)
  expect((await onScreen(page)).at(-1)!.seq).toBeGreaterThan(seen.at(-1)!.seq)
})

test('rows load everywhere in a frozen list, in unbroken order', async ({ page }) => {
  await page.keyboard.press('Space')
  for (const at of [0, 0.37, 0.8]) {
    await page.getByTestId('scroller').evaluate((el, f) => (el.scrollTop = el.scrollHeight * f), at)
    await page.waitForTimeout(300)
    const seqs = (await onScreen(page)).map((r) => r.seq)
    expect(seqs.length).toBeGreaterThan(10)
    expect(seqs).toEqual(seqs.map((_, i) => seqs[0] + i))
  }
})

test('filtering by keyboard: focus, suggest, accept, explain mistakes', async ({ page }) => {
  await page.keyboard.press('/')
  await expect(filter(page)).toBeFocused()
  await page.keyboard.type('lev')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(filter(page)).toHaveValue('level:')
  await page.keyboard.type('er')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Tab')
  await expect(filter(page)).toHaveValue('level:error ')
  await expect.poll(() => rows(page).evaluateAll((els) => els.every((e) => (e as HTMLElement).dataset.level === 'error'))).toBe(true)
  await page.keyboard.type('servce:api latency>300')
  await expect(page.getByText('There is no field called “servce”.')).toBeVisible()
  await filter(page).fill('latency>60000')
  await expect(page.getByText('Nothing matches this filter')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filter' }).last().click()
  await expect(rows(page).first()).toBeVisible()
})

test('sorting, hiding, moving, pinning and resizing columns', async ({ page }) => {
  await page.getByRole('button', { name: 'Latency' }).click()
  await expect(page.getByRole('columnheader', { name: 'Latency' })).toHaveAttribute('aria-sort', 'descending')
  await page.getByTestId('scroller').evaluate((el) => (el.scrollTop = 0))
  await page.waitForTimeout(500)
  const texts = await rows(page).evaluateAll((els) =>
    els.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).slice(0, 10)
      .map((e) => Number([...e.querySelectorAll('[role=gridcell]')].find((c) => c.textContent!.endsWith(' ms'))!.textContent!.replace(/\D/g, ''))))
  expect(texts).toEqual([...texts].sort((a, b) => b - a))

  const status = page.getByRole('columnheader', { name: 'Status' })
  const before = (await status.boundingBox())!.width
  await page.getByRole('separator', { name: 'Resize: Status' }).focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  expect((await status.boundingBox())!.width).toBe(before + 32)
  const handle = (await page.getByRole('separator', { name: 'Resize: Path' }).boundingBox())!
  const path = page.getByRole('columnheader', { name: 'Path' })
  const pathBefore = (await path.boundingBox())!.width
  await page.mouse.move(handle.x + 4, handle.y + 10)
  await page.mouse.down()
  await page.mouse.move(handle.x + 64, handle.y + 10, { steps: 4 })
  await page.mouse.up()
  expect((await path.boundingBox())!.width).toBeCloseTo(pathBefore + 60, 0)

  await page.getByRole('button', { name: 'Columns' }).click()
  await page.getByText('Method', { exact: true }).last().click()
  await page.getByRole('button', { name: 'Move earlier: Service' }).click()
  await page.getByRole('button', { name: 'Pin: Level' }).click()
  await page.keyboard.press('Escape')
  const names = await page.getByRole('columnheader').evaluateAll((els) => els.map((e) => e.textContent))
  expect(names).toEqual(['Time', 'Level', 'Service', 'Path', 'Status', 'Latency', 'Message'])
})

test('brushing the timeline narrows the table, by mouse and by keyboard', async ({ page }) => {
  const box = (await page.getByTestId('brush').boundingBox())!
  await page.mouse.move(box.x + box.width * 0.5, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, box.y + 20, { steps: 5 })
  await page.mouse.up()
  await expect(page.getByText(/\(7 s\)|\(6 s\)/)).toBeVisible()
  const count = () => page.getByText(/matching events?$/).first().innerText().then((s) => Number(s.replace(/\D/g, '')))
  await page.waitForTimeout(300)
  const narrow = await count()
  expect(narrow).toBeGreaterThan(20_000)
  expect(narrow).toBeLessThan(110_000)
  await page.getByRole('slider', { name: 'Range end' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(count).toBeGreaterThan(narrow)
  await page.getByRole('button', { name: 'Show the whole minute' }).click()
  await expect.poll(count).toBeGreaterThan(200_000)
})

test('one key turns everything to Arabic, including on an Arabic keyboard', async ({ page }) => {
  await page.keyboard.press('Space')
  const ltr = await onScreen(page)
  await page.keyboard.press('l')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  expect(await onScreen(page)).toEqual(ltr)
  const [time, level] = await Promise.all(['الوقت', 'المستوى'].map((name) => page.getByRole('columnheader', { name }).boundingBox()))
  expect(time!.x).toBeGreaterThan(level!.x)
  // Arabic digits in the interface, Latin identifiers left alone.
  await expect(rows(page).first()).toContainText(/[٠-٩]{2}:[٠-٩]{2}/)
  // Dragging near the right edge now selects the oldest seconds.
  const box = (await page.getByTestId('brush').boundingBox())!
  await page.mouse.move(box.x + box.width * 0.75, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.7, box.y + 20, { steps: 4 })
  await page.mouse.up()
  const value = Number(await page.getByRole('slider', { name: 'بداية النطاق' }).inputValue())
  expect(value).toBeGreaterThanOrEqual(13)
  expect(value).toBeLessThanOrEqual(16)
  // The same physical key, typed on an Arabic layout.
  await page.evaluate(() => window.document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'م', code: 'KeyL', bubbles: true })))
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
})

test('opening an event from the keyboard and filtering by one of its fields', async ({ page }) => {
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  const panel = page.getByRole('complementary', { name: 'Event details' })
  await expect(panel).toBeVisible()
  await panel.getByRole('button', { name: /Only show Service/ }).click()
  await expect(filter(page)).toHaveValue(/^service:/)
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
})

test('says so when the source drops, floods, or the reader crashes', async ({ page }) => {
  await page.getByRole('button', { name: 'Source' }).click()
  await page.getByText('Disconnected', { exact: true }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Reconnect' }).click()
  await page.getByRole('button', { name: 'Source' }).click()
  await page.getByText('Too much traffic').click()
  await page.keyboard.press('Escape')
  await expect(page.getByText(/Skipped so far: [\d,]+/)).toBeVisible()
  await page.getByRole('button', { name: 'Slow the source down' }).click()
  await page.workers()[0].evaluate(() => void setTimeout(() => { throw new Error('boom') }))
  await expect(page.getByText('The log reader stopped')).toBeVisible()
  await page.getByRole('button', { name: 'Restart reader' }).click()
  await expect(rows(page).first()).toBeVisible()
  problems = problems.filter((p) => !p.includes('boom'))
})

test('the header never moves by a pixel, live or scrolling, on a scaled display', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 })
  const page = await context.newPage()
  await page.goto('/')
  await expect(rows(page).first()).toBeVisible()
  await page.waitForTimeout(1500)
  const { y } = (await page.getByRole('columnheader').first().boundingBox())!
  const header = () => page.screenshot({ clip: { x: 0, y, width: 700, height: 36 } }).then((s) => s.toString('base64'))
  const first = await header()
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(100)
    expect(await header()).toBe(first)
  }
  await page.mouse.move(600, y + 200)
  for (let i = 0; i < 12; i++) {
    await page.mouse.wheel(0, -137)
    expect(await header()).toBe(first)
  }
  await context.close()
})

test('the header follows the rows sideways, and a filter mistake moves nothing', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 })
  await page.getByRole('separator', { name: /Path/ }).focus()
  for (let i = 0; i < 14; i++) await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Space')
  await page.getByTestId('scroller').evaluate((el) => (el.scrollLeft = 200))
  const left = (el: Element) => Math.round(el.getBoundingClientRect().left)
  const cell = page.locator('[data-seq]').first().getByRole('gridcell').nth(5)
  await expect.poll(async () => (await page.getByRole('columnheader', { name: 'Status' }).evaluate(left)) - (await cell.evaluate(left))).toBe(0)
  const top = (await page.getByTestId('scroller').boundingBox())!.y
  await filter(page).fill('servce:api level:error')
  await expect(page.getByText('There is no field called “servce”.')).toBeVisible()
  expect((await page.getByTestId('scroller').boundingBox())!.y).toBe(top)
})

test('a newcomer can find out what this is and try it', async ({ page }) => {
  await page.getByRole('button', { name: 'What is this?' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: /Ten thousand log lines/ })).toBeVisible()
  await expect(dialog.getByRole('listitem').filter({ hasText: 'arrived in the last second' })).toContainText(/[1-9][\d,]{3,}/)
  await page.waitForTimeout(400)
  const { violations } = await new AxeBuilder({ page }).include('[role=dialog]').analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)}`)).toEqual([])
  await dialog.getByRole('button', { name: 'Break payments' }).click()
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: 'What is this?' }).click()
  await dialog.getByRole('button', { name: 'Show only errors' }).click()
  await expect(dialog).toBeHidden()
  await expect(filter(page)).toHaveValue('level:error')
  await page.getByRole('button', { name: 'Hide this introduction' }).click()
  await page.reload()
  await expect(rows(page).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Hide this introduction' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'What is this?' })).toBeVisible()
})

for (const theme of ['dark', 'light'] as const) {
  for (const locale of ['en', 'ar'] as const) {
    test(`axe finds nothing: ${theme}, ${locale}`, async ({ page }) => {
      await page.evaluate((p) => localStorage.setItem('tideline', JSON.stringify(p)), { theme, locale })
      await page.reload()
      await expect(rows(page).first()).toBeVisible()
      await page.waitForTimeout(1000)
      await page.keyboard.press('Space')
      // A selected row has its own background, so check one of each level on it.
      for (const level of ['error', 'warn', 'debug']) {
        await filter(page).fill(`level:${level}`)
        await expect(page.locator(`[data-level=${level}]`).nth(5)).toBeVisible()
        await rows(page).nth(5).click()
        await page.waitForTimeout(400)
        const { violations } = await new AxeBuilder({ page }).analyze()
        expect(violations.map((v) => `${level} ${v.id}: ${v.nodes.length} × ${v.nodes[0].html.slice(0, 160)}`)).toEqual([])
      }
    })
  }
}

test('fits a phone and works by touch', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true })
  const page = await context.newPage()
  await page.goto('/')
  await expect(rows(page).first()).toBeVisible()
  await page.waitForTimeout(1500)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  await rows(page).nth(10).tap()
  await expect(page.getByRole('complementary')).toBeVisible()
  await context.close()
})
