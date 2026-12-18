import * as T from 'three'
import { vehicle } from './vehicles'
import { Walkers, type pedestrians } from './people'
import R from '@dimforge/rapier3d-compat'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { V, Q, Y, rand, pick } from './art'
import { City } from './city'

export async function models() {
  const loader = new GLTFLoader()
  return Promise.all(
    ['taxi', 'sedan', 'van', 'estate', 'coupe', 'cone'].map(async (name, i) => {
      if (i !== 5) return vehicle(i)
      const { scene } = await loader.loadAsync('/cars/' + name + '.glb')
      const parts: T.BufferGeometry[] = []
      let mat!: T.MeshStandardMaterial
      scene.updateMatrixWorld()
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          parts.push(o.geometry.clone().applyMatrix4(o.matrixWorld))
          mat = o.material
        }
      })
      const g = mergeGeometries(parts)
      g.center()
      g.computeBoundingBox()
      const size = g.boundingBox!.getSize(new V()),
        scale = 0.51 / size.z
      size.multiplyScalar(scale)
      g.scale(scale, scale, scale)
      mat.side = T.FrontSide
      mat.metalness = 0
      mat.roughness = 0.38
      mat.envMapIntensity = 0.55
      return { g, mat, size, distant: g, cabin: undefined, radius: 1, kind: i }
    }),
  )
}
type Model = Awaited<ReturnType<typeof models>>[number]
type Mode = 'lane' | 'loose' | 'held' | 'fixed'
const vec = (v: R.Vector) => new V(v.x, v.y, v.z)
const quat = (q: R.Rotation) => new Q(q.x, q.y, q.z, q.w)
export class Actor {
  mesh: T.Mesh
  cabin?: T.Mesh
  body: R.RigidBody
  shape: R.Collider
  mode: Mode = 'lane'
  scale = 1
  cooldown = 0
  constructor(
    world: R.World,
    scene: T.Scene,
    public model: Model,
    public x: number,
    public z: number,
    public speed: number,
  ) {
    let paint = model.mat
    if (model.g.hasAttribute('axle')) {
      paint = model.mat.clone()
      paint.onBeforeCompile = model.mat.onBeforeCompile
      paint.userData.roll = { value: 0 }
      if (model.kind === 1 || model.kind === 3 || model.kind === 4) {
        const palette = [0xaeb5bd, 0x293945, 0x71252a, 0x314b6b, 0xd0cbbf, 0x24322d, 0x4c5155]
        paint.userData.color = palette[Math.abs(Math.round(z * 11)) % palette.length]
      }
    }
    this.mesh = new T.Mesh(model.g, paint)
    if (model.cabin) {
      this.cabin = model.cabin.clone()
      this.mesh.add(this.cabin)
    }
    scene.add(this.mesh)
    this.mesh.castShadow = true
    this.mesh.receiveShadow = true
    this.body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setCcdEnabled(true))
    const h = model.size.clone().multiplyScalar(0.5)
    this.shape = world.createCollider(
      R.ColliderDesc.cuboid(h.x, h.y, h.z).setRestitution(0.22).setFriction(0.65),
      this.body,
    )
  }
  resize(s: number) {
    this.scale = T.MathUtils.clamp(s, 0.35, 3)
    this.mesh.scale.setScalar(this.scale)
    this.shape.setHalfExtents(this.model.size.clone().multiplyScalar(this.scale * 0.5))
  }
  place(p: T.Vector3, q: T.Quaternion) {
    this.mesh.position.copy(p)
    this.mesh.quaternion.copy(q)
    this.body.setTranslation(p, true)
    this.body.setRotation(q, true)
    if (this.body.isKinematic()) {
      this.body.setNextKinematicTranslation(p)
      this.body.setNextKinematicRotation(q)
    }
  }
  release(velocity: T.Vector3) {
    this.mode = 'loose'
    this.body.setBodyType(R.RigidBodyType.Dynamic, true)
    this.body.setLinvel(velocity, true)
    this.body.setAngvel(new V(), true)
  }
  anchor(mode: Mode) {
    this.mode = mode
    this.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
    this.place(this.mesh.position, this.mesh.quaternion)
  }
  drive(city: City, dt: number) {
    const prior = city.at(this.z)
    const gap =
      city.joints[prior.id - city.sections[0].id + (this.z + prior.id * 32 < 0 ? 1 : 0)]?.length ||
      0
    this.z += (dt * this.speed) / (1 + gap / 32)
    const wheel = (this.mesh.material as T.Material).userData.roll
    if (wheel) wheel.value = (this.z * Math.sign(this.speed)) / this.model.radius
    if (this.z > 160) this.z -= 840
    if (this.z < -680) this.z += 840
    const section = city.at(this.z)
    const { root, localZ, attitude } = city.path(this.z)
    const p = new V(this.x, this.model.size.y * 0.5 + 0.027, localZ)
    const q = new Q().setFromAxisAngle(Y, this.speed < 0 ? Math.PI : 0)
    const slab = section.structures[0]
    if (root === section.root && slab.road && slab.amount) {
      const c = slab.chunks[0]
      p.sub(c.base).applyQuaternion(c.mesh.quaternion).add(c.mesh.position)
      q.premultiply(c.mesh.quaternion)
    }
    this.place(p.applyQuaternion(root.quaternion).add(root.position), q.premultiply(attitude))
  }
  snapshot() {
    return {
      p: this.mesh.position.clone(),
      q: this.mesh.quaternion.clone(),
      v: vec(this.body.linvel()),
      w: vec(this.body.angvel()),
      mode: this.mode,
      z: this.z,
      scale: this.scale,
    }
  }
  restore(s: ReturnType<Actor['snapshot']>) {
    if (s.mode === 'loose') this.release(s.v)
    else this.anchor(s.mode === 'held' ? 'fixed' : s.mode)
    this.body.setAngvel(s.w, true)
    this.z = s.z
    if (this.scale !== s.scale) this.resize(s.scale)
    this.place(s.p, s.q)
  }
  sync() {
    this.mesh.position.copy(vec(this.body.translation()))
    this.mesh.quaternion.copy(quat(this.body.rotation()))
  }
}
function contactShadows() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const c = canvas.getContext('2d')!,
    g = c.createRadialGradient(32, 32, 2, 32, 32, 32)
  g.addColorStop(0, '#070809ef')
  g.addColorStop(0.58, '#070809b8')
  g.addColorStop(1, '#07080900')
  c.fillStyle = g
  c.fillRect(0, 0, 64, 64)
  const m = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(canvas),
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    }),
    120,
  )
  m.frustumCulled = false
  return m
}
export class Population {
  shadows = contactShadows()
  contacts(position: T.Vector3, quality: number) {
    const tmp = new T.Object3D()
    let index = 0
    for (const a of this.actors) {
      const distanceSq = a.mesh.position.distanceToSquared(position)
      a.mesh.visible = distanceSq < [94, 166, 246][quality] ** 2
      const close = distanceSq < [13, 25, 41][quality] ** 2 * a.scale * a.scale || a.mode === 'held'
      a.mesh.geometry = close ? a.model.g : a.model.distant
      if (a.cabin) a.cabin.visible = close
      if (!a.mesh.visible || a.mode !== 'lane') continue
      const size = a.model.size
      tmp.quaternion.copy(a.mesh.quaternion)
      tmp.position
        .set(0, -size.y * 0.5 + 0.003, 0)
        .applyQuaternion(tmp.quaternion)
        .add(a.mesh.position)
      tmp.scale.set(size.x * 1.9, 1, size.z * 1.45)
      tmp.updateMatrix()
      this.shadows.setMatrixAt(index++, tmp.matrix)
    }
    this.shadows.count = index
    this.shadows.instanceMatrix.needsUpdate = true
  }
  actors: Actor[] = []
  walkers: Walkers
  initial: ReturnType<Actor['snapshot']>[]
  constructor(
    public scene: T.Scene,
    public world: R.World,
    public city: City,
    models: Model[],
    people: Awaited<ReturnType<typeof pedestrians>>,
  ) {
    this.walkers = new Walkers(scene, people)
    scene.add(this.shadows)
    for (let i = 0; i < 72; i++) {
      const lane = i % 4,
        dir = lane < 2 ? 1 : -1
      const z =
        i < 4 ? [-23, -44, -14, -30][i] : Math.floor(i / 4) * -46 - rand() * 20 + (i > 55 ? 831 : 0)
      this.actors.push(
        new Actor(
          world,
          scene,
          models[i < 4 ? [4, 0, 1, 3][i] : pick([0, 1, 1, 2, 3, 4])],
          -dir * (lane % 2 === 0 ? 2.28 : 6.22),
          z,
          dir * (lane % 2 ? 7 : 10),
        ),
      )
    }
    for (let i = 0; i < 13; i++)
      this.actors.push(
        new Actor(
          world,
          scene,
          models[5],
          i < 5 ? 7.8 : -7.8,
          i < 5 ? 9 - i * 3 : -20 - (i - 5) * 4,
          0,
        ),
      )
    for (const a of this.actors) a.drive(city, 0)
    this.initial = this.save()
  }
  removeAfter(n: number) {
    for (const a of this.actors.splice(n)) {
      this.scene.remove(a.mesh)
      if (a.mesh.material !== a.model.mat) (a.mesh.material as T.Material).dispose()
      this.world.removeRigidBody(a.body)
    }
  }
  duplicate(a: Actor, p: T.Vector3) {
    if (this.actors.length >= 120) return false
    const copy = new Actor(this.world, this.scene, a.model, 0, 0, 0)
    if (copy.cabin)
      (copy.mesh.material as T.Material).userData.color = (
        a.mesh.material as T.Material
      ).userData.color
    this.actors.push(copy)
    copy.anchor('fixed')
    copy.resize(a.scale)
    copy.place(p, a.mesh.quaternion)
    return true
  }
  save() {
    return this.actors.map((a) => a.snapshot())
  }
  restore(data: ReturnType<Population['save']>) {
    this.removeAfter(data.length)
    data.forEach((s, i) => this.actors[i].restore(s))
  }
}
