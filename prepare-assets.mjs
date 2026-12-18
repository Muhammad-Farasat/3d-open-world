// Optional offline rebuild. Source v1 GLBs from tevy.dev/models/{slug}/v1/lod{0,1,2}.glb
// Place the originals in .test as {slug}{level}.glb. Only the closest pedestrian
// mesh needs textures. Cars use the game's shared paint and glazing shaders.
import fs from 'node:fs'
const people = ['casual-walker', 'hiker', 'dog-walker', 'road-worker']
const cars = ['city-taxi', 'family-sedan', 'delivery-van', 'estate-car', 'electric-gt']
fs.mkdirSync('public/actors', { recursive: true })
fs.cpSync('node_modules/three/examples/jsm/libs/basis', 'public/basis', { recursive: true })
for (const name of [...people, ...cars]) {
  const human = people.includes(name)
  for (const level of human ? [0, 1, 2] : [1, 2]) {
    const path = name + level + '.glb'
    const src = fs.readFileSync('.test/' + path)
    const out = 'public/actors/' + path
    if (!level) {
      fs.writeFileSync(out, src)
      continue
    }
    const end = 20 + src.readUInt32LE(12)
    const j = JSON.parse(src.toString('utf8', 20, end))
    if (!j.images.every((im, i) => im.bufferView === i)) throw Error(path)
    const count = j.images.length
    const views = j.bufferViews.splice(0, count)
    const start = Math.ceil((views.at(-1).byteOffset + views.at(-1).byteLength) / 4) * 4
    for (const v of j.bufferViews) {
      const compressed = v.extensions.EXT_meshopt_compression
      if (compressed.buffer !== 0 || compressed.byteOffset < start) throw Error(path)
      compressed.byteOffset -= start
    }
    for (const a of j.accessors) a.bufferView -= count
    for (const key of ['images', 'textures', 'samplers']) delete j[key]
    for (const key of ['extensionsRequired', 'extensionsUsed'])
      j[key] = j[key].filter((s) => s !== 'KHR_texture_basisu')
    for (const m of j.materials) {
      for (const obj of [m, m.pbrMetallicRoughness])
        for (const key of Object.keys(obj || {})) if (key.endsWith('Texture')) delete obj[key]
    }
    j.buffers[0].byteLength -= start
    const json = JSON.stringify(j)
    const chunk = Buffer.from(json.padEnd(Math.ceil(Buffer.byteLength(json) / 4) * 4))
    const bin = src.subarray(end + 8 + start)
    const result = Buffer.concat([src.subarray(0, 20), chunk, src.subarray(end, end + 8), bin])
    result.writeUInt32LE(result.length, 8)
    result.writeUInt32LE(chunk.length, 12)
    result.writeUInt32LE(bin.length, 20 + chunk.length)
    fs.writeFileSync(out, result)
  }
}
