import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { gzipSync } from 'node:zlib'

const rows = (page: Page) => page.locator('[data-seq]')
const T = Date.UTC(2026, 11, 20, 9)
const lines = (n: number) =>
  Array.from({ length: n }, (_, i) =>
    JSON.stringify({ time: T + i * 1000, level: i % 10 ? 'info' : 'error', service: i % 3 ? 'web shop' : 'mail', msg: `Event ${i}`, status: i % 10 ? 200 : 500, user: `u${i % 7}` })).join('\n')
const open = (page: Page) => page.getByRole('button', { name: 'Open logs' }).click()
const choose = async (page: Page, name: string, buffer: Buffer) => {
  await open(page)
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Choose a file' }).click()
  await (await chooser).setFiles({ name, mimeType: 'text/plain', buffer })
}

let problems: string[] = []
let sent: string[] = []
test.beforeEach(async ({ page }) => {
  problems = []
  sent = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  await page.goto('/')
  await expect(rows(page).first()).toBeVisible()
  page.on('request', (r) => r.method() !== 'GET' && sent.push(r.url()))
})
// The promise on the screen: nothing is uploaded.
test.afterEach(() => expect([problems, sent]).toEqual([[], []]))

test('pasting the example reads it, shows the original line, and leads back to the demo', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Fill in an example' }).click()
  await page.getByRole('button', { name: 'Read these lines' }).click()
  await expect(page.getByText('9 matching events')).toBeVisible()
  await expect(rows(page)).toHaveCount(9)
  await page.getByText('Order 1042 was not placed').click()
  const panel = page.getByRole('complementary')
  await expect(panel.locator('pre')).toContainText('at placeOrder (orders.js:88:11)')
  await page.keyboard.press('Escape')
  await page.getByRole('combobox').fill('service:payments level:error')
  await expect(page.getByText('1 matching event', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Back to the live demo' }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await expect(page.getByRole('combobox')).toHaveValue('')
  await expect.poll(() => rows(page).count()).toBeGreaterThan(10)
})

test('a file fills the timeline, hides empty columns and can be filtered, sorted and brushed', async ({ page }) => {
  await choose(page, 'shop.log', Buffer.from(lines(5000)))
  await expect(page.getByText('5,000 matching events')).toBeVisible()
  await expect(page.getByText('shop.log', { exact: true })).toBeVisible()
  const names = await page.getByRole('columnheader').evaluateAll((els) => els.map((e) => e.textContent))
  expect(names).toEqual(['Time', 'Level', 'Service', 'Status', 'Message'])
  await expect(page.getByText('p95 latency')).toBeHidden()
  await page.getByRole('combobox').fill('service:"web shop" u3')
  await expect(page.getByText('476 matching events')).toBeVisible()
  await page.getByRole('combobox').fill('')
  await page.keyboard.press('Escape')
  const box = (await page.getByTestId('brush').boundingBox())!
  await page.mouse.move(box.x + 1, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 - 3, box.y + 20, { steps: 4 })
  await page.mouse.up()
  await expect(page.getByText(/^2,5\d\d matching events/)).toBeVisible()
  await page.getByRole('button', { name: 'Show everything' }).click()
  await expect(page.getByText('5,000 matching events')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByTestId('scroller').focus()
  await page.keyboard.press('End')
  await expect(page.getByText('Event 4999', { exact: true })).toBeVisible()
})

test('reads a dropped file, a zipped one, and a saved API response', async ({ page }) => {
  const data = await page.evaluateHandle((text) => {
    const d = new DataTransfer()
    d.items.add(new File([text], 'dropped.log'))
    return d
  }, lines(20))
  await page.dispatchEvent('body', 'dragover', { dataTransfer: data })
  await expect(page.getByText('Drop to read these logs')).toBeVisible()
  await page.dispatchEvent('body', 'drop', { dataTransfer: data })
  await expect(page.getByText('20 matching events')).toBeVisible()
  await choose(page, 'old.log.gz', gzipSync(lines(3000)))
  await expect(page.getByText('3,000 matching events')).toBeVisible()
  await choose(page, 'response.json', Buffer.from(JSON.stringify({ data: { items: [{ msg: 'One' }, { msg: 'Two' }] } }, null, 2)))
  await expect(page.getByText('2 matching events')).toBeVisible()
  await expect(page.getByText('These lines have no times in them')).toBeVisible()
})

test('explains files it cannot read, and the demo is still there', async ({ page }) => {
  await choose(page, 'photo.png', Buffer.from([137, 80, 78, 71, 0, 0, 0, 13]))
  await expect(page.getByRole('alert')).toContainText('isn’t text')
  await choose2(page, 'broken.gz', Buffer.from('not really zipped'))
  await expect(page.getByRole('alert')).toContainText('could not be read')
  await choose2(page, 'empty.log', Buffer.from('\n\n'))
  await expect(page.getByRole('alert')).toContainText('no log lines')
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await expect(rows(page).first()).toBeVisible()
})
const choose2 = async (page: Page, name: string, buffer: Buffer) => {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Choose a file' }).click()
  await (await chooser).setFiles({ name, mimeType: 'text/plain', buffer })
}

for (const [theme, locale] of [['dark', 'en'], ['light', 'ar']] as const) {
  test(`axe finds nothing with own logs: ${theme}, ${locale}`, async ({ page }) => {
    await page.evaluate((p) => localStorage.setItem('tideline', JSON.stringify(p)), { theme, locale })
    await page.reload()
    await expect(rows(page).first()).toBeVisible()
    const check = async () => {
      await page.waitForTimeout(400)
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)}`)).toEqual([])
    }
    await page.keyboard.press('o')
    await expect(page.getByRole('textbox')).toBeVisible()
    await check()
    await page.getByRole('textbox').fill(lines(200))
    await page.getByRole('dialog').getByRole('button').last().click()
    await expect(rows(page).first()).toContainText('Event 0')
    await rows(page).nth(2).click()
    await check()
  })
}

test('fits a phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true })
  const page = await context.newPage()
  await page.goto('/')
  await expect(rows(page).first()).toBeVisible()
  await page.getByRole('button', { name: 'More' }).tap()
  await page.getByRole('button', { name: 'Open logs' }).tap()
  await page.getByRole('button', { name: 'Fill in an example' }).tap()
  await page.getByRole('button', { name: 'Read these lines' }).tap()
  await expect(rows(page)).toHaveCount(9)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  const edge = async (name: string | RegExp) => (await page.getByRole('button', { name }).boundingBox())!
  const back = await edge('Back to the live demo')
  const title = (await page.getByRole('heading', { name: 'Tideline' }).boundingBox())!
  expect(back.x).toBeGreaterThanOrEqual(title.x + title.width)
  expect((await edge('What is this?')).x).toBeGreaterThanOrEqual(back.x + back.width)
  await context.close()
})
