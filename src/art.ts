import * as T from 'three'
import { glazing, weather } from './materials'
export const V = T.Vector3,
  Q = T.Quaternion,
  X = new V(1, 0, 0),
  Y = new V(0, 1, 0),
  Z = new V(0, 0, 1)
let seed = 24021
export function rand() {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
export const pick = <A>(a: A[]) => a[Math.floor(rand() * a.length)]
function paint(size: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  return canvas.getContext('2d')!
}
function texture(c: CanvasRenderingContext2D) {
  const t = new T.CanvasTexture(c.canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
// Interior display bays. The facade shader scrolls this layer behind the
// stationary mullions according to the view direction.
function displayWindows(c: CanvasRenderingContext2D, k: number) {
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const ceiling = c.createLinearGradient(0, 136, 0, 485)
  ceiling.addColorStop(0, '#172027')
  ceiling.addColorStop(0.19, '#655442')
  ceiling.addColorStop(0.23, '#333134')
  ceiling.addColorStop(0.8, '#1c2227')
  ceiling.addColorStop(1, '#615547')
  c.fillStyle = ceiling
  c.fillRect(0, 136, 512, 347)
  for (let j = 0; j < 6; j++) {
    const x = 10 + j * 86
    rect('#151a1e', x, 228, 72, 178)
    if (k === 10 || (k === 11 && j % 2 === 0)) {
      rect('#463a33', x, 228, 72, 126)
      rect('#1b2227', x + 8, 239, 56, 84)
      rect('#e4d5b6', x + 10, 241, 52, 80)
      rect(k === 10 ? '#893c2c' : '#435654', x + 14, 245, 44, 64)
      c.fillStyle = '#f3dbaa'
      c.beginPath()
      c.arc(x + 36, 268 + 12 * (j % 2), 15, 0, 2 * Math.PI)
      c.fill()
      rect('#ede1ca', x + 17, 314, 38, 1)
    } else
      for (let s = 0; s < 4; s++) {
        const y = 237 + s * 42
        rect('#9e8361', x + 2, y, 68, 2)
        rect('#ffc786', x + 3, y + 2, 66, 2)
        for (let a = 0; a < 7; a++) {
          const seed = j * 37 + s * 73 + a * 61 + k * 19
          const h = 5 + (seed % 18)
          const col = ['#94583a', '#778477', '#c4a98c', '#3d525a', '#d5b588'][seed % 5]
          rect(col, x + 5 + a * 9, y + 39 - h, 6, h)
          rect('#1e2222', x + 6 + a * 9, y + 38 - h, 4, 3)
        }
      }
    const center = x + 32
    rect('#202021', center, 142, 2, 56 + 12 * (j % 2))
    const y = 198 + 12 * (j % 2)
    const glow = c.createRadialGradient(center, y, 2, center, y, 42)
    glow.addColorStop(0, '#ffcd83cb')
    glow.addColorStop(1, '#ffb15600')
    c.fillStyle = glow
    c.fillRect(center - 42, y - 42, 84, 84)
    rect('#ffe1a1', center - 10, y, 21, 5)
    rect('#fffde1', center - 7, y + 1, 15, 4)
    rect('#241f20', center - 11, y - 6, 23, 6)
    rect('#11191c', x - 4, 357, 80, 87)
    rect(['#554132', '#583e37', '#353f41', '#6e583e'][k - 9], x, 364, 74, 73)
    for (let n = 0; n < 10; n++) rect('#302e2c', x + n * 7, 365, 2, 73)
    rect('#988270', x - 4, 356, 81, 4)
    rect('#deb481', x + 4, 363, 65, 2)
  }
  rect('#12191b', 0, 140, 512, 8)
  rect('#a27c58', 0, 148, 512, 2)
  rect('#22334276', 0, 136, 512, 346)
}
// The office atlas overlays these tiles once during loading.
function cityMap() {
  const c = paint(2048)
  function rect(col: string, x: number, y: number, w: number, h: number) {
    c.fillStyle = col
    c.fillRect(x, y, w, h)
  }
  for (let k = 0; k < 16; k++) {
    c.save()
    c.translate((k % 4) * 512, Math.floor(k / 4) * 512)
    c.beginPath()
    c.rect(0, 0, 512, 512)
    c.clip()
    if (k < 9) {
      const frame = [
        '#354349',
        '#b4b5a9',
        '#293944',
        '#9f7761',
        '#899295',
        '#393d3e',
        '#c6b499',
        '#607988',
        '#9e9c91',
      ][k]
      const glass = [0, 2, 4, 7].includes(k),
        w = 512 / (k % 3 === 0 ? 12 : 16)
      rect(frame, 0, 0, 512, 512)
      const grad = c.createLinearGradient(0, 0, 0, 512)
      grad.addColorStop(0, glass ? '#8199a9' : '#4c5860')
      grad.addColorStop(1, glass ? '#294151' : '#202d38')
      c.fillStyle = grad
      c.fillRect(0, 0, 512, 512)
      for (let a = 0; a < 12; a++) {
        const x = rand() * 512,
          y = rand() * 370 + 70
        rect('#14253277', x, y, 40 + rand() * 100, 512)
        for (let l = 0; l < 90; l++) rect('#ebffff19', x + rand() * 67, y + rand() * 320, 5, 3)
      }
      for (let j = 0; j < 512; j += 64) {
        for (let i = 0; i < 511; i += w) {
          rect(
            rand() < 0.5
              ? 'rgba(2,13,24,' + rand() * 0.5 + ')'
              : 'rgba(184,212,221,' + rand() * 0.18 + ')',
            i,
            j,
            w,
            64,
          )
          if (rand() < 0.12) {
            rect('#ffdb9988', i, j, w, 48)
            rect('#fff1bc', i + 5, j + 12, w - 10, 3)
          }
          if (rand() < 0.33)
            rect(pick(['#aeb6b6a6', '#d7d0ba91', '#14222d88']), i, j, w, rand() * 34 + 8)
          rect('#111820', i, j, 2, 64)
          rect('#ffffff77', i + 2, j, 1, 64)
          if (!glass) {
            rect(frame, i, j, w * 0.24, 64)
            rect('#0006', i + w * 0.24, j, 3, 61)
            rect('#fff4', i, j, 2, 64)
          }
          if (k === 0 || !glass) rect('#141c21', i, j + 25, w, 2)
        }
        const h = glass ? (k === 2 ? 13 : 5) : 20
        rect('#101720', 0, j, 512, h + 4)
        rect(frame, 0, j, 512, h)
        rect('#fff4', 0, j, 512, 1.5)
        rect('#0004', 0, j + h - 2, 512, 2)
      }
    } else if (k < 13) {
      rect('#1b262e', 0, 0, 512, 512)
      for (let i = 0; i < 512; i += 64) {
        rect('#364753', i, 136, 60, 340)
        for (let a = 0; a < 20; a++)
          rect(
            pick(['#13192280', '#f6b47640', '#162333ab']),
            i + rand() * 48,
            155 + rand() * 290,
            14,
            110,
          )
        rect('#ffe2ac', i + 4, 158, 52, 6)
        rect('#101418', i, 355, 60, 6)
        rect('#78858a', i, 136, 2, 340)
      }
      displayWindows(c, k)
      rect(['#123840', '#92392a', '#181818', '#ded6bd'][k - 9], 0, 0, 512, 123)
      c.font = 'bold 40px Arial'
      c.textAlign = 'center'
      c.fillStyle = k === 12 ? '#272523' : '#fff3d6'
      c.fillText(
        ['M E R I D I A N', 'B R O O M E', 'N O R T H    /    7', 'C A F É'][k - 9],
        256,
        83,
        475,
      )
    } else if (k === 13) {
      rect('#afada5', 0, 0, 512, 512)
      for (let i = 0; i < 512; i += 128) {
        rect('#66686a', i, 0, 2, 512)
        rect('#66686a', 0, i, 512, 2)
        rect('#ddd9cc', 0, i + 2, 512, 2)
      }
    } else if (k === 14) {
      rect('#11684e', 0, 0, 512, 512)
      c.strokeStyle = 'white'
      c.lineWidth = 12
      c.strokeRect(8, 8, 496, 496)
      c.fillStyle = 'white'
      c.scale(1, 3.2)
      c.font = 'bold 95px Arial'
      c.fillText('5 Avenue', 24, 112, 460)
    } else rect('white', 0, 0, 512, 512)
    if (k < 14)
      for (let i = 0; i < 27000; i++)
        rect(rand() > 0.5 ? '#ffffff12' : '#00000014', rand() * 512, rand() * 512, 2, 2)
    c.restore()
  }
  return texture(c)
}
export const urban = new T.MeshStandardMaterial({
  map: cityMap(),
  vertexColors: true,
  roughness: 0.48,
  metalness: 0.24,
})
export const solid = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.73 })
export async function facades() {
  const [color, mask] = await Promise.all(
    ['facades', 'glass'].map(async (name) => {
      const image = new Image()
      image.src = '/' + name + '.webp'
      await image.decode()
      return image
    }),
  )
  const ctx = (urban.map!.image as HTMLCanvasElement).getContext('2d')!
  ctx.save()
  for (let i = 0; i < 9; i++) {
    ctx.globalAlpha = [0, 2, 7].includes(i) ? 0.85 : 0.97
    ctx.drawImage(
      color,
      (i % 3) * 512,
      Math.floor(i / 3) * 512,
      512,
      512,
      (i % 4) * 512,
      Math.floor(i / 4) * 512,
      512,
      512,
    )
  }
  ctx.restore()
  urban.map!.needsUpdate = true
  const panes = new T.Texture(mask)
  panes.anisotropy = 4
  panes.needsUpdate = true
  glazing(urban, panes)
}
export const simple = new T.MeshLambertMaterial({ vertexColors: true, map: urban.map })
const unit = new T.BoxGeometry(),
  color = new T.Color()
// Indexed geometry batch. Tiles 0..8 are facades, 15 is solid.
export class Batch {
  p: number[] = []
  n: number[] = []
  c: number[] = []
  uv: number[] = []
  idx: number[] = []
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint = 0xffffff,
    tile = 15,
    ry = 0,
    rx = 0,
  ) {
    const base = this.p.length / 3
    color.set(tint)
    const rot = new Q().setFromEuler(new T.Euler(rx, ry, 0, 'YXZ')),
      v = new V()
    for (let i = 0; i < 24; i++) {
      v.fromBufferAttribute(unit.attributes.position, i)
      v.set(v.x * w, v.y * h, v.z * d).applyQuaternion(rot)
      this.p.push(v.x + x, v.y + y, v.z + z)
      v.fromBufferAttribute(unit.attributes.normal, i).applyQuaternion(rot)
      this.n.push(v.x, v.y, v.z)
      const cap = i >= 8 && i < 16 && tile < 13,
        shade = cap
          ? 0.095
          : tile === 13
            ? 0.61
            : tile < 13
              ? unit.attributes.uv.getY(i) === 0
                ? tile >= 9
                  ? 0.23
                  : 0.68
                : 1
              : 1
      this.c.push(color.r * shade, color.g * shade, color.b * shade)
      const t = cap ? 15 : tile
      this.uv.push(
        ((t % 4) + 0.007 + 0.986 * unit.attributes.uv.getX(i)) / 4,
        1 - (Math.floor(t / 4) + 0.993 - 0.986 * unit.attributes.uv.getY(i)) / 4,
      )
    }
    for (const i of unit.index!.array) this.idx.push(i + base)
  }
  geo() {
    const g = new T.BufferGeometry()
    for (const [k, arr, s] of [
      ['position', this.p, 3],
      ['normal', this.n, 3],
      ['color', this.c, 3],
      ['uv', this.uv, 2],
    ] as const)
      g.setAttribute(k, new T.Float32BufferAttribute(arr, s))
    g.setIndex(this.idx)
    return g
  }
  mesh(parent: T.Object3D, mat: T.Material = urban, cast = true) {
    const m = new T.Mesh(this.geo(), mat)
    parent.add(m)
    m.receiveShadow = true
    m.castShadow = cast
    return m
  }
}
export async function roadMaterial() {
  const [map, normalMap, roughnessMap] = await Promise.all(
    ['diff', 'nor_gl', 'arm'].map(async (n) => {
      const t = await new T.TextureLoader().loadAsync('/' + n + '.jpg')
      t.wrapS = t.wrapT = T.RepeatWrapping
      t.repeat.set(22, 4)
      t.anisotropy = 4
      return t
    }),
  )
  map.colorSpace = T.SRGBColorSpace
  const road = new T.MeshStandardMaterial({
    map,
    normalMap,
    roughnessMap,
    color: 0x808288,
    roughness: 0.85,
    normalScale: new T.Vector2(0.45, 0.45),
  })
  weather(road)
  return road
}
function leafMap() {
  const c = paint(256)
  for (let i = 0; i < 2800; i++) {
    const x = rand() * 2 - 1,
      y = rand() * 2 - 1
    if (x * x + y * y > 0.53 + rand() * 0.46) continue
    c.fillStyle = pick(['#485320', '#919b3e', '#364421', '#737f25', '#a9ac4b'])
    c.beginPath()
    c.ellipse(128 + x * 128, 128 + y * 128, 2 + rand() * 6, 1 + rand() * 3, rand() * 3, 0, 7)
    c.fill()
  }
  return texture(c)
}
const leaves = new T.MeshLambertMaterial({ map: leafMap(), alphaTest: 0.43, side: T.DoubleSide })
export function trees(parent: T.Object3D, b: Batch, places: number[][]) {
  const m = new T.InstancedMesh(new T.PlaneGeometry(), leaves, places.length * 18)
  const dummy = new T.Object3D()
  let index = 0
  for (const [x, z] of places) {
    const h = 3.6 + rand() * 1.9
    b.box(x, h / 2, z, 0.22, h, 0.23, 0x473f34)
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4,
        r = i === 5 ? 0 : 1.12,
        alt = h + (i === 5 ? 1.45 : rand() * 1.25)
      b.box(
        x + Math.sin(a) * 0.43,
        h - 0.76,
        z + Math.cos(a) * 0.43,
        0.1,
        0.11,
        2.2,
        0x51473a,
        15,
        a,
        -0.98,
      )
      for (let j = 0; j < 3; j++) {
        dummy.position.set(x + Math.sin(a) * r, alt, z + Math.cos(a) * r)
        dummy.rotation.set(rand() * 0.9 - 0.45, a + j * 1.04, rand() * 2)
        dummy.scale.setScalar(2.9 + rand() * 1.1)
        dummy.updateMatrix()
        m.setColorAt(index, new T.Color().setScalar(0.52 + i * 0.12))
        m.setMatrixAt(index++, dummy.matrix)
      }
    }
  }
  m.castShadow = true
  m.receiveShadow = true
  parent.add(m)
  return m
}
