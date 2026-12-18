import * as T from 'three'
import { V } from './art'
import { scene, camera, level } from './render'
import type { Structure } from './city'
import { audio } from './audio'

// Billows share one procedural opacity map. A separate seeded stream preserves
// the layout and the same debris paths during replay.
function puff() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  let seed = 111
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 320; i++) {
    const a = i * 2.4,
      r = 42 * Math.sqrt(random())
    const x = 64 + r * Math.cos(a),
      y = 64 + r * Math.sin(a)
    const grad = ctx.createRadialGradient(x, y, 0, x, y, 7 + random() * 16)
    grad.addColorStop(0, 'rgba(226,219,205,' + (0.38 - r * 0.008) + ')')
    grad.addColorStop(1, 'rgba(189,170,147,0)')
    ctx.fillStyle = grad
    ctx.fillRect(x - 24, y - 24, 48, 48)
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  return map
}
type Event = { s: Structure; start: number; closing: boolean; focus: T.Vector3 }
const fract = (n: number) => n - Math.floor(n)
const hash = (n: number) => fract(Math.sin(154.441 * n + 13) * 46691.31)
const palette = [0x959082, 0x424248, 0xb8ab98, 0x56636e, 0x30373a, 0x90c3d2]
const unit = new V(0, 1, 0)

