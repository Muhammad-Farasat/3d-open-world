import * as T from 'three'
import { Q, X } from './art'
import type { Structure } from './city'
import { pivotHeight } from './hinge'

const rotated = new T.Box3()
const transform = new T.Matrix4()
const turn = new Q()
const zero = new Q()
const clamp = T.MathUtils.clamp

// A single, reversible spring coordinate drives each tower. Integrate the
// underdamped step response exactly, including changes of target in flight.
export function progress(s: Structure, dt: number, instant: boolean) {
  if (instant) {
    s.amount = s.goal
    s.speed = 0
    return
  }
  if (!dt) return
  const w = s.goal === 0 ? 3.7 : 5.2,
    decay = s.goal === 0 ? 6.5 : 4.6
  const a = s.amount - s.goal,
    b = (s.speed + decay * a) / w
  const cos = Math.cos(w * dt),
    sin = Math.sin(w * dt),
    attenuation = Math.exp(-decay * dt)
  const delta = attenuation * (a * cos + b * sin)
  s.speed = w * attenuation * (b * cos - a * sin) - decay * delta
  s.amount = clamp(s.goal + delta, 0, 2)
  if (s.amount === 0 || s.amount === 2) s.speed = 0
  if (Math.abs(delta) < 0.0008 && Math.abs(s.speed) < 0.008) {
    s.amount = s.goal
    s.speed = 0
  }
}

export function pose(s: Structure) {
  const pieces = s.chunks
  if (s.road) {
    const c = pieces[0]
    c.mesh.position.copy(c.base)
    c.mesh.position.y += s.amount * 5
    c.mesh.quaternion.setFromAxisAngle(X, s.amount * 0.14)
    c.col.setTranslationWrtParent(c.mesh.position)
    c.col.setRotationWrtParent(c.mesh.quaternion)
    return
  }
  // Partition the section into disjoint lots. Include trim, roof plant and
  // antennae in the support bounds, not just the physics proxy.
  const side = Math.sign(s.center.x),
    x = Math.abs(s.center.x)
  const [left, right] = x < 33 ? [10.6, 32.65] : x < 60 ? [32.71, 55.4] : [65, 92]
  const low = side > 0 ? left : -right,
    high = side > 0 ? right : -left
  const roof = pieces[pieces.length - 1]
  const spare = pivotHeight - 1 - roof.base.y - roof.bounds.max.y
  const budget = Math.min(9, spare / pieces.length)
  let top = 0
  for (let i = 0; i < pieces.length; i++) {
    const c = pieces[i],
      m = c.mesh
    if (!s.amount) {
      c.gap = 0
      m.position.copy(c.base)
      m.quaternion.identity()
    } else {
      // Lift propagates through the seams with a delay. Returning through
      // the same path makes the upper seams close first.
      const t = s.amount * 0.5,
        delay = (0.23 * i) / pieces.length
      const open = t * (0.2 + 0.8 * T.MathUtils.smootherstep(t, delay, delay + 0.22))
      const phase = open + 0.11 * Math.sin(open * Math.PI * 2 + i * 0.84) * open * (1 - open)
      const extra = budget * open
      c.gap = extra * 0.53
      // Bound rotation first. Spend under half of each storey's vertical
      // allowance on tilt, reserving the rest for actual air between pieces.
      const fits = (ratio: number) => {
        turn.slerpQuaternions(zero, c.twist, phase * ratio)
        rotated.copy(c.bounds).applyMatrix4(transform.makeRotationFromQuaternion(turn))
        return (
          rotated.max.x - rotated.min.x <= high - low - 0.02 &&
          rotated.max.z - rotated.min.z <= 31.86 &&
          rotated.max.y - rotated.min.y <= c.bounds.max.y - c.bounds.min.y + extra * 0.46
        )
      }
      if (!fits(1)) {
        let a = 0,
          b = 1
        for (let k = 0; k < 12; k++) {
          const mid = (a + b) / 2
          if (fits(mid)) a = mid
          else b = mid
        }
        fits(a)
      }
      m.quaternion.copy(turn)
      const drift = Math.sin(phase * 1.56)
      m.position.set(
        clamp(c.base.x + c.offset.x * drift, low - rotated.min.x, high - rotated.max.x),
        top + extra * 0.53 - rotated.min.y,
        clamp(c.base.z + c.offset.z * drift, -15.95 - rotated.min.z, 15.95 - rotated.max.z),
      )
      top = m.position.y + rotated.max.y
    }
    c.col.setTranslationWrtParent(m.position)
    c.col.setRotationWrtParent(m.quaternion)
  }
}
