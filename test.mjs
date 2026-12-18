import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
await mkdir('.test', { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1056, height: 594 } })
  page.on('pageerror', (e) => console.error(e))
  page.on('console', (e) => console.log(e.text().slice(0, 1200)))
  await page.goto(process.env.URL || 'http://localhost:5174/?test')
  const shot = async (name) =>
    page.screenshot({ path: '.test/' + name + '.jpg', quality: 90, timeout: 60000 })
  await page.waitForSelector('#play:enabled', { timeout: 60000 })
  await shot('menu')
  await page.click('#gear')
  await page.selectOption('#quality', 'High')
  await page.click('#back')
  await page.click('#play')
  const run = (fn) => page.evaluate(fn)
  await run(() => {
    const { game: g, frame, camera } = window.check
    window.step = (n = 1) => {
      for (let i = 0; i < n; i++) frame(1 / 60, false)
    }
    window.assert = (c, label) => {
      if (!c) throw Error(label)
      console.log('PASS', label)
    }
    window.aimAt = (p) => {
      camera.lookAt(p)
      camera.updateMatrixWorld()
    }
    step(30)
    console.log('initial', g.player.p)
    assert(g.player.grounded, 'Ground collision')
    check.keys.add('Space')
    step(18)
    check.keys.clear()
    assert(g.player.p.y > 1.8, 'Jump')
    step(72)
    check.keys.add('KeyC')
    step(20)
    assert(camera.position.y < 1.35, 'Crouch')
    check.keys.clear()
    step(20)
    g.reset()
    step(10)
    frame(0.016)
  })
  await shot('play')
  await page.keyboard.press('Escape')
  await page.selectOption('#quality', 'Low')
  await page.click('#back')
  await page.keyboard.down('w')
  await run(() => {
    step(40)
    assert(check.game.player.p.z < 6, 'WASD')
  })
  await page.keyboard.up('w')
  await page.keyboard.press('f')
  await run(() => {
    assert(check.game.player.fly, 'Flight')
    check.game.reset()
  })
  await page.mouse.click(500, 350)
  await run(() => {
    step(140)
    const { game: g, frame } = check
    assert(g.city.angle > 130 && g.city.at(-352).body.translation().y > 100, 'Bend and moving colliders')
    frame(0.016)
  })
  await shot('bend')
  await page.mouse.click(500, 350, { button: 'right' })
  await run(() => {
    step(300)
    assert(check.game.city.angle < 1, 'Unfold')
  })
  await page.keyboard.press('2')
  await page.mouse.click(500, 350)
  await run(() => {
    const { game: g, frame, camera } = check
    step(55)
    assert(g.player.p.y > 5 && g.pop.actors[0].mesh.position.y > 4, 'Reverse gravity')
    g.reset()
    g.change(2)
    g.key('KeyE')
    aimAt(g.player.p.clone().set(16, 4, 0))
    g.click()
    step(120)
    console.log('wall position', JSON.stringify([g.player.p, g.down]))
    assert(g.down.x > 0.95 && g.player.p.x > 11.5 && g.player.p.x < 13, 'Reach wall')
    const zWall = g.player.p.z
    check.keys.add('KeyW')
    step(40)
    check.keys.clear()
    assert(g.player.p.z < zWall - 1 && g.player.p.x > 11.5, 'Walk on wall')
    g.reset()
    g.change(2)
    g.key('KeyE')
    g.key('KeyE')
    aimAt(g.player.p.clone().set(15, 3, 5))
    g.click()
    step(5)
    assert(
      !!g.field &&
        g.pop.actors.some((a) => a.mode === 'lane') &&
        g.pop.actors.some((a) => a.mode === 'loose'),
      'Localized gravity',
    )
    g.reset()
    g.change(3)
    step(80)
    const a = g.pop.actors[0],
      z = a.z
    g.click()
    check.keys.add('KeyW')
    step(35)
    check.keys.clear()
    assert(a.z === z && g.player.p.z < 7, 'Freeze with movement')
    g.wheel(1)
    step(60)
    assert(Math.abs(a.z - z - 2.2) < 0.1, 'Slow time')
    g.wheel(1)
    g.wheel(1)
    step(30)
    assert(a.z - z > 14, 'Accelerate')
    g.key('KeyE')
    step(63)
    assert(a.z < z + 4, 'Rewind')
    g.reset()
    g.change(4)
    aimAt(g.player.p.clone().set(15, 12, 0))
    g.click()
    step(75)
    assert(g.selected?.amount > 0.9, 'Fracture tower')
    g.click(true)
    step(150)
    assert(!g.city.active.size, 'Reassembly')
    aimAt(g.player.p.clone().set(1, 0, -32))
    g.click()
    step(80)
    assert(g.selected?.road && g.selected.amount > 0.9, 'Road separation')
    g.reset()
    g.change(5)
    aimAt(g.player.p.clone().set(0, 0, 3))
    g.click()
    aimAt(g.player.p.clone().set(15, 3, -5))
    g.click()
    assert(g.portals.linked, 'Linked portals')
    aimAt(g.portals.pair[0].p)
    frame(0, false)
    aimAt(g.portals.pair[0].p)
    g.player.pitch = -0.38
    frame(0.016)
  })
  await shot('linked')
  await run(() => {
    const { game: g, frame } = check
    const [entry, out] = g.portals.pair
    const transfer = g.portals.transfer(entry.p.addScaledVector(entry.n, 0.7), entry.n.negate(), 0.9)
    assert(transfer && transfer.velocity.dot(out.n) > 0.99, 'Velocity transformation')
    const cone = g.pop.actors[73]
    cone.place(entry.p.addScaledVector(entry.n, 1.4), cone.mesh.quaternion)
    cone.release(entry.n.multiplyScalar(-3))
    step(18)
    assert(cone.mesh.position.x > 8, 'Object through portal')
    g.player.p.set(0, 1.5, 3)
    g.player.v.set(0, -1, 0)
    step(20)
    assert(g.player.p.x > 9, 'Portal traversal')
    frame(0.016)
  })
  await shot('portal')
  await run(() => {
    const { game: g, frame, camera } = check
    g.reset()
    g.change(6)
    const a = g.pop.actors[0]
    aimAt(a.mesh.position)
    g.click()
    assert(g.held === a, 'Grab car')
    check.keys.add('ShiftLeft')
    check.keys.add('KeyE')
    g.wheel(1)
    step(30)
    check.keys.clear()
    assert(a.scale > 1, 'Resize')
    g.key('KeyX')
    assert(g.pop.actors.length === 86, 'Duplicate')
    const copy = g.pop.actors.at(-1)
    assert(
      !a.shape.intersectsShape(copy.shape.shape, copy.body.translation(), copy.body.rotation()),
      'Rotated duplicate clears original',
    )
    g.click()
    step(5)
    assert(a.mode === 'loose' && a.body.linvel().z < 0, 'Throw')
    g.time(0)
    const frozen = a.mesh.position.clone(),
      vel = a.body.linvel().z
    step(40)
    assert(
      a.mesh.position.distanceTo(frozen) < 0.001 && Math.abs(a.body.linvel().z - vel) < 0.001,
      'Frozen throw preserves velocity',
    )
    g.reset()
    g.change(6)
    aimAt(a.mesh.position)
    g.click()
    g.click(true)
    assert(a.mode === 'fixed', 'Suspend')
    g.key('KeyR')
    assert(a.mode === 'lane' && g.city.angle === 0 && g.pop.actors.length === 85, 'Reset')
    check.start('demo')
    step(520)
    frame(0.016)
  })
  await shot('middle')
  await run(() => {
    const { game: g, frame } = check
    step(424)
    frame(0.016)
    assert(g.city.active.size === 1, 'Showcase fracture')
  })
  await shot('demo')
  await run(() => {
    step(430)
    check.frame(0)
    assert(check.game.city.angle === 0, 'Showcase reconstruction')
  })
  await shot('wide')
  await run(() => {
    step(155)
    assert(!document.querySelector('#menu').hidden, 'Showcase complete')
  })
} finally {
  await browser.close()
}
