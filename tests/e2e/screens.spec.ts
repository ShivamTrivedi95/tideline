import { expect, test, type Page } from '@playwright/test'

const SCREENS = [
  ['small phone', 320, 640], ['foldable, closed', 344, 882], ['phone', 390, 844], ['phone on its side', 780, 360],
  ['foldable, open', 690, 829], ['tablet', 820, 1180], ['tablet on its side', 1180, 820],
  ['desktop', 1920, 1080], ['wide desktop', 2560, 1440], ['4K', 3840, 2160],
] as const

/** Nothing wider than the screen, nothing in the header on top of its neighbour or cut off. */
async function tidy(page: Page) {
  const problems = await page.evaluate(() => {
    const out: string[] = []
    if (document.documentElement.scrollWidth > innerWidth) out.push(`page is ${document.documentElement.scrollWidth} wide`)
    const items = [...document.querySelectorAll('header h1, header button, header p')].map((el) => ({ name: el.textContent || el.getAttribute('aria-label'), box: el.getBoundingClientRect() })).filter(({ box }) => box.width > 1)
    items.sort((a, b) => a.box.left - b.box.left)
    items.forEach(({ name, box }, i) => {
      if (box.left < 0 || box.right > innerWidth) out.push(`${name} is off the screen`)
      if (i && box.left < items[i - 1].box.right - 1) out.push(`${name} covers ${items[i - 1].name}`)
    })
    return out
  })
  expect(problems).toEqual([])
}

for (const [name, width, height] of SCREENS) {
  test(`${name}: ${width} by ${height}`, async ({ browser }) => {
    test.setTimeout(40_000)
    const touch = width < 1200
    const context = await browser.newContext({ viewport: { width, height }, screen: { width, height }, hasTouch: touch, isMobile: touch, colorScheme: 'dark' })
    await context.addInitScript(() => localStorage.setItem('tideline', JSON.stringify({ theme: 'dark', locale: 'en', introduced: true, ...JSON.parse(sessionStorage.getItem('as') ?? '{}') })))
    const page = await context.newPage()
    await page.goto('/')
    const rows = page.locator('[data-seq]')
    await expect(rows.first()).toBeVisible()
    await page.waitForTimeout(1500)
    await tidy(page)
    await page.screenshot({ path: `.shots/${width}.png` })
    // Room for several rows, whatever the screen, and the message can be read without scrolling sideways.
    const list = (await page.getByTestId('scroller').boundingBox())!
    expect(list.height).toBeGreaterThan(150)
    if (width >= 640) {
      const message = (await page.getByRole('columnheader', { name: 'Message' }).boundingBox())!
      expect(width - message.x).toBeGreaterThan(200)
    }

    await page.getByRole('button', { name: 'What is this?' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await page.waitForTimeout(350)
    const box = (await dialog.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    await page.screenshot({ path: `.shots/${width}-about.png` })
    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(dialog).toBeHidden()

    // A row in plain sight. The first ones in the page wait just above it, and reaching for them scrolls the list.
    await page.mouse.click(list.x + 60, list.y + list.height - 50)
    await expect(page.getByRole('complementary')).toBeVisible()
    await page.waitForTimeout(350)
    await page.screenshot({ path: `.shots/${width}-detail.png` })
    await page.getByRole('complementary').getByRole('button', { name: 'Close' }).click()

    await page.evaluate(() => sessionStorage.setItem('as', '{"locale":"ar"}'))
    await page.reload()
    await expect(rows.first()).toBeVisible()
    await tidy(page)
    await context.close()
  })
}

test('on a foldable with a hinge, nothing important crosses it', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 720 })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1000, height: 720, deviceScaleFactor: 1, mobile: false,
    displayFeature: { orientation: 'vertical', offset: 490, maskLength: 20 },
  })
  await page.goto('/')
  const rows = page.locator('[data-seq]')
  await expect(rows.first()).toBeVisible()
  expect(await page.evaluate(() => matchMedia('(horizontal-viewport-segments: 2)').matches)).toBe(true)
  const seen = (await page.getByTestId('scroller').boundingBox())!
  await page.mouse.click(seen.x + 60, seen.y + seen.height - 50)
  await page.waitForTimeout(400)
  expect((await page.getByRole('complementary').boundingBox())!.x).toBeGreaterThanOrEqual(510)
  const list = (await page.getByTestId('scroller').boundingBox())!
  expect(list.x + list.width).toBeLessThanOrEqual(490)
  await page.keyboard.press('i')
  await page.waitForTimeout(400)
  expect((await page.getByRole('dialog').boundingBox())!.x).toBeGreaterThanOrEqual(510)
})

test('the live chart never jumps: not on a new second, a new scale or a filter', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('dot')).toBeVisible()
  await page.waitForTimeout(4000)
  // The dot rides on the curve, so any jump in the chart is a jump of the dot.
  const biggest = async (during: () => Promise<unknown>) => {
    await page.evaluate(() => {
      const dot = document.querySelector('[data-testid=dot]')!
      const seen: { t: number; y: number }[] = ((window as unknown as { seen: unknown }).seen = [])
      const step = (t: number) => { seen.push({ t, y: dot.getBoundingClientRect().y }); if (dot.isConnected) requestAnimationFrame(step) }
      requestAnimationFrame(step)
    })
    await during()
    return page.evaluate(() => {
      const { seen } = window as unknown as { seen: { t: number; y: number }[] }
      // Movement per frame of 16.7 ms, so a busy test machine that skips frames doesn't count as a jump.
      return Math.max(...seen.slice(1).map((s, i) => Math.abs(s.y - seen[i].y) / Math.max(1, (s.t - seen[i].t) / 16.7)))
    })
  }
  expect(await biggest(() => page.waitForTimeout(4000))).toBeLessThan(4)
  expect(await biggest(async () => { await page.getByRole('combobox').fill('level:error'); await page.waitForTimeout(1500) })).toBeLessThan(14)
})
