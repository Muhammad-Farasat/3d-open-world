import * as T from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { portraits, trimHead } from './portraits'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { V, Q, X, Y, rand, pick } from './art'
import type { City } from './city'

function skin(o: T.Object3D) {
  return o.getObjectByProperty('isSkinnedMesh', true) as T.SkinnedMesh<
    T.BufferGeometry,
    T.MeshStandardMaterial
  >
}

export async function pedestrians(renderer: T.WebGLRenderer) {
  const textures = new KTX2Loader()
    .setTranscoderPath('/basis/')
    .setWorkerLimit(2)
    .detectSupport(renderer)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(textures)
  try {
    const heads = portraits(loader, renderer)
    const textile = new T.TextureLoader().loadAsync('/denim.jpg')
    const bodies = Promise.all(
      ['casual-walker', 'hiker', 'dog-walker', 'road-worker'].map(async (name) => {
        const files = await Promise.all(
          [0, 1, 2].map((level) => loader.loadAsync('/actors/' + name + level + '.glb')),
        )
        const levels = files.map((f) => skin(f.scene))
        levels.forEach(trimHead)
        const walk = files[0].animations.find((c) => c.name === 'walk')!
        // Drop constant channels after applying their initial values once.
        const setup = new T.AnimationMixer(files[0].scene)
        setup.clipAction(walk).play()
        setup.setTime(0)
        const tracks = walk.tracks.filter((t) => {
          const n = t.getValueSize()
          return t.values.some((v, i) => Math.abs(v - t.values[i % n]) > 0.00005)
        })
        // Relax the runway-like arm bend and bring the chest forward. Bake
        // the local rotations into the keys to avoid accumulating pose changes.
        const angles: Record<string, number> = {
          chest: 0.108,
          neck: 0.043,
          head: -0.072,
          forearm_L: -0.26,
          forearm_R: -0.26,
        }
        for (const track of tracks) {
          const a = angles[track.name.split('.')[0]]
          if (!a) continue
          const delta = new Q().setFromAxisAngle(X, a),
            q = new Q()
          for (let i = 0; i < track.values.length; i += 4)
            q.fromArray(track.values, i).multiply(delta).normalize().toArray(track.values, i)
        }
        const clip = new T.AnimationClip('stride', walk.duration, tracks)
        const material = levels[0].material
        material.side = T.DoubleSide
        material.normalScale.multiplyScalar(0.68)
        material.envMapIntensity = 0.62
        for (const map of [material.map, material.normalMap, material.roughnessMap]) {
          if (map) renderer.initTexture(map)
        }
        const far = new T.MeshLambertMaterial({ map: material.map })
        return { source: files[0].scene, levels, clip, material, far }
      }),
    )
    const [models, faces, denim] = await Promise.all([bodies, heads, textile])
    denim.wrapS = denim.wrapT = T.RepeatWrapping
    renderer.initTexture(denim)
    return { models, faces, denim }
  } finally {
    textures.dispose()
  }
}
type Library = Awaited<ReturnType<typeof pedestrians>>
const neckline = new T.LatheGeometry(
  [
    [0.132, -0.027],
    [0.168, 0.003],
    [0.159, 0.027],
    [0.139, 0.035],
    [0.115, 0.05],
    [0.101, 0.052],
    [0.096, 0.067],
    [0.075, 0.069],
    [0.065, 0.066],
    [0.039, 0.046],
  ].map(([r, y]) => new T.Vector2(r, y)),
  32,
)

