import { expect, test } from '@playwright/test'

// Some phone browsers darken every light page by themselves when they are in dark mode.
test.use({ colorScheme: 'dark', launchOptions: { args: ['--blink-settings=forceDarkModeEnabled=true'] } })

test('light stays light in a browser that forces dark', async ({ page }) => {
  // The last chosen theme is already used on the log in page.
  const choose = async (theme: string) => {
    await page.evaluate((t) => localStorage.setItem('lifelog-theme', t), theme)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Log in')
  }
  await page.goto('/')
  await choose('light')
  /** The color really on the screen, in the empty strip at the left edge. */
  const seen = async () => {
    const picture = (await page.screenshot({ clip: { x: 1, y: 300, width: 4, height: 4 } })).toString('base64')
    return page.evaluate(async (data) => {
      const img = new Image()
      img.src = `data:image/png;base64,${data}`
      await img.decode()
      const pen = document.createElement('canvas').getContext('2d')!
      pen.drawImage(img, 0, 0)
      return [...pen.getImageData(1, 1, 1, 1).data].slice(0, 3)
    }, picture)
  }
  await expect.poll(async () => Math.min(...(await seen()))).toBeGreaterThan(200)
  await choose('dark')
  await expect.poll(async () => Math.max(...(await seen()))).toBeLessThan(80)
})
