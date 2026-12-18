import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
await mkdir('.test', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto('http://localhost:5174/?test', { timeout: 120000 })
  await page.waitForSelector('#play:enabled', { timeout: 120000 })
  const shot = async (name) =>
    page.screenshot({ path: '.test/' + name + '.jpg', quality: 93, timeout: 60000 })
  await shot('title')
  console.log(
    await page.evaluate(() => {
      const { game: g, start, frame, resize } = window.check
      start('play')
      const c = g.city
      // Every intact near and far building in each section is enclosed by
      // one rectangle in the bend plane. A separating axis for the entire
      // rectangle rules out even overlaps between nonadjacent sections.
      const envelopes = c.sections.map((s) => {
        let z = 0,
          h = 0
        function inspect(o) {
          o.traverse((m) => {
            if (m.geometry) {
              const geom = m.geometry,
                attr = geom.getAttribute('position')
              for (let i = 0; i < attr.count; i++) {
                if (attr.getY(i) < 0) continue
                z = Math.max(z, Math.abs(attr.getZ(i)))
                h = Math.max(h, attr.getY(i))
              }
            }
          })
        }
        inspect(s.merged)
        inspect(s.skyline)
        inspect(s.far)
        return { h, z }
      })
      let cases = 0,
        pairs = 0,
        gap = 1e5
      for (const d of [1, -1])
        for (const span of [4, 5, 7.25, 11, 12, 16.75, 19])
          for (const angle of [0, 1, 35, 68, 90, 120, 137, 155, 165, 179, 180]) {
            c.direction = d
            c.span = span
            c.hinge = d === 1 ? -1 : 18
            c.angle = angle
            c.layout()
            cases++
            const boxes = c.sections.map((s, i) => {
              const { h, z } = envelopes[i],
                a = s.root.rotation.x,
                co = Math.cos(a),
                si = Math.sin(a)
              const p = s.root.position,
                phys = s.body.translation()
              if (Math.hypot(phys.y - p.y, phys.z - p.z) > 0.0002) throw Error('Body drift')
              return {
                y: p.y + (co * h) / 2,
                z: p.z + (si * h) / 2,
                axes: [
                  [co, si],
                  [-si, co],
                ],
                half: [h / 2, z],
              }
            })
            for (let i = 0; i < boxes.length; i++)
              for (let j = i + 1; j < boxes.length; j++) {
                const a = boxes[i],
                  b = boxes[j]
                let best = -Infinity
                for (const [y, z] of [...a.axes, ...b.axes]) {
                  const r = (o) =>
                    o.axes.reduce((sum, [u, v], k) => sum + o.half[k] * Math.abs(y * u + z * v), 0)
                  best = Math.max(best, Math.abs((b.y - a.y) * y + (b.z - a.z) * z) - r(a) - r(b))
                }
                if (best < 0.001) throw Error(JSON.stringify({ d, angle, span, i, j, best }))
                gap = Math.min(best, gap)
                pairs++
              }
          }
      g.reset()
      c.angle = c.target = 180
      c.span = 5
      c.layout()
      frame(1 / 60, false)
      let joints = 0
      for (const h of c.joints) {
        if (!h?.length) continue
        const make = (z) => h.root.localToWorld(g.player.p.clone().set(0, 0, z))
        const k = c.joints.indexOf(h)
        const start = c.sections[k - 1].root.localToWorld(g.player.p.clone().set(0, 0, -16))
        const end = c.sections[k].root.localToWorld(g.player.p.clone().set(0, 0, 16))
        if (
          start.distanceTo(make(h.length * 0.5)) > 0.0001 ||
          end.distanceTo(make(-h.length * 0.5)) > 0.0001
        )
          throw Error('Road seam')
        const collider = h.body.collider(0)
        if (!h.body.isEnabled() || Math.abs(collider.halfExtents().z - h.length / 2) > 0.0001)
          throw Error('Road collider')
        joints++
      }
      if (joints < 5) throw Error('No active joints')
      const sample = (z) => {
        const { root, localZ } = c.path(z)
        return root.localToWorld(g.player.p.clone().set(0, 0, localZ))
      }
      // Each half-block maps 16 m of route onto 16 m plus half a joint.
      const stretch = 1 + Math.max(...c.joints.filter(Boolean).map((h) => h.length)) / 32
      for (let z = -320; z < 32; z += 0.25)
        if (sample(z).distanceTo(sample(z + 0.25)) > stretch * 0.25 + 1e-6)
          throw Error('Traffic discontinuity')
      g.reset()
      resize(2, 1)
      frame(1 / 60)
      return { cases, pairs, gap, joints }
    }),
  )
  await shot('street')
  for (const [name, angle, span] of [
    ['arch', 180, 5],
    ['city', 153, 11],
  ]) {
    await page.evaluate(
      ([angle, span]) => {
        const { game: g, camera, frame } = window.check
        g.city.span = span
        g.city.angle = g.city.target = angle
        g.city.layout()
        g.player.p.set(-2, 24, 32)
        g.player.pitch = 0.45
        g.player.base.setFromAxisAngle({ x: 0, y: 1, z: 0 }, 0.15)
        frame(0.016)
      },
      [angle, span],
    )
    await shot(name)
  }
  if (errors.length) throw Error(errors.slice(0, 3).join('\n'))
} finally {
  await browser.close()
}
