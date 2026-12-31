import { expect, test } from '@playwright/test'

/** Holds the code back, the way a bad connection does. */
async function slowly(page: import('@playwright/test').Page) {
  let arrive = () => {}
  const held = new Promise<void>((resolve) => (arrive = resolve))
  await page.route(/assets\/index-.*\.js/, async (route) => {
    await held
    await route.continue()
  })
  return arrive
}

for (const [locale, headline, loading] of [
  ['en', 'Ten thousand lines a second. Scroll up, and they hold still.', 'Opening the stream'],
  ['ar', 'عشرة آلاف سطر في الثانية. مرّر إلى الأعلى فتثبت في مكانها.', 'جارٍ فتح البث'],
])
  for (const width of [375, 1280])
    test(`says what this is before the code arrives, and nothing moves when it does: ${locale}, ${width}`, async ({ page }) => {
      const files: string[] = []
      page.on('request', (r) => files.push(r.url()))
      await page.setViewportSize({ width, height: 800 })
      await page.addInitScript((l) => localStorage.setItem('tideline', JSON.stringify({ locale: l, theme: 'dark' })), locale)
      const arrive = await slowly(page)
      await page.goto('/', { waitUntil: 'commit' })
      const sentence = page.getByText(headline)
      await expect(sentence).toBeVisible()
      await expect(page.getByText(loading)).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      const before = await sentence.boundingBox()
      arrive()
      await expect(page.locator('[data-seq]').first()).toBeVisible()
      // The app's own sentence, in its own section now.
      await expect(page.locator('#shell-intro')).toHaveCount(0)
      expect(await sentence.boundingBox()).toEqual(before)
      // The reader comes inside the main file, so the rows never wait for a second one.
      expect(files.filter((f) => /worker/.test(f) && !f.startsWith('blob:'))).toEqual([])
    })

test('someone who closed the introduction does not see it again while opening', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tideline', JSON.stringify({ introduced: true })))
  const arrive = await slowly(page)
  await page.goto('/', { waitUntil: 'commit' })
  await expect(page.getByText('Opening the stream')).toBeVisible()
  await expect(page.getByText('Ten thousand lines a second')).toHaveCount(0)
  arrive()
  await expect(page.locator('[data-seq]').first()).toBeVisible()
})

for (const width of [320, 1280])
  test(`the introduction asks you to scroll, then says what happened, and moves no rows: ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    await page.locator('[data-seq]').first().waitFor()
    const list = page.getByTestId('scroller')
    const before = await list.boundingBox()
    await expect(page.getByText('Scroll up, and they hold still')).toBeVisible()
    await expect(page.getByText('These rows will stay')).toBeHidden()
    await page.mouse.move(width / 2, 600)
    await page.mouse.wheel(0, -600)
    await expect(page.getByText('These rows will stay')).toBeVisible()
    await expect(page.getByText('Scroll up, and they hold still')).toBeHidden()
    expect(await list.boundingBox()).toEqual(before)
  })

test('the pill and the details slide out, then leave the page', async ({ page }) => {
  await page.goto('/')
  await page.locator('[data-seq]').first().waitFor()
  await page.keyboard.press('j')
  await page.keyboard.press('Enter')
  const details = page.getByRole('complementary', { name: 'Event details' })
  await expect(details).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('aside[data-leaving]')).toHaveCount(1)
  await expect(page.locator('aside')).toHaveCount(0)
  await page.getByRole('button', { name: /new$|Jump to newest/ }).click()
  await expect(page.locator('.pill')).toHaveCount(0)
})
