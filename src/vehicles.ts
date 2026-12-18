import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { avenue } from './reflections'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const names = ['city-taxi', 'family-sedan', 'delivery-van', 'estate-car', 'electric-gt']
const colors = [0xf9a608, 0x596f89, 0xe0e1d8, 0x365050, 0x91282a]
const reflection = `
 vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
 float fres=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);
 vec3 cityReflection=textureCube(avenue,ray,roughnessFactor*2.).rgb;
`
const glass = new T.MeshStandardMaterial({
  transparent: true,
  opacity: 0.59,
  depthWrite: false,
  color: 0x172c39,
  metalness: 0.35,
  roughness: 0.095,
})
glass.onBeforeCompile = (shader) => {
  shader.uniforms.avenue = avenue
  shader.fragmentShader =
    'uniform samplerCube avenue;\n' +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      reflection +
        `
    outgoingLight=outgoingLight*.64+cityReflection*(.45+.63*fres);
    diffuseColor.a+=.34*fres;
    #include <opaque_fragment>`,
    )
}

function paintMaterial(kind: number) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1 })
  mat.userData.color = colors[kind]
  mat.onBeforeCompile = function (shader) {
    shader.uniforms.roll = this.userData.roll
    shader.uniforms.paint = { value: new T.Color(this.userData.color) }
    shader.uniforms.avenue = avenue
    shader.vertexShader =
      'attribute vec2 axle;attribute vec3 finish;uniform float roll;varying vec3 surface;\n' +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
        #include <beginnormal_vertex>
        surface=finish;
        float spin=step(.01,abs(axle.y))*roll;
        float c=cos(spin),s=sin(spin);
        mat2 wheel=mat2(c,s,-s,c);
        objectNormal.yz=wheel*objectNormal.yz;`,
        )
        .replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        transformed.yz=axle+wheel*(transformed.yz-axle);`,
        )
    shader.fragmentShader =
      'varying vec3 surface;uniform vec3 paint;uniform samplerCube avenue;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        if(surface.z>.5&&surface.z<1.5)diffuseColor.rgb*=paint;`,
        )
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=surface.x;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=surface.y;')
        .replace(
          '#include <opaque_fragment>',
          reflection +
            `
        if(surface.z>.5&&surface.z<1.5){
          outgoingLight=outgoingLight*.92+cityReflection*(.12+.61*fres);
          outgoingLight+=vec3(1.,.92,.82)*pow(max(0.,dot(ray,normalize(vec3(.56,1.,-.84)))),270.)*.85;
        }
        if(surface.z>1.5&&surface.z<2.5)outgoingLight+=vec3(2.1,2.22,2.36);
        if(surface.z>2.5&&surface.z<3.5)outgoingLight+=vec3(.68,.013,.004);
        if(surface.z>3.5)outgoingLight+=cityReflection*(.29+.43*fres);
        #include <opaque_fragment>`,
        )
  }
  return mat
}

// Flatten doors, light assemblies, trim and wheels into one opaque surface.
// Keep glass separate only at close range so the cabin is visible without
// transmission render targets. Material values travel with each vertex.
class Panel {
  xyz: number[] = []
  normals: number[] = []
  rgb: number[] = []
  finish: number[] = []
  axle: number[] = []
  index: number[] = []
  add(mesh: T.Mesh, hub: T.Vector3 | undefined) {
    const m = mesh.material as T.MeshStandardMaterial
    const name = m.name
    const body = /^paint/.test(name),
      window = name === 'glass'
    const shade = body ? new T.Color(0xffffff) : window ? new T.Color(0x192b36) : m.color
    const code = body
      ? 1
      : window
        ? 4
        : /light_front|projector|roof_sign/.test(name)
          ? 2
          : /light_rear|lamp_red/.test(name)
            ? 3
            : 0
    const metal = body ? 0.42 : window ? 0.38 : m.metalness
    const rough = body ? 0.21 : window ? 0.13 : Math.max(0.13, m.roughness)
    const g = mesh.geometry,
      offset = this.xyz.length / 3
    const v = new T.Vector3(),
      matrix = new T.Matrix3().getNormalMatrix(mesh.matrixWorld)
    for (let i = 0; i < g.attributes.position.count; i++) {
      v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(mesh.matrixWorld)
      this.xyz.push(v.x, v.y, v.z)
      const ao = T.MathUtils.lerp(0.47, 1, T.MathUtils.smoothstep(v.y, 0.04, 0.85))
      this.rgb.push(shade.r * ao, shade.g * ao, shade.b * ao)
      v.fromBufferAttribute(g.attributes.normal, i).applyNormalMatrix(matrix)
      this.normals.push(v.x, v.y, v.z)
      this.finish.push(metal, rough, code)
      this.axle.push(hub?.y || 0, hub?.z || 0)
    }
    for (const i of g.index!.array) this.index.push(i + offset)
  }
  build(center: T.Vector3) {
    const g = new T.BufferGeometry()
    for (let i = 0; i < this.axle.length; i += 2)
      if (this.axle[i]) {
        // The shader uses the body-space axle. Use z for the rolling flag.
        this.axle[i] -= center.y
        this.axle[i + 1] -= center.z
      }
    for (const [key, array, count] of [
      ['position', this.xyz, 3],
      ['normal', this.normals, 3],
      ['color', this.rgb, 3],
      ['finish', this.finish, 3],
      ['axle', this.axle, 2],
    ] as const)
      g.setAttribute(key, new T.Float32BufferAttribute(array, count))
    g.setIndex(this.index)
    return g.translate(-center.x, -center.y, -center.z)
  }
}
function body(scene: T.Group, center: T.Vector3, windows?: Panel) {
  scene.updateMatrixWorld()
  const shell = new Panel()
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const name = o.material.name
    if (/^lens/.test(name)) return
    let joint: T.Object3D | null = o
    while (joint && !/^wheel_[FR][LR]$/.test(joint.name)) joint = joint.parent
    const target = windows && name === 'glass' ? windows : shell
    target.add(o, joint?.getWorldPosition(new T.Vector3()))
  })
  return shell.build(center)
}
export async function vehicle(kind: number) {
  const [near, far] = await Promise.all(
    [1, 2].map((i) => loader.loadAsync('/actors/' + names[kind] + i + '.glb')),
  )
  const bounds = new T.Box3().setFromObject(near.scene, true)
  const center = bounds.getCenter(new T.Vector3())
  const windows = new Panel()
  const g = body(near.scene, center, windows)
  const distant = body(far.scene, center)
  const cabin = new T.Mesh(windows.build(center), glass)
  const hub = near.scene.getObjectByName('wheel_FL')!
  const radius = hub.getWorldPosition(new T.Vector3()).y
  return {
    g,
    distant,
    mat: paintMaterial(kind),
    size: bounds.getSize(new T.Vector3()),
    cabin,
    radius,
    kind,
  }
}
