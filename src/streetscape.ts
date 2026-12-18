import { Batch } from './art'

// Kept in the existing block batches. Detail below the first storey is
// culled with the street furniture on distant blocks.
export function frontage(b: Batch, side: number, w: number, d: number) {
  const x = -side * (w / 2 + 0.062),
    bronze = 0x66574a,
    black = 0x212325
  const slab = (y: number, z: number, thick: number, h: number, l: number, col: number, offset = 0) =>
    b.box(x - side * offset, y, z, thick, h, l, col)
  slab(-2.26, 0, 0.22, 0.47, d, 0x353737)
  slab(0.97, 0, 0.19, 0.13, d, black)
  const bays = Math.round(d / 2.45)
  for (let i = 0; i < bays; i++) {
    const z = d * ((i + 0.5) / bays - 0.5)
    slab(-0.65, z, 0.12, 3.09, 0.075, bronze)
    slab(0.85, z, 0.04, 0.048, 1.44, 0xffe5b9, 0.29)
  }
  for (const sign of [-1, 1]) {
    slab(-0.88, sign * 1.1, 0.22, 3.12, 0.16, black)
    slab(-1, sign * 0.14, 0.08, 1, 0.043, 0xd9c496, 0.13)
    slab(-0.88, sign * 0.044, 0.088, 3, 0.044, bronze)
  }
  slab(0.59, 0, 0.22, 0.14, 2.38, black)
  slab(-2.32, 0, 0.39, 0.24, 2.44, 0x77756d)
}

export function furniture(b: Batch, side: number, cross: boolean) {
  const x = side * 9.6,
    z = cross ? 8 : -3.3
  const iron = 0x252b2c
  b.box(x, 0.45, z, 0.63, 0.63, 0.65, iron)
  b.box(x, 0.83, z, 0.7, 0.13, 0.71, 0x434744)
  for (const dx of [-0.28, 0.28]) b.box(x + dx, 0.97, z, 0.047, 0.22, 0.64, iron)
  b.box(x, 1.11, z, 0.74, 0.091, 0.77, iron)
  for (let n = 0; n < 6; n++)
    b.box(x - side * 0.321, 0.5, z - 0.25 + n * 0.099, 0.027, 0.43, 0.044, 0x555650)
  if (cross) return
  for (const dz of [-1, 1]) {
    b.box(x, 0.39, z + 4 + 0.98 * dz, 0.61, 0.58, 0.072, iron)
    b.box(x + side * 0.24, 0.82, z + 4 + 0.98 * dz, 0.066, 0.46, 0.072, iron)
  }
  for (let j = 0; j < 5; j++) b.box(x + 0.115 * (j - 2), 0.665, z + 4, 0.102, 0.081, 2.33, 0x795033)
  for (let j = 0; j < 3; j++) b.box(x + 0.24 * side, 0.83 + j * 0.12, z + 4, 0.066, 0.1, 2.33, 0x74452f)
}
