// Offline GLB packing for Mint's CC0 head models. Put each original GLB in
// .test with its download filename. Run with Node and Chrome installed.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import { MeshoptSimplifier as simplifier } from 'meshoptimizer'
await simplifier.ready
simplifier.useExperimentalFeatures = true
const names = [
  'european-man',
  'east-asian-woman',
  'african-man',
  'latin-american-woman',
  'middle-aged-man',
  'middle-eastern-man',
]
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  for (const [id, name] of names.entries()) {
    const src = fs.readFileSync('.test/' + name + '-head.glb')
    const end = 20 + src.readUInt32LE(12)
    const j = JSON.parse(src.toString('utf8', 20, end))
    const data = (i) => {
      const v = j.bufferViews[i]
      return src.subarray(end + 8 + v.byteOffset, end + 8 + v.byteOffset + v.byteLength)
    }
    const arr = (i, Type = Float32Array) => new Type(Uint8Array.from(data(i)).buffer)
    const pos = arr(0),
      normal = arr(1),
      uv = arr(2),
      idx = arr(3, Uint32Array)
    const g = {
      asset: { version: '2.0', copyright: 'CC0 mint.gg/free-3d-models/' + name + '-head' },
      scene: 0,
      scenes: [{ nodes: [0, 1, 2] }],
      nodes: [],
      meshes: [],
      accessors: [],
      images: [],
      textures: [],
      materials: [
        {
          pbrMetallicRoughness: {
            metallicFactor: 0,
            roughnessFactor: 0.62,
            baseColorTexture: { index: 0 },
          },
          normalTexture: { index: 1, scale: 0.55 },
        },
      ],
      bufferViews: [],
    }
    const chunks = []
    let offset = 0
    function append(binary) {
      const b = Buffer.from(binary.buffer, binary.byteOffset, binary.byteLength)
      const n = g.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: b.byteLength })
      const pad = (4 - (b.byteLength % 4)) % 4
      chunks.push(b, Buffer.alloc(pad))
      offset += b.byteLength + pad
      return n - 1
    }
    for (const i of [0, 2]) {
      const encoded = await page.evaluate(
        async ({ src, n }) => {
          const image = new Image()
          image.src = 'data:image/jpeg;base64,' + src
          await image.decode()
          const canvas = document.createElement('canvas')
          canvas.height = canvas.width = n
          const ctx = canvas.getContext('2d')
          ctx.imageSmoothingQuality = 'high'
          ctx.drawImage(image, 0, 0, n, n)
          return canvas.toDataURL('image/jpeg', 0.935).split(',')[1]
        },
        { src: data(j.images[i].bufferView).toString('base64'), n: i ? 512 : 768 },
      )
      g.textures.push({ source: g.images.length })
      g.images.push({ bufferView: append(Buffer.from(encoded, 'base64')), mimeType: 'image/jpeg' })
    }
    const counts = []
    for (const tris of [9500, 1950, 390]) {
      const [indices] = simplifier.simplifyWithAttributes(
        idx,
        pos,
        3,
        uv,
        2,
        [0.12, 0.12],
        null,
        tris * 3,
        1,
      )
      const [map, count] = simplifier.compactMesh(indices)
      counts.push(indices.length / 3)
      const attributes = {}
      for (const [key, values, size] of [
        ['POSITION', pos, 3],
        ['NORMAL', normal, 3],
        ['TEXCOORD_0', uv, 2],
      ]) {
        const compact = new Float32Array(count * size)
        for (let k = 0; k < map.length; k++)
          if (map[k] < count)
            for (let l = 0; l < size; l++) compact[map[k] * size + l] = values[k * size + l]
        attributes[key] = g.accessors.length
        const a = { bufferView: append(compact), componentType: 5126, count, type: 'VEC' + size }
        if (key === 'POSITION') {
          a.min = [0, 1, 2].map((t) => Math.min(...compact.filter((_, i) => i % 3 === t)))
          a.max = [0, 1, 2].map((t) => Math.max(...compact.filter((_, i) => i % 3 === t)))
        }
        g.accessors.push(a)
      }
      const accessor =
        g.accessors.push({
          bufferView: append(Uint16Array.from(indices)),
          componentType: 5123,
          count: indices.length,
          type: 'SCALAR',
        }) - 1
      g.nodes.push({ mesh: g.meshes.length })
      g.meshes.push({ primitives: [{ attributes, indices: accessor, material: 0 }] })
    }
    g.buffers = [{ byteLength: offset }]
    const json = JSON.stringify(g)
    const header = Buffer.from(json.padEnd(Math.ceil(json.length / 4) * 4))
    const out = Buffer.concat([
      Buffer.from(
        new Uint32Array([0x46546c67, 2, 28 + offset + header.length, header.length, 0x4e4f534a])
          .buffer,
      ),
      header,
      Buffer.from(new Uint32Array([offset, 0x004e4942]).buffer),
      ...chunks,
    ])
    console.log(name, counts, out.length)
    fs.writeFileSync('public/actors/portrait' + id + '.glb', out)
  }
} finally {
  await browser.close()
}
