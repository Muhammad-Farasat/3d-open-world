import * as T from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import { V } from './art'
export const canvas = document.querySelector('canvas')!
export const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
export const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(70, 1, 0.07, 1050)
const sun = new T.DirectionalLight(0xffe0b0, 3.5)
sun.castShadow = true
scene.add(sun, sun.target, new T.HemisphereLight(0xd4e7ff, 0xffd6ba, 1.05))
Object.assign(sun.shadow.camera, {
  left: -66,
  right: 66,
  top: 74,
  bottom: -74,
  near: 0.2,
  far: 350,
})
sun.shadow.normalBias = 0.052
sun.shadow.bias = -0.00014
renderer.shadowMap.type = T.PCFShadowMap
scene.fog = new T.FogExp2(0xa2b8c8, 0.00215)
export async function sky() {
  const t = await new HDRLoader().loadAsync('/sky.hdr')
  t.mapping = T.EquirectangularReflectionMapping
  scene.background = scene.environment = t
  scene.backgroundIntensity = 0.72
  scene.environmentIntensity = 0.37
  scene.backgroundRotation.y = scene.environmentRotation.y = 1.85
}
export let level = 1,
  res = 0.9
const screen = new T.Scene(),
  lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const target = new T.WebGLRenderTarget(2, 2, {
  depthTexture: new T.DepthTexture(2, 2),
  type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
})
const uniforms = {
  zMap: { value: target.depthTexture },
  frustumSize: { value: new T.Vector2() },
  frame: { value: target.texture },
  pixel: { value: new T.Vector2() },
  pulse: { value: 0 },
  clock: { value: 0 },
  timeWarp: { value: 0 },
  quality: { value: 1 },
  lightUV: { value: new T.Vector2() },
  glare: { value: 0 },
}
screen.add(
  new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      depthTest: false,
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform sampler2D frame;
 uniform sampler2D zMap;
 uniform vec2 frustumSize;
 uniform vec2 pixel,lightUV;
 uniform float glare;
 uniform float pulse,clock,timeWarp,quality;
 varying vec2 v;
 float meters(vec2 uv){
   float depth=texture2D(zMap,uv).x;
   return .07/(1.-depth*(1.-.07/1050.));
 }
 // Trace short reflections only on damp asphalt. Road shaders store the
 // surface mask in the spare alpha channel of the HDR color buffer.
 vec3 reflectedStreet(vec3 color,vec3 position,vec3 n,float wet){
    vec3 dir=reflect(normalize(position),n);
    if(dir.z>=-.025)return color;
    float last=0.;
    for(int k=1;k<=12;k++){
      float stepSize=.14*float(k*k)+.22*float(k);
      vec3 p=position+dir*stepSize;
      vec2 st=.5-.5*p.xy/(p.z*frustumSize);
      if(any(greaterThan(abs(st-.5),vec2(.498))))break;
      float delta=-p.z-meters(st);
      if(delta>0.&&delta<stepSize-last+.55){
        float end=stepSize;
        for(int j=0;j<3;j++){
          float mid=(last+end)*.5;
          vec3 q=position+dir*mid;
          st=.5-.5*q.xy/(q.z*frustumSize);
          if(-q.z>meters(st))end=mid;else last=mid;
        }
        vec4 hit=texture2D(frame,st);
        float weight=wet*smoothstep(.0,.14,st.y)*(1.-smoothstep(9.,24.,stepSize));
        if(hit.a>.96)return mix(color,min(vec3(1.2),hit.rgb),.47*weight);
        break;
      }
      last=stepSize;
    }
    return color;
 }
 vec3 highlight(vec2 uv){return max(vec3(0.),min(vec3(6.),texture2D(frame,uv).rgb)-1.);}
 void main(){
 vec2 d=v-.5;
 float r=length(d);
 vec2 wave=d*pulse*(.014*sin(r*33.-clock*6.)+.006*sin(v.y*93.+clock));
 vec2 uv=v+wave;
 vec4 source=texture2D(frame,uv);
 vec3 col=source.rgb;
 if(quality>.5){
 float depth=meters(uv);
 vec3 point=vec3((uv*2.-1.)*frustumSize,-1.)*depth;
 vec3 normal=normalize(cross(dFdx(point),dFdy(point)));
 if(quality>1.5&&source.a<.8&&depth<55.)
   col=reflectedStreet(col,point,normal,(source.a-.25)*2.);
 float contact=0.;
 for(int i=0;i<6;i++){
 float a=float(i)*2.4;
 vec2 p=vec2(cos(a),sin(a))*pixel*(2.+float(i)*2.);
 float delta=depth-meters(uv+p);
 contact+=smoothstep(.012,.13,delta)*(1.-smoothstep(.18,1.3,delta));
 col+=.019*highlight(uv+p);
 }
 col*=1.-.064*contact*(1.-smoothstep(15.,60.,depth));
 }
 if(pulse>.01){
 vec2 b=d*.009*pulse;
 col.r=mix(col.r,texture2D(frame,uv+b).r,.7);
 col.b=mix(col.b,texture2D(frame,uv-b).b,.7);
 }
 vec2 a=(lightUV-v)*vec2(pixel.y/pixel.x,1.);
 float radius=length(a);
 float light=glare*.63*exp(-4.1*radius);
 col+=vec3(1.,.6,.3)*light*(.23+min(col.r,1.3)*.6);
 col*=.96-.53*r*r;
 col=clamp((col*(2.51*col+.03))/(col*(2.43*col+.59)+.14),0.,1.);
 col=mix(col,vec3(dot(col,vec3(.24,.64,.12)))*vec3(.72,.9,1.12),timeWarp*.65);
 col+=vec3(-.005,.006,.012)*(1.-col);
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 gl_FragColor.rgb+=.014*(fract(sin(dot(gl_FragCoord.xy,vec2(41.98,78.23)))*43758.54)-.5);
 }`,
    }),
  ),
)
// Compile close-range materials against the same target and shadow settings
// as the street before vehicles enter the camera's near field.
let preview: T.Object3D | undefined
export function prepareTraffic(mesh: T.Object3D) {
  preview = mesh
  renderer.setRenderTarget(target)
  renderer.compile(mesh, camera, scene)
  renderer.setRenderTarget(null)
}
export function resize(q = level, r = res) {
  const changeShadows = renderer.shadowMap.enabled !== q > 0
  level = q
  res = r
  const w = Math.round(innerWidth * r),
    h = Math.round(innerHeight * r)
  renderer.setSize(w, h, false)
  target.setSize(w, h)
  uniforms.pixel.value.set(1 / w, 1 / h)
  uniforms.quality.value = q
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  uniforms.frustumSize.value.set(
    1 / camera.projectionMatrix.elements[0],
    1 / camera.projectionMatrix.elements[5],
  )
  renderer.shadowMap.enabled = q > 0
  const size = q > 1 ? 2048 : 1024
  if (size !== sun.shadow.mapSize.x) {
    sun.shadow.map?.dispose()
    sun.shadow.map = null
    sun.shadow.mapSize.setScalar(size)
  }
  if (preview && changeShadows) prepareTraffic(preview)
}
window.addEventListener('resize', () => resize())
resize()
export function draw(t: number, pulse: number, timeWarp: number) {
  uniforms.clock.value = t
  uniforms.pulse.value = pulse
  uniforms.timeWarp.value = timeWarp
  sun.target.position.copy(camera.position).add(new V(0, 8, -28))
  sun.position.copy(sun.target.position).add(new V(49 + 9 * Math.sin(0.04 * t), 99, -84))
  const source = new V(32, 84, -148).applyQuaternion(camera.quaternion.clone().invert())
  uniforms.glare.value = T.MathUtils.smoothstep(-source.z, 0, 70)
  source.applyMatrix4(camera.projectionMatrix)
  uniforms.lightUV.value.set(source.x * 0.5 + 0.5, source.y * 0.5 + 0.5)
  renderer.setRenderTarget(target)
  renderer.render(scene, camera)
  renderer.setRenderTarget(null)
  renderer.render(screen, lens)
}
