// Offline texture packing. Put the ambientCG 1K-JPG color and roughness
// maps in .test. Each tile represents six floors, or two fracture pieces.
import fs from 'node:fs'
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage()
  const assets = {}
  for (const n of [21, 22, 23, 24, 25]) {
    assets[n] = ['Color', 'Roughness'].map(
      (t) =>
        'data:image/jpeg;base64,' +
        fs.readFileSync('.test/Facade0' + n + 'A_1K-JPG_' + t + '.jpg', 'base64'),
    )
  }
  const result = await page.evaluate(async (images) => {
    const target = document.createElement('canvas')
    target.width = target.height = 1536
    const ctx = target.getContext('2d')
    const specs = [
      [23, 0, 0, 768, 768, 1, 1.14, 1.2],
      [21, 256, 512, 640, 512, 1.13, 1.18, 1.23],
      [23, 320, 256, 640, 768, 0.63, 0.85, 1.04],
      [22, 0, 512, 768, 512, 1.39, 1.13, 1],
      [25, 256, 0, 768, 512, 1.65, 1.63, 1.52],
      [24, 0, 256, 1024, 512, 0.86, 0.95, 1.04],
      [21, 0, 0, 768, 512, 1.24, 1.11, 0.93],
      [23, 0, 128, 1024, 768, 1.14, 1.33, 1.42],
      [22, 256, 0, 768, 512, 1.12, 1.21, 1.18],
    ]
    const output = []
    for (const pass of [0, 1]) {
      for (const [k, [id, x, y, w, h, r, g, b]] of specs.entries()) {
        const src = new Image()
        src.src = images[id][pass]
        await src.decode()
        ctx.drawImage(src, x, y, w, h, (k % 3) * 512, Math.floor(k / 3) * 512, 512, 512)
      }
      output.push(ctx.getImageData(0, 0, 1536, 1536))
    }
    const [color, rough] = output
    const mask = rough.data
    for (let y = 0; y < 1536; y++)
      for (let x = 0; x < 1536; x++) {
        const i = 4 * (y * 1536 + x)
        const k = Math.floor(y / 512) * 3 + Math.floor(x / 512)
        const spec = specs[k]
        const pane = Math.min(1, Math.max(0, (103 - mask[i]) / 85))
        const factor = 0.28 + 0.72 * (1 - (y % 512) / 512)
        const sky = 19 + factor * 29
        for (let j = 0; j < 3; j++) {
          color.data[i + j] =
            color.data[i + j] * ((1 - pane) * spec[5 + j] + pane * 0.95) +
            pane * sky * [0.42, 0.71, 0.98][j]
          mask[i + j] = pane * 255
        }
      }
    return output.map((p) => {
      ctx.putImageData(p, 0, 0)
      return target.toDataURL('image/webp', 0.951).split(',')[1]
    })
  }, assets)
  result.forEach((data, i) =>
    fs.writeFileSync('public/' + ['facades', 'glass'][i] + '.webp', Buffer.from(data, 'base64')),
  )
} finally {
  await browser.close()
}
