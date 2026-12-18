import * as T from 'three'
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

// Scale in metres, eye height and eye depth in each source mesh, skin tint
// for the hands, and hairline. All meshes face +Z.
const fits = [
  [0.169, 0.2, 0.49, 0xe7ba9a, 0.54],
  [0.181, 0.255, 0.47, 0xf1c1a1, 0.63],
  [0.167, 0.218, 0.5, 0x814b36, 0.62],
  [0.201, 0.28, 0.45, 0xe2a07e, 0.61],
  [0.166, 0.205, 0.515, 0xd9a989, 0.66],
  [0.17, 0.23, 0.46, 0xd7a07b, 0.59],
]

// Remove the original face, skull, ears, eyes and hair from all three
// body meshes. Use head-space positions as well as the dominant joint
// to retain the raised collars and backpack straps beside the neck.
export function trimHead(mesh: T.SkinnedMesh) {
  const g = mesh.geometry
  const { position, skinIndex } = g.attributes
  const head = mesh.skeleton.bones.findIndex((b) => b.name === 'head')
  const inv = mesh.skeleton.boneInverses[head]
  const affected = mesh.skeleton.bones.map((b) =>
    ['head', 'eye_L', 'eye_R', 'jaw'].includes(b.name),
  )
  const fingers = mesh.skeleton.bones.map((b) =>
    /^(hand|thumb|index|middle|ring|pinky)_/.test(b.name),
  )
  const hand = new Float32Array(position.count)
  const remove = new Uint8Array(position.count)
  const p = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).applyMatrix4(inv)
    hand[i] = Number(fingers[skinIndex.getX(i)])
    if (
      affected[skinIndex.getX(i)] ||
      p.y > -0.047 ||
      (p.y > -0.104 && Math.abs(p.x) < 0.083 && p.z > -0.082)
    )
      remove[i] = 1
  }
  const src = g.index!.array,
    kept: number[] = []
  for (let i = 0; i < src.length; i += 3) {
    if (remove[src[i]] || remove[src[i + 1]] || remove[src[i + 2]]) continue
    kept.push(src[i], src[i + 1], src[i + 2])
  }
  g.setIndex(kept)
  g.setAttribute('hand', new T.BufferAttribute(hand, 1))
}

export async function portraits(loader: GLTFLoader, renderer: T.WebGLRenderer) {
  return Promise.all(
    fits.map(async ([scale, eyeY, eyeZ, skin, hair], id) => {
      const { scene } = await loader.loadAsync('/actors/portrait' + id + '.glb')
      const meshes = scene.children as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[]
      const levels = meshes.map((o) => o.geometry)
      // Tuck the open edge beneath the shirt. Preserve the jaw and the
      // front and side silhouette of the hair above the neckline.
      for (const g of levels) {
        const a = g.attributes.position
        for (let i = 0; i < a.count; i++) {
          let y = (a.getY(i) - eyeY) * scale + 0.048
          const lower = 1 - T.MathUtils.smoothstep(y, -0.127, -0.058)
          let x = a.getX(i) * scale,
            z = (a.getZ(i) - eyeZ) * scale + 0.079
          const radius = Math.hypot(x, z + 0.013)
          const taper = T.MathUtils.lerp(1, Math.min(1, 0.061 / Math.max(0.001, radius)), lower)
          x *= taper
          z = (z + 0.013) * taper - 0.013
          a.setXYZ(i, x, y, z)
        }
        g.computeBoundingSphere()
        g.computeBoundingBox()
      }
      const mat = meshes[0].material
      mat.normalScale.multiplyScalar(0.68)
      mat.envMapIntensity = 0.53
      mat.roughness = 0.71
      const tint = new T.Color(skin)
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.skinTint = { value: tint }
        shader.uniforms.hairline = { value: (hair - eyeY) * scale + 0.048 }
        shader.vertexShader =
          'varying vec3 portrait;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nportrait=position;',
          )
        shader.fragmentShader =
          'uniform vec3 skinTint;uniform float hairline; varying vec3 portrait;\n' +
          shader.fragmentShader
            .replace(
              '#include <map_fragment>',
              `
        #include <map_fragment>
        vec3 albedo=diffuseColor.rgb;
        float luma=dot(albedo,vec3(.24,.68,.08));
        float side=smoothstep(.034,.081,abs(portrait.x));
        float fringe=smoothstep(hairline-.014,hairline+.009,portrait.y+.046*side);
        float locks=max(fringe,1.-smoothstep(.022,.073,luma));
        // Suppress baked white studio spill along the ears and collar.
        float rim=smoothstep(.17,.54,luma)*(1.-smoothstep(.01,.094,albedo.r-albedo.b));
        float collar=1.-smoothstep(-.115,-.073,portrait.y);
        albedo=mix(albedo,skinTint*.51,max(rim,collar)*(1.-fringe));
        float spill=smoothstep(.048,.079,abs(portrait.x))*(1.-fringe)*(1.-smoothstep(.03,.1,albedo.r-albedo.b));
        albedo=mix(albedo,skinTint*.48,spill*smoothstep(.07,.24,luma));
        albedo*=mix(.45,1.,smoothstep(-.108,-.028,portrait.y));
        diffuseColor.rgb=albedo*mix(.79,.92,locks);
      `,
            )
            .replace(
              '#include <roughnessmap_fragment>',
              `
        #include <roughnessmap_fragment>
        roughnessFactor=mix(.62,.72,locks);
      `,
            )
            .replace(
              '#include <opaque_fragment>',
              `
        float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        outgoingLight+=diffuseColor.rgb*vec3(.21,.086,.06)*edge*(1.-locks);
        outgoingLight+=vec3(.028,.026,.024)*locks*edge*edge;
        #include <opaque_fragment>
      `,
            )
      }
      renderer.initTexture(mat.map!)
      renderer.initTexture(mat.normalMap!)
      return { mat, levels, tint }
    }),
  )
}
