import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { City, first, last, Structure } from './city'
import { Player, keys } from './player'
import { Portals } from './portals'
import { audio } from './audio'
import { Rubble } from './rubble'
import { Population, Actor } from './actors'
import { V, Q, X, Y, Z, rand } from './art'
import { camera, scene } from './render'

const clamp = T.MathUtils.clamp
type State = {
  time: number
  actors: ReturnType<Population['save']>
  angle: number
  hinge: number
  span: number
  dir: number
  split: [Structure, number][]
}
class Dust {
  mesh = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshLambertMaterial({ color: 0xbba58c }),
    256,
  )
  particles: { p: T.Vector3; v: T.Vector3; start: number; size: number }[] = []
  constructor() {
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
    this.mesh.count = 0
  }
  emit(p: T.Vector3, time: number) {
    for (let i = 0; i < 92; i++)
      this.particles.push({
        p: p.clone(),
        v: new V(rand() - 0.5, rand() * 0.82, rand() - 0.5).multiplyScalar(18),
        size: 0.035 + rand() ** 4 * 0.32,
        start: time,
      })
    this.particles = this.particles.slice(-256)
  }
  draw(time: number) {
    const o = new T.Object3D()
    let i = 0
    for (const a of this.particles) {
      const t = time - a.start
      if (t < 0 || t > 4) continue
      o.position.copy(a.p).addScaledVector(a.v, t)
      o.position.y -= 2 * t * t
      o.scale.setScalar(a.size * (1 - t / 4))
      o.rotation.set(t, t * 3, t * 2)
      o.updateMatrix()
      this.mesh.setMatrixAt(i++, o.matrix)
    }
    this.mesh.count = i
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
export const rates = [-1, 0, 0.22, 1, 2.5]
export const gravNames = ['Reverse', 'Surface', 'Local field']
export class Game {
  player: Player
  portals = new Portals()
  dust = new Dust()
  rubble = new Rubble()
  power = 1
  degrees = 155
  gravity = 16
  gravMode = 0
  down = new V(0, -1, 0)
  field?: { p: T.Vector3; d: T.Vector3 }
  clock = 0
  rate = 1
  rateIndex = 1
  history: State[] = []
  sample = 0
  rewinding = 0
  force = 1
  radius = 1.65
  distance = 7
  held?: Actor
  selected?: Structure
  pulse = 0
  bending = false
  dragY = 0
  dragX = 0
  traffic = 0
  notify = (_message: string) => {}
  constructor(
    public world: R.World,
    public city: City,
    public pop: Population,
  ) {
    this.player = new Player(world)
    world.step()
  }
  reset() {
    this.city.target = this.city.angle = 0
    this.city.hinge = 1
    this.city.span = 13
    this.city.direction = 1
    this.city.layout()
    for (const s of this.city.active) s.goal = 0
    this.city.animate(0, true)
    this.power = 1
    this.rateIndex = 1
    this.gravMode = 0
    this.gravity = 16
    this.force = 1
    this.radius = 1.65
    this.degrees = 155
    this.down.set(0, -1, 0)
    this.field = undefined
    this.held = undefined
    this.selected = undefined
    this.history = []
    this.rate = 1
    this.clock = 0
    this.sample = this.rewinding = 0
    this.pulse = 0
    this.bending = false
    this.pop.restore(this.pop.initial)
    this.portals.clear()
    this.dust.particles = []
    this.rubble.reset()
    this.distance = 7
    this.player.reset()
    this.world.gravity = this.down.clone().multiplyScalar(this.gravity)
    this.world.step()
    scene.updateMatrixWorld()
  }
  ray(objects = false) {
    const direction = camera.getWorldDirection(new V())
    const ray = new R.Ray(camera.position, direction)
    const hit = this.world.castRayAndGetNormal(
      ray,
      objects ? 75 : 350,
      true,
      R.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      undefined,
      undefined,
      (c) => objects || c.parent()?.isFixed() === true,
    )
    if (!hit) return
    const p = ray.pointAt(hit.timeOfImpact)
    const section = this.city.sections.find((s) => s.body.handle === hit.collider.parent()?.handle)
    const structure = section?.structures.find((s) =>
      s.chunks.some((c) => c.col.handle === hit.collider.handle),
    )
    const parent =
      structure?.chunks.find((c) => c.col.handle === hit.collider.handle)?.mesh ||
      section?.root ||
      this.city.joints.find((j) => j?.body.handle === hit.collider.parent()?.handle)?.root
    const actor = this.pop.actors.find((a) => a.shape.handle === hit.collider.handle)
    return {
      point: new V(p.x, p.y, p.z),
      normal: new V().copy(hit.normal),
      section,
      structure,
      parent,
      actor,
    }
  }
  change(n: number) {
    if (this.held) this.drop(false)
    this.power = n
    this.bending = false
  }
  wheel(up: number) {
    if (this.power === 1) {
      this.degrees = clamp(this.degrees + up * 10, 0, 180)
      if (this.city.target || this.bending) this.city.target = this.degrees
    } else if (this.power === 2) this.gravity = clamp(this.gravity + up * 2, 2, 42)
    else if (this.power === 3) {
      this.rateIndex = clamp(this.rateIndex + up, 0, 4)
      this.time(rates[this.rateIndex])
    } else if (this.power === 4) {
      this.force = clamp(this.force + up * 0.15, 0.2, 2)
      if (this.selected?.goal) this.selected.goal = this.force
    } else if (this.power === 5) this.radius = clamp(this.radius + up * 0.2, 1, 4)
    else if (keys.has('ShiftLeft') && this.held) this.held.resize(this.held.scale + up * 0.12)
    else this.distance = clamp(this.distance + up, 2, 30)
  }
  drop(thrown: boolean) {
    const a = this.held
    if (!a) return
    if (thrown) {
      a.release(camera.getWorldDirection(new V()).multiplyScalar(36).add(this.player.v))
      a.body.setAngvel(new V(2, 1, 0.5), true)
      audio.burst(125, 0.4)
    } else a.anchor('fixed')
    this.held = undefined
  }
  time(rate: number) {
    if (this.rate !== rate) {
      this.pulse = 0.68
      audio.burst(rate < 0 ? 670 : 210, 0.72, 0.29)
    }
    this.rate = rate
  }
  gravityAt(p: T.Vector3) {
    return this.field && p.distanceTo(this.field.p) < 20 ? this.field.d : this.down
  }
  shift(direction: T.Vector3, center?: T.Vector3) {
    if (center) this.field = { d: direction, p: center }
    else {
      // Keep the capsule clear of the curb and street traffic as the floor rotates away.
      if (!this.player.fly && Math.abs(this.down.dot(direction)) < 0.4) {
        this.player.v.addScaledVector(this.down, -11)
        this.player.grounded = false
      }
      this.down.copy(direction)
      this.field = undefined
    }
    for (const a of this.pop.actors) {
      if (a.mode === 'lane' && (!center || a.mesh.position.distanceTo(center) < 20)) {
        a.release(Z.clone().applyQuaternion(this.city.path(a.z).attitude).multiplyScalar(a.speed))
      }
    }
    this.pulse = 1
    audio.burst(83, 1.3, 0.67)
  }
  fracture(s: Structure, p: T.Vector3) {
    this.selected = s
    this.city.split(s, this.force)
    this.rubble.fire(s, p, this.clock)
    this.pulse = 0.76
  }
  click(alt = false) {
    const hit = this.ray(this.power === 6)
    switch (this.power) {
      case 1: {
        const c = this.city
        if (alt) {
          c.target = 0
          this.bending = false
          break
        }
        if (c.angle < 0.2) {
          let nearest = this.city.sections[0]
          for (const s of c.sections)
            if (
              s.root.position.distanceTo(this.player.p) < nearest.root.position.distanceTo(this.player.p)
            )
              nearest = s
          c.direction = camera.getWorldDirection(new V()).z > 0 ? -1 : 1
          const start = nearest.id + c.direction
          c.hinge = clamp(
            hit?.section && Math.abs(hit.section.id - start) < 6 ? hit.section.id : start,
            first,
            last,
          )
          c.span = clamp(c.direction === 1 ? last - c.hinge + 1 : c.hinge - first + 1, 4, 12)
        }
        this.bending = true
        this.dragY = this.degrees
        this.dragX = c.span
        c.target = this.degrees
        audio.burst(67, 3, 0.73)
        audio.burst(320, 2.9, 0.9, hit?.point, true)
        break
      }
      case 2:
        if (alt) {
          this.down.set(0, -1, 0)
          this.field = undefined
          this.pulse = 0.4
        } else if (!this.gravMode) this.shift(this.down.clone().negate())
        else if (hit) this.shift(hit.normal.negate(), this.gravMode === 2 ? hit.point : undefined)
        else this.notify('Aim at a road, roof or wall')
        break
      case 3:
        if (!alt && this.rateIndex === 3) this.rateIndex = 1
        this.time(alt || this.rate === rates[this.rateIndex] ? 1 : rates[this.rateIndex])
        break
      case 4:
        if (alt) {
          for (const s of this.city.active) s.goal = 0
          audio.burst(180, 0.7)
          this.pulse = 0.55
        } else if (hit?.structure) this.fracture(hit.structure, hit.point)
        else this.notify('Aim at a tower or a road beyond the underpass')
        break
      case 5:
        if (alt) this.portals.clear()
        else if (hit?.parent) {
          this.portals.set(hit.point, hit.normal, hit.parent, this.radius)
          audio.burst(385, 0.45, 0.35, hit.point)
          this.pulse = 0.35
        } else this.notify('Aim at a solid surface')
        break
      case 6:
        if (this.held) this.drop(!alt)
        else if (hit?.actor) {
          this.held = hit.actor
          this.held.anchor('held')
          audio.burst(170, 0.26)
        } else this.notify('Aim at a vehicle or traffic cone')
    }
  }
  drag(x: number, y: number) {
    if (!this.bending) return false
    this.dragY = clamp(this.dragY - y * 0.38, 0, 180)
    this.dragX = clamp(this.dragX + x * 0.035, 5, 19)
    this.city.span = this.dragX
    this.city.target = this.degrees = this.dragY
    return true
  }
  key(code: string) {
    if (code === 'KeyF') {
      this.player.fly = !this.player.fly
      this.player.v.setScalar(0)
    }
    if (code === 'KeyR') {
      this.reset()
      this.notify('Environment restored')
    }
    if (this.power === 2 && code === 'KeyE') this.gravMode = (this.gravMode + 1) % 3
    if (this.power === 3 && code === 'KeyE') {
      this.rateIndex = 0
      this.time(-1)
    }
    if (this.held && code === 'KeyX') {
      // Keep the throw path clear even when the long side faces the camera.
      const { mesh, model, scale } = this.held
      const right = X.clone().applyQuaternion(camera.quaternion)
      const local = right.clone().applyQuaternion(mesh.quaternion.clone().invert())
      const width = model.size.dot(local.set(Math.abs(local.x), Math.abs(local.y), Math.abs(local.z)))
      const p = mesh.position.clone().addScaledVector(right, width * scale + 1)
      this.notify(this.pop.duplicate(this.held, p) ? 'Duplicate suspended' : 'Object limit reached')
    }
  }
  record(dt: number) {
    this.sample += dt
    if (this.sample < 1 / 30) return
    this.sample %= 1 / 30
    const c = this.city
    this.history.push({
      time: this.clock,
      actors: this.pop.save(),
      angle: c.angle,
      hinge: c.hinge,
      dir: c.direction,
      span: c.span,
      split: Array.from(c.active, (s) => [s, s.amount]),
    })
    if (this.history.length > 300) this.history.shift()
  }
  rewind(dt: number) {
    this.rewinding += dt
    while (this.rewinding >= 1 / 30) {
      this.rewinding -= 1 / 30
      const state = this.history.pop()
      if (!state) {
        this.rate = 0
        this.notify('Start of recorded time')
        break
      }
      this.held = undefined
      this.clock = state.time
      this.pop.restore(state.actors)
      const c = this.city
      c.target = c.angle = state.angle
      c.direction = state.dir
      c.hinge = state.hinge
      c.span = state.span
      c.layout()
      for (const s of c.active) s.goal = 0
      for (const [s, value] of state.split) c.split(s, value)
      c.animate(0, true)
    }
  }
  advance(dt: number, play = true) {
    const c = this.city,
      actors = this.pop.actors
    this.pulse = Math.max(0, this.pulse - dt * 0.68)
    if (this.rate < 0) this.rewind(dt)
    else {
      const change = c.target - c.angle
      if (Math.abs(change) > 0.001 || c.span !== c.appliedSpan) {
        // Carry the point under the player's feet, including a roof or a
        // lengthening connector. A collapsed joint returns to its seam.
        const support =
          this.player.grounded && !this.player.fly
            ? this.world.castRay(
                new R.Ray(this.player.p, this.gravityAt(this.player.p)),
                1.12,
                true,
                R.QueryFilterFlags.ONLY_FIXED,
              )
            : null
        const id = support?.collider.parent()?.handle
        const joint = id === undefined ? undefined : c.joints.find((j) => j?.body.handle === id)
        const section = joint ?? c.sections.find((s) => s.body.handle === id)
        const local = section?.root.worldToLocal(this.player.p.clone())
        if (local && joint?.length) local.z /= joint.length
        c.angle = Math.abs(change) < 0.03 ? c.target : T.MathUtils.damp(c.angle, c.target, 1.58, dt)
        c.layout()
        if (section && local) {
          if (joint) local.z *= joint.length
          this.player.p.copy(section.root.localToWorld(local))
        }
        this.pulse = Math.max(this.pulse, Math.min(0.28, Math.abs(change) * 0.008))
      }
      c.animate(dt * Math.max(0, this.rate))
    }
    if (this.held) {
      const spin = Number(keys.has('KeyE')) - Number(keys.has('KeyQ'))
      const q = this.held.mesh.quaternion.premultiply(new Q().setFromAxisAngle(Y, spin * dt * 2.5))
      const goal = camera.getWorldDirection(new V()).multiplyScalar(this.distance).add(camera.position)
      this.held.place(this.held.mesh.position.lerp(goal, 1 - Math.exp(-14 * dt)), q)
    }
    const elapsed = dt * Math.max(this.rate, 0)
    this.clock += elapsed
    this.world.gravity = this.down.clone().multiplyScalar(this.gravity)
    for (const a of actors) {
      if (a.mode === 'lane') {
        a.drive(c, elapsed)
        if (this.field && this.rate > 0 && this.field.p.distanceTo(a.mesh.position) < 20)
          a.release(Z.clone().applyQuaternion(c.path(a.z).attitude).multiplyScalar(a.speed))
      }
      if (a.mode === 'loose' && this.rate > 0) {
        const d = this.gravityAt(a.mesh.position)
        if (d !== this.down)
          a.body.applyImpulse(
            d
              .clone()
              .sub(this.down)
              .multiplyScalar(this.gravity * elapsed * a.body.mass()),
            true,
          )
        if (a.mesh.position.length() > 1300) a.anchor('fixed')
      }
    }
    // Refresh broad phase even at zero time so moving architecture still collides.
    const steps = Math.max(1, Math.ceil(elapsed * 60))
    const frozen =
      elapsed === 0
        ? actors.filter((a) => a.mode === 'loose').map((a) => ({ a, state: a.snapshot() }))
        : []
    for (const { a } of frozen) a.anchor('fixed')
    this.world.timestep = elapsed ? elapsed / steps : 1 / 60
    for (let i = 0; i < steps; i++) this.world.step()
    for (const { a, state } of frozen) a.restore(state)
    for (const a of actors) {
      if (a.mode === 'loose' && this.rate > 0) a.sync()
      if (this.portals.linked && this.rate > 0 && (a.mode === 'lane' || a.mode === 'loose')) {
        a.cooldown -= dt
        const v =
          a.mode === 'lane'
            ? Z.clone().applyQuaternion(c.path(a.z).attitude).multiplyScalar(a.speed)
            : new V().copy(a.body.linvel())
        const trip =
          a.cooldown < 0 && this.portals.transfer(a.mesh.position, v, a.model.size.z * a.scale * 0.5)
        if (trip) {
          a.release(trip.velocity)
          a.place(trip.point, a.mesh.quaternion.premultiply(trip.turn))
          a.cooldown = 0.45
          audio.burst(540, 0.45, 0.2, trip.point)
        }
      }
    }
    if (this.rate > 0) this.record(dt)
    if (play) {
      const trip = this.player.move(dt, this.gravityAt(this.player.p), this.gravity, this.portals)
      if (trip) this.pulse = 1
      if (this.player.p.length() > 1050 || this.player.p.y < -100) {
        this.player.reset()
        this.down.set(0, -1, 0)
        this.notify('Returned to the avenue')
      }
    }
    this.dust.draw(this.clock)
    this.rubble.draw(c.active, this.clock, this.rate > 0)
    if (this.rate > 0 && (this.traffic -= dt) < 0) {
      this.traffic = 1.4 + rand() * 2
      const near = actors.find((a) => a.speed && a.mesh.position.distanceTo(camera.position) < 35)
      if (near) audio.burst(112, 2, 0.15, near.mesh.position)
    }
  }
}
