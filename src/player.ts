import R from '@dimforge/rapier3d-compat'
import { V, Q, X, Y, Z } from './art'
import { camera } from './render'
import { audio } from './audio'
import { Portals } from './portals'
import type { Vector3 } from 'three'
export const keys = new Set<string>()
export class Player {
  p = new V()
  v = new V()
  base = new Q()
  pitch = 0
  fly = false
  grounded = false
  eye = 0.74
  collider: R.Collider
  motor: R.KinematicCharacterController
  stride = 0
  cooldown = 0
  short = false
  constructor(world: R.World) {
    this.motor = world.createCharacterController(0.025)
    this.motor.enableAutostep(0.31, 0.24, false)
    this.motor.enableSnapToGround(0.22)
    this.collider = world.createCollider(R.ColliderDesc.capsule(0.56, 0.34).setSensor(true))
    this.reset()
  }
  reset() {
    this.p.set(0.48, 0.96, 8)
    this.v.set(0, 0, 0)
    this.base.identity()
    this.pitch = 0.072
    this.fly = false
    this.eye = 0.74
    this.grounded = false
    this.cooldown = 0
    keys.clear()
    this.view()
  }
  look(dx: number, dy: number) {
    this.base.multiply(new Q().setFromAxisAngle(Y, -dx))
    this.pitch = Math.max(-1.54, Math.min(1.54, this.pitch - dy))
    this.view()
  }
  view() {
    camera.position.copy(this.p).addScaledVector(Y.clone().applyQuaternion(this.base), this.eye)
    camera.quaternion.copy(this.base).multiply(new Q().setFromAxisAngle(X, this.pitch))
    camera.updateMatrixWorld()
  }
  move(dt: number, down: Vector3, strength: number, portals: Portals) {
    const up = Y.clone().applyQuaternion(this.base)
    const turn = new Q().setFromUnitVectors(up, down.clone().negate())
    if (Math.abs(turn.w) < 0.00001) turn.setFromAxisAngle(Z.clone().applyQuaternion(this.base), Math.PI)
    this.base.premultiply(new Q().slerp(turn, 1 - Math.exp(-5 * dt))).normalize()
    up.copy(Y).applyQuaternion(this.base)
    const key = (k: string) => Number(keys.has(k)),
      sprint = key('ShiftLeft') || key('ShiftRight')
    const crouch = !!(key('KeyC') || key('ControlLeft'))
    const walk = Z.clone()
      .applyQuaternion(this.fly ? camera.quaternion : this.base)
      .multiplyScalar(key('KeyS') - key('KeyW'))
      .addScaledVector(X.clone().applyQuaternion(this.base), key('KeyD') - key('KeyA'))
    if (this.fly) walk.addScaledVector(up, key('Space') - Number(crouch))
    walk.normalize().multiplyScalar(this.fly ? (sprint ? 50 : 16) : sprint ? 11 : crouch ? 2.6 : 5.8)
    if (this.fly) this.v.lerp(walk, 1 - Math.exp(-12 * dt))
    else {
      const vert = this.v.dot(down)
      this.v.addScaledVector(down, -vert).lerp(walk, 1 - Math.exp(-(this.grounded ? 19 : 4) * dt))
      this.v.addScaledVector(
        down,
        this.grounded && key('Space') ? -8 : Math.min(48, vert + strength * dt),
      )
    }
    const small = crouch && !this.fly
    if (this.short !== small) {
      this.short = small
      this.collider.setHalfHeight(small ? 0.26 : 0.56)
      this.p.addScaledVector(up, small ? -0.3 : 0.3)
    }
    this.eye += ((small ? 0.4 : 0.74) - this.eye) * (1 - Math.exp(-11 * dt))
    this.collider.setTranslation(this.p)
    this.collider.setRotation(this.base)
    this.motor.setUp(up)
    this.motor.computeColliderMovement(
      this.collider,
      this.v.clone().multiplyScalar(dt),
      R.QueryFilterFlags.EXCLUDE_SENSORS,
    )
    const delta = this.motor.computedMovement()
    this.p.add(delta)
    this.grounded = this.motor.computedGrounded()
    const incoming = this.v.clone()
    if (!this.fly && this.grounded) {
      if (this.v.dot(down) > 0) this.v.addScaledVector(down, -this.v.dot(down))
      this.stride += Math.hypot(delta.x, delta.y, delta.z)
      if (this.stride > 2.3) {
        audio.burst(this.p.y > 2 ? 650 : 360, 0.16, 0.45, undefined, true)
        this.stride = 0
      }
    }
    this.cooldown -= dt
    const trip = this.cooldown < 0 && portals.transfer(this.p, incoming, this.short ? 0.61 : 0.91)
    if (trip) {
      this.p.copy(trip.point)
      this.v.copy(trip.velocity)
      this.base.premultiply(trip.turn)
      this.cooldown = 0.35
      audio.burst(480, 0.65, 0.22)
    }
    this.view()
    return trip
  }
}
