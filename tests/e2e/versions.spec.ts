import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { VERSION, VERSIONS } from '../../src/versions'

for (const [locale, title, open, more, theme] of [
  ['en', 'Version history', `What’s new in ${VERSION}`, 'More', 'light'],
  ['ar', 'سجل الإصدارات', `الجديد في ${VERSION}`, 'المزيد', 'dark'],
] as const)
  test(`the version history opens from the header, the introduction and a phone's menu: ${locale}`, async ({ page }) => {
    await page.addInitScript((p) => localStorage.setItem('tideline', JSON.stringify(p)), { locale, theme })
    await page.goto('/')
    await page.locator('[data-seq]').first().waitFor()
    const dialog = page.getByRole('dialog', { name: title })
    const check = async () => {
      await expect(dialog.getByRole('heading', { level: 3 })).toHaveText(VERSIONS.map((v) => v.name[locale]))
      await page.waitForTimeout(400)
      expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0)
      const { violations } = await new AxeBuilder({ page }).include('[role=dialog]').analyze()
      expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([])
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
    }
    await page.getByRole('button', { name: open }).click()
    await check()
    await page.keyboard.press('i')
    await page.getByRole('dialog').getByRole('button', { name: open }).click()
    await check()
    await page.setViewportSize({ width: 320, height: 640 })
    await page.getByRole('button', { name: more }).click()
    await page.getByRole('button', { name: title }).click()
    await check()
  })
