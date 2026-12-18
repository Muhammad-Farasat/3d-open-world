import * as T from 'three'
import { V, Q, Y, Z } from './art'
import { camera, renderer, scene, level } from './render'
const flip = new Q().setFromAxisAngle(Y, Math.PI)
class Gate {
  root = new T.Group()
  target = new T.WebGLRenderTarget(512, 384)
  lens = camera.clone()
  constructor(color: number) {
    const rim = new T.Mesh(new T.TorusGeometry(1, 0.038, 8, 64), new T.MeshBasicMaterial({ color }))
    const face = new T.Mesh(
      new T.CircleGeometry(1, 64),
      new T.ShaderMaterial({
        uniforms: {
          tex: { value: this.target.texture },
          tint: { value: new T.Color(color) },
          linked: { value: 0 },
        },
        vertexShader:
          'varying vec4 p;varying vec2 coord;void main(){coord=uv;p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p;}',
        fragmentShader: `varying vec4 p;varying vec2 coord;uniform sampler2D tex;uniform vec3 tint;uniform float linked;
 void main(){float r=length(coord-.5)*2.;vec2 uv=p.xy/p.w*.5+.5;
 vec3 col=mix(.07*tint,texture2D(tex,uv+.003*sin(r*35.)*(coord-.5)).rgb,linked);
 gl_FragColor=vec4(col+tint*.5*pow(r,13.),1.);}`,
      }),
    )
    this.root.add(face, rim)
  }
  get p() {
    return this.root.getWorldPosition(new V())
  }
  get q() {
    return this.root.getWorldQuaternion(new Q())
  }
  get n() {
    return Z.clone().applyQuaternion(this.q)
  }
}
export class Portals {
  pair = [new Gate(0xff762c), new Gate(0x4bd8ff)]
  next = 0
  clear() {
    for (const g of this.pair) g.root.removeFromParent()
    this.next = 0
  }
  get linked() {
    return this.pair.every((g) => g.root.parent)
  }
  set(point: T.Vector3, normal: T.Vector3, parent: T.Object3D, radius: number) {
    const g = this.pair[this.next]
    g.root.removeFromParent()
    const up = Math.abs(normal.y) > 0.97 ? Z.clone().negate() : Y.clone()
    g.root.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(normal, new V(), up))
    g.root.position.copy(point).addScaledVector(normal, 0.065)
    g.root.scale.set(radius, radius * 1.32, 1)
    parent.attach(g.root)
    this.next = 1 - this.next
    for (const a of this.pair)
      ((a.root.children[0] as T.Mesh).material as T.ShaderMaterial).uniforms.linked.value = this.linked
        ? 1
        : 0
  }
  transfer(p: T.Vector3, v: T.Vector3, radius: number) {
    if (!this.linked) return
    for (const [i, g] of this.pair.entries()) {
      const local = g.root.worldToLocal(p.clone())
      if (
        local.z < -0.25 ||
        local.z > radius + 0.16 ||
        local.x ** 2 + local.y ** 2 > 0.96 ||
        v.dot(g.n) > -0.01
      )
        continue
      const out = this.pair[1 - i]
      const turn = out.q.multiply(flip).multiply(g.q.invert())
      local.z = radius + 0.24
      local.x *= -1
      return { point: out.root.localToWorld(local), turn, velocity: v.clone().applyQuaternion(turn) }
    }
  }
  draw() {
    if (!this.linked) return
    for (const g of this.pair) g.root.visible = false
    const frustum = new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    for (const [i, g] of this.pair.entries()) {
      if (!frustum.intersectsSphere(new T.Sphere(g.p, 5))) continue
      const dest = this.pair[1 - i],
        turn = dest.q.multiply(flip).multiply(g.q.invert())
      const cam = g.lens
      cam.position.copy(camera.position).sub(g.p).applyQuaternion(turn).add(dest.p)
      cam.quaternion.copy(camera.quaternion).premultiply(turn)
      cam.projectionMatrix.copy(camera.projectionMatrix)
      const w = [300, 560, 860][level]
      g.target.setSize(w, Math.round(w / camera.aspect))
      renderer.clippingPlanes = [new T.Plane().setFromNormalAndCoplanarPoint(dest.n, dest.p)]
      renderer.setRenderTarget(g.target)
      renderer.render(scene, cam)
    }
    renderer.setRenderTarget(null)
    renderer.clippingPlanes = []
    for (const g of this.pair) g.root.visible = true
  }
}