function person(index: number, { models, faces, denim }: Library, scene: T.Scene) {
  const outfit = [0, 2, 1, 0, 2, 1, 0, 3, 1, 0, 2, 0][index % 12]
  const model = models[outfit]
  const portrait = faces[[5, 4, 1, 2, 0, 3, 0, 2, 1, 4, 5, 2][index % 12]]
  const face = new T.Mesh(portrait.levels[0], portrait.mat)
  face.receiveShadow = true
  const root = clone(model.source)
  const mesh: T.SkinnedMesh = skin(root)
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  const mixer = new T.AnimationMixer(root)
  mixer.clipAction(model.clip).play()
  const head = root.getObjectByName('head')!
  const neck = root.getObjectByName('neck')!
  neck.position.y -= 0.009
  head.scale.setScalar(1.045)
  head.add(face)
  const neutral = head.quaternion.clone()
  const gestures = ['chest', 'shoulder_L', 'shoulder_R', 'hand_L', 'hand_R'].map((name) => {
    const joint = root.getObjectByName(name)!
    return { joint, base: joint.quaternion.clone() }
  })
  for (const side of ['L', 'R']) {
    const sign = side === 'L' ? 1 : -1
    root.getObjectByName('shoulder_' + side)!.position.y -= 0.029
    const arm = root.getObjectByName('upperarm_' + side)!
    arm.position.x += 0.052 * sign
    arm.position.y -= 0.012
    arm.scale.set(0.85, 0.955, 0.9)
    root.getObjectByName('hand_' + side)!.scale.setScalar(0.91)
    root.getObjectByName('hand_' + side)!.rotateX(-0.18)
    for (const finger of ['index', 'middle', 'ring', 'pinky'])
      for (const segment of ['01', '02', '03'])
        root.getObjectByName(finger + '_' + segment + '_' + side)!.rotateX(-0.27)
  }
  for (const g of gestures) g.base.copy(g.joint.quaternion)
  const coat = new T.Color(
    [0x893c26, 0x384446, 0xc9d3ce, 0x33465d, 0x65533b, 0x66957b, 0xb0a499][index % 7],
  )
  const material = model.material.clone()
  const collar = new T.Mesh(
    neckline,
    new T.MeshStandardMaterial({
      color: outfit === 0 ? coat.clone().multiplyScalar(0.23) : new T.Color(0x202831),
      roughness: 0.9,
      side: T.DoubleSide,
    }),
  )
  collar.position.z = -0.017
  collar.scale.z = 0.775
  neck.add(collar)
  material.onBeforeCompile = (shader) => {
    shader.uniforms.coat = { value: coat }
    shader.uniforms.denim = { value: denim }
    shader.uniforms.hands = { value: portrait.tint }
    shader.vertexShader =
      'attribute float hand; varying float palm;varying float height;varying vec3 rest;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n height=position.y;palm=hand;rest=position;',
      )
    shader.fragmentShader =
      'varying float palm;varying float height;varying vec3 rest; uniform vec3 coat,hands;uniform sampler2D denim;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      float fabric=smoothstep(-.11,-.012,height)*(1.-smoothstep(.71,.76,height));
      float skin=smoothstep(.02,.15,diffuseColor.r-diffuseColor.b)*smoothstep(.0,.4,palm);
      float weave=texture2D(denim,vMapUv*2.35).g;
      float cords=smoothstep(.52,.81,diffuseColor.g);
      vec3 cloth=diffuseColor.rgb*mix(vec3(.67,.71,.73),coat*2.35+.115,fabric*.89);
      float jeans=(1.-fabric)*smoothstep(-.96,-.8,height);
      cloth=mix(cloth,vec3(.036,.061,.092)*(.37+weave*1.92),.56*jeans);
      float pinch=sin(rest.x*17.+rest.y*3.)*.027;
      float creases=sin(84.*(rest.y+pinch)+4.*rest.z)+.5*sin(157.*(rest.y+pinch)-8.*rest.x);
      float folds=exp(-16.*abs(rest.y-.088))+.62*exp(-14.*abs(rest.y+.46));
      cloth*=.74+1.16*weave+.22*folds*creases;
      cloth+=.026*fabric*weave;
      cloth=mix(cloth,diffuseColor.rgb,cords);
      diffuseColor.rgb=mix(cloth,hands*(.13+.86*diffuseColor.r),skin);
      diffuseColor.rgb*=mix(.74,1.,smoothstep(-.95,.15,height));`,
      )
  }
  const far = model.far.clone()
  far.onBeforeCompile = material.onBeforeCompile
  const wrapper = new T.Group()
  wrapper.add(root)
  scene.add(wrapper)
  wrapper.visible = false
  return { wrapper, mesh, head, neutral, model, mixer, material, face, portrait, gestures, far }
}

export class Walkers {
  private people: ReturnType<typeof person>[]
  private shadow: T.InstancedMesh
  data = Array.from({ length: 42 }, (_, i) => ({
    x: (i % 2 ? 1 : -1) * (10.65 + rand() * 0.91),
    z: rand() * 340 - 235,
    v: pick([-1, 1]) * (1.16 + rand() * 0.39),
    phase: rand(),
    scale: 0.94 + ((i * 13) % 19) * 0.0075,
  }))
  constructor(scene: T.Scene, models: Library) {
    Object.assign(this.data[0], { z: -21, x: -11.3, v: 1.36 })
    Object.assign(this.data[1], { z: -18, x: 11.22, v: -1.53 })
    Object.assign(this.data[2], { z: -27, x: -10.93, v: 1.48 })
    this.people = this.data.map((_, i) => person(i, models, scene))
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const ctx = c.getContext('2d')!,
      g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32)
    g.addColorStop(0, '#13151bd0')
    g.addColorStop(0.52, '#13151b65')
    g.addColorStop(1, '#13151b00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
    this.shadow = new T.InstancedMesh(
      new T.PlaneGeometry(0.84, 1.14).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        transparent: true,
        map: new T.CanvasTexture(c),
        depthWrite: false,
      }),
      42,
    )
    this.shadow.frustumCulled = false
    scene.add(this.shadow)
  }
  update(city: City, time: number, camera: T.Camera, quality: number) {
    const eye = camera.position
    const view = new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    const sphere = new T.Sphere(new V(), 1.26)
    const turn = new Q()
    this.shadow.count = 0
    for (const [i, p] of this.data.entries()) {
      const { wrapper, mesh, head, neutral, model, mixer, material, face, portrait, gestures } =
        this.people[i]
      wrapper.visible = false
      const z = T.MathUtils.euclideanModulo(p.z + time * p.v + 295, 420) - 295
      const s = city.at(z)
      if (eye.distanceToSquared(s.root.position) > 150 ** 2) continue
      const { root, localZ, attitude } = city.path(z)
      const ramp = T.MathUtils.smoothstep(Math.abs(z), 16, 22)
      // Use separate walking lines for opposing traffic. Ease towards
      // the narrow outer footpath beside the underground passage.
      const lane = (p.v < 0 ? 11.96 : 11.1) + (Math.abs(p.x) - 11.1) * 0.32
      const x = Math.sign(p.x) * T.MathUtils.lerp(p.v < 0 ? 12.69 : 12.29, lane, ramp)
      const crossing = s.id % 2 !== 0 && root === s.root
      const ground =
        root !== s.root
          ? 0.151
          : s.id === 0
            ? 0.014
            : crossing
              ? T.MathUtils.lerp(0.021, 0.155, T.MathUtils.smoothstep(localZ, 1.78, 2.22))
              : 0.155
      const origin = wrapper.position
        .set(x, ground + 0.009, localZ)
        .applyQuaternion(root.quaternion)
        .add(root.position)
      const d = eye.distanceToSquared(origin)
      if (d > (quality ? 89 : 64) ** 2) continue
      sphere.center.copy(Y).applyQuaternion(attitude).multiplyScalar(0.88).add(origin)
      if (!view.intersectsSphere(sphere)) continue
      wrapper.visible = true
      wrapper.quaternion.copy(attitude)
      if (p.v < 0) wrapper.quaternion.multiply(turn.setFromAxisAngle(Y, Math.PI))
      // Face the direction of travel on the gently curving approach.
      const u = T.MathUtils.clamp((Math.abs(z) - 16) / 6, 0, 1)
      const lateral = Math.sign(p.x * z) * (lane - (p.v < 0 ? 12.69 : 12.29)) * u * (1 - u)
      wrapper.rotateY(Math.atan(lateral))
      wrapper.scale.set(0.93 + 0.012 * (i % 5), 1, 1).multiplyScalar(p.scale)

      const lod = d < [5, 9, 14][quality] ** 2 ? 0 : d < [15, 25, 37][quality] ** 2 ? 1 : 2
      const level = model.levels[lod]
      face.geometry = portrait.levels[d < 3.5 ** 2 ? 0 : d < 11 ** 2 ? 1 : 2]
      face.castShadow = lod < 2
      mesh.geometry = level.geometry
      // Quantized positions have a distinct inverse bind transform at each LOD.
      mesh.skeleton.boneInverses = level.skeleton.boneInverses
      mesh.material = lod === 2 ? this.people[i].far : material
      mesh.castShadow = lod < 2
      // Foot contact moves backwards 1.30 m/s in the source clip. Drive
      // the pose directly from simulation distance so rewind and freeze match.
      const phase = (time * Math.abs(p.v)) / (1.3 * p.scale) + p.phase * model.clip.duration
      head.quaternion.copy(neutral)
      for (const g of gestures) g.joint.quaternion.copy(g.base)
      mixer.setTime(lod === 2 ? Math.floor(phase * 20) / 20 : phase)
      neutral.copy(head.quaternion)
      for (const g of gestures) g.base.copy(g.joint.quaternion)
      // Phase-lock the counter-swing to the planted leg. Absolute pose
      // sampling keeps pauses, reverse time and visibility changes continuous.
      const stride = (phase * Math.PI * 2) / model.clip.duration
      const swing = Math.cos(stride)
      const glance = Math.sin(0.64 * time + 13 * p.phase)
      head.rotateY(0.27 * glance ** 5 + 0.03 * Math.sin(stride))
      head.rotateX(-0.012 + 0.021 * Math.sin(2 * stride + 0.33) + 0.025 * Math.cos(0.9 * time + i))
      gestures[0].joint.rotateY((0.035 + 0.045 * p.phase) * swing)
      for (const side of [0, 1]) {
        const sign = side ? 1 : -1
        gestures[1 + side].joint.rotateX(sign * 0.052 * swing)
        gestures[3 + side].joint.rotateX(sign * 0.103 * Math.cos(stride - 0.59))
      }
      if (d < 36 ** 2) {
        wrapper.updateMatrix()
        this.shadow.setMatrixAt(this.shadow.count++, wrapper.matrix)
      }
    }
    this.shadow.instanceMatrix.needsUpdate = true
  }
}
