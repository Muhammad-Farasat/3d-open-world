import { chromium } from 'playwright-core'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await browser.newPage({ viewport: { width: 900, height: 540 } })
  p.on('pageerror', (e) => console.error(e))
  await p.goto('http://localhost:5174')
  await p.waitForSelector('#play:enabled', { timeout: 60000 })
  await p.click('#gear')
  await p.selectOption('#quality', 'Low')
  await p.click('#back')
  await p.click('#play')
  await p.waitForFunction(() => document.pointerLockElement?.id === 'view')
  console.log('Captured mouse')
  await p.mouse.down()
  await p.mouse.move(530, 180)
  await p.mouse.up()
  await p.waitForFunction(() => document.querySelector('#number').textContent.includes('°'))
  console.log('Bend input', await p.textContent('#number'))
  await p.keyboard.press('2')
  await p.waitForFunction(() => document.querySelector('#name').textContent === 'Gravity')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#panel:not([hidden])')
  console.log('Pause opened, lock released', await p.evaluate(() => !document.pointerLockElement))
  await p.click('#back')
  await p.waitForFunction(() => document.pointerLockElement?.id === 'view')
  await p.keyboard.press('Escape')
  await p.click('#exit')
  await p.click('#demo')
  await p.waitForSelector('#menu[hidden]', { state: 'attached' })
  await p.waitForSelector('#menu:not([hidden])', { timeout: 90000 })
  console.log('Live showcase completed')
} finally {
  await browser.close()
}
