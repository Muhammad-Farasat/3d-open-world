import { Game } from './game'
import { V, Y } from './art'
import { camera } from './render'
import { audio } from './audio'
import { MathUtils } from 'three'
export class Showcase {
  phase = -1
  constructor(public g: Game) {}
  update(t: number, dt: number) {
    const g = this.g,
      c = g.city
    const smooth = (a: number, b: number) => MathUtils.smootherstep(t, a, b)
    const stage = [3, 5, 10.4, 14.5, 17.3, 21.8].filter((x) => t >= x).length
    if (stage !== this.phase) {
      this.phase = stage
      if (stage === 1) {
        g.time(0)
        g.dust.emit(new V(2, 0.3, -13), g.clock - 0.46)
      }
      if (stage === 2) {
        audio.burst(75, 3.9, 0.95)
        audio.burst(420, 3.4, 0.8, undefined, true)
      }
      if (stage === 3) {
        g.time(0.58)
        g.shift(Y.clone())
      }
      if (stage === 4) {
        const tower = c.at(-64).structures[4]
        g.fracture(tower, tower.section.root.localToWorld(tower.center.clone()))
      }
      if (stage === 5) {
        g.time(-1)
        audio.burst(385, 2, 0.36)
      }
      if (stage === 6) {
        g.reset()
        g.time(1)
      }
    }
    const lift = smooth(10.4, 15.8),
      fold = smooth(4.4, 11.7),
      back = smooth(17.3, 21.8),
      wide = smooth(21.8, 25)
    if (stage <= 4) {
      c.span = 11
      c.angle = c.target = 171 * fold
      c.layout()
    }
    // Stage motion is identical on slow and fast hardware. Traverse the recorded
    // physics frames backwards during the pull-out while unwinding the street.
    if (stage === 5) {
      const a = g.history.length
      if (a) g.rewind((a * dt) / Math.max(0.05, 21.8 - t) / 30)
      g.rate = 0
      c.angle = c.target = 171 * (1 - back)
      c.layout()
      for (const s of c.active) {
        s.goal = 1 - smooth(17.3, 19.2)
        c.animate(0, true)
      }
    }
    camera.position.set(
      -0.4 - 2 * smooth(0, 5) + 1 * lift,
      1.8 + 4 * fold + 29 * lift,
      11 - 27 * smooth(0, 10) + 9 * lift,
    )
    camera.position.lerp(new V(-5, 47 + 39 * wide, 28 + 51 * wide), back)
    const shot = smooth(12, 15.2)
    const tower = c.at(-64).structures[4]
    const focus = tower.center.clone()
    focus.y += 7
    focus.applyQuaternion(tower.section.root.quaternion).add(tower.section.root.position)
    const drift = smooth(13, 17.4) * (1 - back)
    camera.position.x -= 5 * drift
    camera.position.z -= 13 * drift
    // Explicit camera roll avoids the lookAt up-vector singularity during inversion.
    camera.up.copy(Y)
    camera.lookAt(new V(0, 3 + 97 * fold, -112).lerp(focus, shot).lerp(new V(0, 7, -125), back))
    camera.rotateZ(Math.PI * lift * (1 - back))
    camera.updateMatrixWorld()
    g.advance(dt, false)
    if (stage === 5) g.rate = -1
  }
}
