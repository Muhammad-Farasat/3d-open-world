import './style.css'
import R from '@dimforge/rapier3d-compat'
import { Population, models } from './actors'
import { pedestrians } from './people'
import { captureAvenue } from './reflections'
import { roadMaterial, facades } from './art'
import { City } from './city'
import { renderer, scene, camera, draw, level, sky, resize, canvas, prepareTraffic } from './render'
import { Game } from './game'
import { Showcase } from './showcase'
import { audio } from './audio'
import { el, hud, input } from './hud'
import { keys } from './player'

async function main() {
  const [street, assets, people] = await Promise.all([
    roadMaterial(),
    models(),
    pedestrians(renderer),
    sky(),
    R.init(),
    facades(),
  ])
  const world = new R.World({ x: 0, y: -16, z: 0 })
  const city = new City(world, street, scene)
  captureAvenue(renderer, scene, city)
  const pop = new Population(scene, world, city, assets, people)
  const game = new Game(world, city, pop),
    showcase = new Showcase(game)
  let mode: 'menu' | 'play' | 'demo' = 'menu',
    paused = false,
    stamp = 0,
    now = 0,
    previous = performance.now(),
    timer = 0
  const manual = import.meta.env.DEV && location.search.includes('test')
  game.notify = (s) => {
    el('notice').textContent = s
    clearTimeout(timer)
    timer = window.setTimeout(() => (el('notice').textContent = ''), 1950)
  }
  function audioIcon() {
    const enabled = !!audio.ctx && !audio.muted
    el('sound').classList.toggle('enabled', enabled)
    el('sound').title = enabled ? 'Mute audio' : 'Enable audio'
    el('sound').setAttribute('aria-label', el('sound').title)
  }
  function lock() {
    if (manual || !canvas.requestPointerLock) return
    try {
      canvas.requestPointerLock()?.catch(() => game.notify('Click the city to capture mouse'))
    } catch {
      game.notify('Click the city to capture mouse')
    }
  }
  function panel(show: boolean) {
    paused = show
    keys.clear()
    game.bending = false
    el('menu').hidden = mode !== 'menu' || show
    el('hud').hidden = mode !== 'play' || show
    el('fly').hidden = mode !== 'play' || show || !game.player.fly
    el('panel').hidden = !show
    el('exit').hidden = mode === 'menu'
    document.querySelector('h2')!.textContent = mode === 'menu' ? 'Settings' : 'Paused'
    el('back').textContent = mode === 'menu' ? 'Back' : 'Resume'
    if (show && audio.ctx) void audio.ctx.suspend()
    if (!show && audio.ctx) void audio.ctx.resume()
    if (show && document.pointerLockElement) document.exitPointerLock()
    if (!show && mode === 'play') lock()
  }
  function start(next: typeof mode) {
    mode = next
    if (next !== 'menu') audio.start()
    else if (document.pointerLockElement) document.exitPointerLock()
    audioIcon()
    game.reset()
    game.notify('')
    showcase.phase = -1
    stamp = now
    panel(false)
  }
  el('gear').onclick = () => panel(true)
  el('sound').onclick = () => {
    if (audio.ctx) audio.muted = !audio.muted
    audio.start()
    audioIcon()
  }
  el('back').onclick = () => panel(false)
  el('exit').onclick = () => start('menu')
  el('play').onclick = () => start('play')
  el('demo').onclick = () => start('demo')
  const quality = el('quality') as HTMLSelectElement
  let activeScale = 0.9,
    elapsed = 0,
    samples = 0
  const output = document.querySelector('output')!
  function apply() {
    activeScale = Number(input('res').value) / 100
    resize(quality.selectedIndex, activeScale)
    output.value = input('res').value + '%'
    samples = elapsed = 0
  }
  input('adaptive').onchange = apply
  // Use two thresholds and a long sampling window to avoid chasing single
  // compilation spikes. The user's resolution setting is always the ceiling.
  function adapt(dt: number) {
    if (paused || document.hidden || dt > 0.12 || !input('adaptive').checked) return
    elapsed += dt
    samples++
    if (elapsed < 2) return
    const fps = samples / elapsed
    const cap = Number(input('res').value) / 100
    const next = Math.min(
      cap,
      Math.max(0.4, Math.round((activeScale + (fps < 32 ? -0.1 : fps > 52 ? 0.05 : 0)) * 20) / 20),
    )
    if (next !== activeScale) {
      activeScale = next
      resize(level, next)
      output.value = Math.round(next * 100) + '%'
    }
    samples = elapsed = 0
  }
  quality.onchange = () => {
    input('res').value = String([55, 90, 110][quality.selectedIndex])
    apply()
  }
  input('res').oninput = apply
  input('volume').oninput = () => {
    audio.volume = Number(input('volume').value) / 100
    audio.muted = false
    audio.start()
    audioIcon()
  }
  apply()
  prepareTraffic(pop.actors[0].mesh)
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && mode === 'play' && !paused) panel(true)
  })
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !e.repeat) {
      if (mode !== 'menu' || paused) panel(!paused)
      return
    }
    if (paused || mode !== 'play') return
    keys.add(e.code)
    if (e.repeat) return
    if (/^Digit[1-6]$/.test(e.code)) game.change(Number(e.code.slice(-1)))
    game.key(e.code)
  })
  window.onblur = () => {
    keys.clear()
    if (!manual && mode === 'play') panel(true)
  }
  document.onkeyup = (e) => keys.delete(e.code)
  document.oncontextmenu = (e) => e.preventDefault()
  document.onmousemove = (e) => {
    if (mode !== 'play' || paused || (!document.pointerLockElement && !e.buttons)) return
    const scale = 0.00055 * Number(input('sens').value)
    if (!game.drag(e.movementX, e.movementY))
      game.player.look(e.movementX * scale, e.movementY * scale)
  }
  canvas.onmousedown = (e) => {
    if (paused || mode !== 'play') return
    if (!document.pointerLockElement) lock()
    if (e.button === 0 || e.button === 2) game.click(e.button === 2)
  }
  window.onmouseup = () => (game.bending = false)
  canvas.onwheel = (e) => {
    if (mode === 'play' && !paused) game.wheel(-Math.sign(e.deltaY))
  }
  function frame(dt: number, render = true) {
    if (!paused) {
      now += dt
      const t = now - stamp
      if (mode === 'menu') {
        city.span = 7.5
        city.angle = 141 + 23 * Math.sin(t * 0.15)
        city.layout()
        camera.position.set(
          4 + 1.6 * Math.sin(t * 0.12),
          32 + 3 * Math.sin(0.15 * t),
          29 - 5 * Math.sin(t * 0.11),
        )
        camera.rotation.set(0.49 + 0.047 * Math.sin(t * 0.15), 0.26, 0.18)
        for (const a of pop.actors) a.drive(city, dt)
      } else if (mode === 'demo') {
        if (t >= 25) {
          start('menu')
          return
        }
        showcase.update(t, Math.min(dt, 0.1))
      } else {
        game.advance(Math.min(dt, 0.075))
        hud(game)
      }
      audio.tick(game.rate)
    }
    if (render) {
      city.lod(camera.position, level)
      pop.contacts(camera.position, level)
      camera.updateMatrixWorld()
      pop.walkers.update(city, mode === 'menu' ? now - stamp : game.clock, camera, level)
      game.portals.draw()
      draw(now, game.pulse, game.rate <= 0 ? 1 : game.rate === 1 ? 0 : 0.45)
    }
  }
  function tick(time: number) {
    const dt = Math.max(0, Math.min(0.5, (time - previous) / 1000))
    previous = time
    adapt(dt)
    frame(dt)
    requestAnimationFrame(tick)
  }
  if (manual) {
    Object.assign(window, {
      check: { game, frame, camera, start, showcase, keys, renderer, resize },
    })
    frame(0)
  } else tick(performance.now())
  document.querySelectorAll('button').forEach((b) => (b.disabled = false))
  document.querySelector('#play b')!.textContent = 'Enter Sandbox'
}
main().catch((e) => {
  console.error(e)
  document.querySelector('#play b')!.textContent = 'City load failed'
})
