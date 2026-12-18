import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
await mkdir('.test', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await p.goto('http://localhost:5174/?test', { timeout: 120000 })
  await p.waitForSelector('#play:enabled', { timeout: 120000 })
  console.log(
    await p.evaluate(async () => {
      const { renderer, resize } = window.check
      const gl = renderer.getContext(),
        info = gl.getExtension('WEBGL_debug_renderer_info')
      const { game, frame, start } = window.check
      const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
      const stats = { renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown' }
      start('play')
      resize(0, 0.55)
      renderer.info.autoReset = false
      game.city.target = 180
      for (const [name, count] of [
        ['warm', 4],
        ['bend', 20],
        ['flat', 16],
      ]) {
        if (name === 'flat') game.reset()
        let ms = [],
          cpu = []
        for (let j = 0; j < count; j++) {
          renderer.info.reset()
          const t = performance.now()
          frame(1 / 30)
          cpu.push(performance.now() - t)
          sync()
          ms.push(performance.now() - t)
        }
        const median = (v) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)]
        stats[name] = {
          submitMs: median(cpu),
          frameMs: median(ms),
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
        }
      }
      game.reset()
      game.city.target = 180
      const times = []
      const hitches = []
      let previous = await new Promise(requestAnimationFrame)
      for (let i = 0; i < 160; i++) {
        const now = await new Promise(requestAnimationFrame)
        if (i >= 10) times.push(now - previous)
        const programs = renderer.info.programs.length
        const begin = performance.now()
        frame(1 / 45)
        const cost = performance.now() - begin
        if (cost > 45 || renderer.info.programs.length !== programs)
          hitches.push({ i, cost, programs, after: renderer.info.programs.length })
        previous = now
      }
      times.sort((a, b) => a - b)
      stats.pacing = {
        frames: times.length,
        median: times[75],
        p95: times[142],
        max: times.at(-1),
        hitches,
        fps: 150000 / times.reduce((a, b) => a + b),
        angle: game.city.angle,
      }
      // Repeat the paced sample looking directly at a nearby disassembly
      // and its return, with simultaneous folding and traffic active.
      game.reset()
      const tower = game.city.at(-64).structures[4]
      game.player.fly = true
      game.player.p.set(-1, 11, -22)
      game.player.look(0.48, -0.3)
      game.city.hinge = 3
      game.city.target = 180
      game.force = 2
      const fractureTimes = []
      game.fracture(tower, tower.center.clone().add(tower.section.root.position))
      previous = await new Promise(requestAnimationFrame)
      for (let i = 0; i < 180; i++) {
        const now = await new Promise(requestAnimationFrame)
        fractureTimes.push(now - previous)
        if (i === 72) game.city.split(tower, 0)
        frame(1 / 60)
        previous = now
      }
      fractureTimes.sort((a, b) => a - b)
      stats.fracture = {
        median: fractureTimes[90],
        p95: fractureTimes[171],
        max: fractureTimes.at(-1),
        fps: 180000 / fractureTimes.reduce((a, b) => a + b),
        docked: !game.city.active.size,
      }
      game.reset()
      game.player.fly = true
      game.player.p.set(-10.38, 0.55, -16.6)
      game.player.look(0.19, 0.1)
      const street = []
      for (let i = 0; i < 195; i++) {
        const now = await new Promise(requestAnimationFrame)
        if (i >= 15) street.push(now - previous)
        previous = now
        frame(1 / 60)
      }
      street.sort((a, b) => a - b)
      stats.street = {
        median: street[90],
        p95: street[171],
        max: street.at(-1),
        fps: 180000 / street.reduce((a, b) => a + b),
      }
      return stats
    }),
  )
  console.log('Errors', errors.slice(0, 3))
  if (errors.length) process.exitCode = 1
} finally {
  await browser.close()
}
