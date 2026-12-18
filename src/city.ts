import * as T from 'three'
import { progress, pose } from './fracture'
import { Hinge } from './hinge'
import { frontage, furniture } from './streetscape'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import R from '@dimforge/rapier3d-compat'
import { Batch, V, Q, X, pick, rand, simple, solid, trees, urban } from './art'
export const first = -5,
  last = 22,
  step = 32
const width = 176,
  asphalt = strip(0, 17.6),
  wings = mergeGeometries([strip(-48.4, 79.2), strip(48.4, 79.2)])
function strip(x: number, w: number) {
  const plane = new T.PlaneGeometry(w, step).rotateX(-Math.PI / 2)
  const uv = plane.attributes.uv
  for (let i = 0; i < 4; i++) uv.setX(i, 0.5 + (x + (uv.getX(i) - 0.5) * w) / width)
  return plane.translate(x, 0, 0)
}
type Chunk = {
  mesh: T.Object3D
  col: R.Collider
  base: T.Vector3
  offset: T.Vector3
  bounds: T.Box3
  twist: T.Quaternion
  gap: number
}
export type Structure = {
  section: Section
  center: T.Vector3
  chunks: Chunk[]
  amount: number
  goal: number
  speed: number
  road: boolean
}
export class Section {
  root = new T.Group()
  body: R.RigidBody
  structures: Structure[] = []
  detail = new T.Group()
  far = new T.Group()
  merged: T.Mesh
  skyline = new T.Group()
  foliage: T.Object3D
  surfaces: T.Mesh[] = []
  markings: T.Mesh
  pavement: T.Mesh
  fittings: T.Mesh
  constructor(
    public id: number,
    world: R.World,
    street: T.Material,
    scene: T.Scene,
  ) {
    const group = this.root
    scene.add(group)
    group.add(this.detail, this.far, this.skyline)
    this.body = world.createRigidBody(R.RigidBodyDesc.fixed())
    const block = (x: number, y: number, z: number, w: number, h: number, d: number, angle = 0) => {
      const shape = R.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z)
      if (angle) shape.setRotation(new Q().setFromAxisAngle(X, angle))
      return world.createCollider(shape, this.body)
    }
    const structure = (x: number, y: number, z: number, road = false) => {
      const s: Structure = {
        section: this,
        center: new V(x, y, z),
        chunks: [],
        amount: 0,
        goal: 0,
        speed: 0,
        road,
      }
      this.structures.push(s)
      return s
    }
    function chunk(
      s: Structure,
      mesh: T.Object3D,
      col: R.Collider,
      x: number,
      y: number,
      z: number,
    ) {
      const base = new V(x, y, z),
        n = s.chunks.length
      mesh.position.copy(base)
      mesh.userData.structure = s
      const bounds = new T.Box3()
      if (!s.road) {
        const geom = (mesh as T.Mesh).geometry
        geom.computeBoundingBox()
        bounds.copy(geom.boundingBox!)
      }
      const seed = s.center.x * 0.7 + id * 7.51 + n * 4.3
      s.chunks.push({
        mesh,
        base,
        col,
        bounds,
        gap: 0,
        offset: new V(4.5 * Math.cos(seed), 0, 5.6 * Math.sin(seed)),
        twist: new Q().setFromEuler(
          new T.Euler(0.088 * Math.sin(seed), 0.35 * Math.cos(seed * 1.8), 0.13 * Math.cos(seed)),
        ),
      })
    }
    const tunnel = id === 0,
      cross = id % 2 !== 0
    const b = new Batch(),
      paint = new Batch(),
      detail = new Batch(),
      distant = new Batch(),
      spots: number[][] = []
    const road = new T.Group()
    group.add(road)
    if (!tunnel) {
      const ground = new T.Mesh(asphalt, street)
      this.surfaces.push(ground)
      ground.receiveShadow = true
      road.add(ground)
      ground.position.y = 0.35
      const outside = new T.Mesh(wings, street)
      this.surfaces.push(outside)
      outside.receiveShadow = true
      group.add(outside)
      for (const side of [-1, 1]) block(side * 48.4, -0.35, 0, 79.2, 0.7, step)
      paint.box(0, -0.375, 0, 17.58, 0.645, 31.98, 0x565551)
      chunk(structure(0, 0, 0, true), road, block(0, -0.35, 0, 17.6, 0.7, 31.98), 0, -0.35, 0)
    } else {
      // Twin ramps to a pedestrian passage beneath the central avenue
      for (const [x, w] of [
        [0, 18],
        [-50, 76],
        [50, 76],
      ]) {
        const g = new T.PlaneGeometry(w, 32).rotateX(-Math.PI / 2)
        const uv = g.attributes.uv
        for (let i = 0; i < 4; i++) uv.setX(i, 0.5 + (x + (uv.getX(i) - 0.5) * w) / width)
        const m = new T.Mesh(g, street)
        this.surfaces.push(m)
        m.position.x = x
        road.add(m)
        m.receiveShadow = true
        block(x, -0.35, 0, w, 0.7, 32)
      }
      b.box(0, -4.4, 0, 24, 0.4, 32, 0x999999, 13)
      block(0, -4.4, 0, 24, 0.4, 32)
      for (const side of [-1, 1]) {
        const x = 10.5 * side
        b.box(0, -2, side * 15.8, 24, 4, 0.4, 0x99958b)
        block(0, -2, side * 15.8, 24, 4, 0.4)
        b.box(x + side * 1.55, -2, 0, 0.2, 4.4, 32, 0x606368)
        block(x + side * 1.55, -2, 0, 0.2, 4.4, 32)
        b.box(x, -2.16, 4, 3, 0.22, 14.68, 0x96938b, 13, 0, -0.302)
        block(x, -2.16, 4, 3, 0.22, 14.68, -0.302)
        for (const dx of [-1.46, 1.46]) {
          b.box(x + dx, 0.15, -2.5, 0.18, 0.38, 26.8, 0x53595c)
          for (const y of [0.56, 0.96]) b.box(x + dx, y, -2.5, 0.07, 0.075, 26.8, 0x4b5355)
          for (let j = -15; j <= 11; j += 2) b.box(x + dx, 0.6, j, 0.08, 0.82, 0.08, 0x495254)
          block(x + dx, 0.45, -2.5, 0.12, 1.05, 26.8)
        }
        b.box(x, 1.65, -15.1, 2.9, 0.66, 0.19, 0xffffff, 14)
        b.box(x, 0.02, 13.5, 3, 0.18, 5, 0xffffff, 13)
        block(x, 0, 13.5, 3, 0.2, 5)
      }
      b.box(0, -0.73, 0, 18, 0.12, 32, 0x555557)
      for (let x = -7; x < 9; x += 4) b.box(x, -0.83, -8, 0.35, 0.1, 6, 0xffffe3)
    }
    const white = 0xdcd7c6,
      steel = 0x343739,
      amber = 0xf7aa18
    const lane = (x: number, w: number, z: number, d: number, col = white) =>
      (Math.abs(x) < 8.8 ? paint : b).box(x, 0.012, z, w, 0.017, d, col)
    for (const s of [-1, 1]) {
      const len = cross ? 14 : 32,
        z0 = cross ? 9 : 0
      for (const cx of [-56, 0, 56]) {
        lane(cx + s * 0.14, 0.105, z0, len, amber)
        lane(cx + s * 8.3, 0.13, z0, len)
        for (let z = cross ? 6 : -12; z < 16; z += 8) lane(cx + s * 4.25, 0.14, z, 3.65)
        if (cross) {
          for (let n = 0; n < 10; n++) lane(cx + s * (0.48 + 0.86 * n), 0.48, 4, 2.9)
          lane(cx + s * 4.25, 8.3, 6.1, 0.35)
        }
        if (cx !== 0 || !tunnel) {
          b.box(cx + s * 10.91, -0.025, z0, 4.22, 0.36, len, 0xf6f4ec, 13)
          block(cx + s * 10.91, 0, z0, 4.22, 0.3, len)
          b.box(cx + s * 8.88, 0.11, z0, 0.24, 0.16, len, 0xcdc8bd)
        }
      }
      if (cross) {
        for (let i = 0; i < 2; i++)
          b.box(s * 28, 0.012, -7 + (i - 0.5) * 0.3, 38, 0.018, 0.105, amber)
        for (let j = 0; j < 18; j++) b.box(s * 11, 0.012, -14.9 + j * 0.92, 3, 0.018, 0.52, white)
      }
      const x = s * 9.48,
        z = cross ? 3 : 13
      const bar = (x: number, y: number, w: number, h: number, d: number, col = steel, dz = 0) =>
        detail.box(x, y, z + dz, w, h, d, col)
      bar(x, 4.2, 0.16, 8.4, 0.16)
      bar(x, 0.45, 0.35, 0.91, 0.35)
      bar(x - s * 1.35, 8.3, 2.85, 0.14, 0.14)
      bar(x - s * 3, 8.23, 1.14, 0.19, 0.45, 0x6c7379)
      bar(x - s * 3, 8.12, 0.99, 0.04, 0.39, 0xfff5cf)
      if (cross) {
        bar(x - s * 3.8, 6, 7.8, 0.115, 0.115)
        detail.box(x - s * 1.57, 5.49, z, 2.57, 0.66, 0.13, 0xffffff, 14)
        for (const u of [2.15, 5.8]) {
          bar(s * u, 5.12, 0.56, 1.7, 0.47, amber)
          for (const side of [-1, 1]) {
            bar(s * u, 5.12, 0.47, 1.58, 0.05, 0x242426, side * 0.25)
            for (let j = 0; j < 3; j++) {
              bar(
                s * u,
                5.63 - j * 0.5,
                0.29,
                0.29,
                0.05,
                j === ((id + s) % 4 === 0 ? 0 : 2) ? (j === 0 ? 0xff200a : 0x13ff97) : 0x161a1c,
                side * 0.29,
              )
              bar(s * u, 5.84 - j * 0.5, 0.39, 0.04, 0.29, steel, side * 0.41)
            }
          }
        }
      }
      if (!tunnel) {
        furniture(detail, s, cross)
        for (const zt of cross ? [12] : [-10, 5]) spots.push([s * 9.93, zt])
      }
      for (const col of [0, 1, 2]) {
        const w = col === 2 ? 18 : 15 + rand() * 3.75,
          d = len - (cross ? 1.2 : 4.4),
          x0 = s * ([13, 33.5, 69][col] + w / 2)
        const count = Math.floor(1 + rand() * (col === 0 ? 3 : 5)),
          height = 5 + count * 18
        const style = pick([0, 1, 2, 3, 4, 5, 6, 7, 8])
        const tower = structure(x0, height / 2, z0)
        const slices = count * 2
        for (let j = 0; j <= slices; j++) {
          const h = j === 0 ? 5 : 9,
            y = j === 0 ? 2.5 : 5 + (j - 0.5) * 9
          const cut = count > 1 && j >= slices - 1 ? 2.3 : 0,
            wx = w - cut * 2,
            dz = d - cut * 2
          const a = new Batch()
          a.box(0, 0, 0, wx, h, dz, 0xffffff, j === 0 ? 9 + Math.floor(rand() * 4) : style)
          if (j > 0) {
            // Preserve full-height window proportions across each pair of cuts.
            for (let k = 1; k < 48; k += 2) {
              if (k >= 17 && k < 33) continue
              const row = Math.floor(a.uv[k] * 4)
              a.uv[k] = row * 0.25 + (a.uv[k] - row * 0.25) * 0.5 + (j % 2 === 0 ? 0.125 : 0)
            }
          }
          const rim = j % 2 === 0 ? pick([0x777974, 0x45494d, 0x9f9d98]) : 0x626968
          if (j === 0) {
            if (col === 0) frontage(a, s, w, d)
            a.box(0, 2.32, 0, w + 0.65, 0.34, d + 0.65, steel)
            a.box(0, 1.12, 0, w + 1.5, 0.24, d + 0.7, rim)
            for (let r = -1; r <= 1; r++)
              a.box((-s * w) / 2, 0, r * (d / 2 - 0.26), 0.62, 5, 0.52, 0xa9a497)
          } else {
            // Narrow sill returns catch hard sunlight on the street frontage.
            // Keep them within the existing rim so fracture clearance is unchanged.
            if (col === 0 && style !== 0 && style !== 7) {
              for (const sill of [-1.52, 1.48]) {
                a.box((-s * wx) / 2, sill, 0, 0.24, 0.098, dz, 0x767776)
                a.box(0, sill, dz / 2, wx, 0.098, 0.24, 0x787974)
              }
            }
            if (style % 3 !== 0 || j === slices) a.box(0, 4.39, 0, wx + 0.25, 0.22, dz + 0.25, rim)
            if (style % 2 === 0 && col === 0)
              for (let r = 0; r <= 6; r++) {
                a.box(
                  -s * wx * 0.5,
                  0,
                  (r / 6 - 0.5) * dz,
                  0.39,
                  9,
                  0.185,
                  style === 4 ? 0xcac4b7 : 0x485058,
                )
                a.box((r / 6 - 0.5) * wx, 0, dz * 0.5, 0.18, 9, 0.32, rim)
              }
            if (j === slices) {
              a.box(0, 5.5, 0, wx * 0.58, 2, dz * 0.6, 0x6e7172)
              for (let k = 0; k < 4; k++) a.box(2 * k - 3, 7, 0, 1.72, 1, 3, 0xb5b3ad)
              if (rand() < 0.41) a.box(1, 10.5, 1, 0.16, 12, 0.16, steel)
            }
          }
          // Recessed rooftop plant, vents and parapets are part of the moving cap.
          if (j === slices) {
            for (const sign of [-1, 1]) {
              a.box(sign * (wx / 2 - 0.13), 4.79, 0, 0.24, 0.58, dz, 0x737777)
              a.box(0, 4.79, sign * (dz / 2 - 0.13), wx, 0.58, 0.24, 0x747879)
            }
            for (let k = 0; k < 4; k++) a.box(2 * k - 3, 7.53, 0, 1.45, 0.06, 2.63, 0x485056)
          }
          chunk(tower, a.mesh(group), block(x0, y, z0, wx, h, dz), x0, y, z0)
        }
        for (let j = 0; j < count; j++) {
          const cut = j === count - 1 && count > 1 ? 4.6 : 0
          distant.box(x0, 14 + j * 18, z0, w - cut, 18, d - cut, 0xffffff, style)
        }
        distant.box(x0, 2.5, z0, w, 5, d, 0x626568)
        distant.box(x0, height + 1, z0, w * 0.43, 2, d * 0.42, 0x656971)
        distant.box(x0 + 1, height + 2.55, z0, w * 0.24, 1.11, d * 0.23, 0x939791)
      }
    }
    const lines = (this.markings = paint.mesh(road, solid, false))
    lines.position.y = tunnel ? 0 : 0.35
    this.pavement = b.mesh(group)
    this.foliage = trees(this.detail, detail, spots)
    this.fittings = detail.mesh(this.detail)
    distant.mesh(this.far, simple, false)
    // Intact sections render as one merged buffer. During fracture we switch back
    // to the source pieces without changing the collision identifiers.
    const parts = this.structures
      .filter((t) => !t.road)
      .flatMap((t) => t.chunks)
      .map((c) => {
        const g = (c.mesh as T.Mesh).geometry.clone()
        return g.translate(c.base.x, c.base.y, c.base.z)
      })
    this.merged = new T.Mesh(mergeGeometries(parts), urban)
    this.merged.castShadow = this.merged.receiveShadow = true
    group.add(this.merged)
    const skyline = new Batch()
    for (const side of [-1, 1])
      for (let i = 0; i < 7; i++) {
        const x = side * (108 + i * 33),
          n = (Math.abs(id * 79 + i * 67 + side * 41 + id * i * 13) % 8) + 1
        const floors = 1 + Math.floor(n * 0.55)
        const w = 17 + ((n * 13 + i) % 11),
          depth = 18 + ((n * 9 + i) % 12)
        for (let j = 0; j < floors; j++) {
          const cut = j === floors - 1 ? (n % 3) * 2.7 : 0
          skyline.box(x, 10 + 20 * j, 0, w - cut, 20, depth - cut, 0xd5d5d3, (n + i) % 9)
        }
        skyline.box(x, 20 * floors + 1.1, 0, 10, 2.2, 10, 0x606468)
        skyline.box(x + 1, 20 * floors + 2.9, -1, 6, 1.42, 4, 0x838681)
      }
    for (const side of [-1, 1]) skyline.box(side * 211, -1.5, 0, 246, 1.2, 32, 0x727678)
    skyline.mesh(this.skyline, simple, false)
  }
  update(angle: number, start: T.Vector3) {
    const q = this.root.quaternion.setFromAxisAngle(X, angle)
    const end = new V(0, 0, -step).applyQuaternion(q)
    this.root.position.copy(start).addScaledVector(end, 0.5)
    this.body.setTranslation(this.root.position, false)
    this.body.setRotation(q, false)
    return start.add(end)
  }
}
export class City {
  fastStreet: T.MeshLambertMaterial
  street: T.Material
  lastQuality = -1
  sections: Section[] = []
  // Indexed by the section on the negative-Z side of each joint.
  joints: Hinge[] = []
  angle = 0
  target = 0
  hinge = 1
  span = 13
  appliedSpan = 13
  direction = 1
  active = new Set<Structure>()
  constructor(world: R.World, mat: T.Material, scene: T.Scene) {
    this.street = mat
    this.fastStreet = new T.MeshLambertMaterial({
      map: (mat as T.MeshStandardMaterial).map,
      color: 0x7c8188,
    })
    for (let i = first; i <= last; i++) this.sections.push(new Section(i, world, mat, scene))
    for (let i = first + 1; i <= last; i++) this.joints[i - first] = new Hinge(world, scene, mat)
    this.layout()
  }
  at(z: number) {
    return this.sections[
      T.MathUtils.clamp(Math.round(-z / step) - first, 0, this.sections.length - 1)
    ]
  }
  path(z: number) {
    const s = this.at(z),
      local = z + s.id * step,
      side = Math.sign(local)
    const joint = this.joints[s.id - first + (side < 0 ? 1 : 0)]
    const half = (joint?.length || 0) * 0.5
    const arc = Math.abs(local) * (1 + half / 16)
    const seam = arc > 16
    const root = seam ? joint.root : s.root
    const attitude = s.root.quaternion.clone()
    if (half > 0)
      attitude.slerp(
        joint.root.quaternion,
        T.MathUtils.smoothstep(arc, 16 - Math.min(3, half), 16 + Math.min(3, half)),
      )
    return { root, attitude, localZ: side * (seam ? arc - 16 - half : arc) }
  }
  layout() {
    this.appliedSpan = this.span
    const d = this.direction
    let anchor = new V(0, 0, (-this.hinge + d * 0.5) * step)
    let previous = 0
    for (let k = 1; k < this.sections.length; k++) {
      if ((k + first - (d < 0 ? 1 : 0) - this.hinge) * d < 0)
        this.joints[k].connect(anchor, 0, 0, d)
    }
    for (const s of this.sections)
      if ((s.id - this.hinge) * d < 0) s.update(0, new V(0, 0, (0.5 - s.id) * step))
    for (let i = this.hinge; i <= last && i >= first; i += d) {
      const a =
        ((this.angle * d * Math.PI) / 180) *
        Math.min(1, (Math.abs(i - this.hinge) + 0.5) / this.span)
      const joint = this.joints[i - first + (d < 0 ? 1 : 0)]
      if (joint) joint.connect(anchor, previous, a, d)
      previous = a
      if (d < 0) anchor.add(new V(0, 0, step).applyAxisAngle(X, a))
      const end = this.sections[i - first].update(a, anchor.clone())
      if (d > 0) anchor = end
    }
  }
  split(s: Structure, amount: number) {
    s.goal = amount
    this.active.add(s)
  }
  animate(dt: number, instant = false) {
    for (const s of this.active) {
      progress(s, dt, instant)
      pose(s)
      if (s.amount === 0 && s.goal === 0) this.active.delete(s)
    }
  }
  lod(pos: T.Vector3, level: number) {
    for (let k = 1; k < this.sections.length; k++) {
      const h = this.joints[k]
      if (level !== this.lastQuality)
        (h.geometry.children[0] as T.Mesh).material = level ? this.street : this.fastStreet
      h.root.visible = h.length > 0 && pos.distanceTo(h.root.position) < [490, 620, 780][level]
    }
    for (const s of this.sections) {
      const dist = pos.distanceTo(s.root.position)
      const split = s.structures.some(
        (t) => t.amount > 0 || t.chunks.some((c) => c.mesh.children.length > 0 && !t.road),
      )
      const near = dist < [80, 185, 280][level] || split
      if (level !== this.lastQuality) {
        for (const m of s.surfaces) m.material = level ? this.street : this.fastStreet
        s.fittings.material = s.pavement.material = level ? urban : simple
      }
      s.markings.visible = level > 0 || dist < 255 || split
      s.pavement.visible = level > 0 || dist < 215 || s.id === 0
      s.skyline.visible = dist < [490, 620, 780][level]
      s.merged.visible = near && !split
      s.merged.material = level ? urban : simple
      s.root.visible = dist < [490, 620, 780][level]
      s.detail.visible = near
      s.foliage.visible = level > 0 || dist < 54
      s.far.visible = !near
      for (const t of s.structures)
        if (!t.road)
          for (const c of t.chunks) {
            c.mesh.visible = near && split
            if (split) (c.mesh as T.Mesh).material = level ? urban : simple
          }
    }
    this.lastQuality = level
  }
}