export class Rubble {
  ribs = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1).translate(0, -0.5, 0),
    new T.MeshLambertMaterial(),
    640,
  )
  chips = new T.InstancedMesh(
    new T.DodecahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ roughness: 0.6, metalness: 0.26 }),
    360,
  )
  smoke = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map: puff(),
      color: 0xb5aea6,
      depthWrite: false,
      transparent: true,
      opacity: 0.24,
    }),
    88,
  )
  events: Event[] = []
  private state = new Map<Structure, number>()
  private o = new T.Object3D()
  constructor() {
    for (const m of [this.chips, this.smoke, this.ribs]) {
      m.frustumCulled = false
      m.count = 0
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
      scene.add(m)
    }
    for (let i = 0; i < 360; i++) this.chips.setColorAt(i, new T.Color(palette[i % palette.length]))
    for (let i = 0; i < 640; i++) this.ribs.setColorAt(i, new T.Color(i % 3 ? 0x342921 : 0x716d67))
    this.smoke.renderOrder = 2
  }
  reset() {
    this.ribs.count = this.chips.count = this.smoke.count = 0
    this.events = []
    this.state.clear()
  }
  fire(s: Structure, focus: T.Vector3, start: number, closing = false) {
    this.events.push({ s, focus: focus.clone(), start, closing })
    if (this.events.length > 16) this.events.shift()
    if (closing) {
      audio.burst(288, 0.48, 0.74, focus, true)
      audio.burst(163, 0.56, 0.38, focus)
    } else {
      audio.burst(57, 1.5, 0.83, focus)
      audio.burst(2750, 0.22, 1.5, focus, true)
    }
  }
  draw(active: Set<Structure>, now: number, forward: boolean) {
    if (forward) {
      for (const s of active) {
        const prev = this.state.get(s) ?? 0
        const focus = s.section.root.localToWorld(s.center.clone())
        if (prev > 0.21 && s.amount <= 0.21 && s.goal === 0) this.fire(s, focus, now, true)
        if (prev > 0.035 && s.amount <= 0.035 && s.goal === 0) {
          audio.burst(63, 0.94, 0.93, focus)
          audio.burst(2100, 0.29, 1.7, focus, true)
        }
        if (prev < 0.52 && s.amount >= 0.52) audio.burst(380, 0.69, 1, focus, true)
        this.state.set(s, s.amount)
      }
      for (const s of this.state.keys()) if (!active.has(s)) this.state.delete(s)
    }
    const o = this.o
    // Exposed reinforcement stays inside the clearance computed by the
    // solver. Attach the top end to the moving slab in its local frame.
    let rods = 0
    for (const s of active) {
      const root = s.section.root
      if (s.road || root.position.distanceTo(camera.position) > 165) continue
      for (const c of s.chunks) {
        if (c.gap < 0.01) continue
        const m = c.mesh,
          bounds = c.bounds
        const count = level === 0 ? 18 : 42
        for (let j = 0; j < count && rods < 640; j++) {
          const side = j % 2 ? 1 : -1
          const t = ((Math.floor(j / 2) + 0.5) / Math.ceil(count / 2)) * 2 - 1
          const x = (bounds.max.x - 0.55) * (j % 4 < 2 ? side : t)
          const z = (bounds.max.z - 0.55) * (j % 4 < 2 ? t : side)
          o.position.set(x, bounds.min.y, z).applyQuaternion(m.quaternion).add(m.position)
          o.position.applyQuaternion(root.quaternion).add(root.position)
          o.quaternion.copy(root.quaternion)
          const h = Math.min(c.gap * 0.7, 1.52) * (0.22 + hash(j + 31) * 0.76)
          const w = rods % 3 ? 0.054 : 0.28
          o.scale.set(w, h, w)
          o.updateMatrix()
          this.ribs.setMatrixAt(rods++, o.matrix)
        }
      }
    }
    this.ribs.count = rods
    if (rods) this.ribs.instanceMatrix.needsUpdate = true
    let count = 0,
      smoke = 0
    const limit = level === 0 ? 132 : level === 1 ? 248 : 360
    for (let e = this.events.length - 1; e >= 0 && count < limit; e--) {
      const { s, focus, start, closing } = this.events[e]
      const age = now - start
      if (age < 0 || age > 3.9 || camera.position.distanceToSquared(focus) > 260 ** 2) continue
      const root = s.section.root
      for (let i = 0; i < (level === 0 ? 108 : 216) && count < limit; i++) {
        const n = Math.floor(i / 3) % s.chunks.length
        const c = s.chunks[n],
          p = hash(i + 1),
          q = hash(i + 2),
          r = hash(i + 4),
          a = hash(i + 47)
        const delay = ((closing ? 0.08 : 0.32) * n) / s.chunks.length + 0.16 * p
        const t = age - delay
        if (t < 0 || t > 2.6 + q) continue
        const face = (i >> 1) % 3 !== 0
        const w = s.road ? 8.8 : c.bounds.max.x,
          d = s.road ? 15.8 : c.bounds.max.z
        const dx = face ? -Math.sign(c.base.x || 1) * w : (2 * a - 1) * w
        const dz = face ? (2 * a - 1) * d : p > 0.5 ? d : -d
        const y = s.road ? 0.32 : c.bounds.min.y
        // Eject from the moving lip. Lateral drag damps the outward blast
        // while shards fall, bounce once and settle on the avenue.
        const flight = closing ? Math.max(0, 0.44 - t) : t
        const h = flight * (3 + 8 * r) - 9.4 * flight * flight
        const spread = (1 - Math.exp(-flight * 1.65)) * (2 + 8 * p)
        const x = dx + Math.sign(dx) * spread * (face ? 1 : q),
          z = dz + Math.sign(dz) * spread * (face ? q : 1)
        o.position.set(x, y, z).applyQuaternion(c.mesh.quaternion).add(c.mesh.position)
        o.position.y += h
        if (o.position.y < 0.06)
          o.position.y =
            0.06 + Math.max(0, 0.75 - Math.abs(0.06 - o.position.y) * 0.27) * Math.abs(Math.sin(t * 15))
        o.position.applyQuaternion(root.quaternion).add(root.position)
        const size =
          (0.045 + 0.24 * r * r) *
          (closing
            ? T.MathUtils.smoothstep(flight, 0, 0.15)
            : 1 - T.MathUtils.smoothstep(t, 1.6, 2.6 + q))
        if (size > 0.001) {
          o.rotation.set(p + flight * 6, q + flight * 9, r + flight * 13)
          o.scale.set(size * 0.64, size * (i % 4 ? 0.7 : 0.085), size * 1.82)
          o.updateMatrix()
          this.chips.setMatrixAt(count++, o.matrix)
        }
        if (i % 3 === 0 && smoke < (level ? 88 : 32)) {
          const f = t / (2.6 + q),
            radius = (1.8 + 5 * r + 5 * f) * Math.sin(Math.PI * Math.sqrt(f))
          o.position
            .set(dx * (1.14 + 0.18 * f), y + 1.4 * t, dz * (1.14 + 0.12 * f))
            .applyQuaternion(c.mesh.quaternion)
            .add(c.mesh.position)
            .addScaledVector(unit, q * 2)
            .applyQuaternion(root.quaternion)
            .add(root.position)
          o.quaternion.copy(camera.quaternion)
          o.rotateZ(q * 6 + t * 0.22)
          o.scale.set(radius * 1.4, radius, 1)
          o.updateMatrix()
          this.smoke.setMatrixAt(smoke++, o.matrix)
        }
      }
    }
    this.chips.count = count
    this.smoke.count = smoke
    if (count) this.chips.instanceMatrix.needsUpdate = true
    if (smoke) this.smoke.instanceMatrix.needsUpdate = true
  }
}
