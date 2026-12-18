import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { V, X, Batch, simple } from './art'

// Rotate around the roof line instead of the asphalt. The ends of the
// resulting road gap lie on the same circle. Its chord is a short additional
// stretch of street, with its own frame for traffic, raycasts and the player.
// Reserve headroom for separated floors, including rooftop antennae.
export const pivotHeight = 136
const asphalt = new T.PlaneGeometry(176, 1).rotateX(-Math.PI / 2)
const curb = new Batch()
curb.box(0, -0.38, 0, 660, 0.7, 1, 0x52575a)
for (const x of [-56, 0, 56])
  for (const side of [-1, 1]) {
    curb.box(x + side * 10.91, 0.01, 0, 4.22, 0.28, 1, 0xd5d2c9, 13)
    curb.box(x + side * 8.3, 0.011, 0, 0.13, 0.016, 1, 0xdcd7c6)
    curb.box(x + side * 0.14, 0.011, 0, 0.105, 0.017, 1, 0xe5a22b)
    for (let i = -2; i <= 2; i++)
      curb.box(x + side * 4.25, 0.011, i * 0.2, 0.135, 0.016, 0.086, 0xdcd7c6)
  }
const trim = curb.geo()
export class Hinge {
  root = new T.Group()
  geometry = new T.Group()
  length = 0
  body: R.RigidBody
  private shapes: { c: R.Collider; size: T.Vector3 }[] = []
  constructor(world: R.World, scene: T.Scene, street: T.Material) {
    this.body = world.createRigidBody(R.RigidBodyDesc.fixed())
    const add = (x: number, y: number, w: number, h: number) => {
      const c = world.createCollider(R.ColliderDesc.cuboid(w, h, 0.5).setTranslation(x, y, 0), this.body)
      this.shapes.push({ c, size: new V(w, h, 0.5) })
    }
    add(0, -0.35, 88, 0.35)
    for (const x of [-56, 0, 56]) for (const side of [-1, 1]) add(x + side * 10.91, 0, 2.11, 0.15)
    const road = new T.Mesh(asphalt, street)
    road.receiveShadow = true
    this.geometry.add(road, new T.Mesh(trim, simple))
    this.root.add(this.geometry)
    scene.add(this.root)
    this.body.setEnabled(false)
    this.root.visible = false
  }
  connect(anchor: T.Vector3, from: number, to: number, d: number) {
    const len = 2 * pivotHeight * Math.sin(Math.abs(to - from) * 0.5)
    if (len < 0.00001) {
      if (this.length) {
        this.body.setEnabled(false)
        this.root.position.copy(anchor)
        this.root.quaternion.setFromAxisAngle(X, to)
      }
      this.length = 0
      this.root.visible = false
      return
    }
    if (!this.length) this.body.setEnabled(true)
    this.root.visible = true
    const q = this.root.quaternion.setFromAxisAngle(X, (from + to) * 0.5)
    const delta = new V(0, 0, -d * len).applyQuaternion(q)
    this.root.position.copy(anchor).addScaledVector(delta, 0.5)
    anchor.add(delta)
    this.body.setRotation(q, false)
    this.body.setTranslation(this.root.position, false)
    if (Math.abs(len - this.length) > 0.000001) {
      this.geometry.scale.z = len
      for (const { c, size } of this.shapes) {
        size.z = len * 0.5
        c.setHalfExtents(size)
      }
    }
    this.length = len
  }
}
