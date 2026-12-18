import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
await mkdir('.test', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto('http://localhost:5174/?test', { timeout: 120000 })
  await page.waitForSelector('#play:enabled', { timeout: 120000 })
  console.log(
    await page.evaluate(() => {
      const { game: g, start, frame } = window.check
      start('play')
      const c = g.city,
        buildings = c.sections.flatMap((s) => s.structures.filter((t) => !t.road))
      let pieces = 0,
        checks = 0,
        frames = 0
      for (const [i, s] of buildings.entries()) {
        pieces += s.chunks.length
        c.split(s, 2)
      }
      // Independent test of the actual drawn geometry, including roof plant.
      // Broad-phase boxes in each section are stronger than pairwise OBB tests.
      function measure() {
        const blocks = []
        for (const s of c.sections) {
          let roof = 104
          const boxes = []
          for (const t of s.structures)
            if (!t.road)
              for (const k of t.chunks) {
                k.mesh.updateMatrix()
                const box = k.mesh.geometry.boundingBox.clone().applyMatrix4(k.mesh.matrix)
                if (box.min.z < -16 || box.max.z > 16 || box.min.y < -0.0001 || box.max.y > 136)
                  throw Error('Exceeded block envelope')
                roof = Math.max(roof, box.max.y)
                boxes.push(box)
              }
          for (let i = 0; i < boxes.length; i++)
            for (let j = 0; j < i; j++) {
              const a = boxes[i],
                b = boxes[j]
              checks++
              if (
                ['x', 'y', 'z'].every(
                  (k) => Math.min(a.max[k], b.max[k]) - Math.max(a.min[k], b.min[k]) > 0.00001,
                )
              )
                throw Error('Penetration ' + JSON.stringify([frames, s.id, i, j, a, b]))
            }
          const a = s.root.rotation.x,
            u = Math.cos(a),
            v = Math.sin(a),
            p = s.root.position
          blocks.push({ y: p.y + (u * roof) / 2, z: p.z + (v * roof) / 2, u, v, h: roof / 2 })
        }
        for (let i = 0; i < blocks.length; i++)
          for (let j = 0; j < i; j++) {
            const a = blocks[i],
              b = blocks[j]
            const separation = (u, v) => {
              const radius = (o) =>
                o.h * Math.abs(u * o.u + v * o.v) + 15.96 * Math.abs(v * o.u - u * o.v)
              return Math.abs((a.y - b.y) * u + (a.z - b.z) * v) - radius(a) - radius(b)
            }
            if (
              Math.max(
                separation(a.u, a.v),
                separation(-a.v, a.u),
                separation(b.u, b.v),
                separation(-b.v, b.u),
              ) < -0.00001
            )
              throw Error('Fold collision ' + i + ' ' + j)
          }
        frames++
      }
      c.span = 4
      for (let k = 0; k < 145; k++) {
        c.angle = Math.min(180, k * 4)
        c.direction = k < 74 ? 1 : -1
        c.hinge = k < 74 ? 0 : 16
        c.layout()
        if (k === 26)
          buildings.forEach((s, i) => {
            if (i % 2) s.goal = 0.2
          })
        if (k === 39) buildings.forEach((s) => (s.goal = 2))
        if (k === 75) buildings.forEach((s) => (s.goal = 0))
        c.animate(1 / 45)
        measure()
      }
      for (const t of buildings)
        for (const k of t.chunks)
          if (k.mesh.position.distanceTo(k.base) > 1e-6 || k.mesh.quaternion.w !== 1)
            throw Error('Failed to dock')
      g.reset()
      frame(0.01, false)
      return { towers: buildings.length, pieces, checks, frames }
    }),
  )
  const shot = async (n) => page.screenshot({ path: '.test/' + n + '.jpg', quality: 94, timeout: 90000 })
  await page.evaluate(() => {
    const { game: g, frame, resize, camera } = window.check
    resize(2, 1)
    const s = g.city.at(-64).structures[4]
    g.player.fly = true
    g.player.p.set(-2, 15, -20)
    g.player.look(0.48, -0.31)
    g.force = 1.65
    g.change(4)
    g.fracture(s, s.center.clone().add(s.section.root.position))
    window.advance = (n) => {
      for (let i = 0; i < n; i++) frame(1 / 60, i === n - 1)
    }
    advance(23)
  })
  await shot('break')
  await page.evaluate(() => advance(46))
  await shot('separated')
  await page.evaluate(() => {
    check.game.click(true)
    advance(20)
  })
  await shot('return')
  await page.evaluate(() => {
    advance(74)
    if (check.game.city.active.size) throw Error('Docking')
    check.game.reset()
    check.game.player.fly = true
    check.game.player.p.set(1, 0.65, -8)
    check.game.player.look(0.22, 0.005)
    advance(40)
  })
  await shot('traffic')
  await page.evaluate(() => {
    const { game: g } = check
    g.reset()
    g.player.fly = true
    g.player.p.set(-10.15, 0.72, -17.4)
    g.player.look(-0.24, 0.19)
    advance(2)
  })
  await shot('people')
  if (errors.length) throw Error(errors.slice(0, 3).join('\n'))
} finally {
  await browser.close()
}
