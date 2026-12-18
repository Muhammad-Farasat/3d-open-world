import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
await mkdir('.test', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => {
    console.log(e.message)
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.log(m.text().slice(0, 900))
      errors.push(m.text())
    }
  })
  await page.goto('http://localhost:5174/?test', { timeout: 120000 })
  await page.waitForFunction(
    () =>
      !document.querySelector('#play').disabled ||
      document.querySelector('#play').textContent.includes('failed'),
    null,
    { timeout: 90000 },
  )
  if (errors.length) throw Error('Load failed')
  console.log(
    await page.evaluate(() => {
      const { game: g, frame, start, resize } = window.check
      start('play')
      resize(2, 1)
      g.player.fly = true
      const person = g.pop.walkers.people[0]
      window.place = (x, y, z, a, b) => {
        g.player.p.set(x, y, z)
        g.player.base.identity()
        g.player.pitch = 0
        g.player.look(a, b)
        frame(0)
      }
      place(-10.42, 0.48, -18.92, -0.41, 0.11)
      return [
        person.mesh.skeleton.bones.length,
        person.model.clip.tracks.length,
        g.pop.actors.slice(0, 4).map((a) => a.model.size.toArray()),
      ]
    }),
  )
  const shot = async (name) =>
    page.screenshot({ path: '.test/' + name + '.jpg', quality: 95, timeout: 60000 })
  await shot('walk')
  await page.evaluate(() => place(-8.9, 0.85, -21.9, -1.9, 0.013))
  await shot('profile')
  await page.evaluate(() => place(-8.4, 0.95, -34, -1.37, -0.038))
  await shot('shops')
  await page.evaluate(() => place(-10.99, 0.83, -20.16, -0.35, 0.045))
  await shot('close')
  const roster = await page.evaluate(() => {
    const walkers = check.game.pop.walkers
    const ids = [0, 1, 2, 3, 4, 5]
    window.origins = structuredClone(walkers.data)
    for (const p of walkers.data) p.z = -148
    return ids.map((i) => walkers.people[i].portrait.levels.map((g) => g.index.count / 3))
  })
  console.log('Portrait detail levels', roster)
  for (let i = 0; i < 6; i++) {
    await page.evaluate((i) => {
      const w = check.game.pop.walkers
      if (i) w.data[i - 1].z = -148
      Object.assign(w.data[i], { z: -21, x: -11.3, v: 1.36 })
      place(-10.99, 0.83, -20.16, -0.35, 0.045)
      const actor = w.people[i]
      if (actor.face.parent !== actor.head || !actor.wrapper.visible) throw Error('Head attachment')
    }, i)
    await page.screenshot({
      path: '.test/face' + i + '.jpg',
      quality: 96,
      clip: { x: 406, y: 64, width: 456, height: 496 },
    })
  }
  await page.evaluate(() => {
    check.game.pop.walkers.data = origins
  })
  await page.evaluate(() => place(-10.42, 0.48, -18.92, -0.41, 0.11))
  console.log(
    await page.evaluate(() => {
      const { game: g, frame } = window.check
      const w = g.pop.walkers.people[0]
      const ankle = w.wrapper.getObjectByName('foot_L')
      const pose = () => ankle.matrixWorld.toArray()
      const first = pose()
      for (let i = 0; i < 12; i++) frame(1 / 60, i === 11)
      const second = pose()
      if (first.every((v, i) => v === second[i])) throw Error('Walk failed')
      g.time(0)
      frame(0.04)
      if (pose().some((v, i) => Math.abs(v - second[i]) > 0.000001)) throw Error('Freeze failed')
      g.reset()
      g.player.fly = true
      place(0.9, 0.47, -17.99, -0.56, 0.061)
      return 'Gait and freeze passed'
    }),
  )
  await shot('lead')
  await page.evaluate(() => place(-3, 5, -20, 0.49, -0.44))
  await shot('offices')
  await page.evaluate(() => place(-10.15, 0.72, -17.4, -0.24, 0.19))
  await shot('sidewalk')
  await page.evaluate(() => place(0.52, 0.7, 1, 0, 0))
  await shot('avenue')
  for (const [index, name] of [
    [0, 'cab'],
    [1, 'saloon'],
    [4, 'coupe'],
    [3, 'estate'],
    [2, 'van'],
  ]) {
    await page.evaluate((k) => {
      const g = check.game
      const car = g.pop.actors.find((a) => a.model.kind === k && a.speed > 0)
      if (!car || !car.cabin) throw Error('Missing vehicle ' + k)
      car.anchor('fixed')
      car.place(
        car.mesh.position.clone().set(-2.28, car.model.size.y / 2 + 0.02, -16),
        car.mesh.quaternion,
      )
      place(1.15, 0.38, -11.99, -0.7, 0.06)
    }, index)
    await shot(name)
    await page.evaluate(() => {
      check.game.reset()
      check.game.player.fly = true
    })
  }
  if (errors.length) throw Error('Rendering errors')
} finally {
  await browser.close()
}
