import * as T from 'three'
import { avenue } from './reflections'

// The atlas reserves its last three tiles for sidewalk, street signs and
// untextured metal. Keep the glass response off these and off stone mullions.
export function glazing(mat: T.MeshStandardMaterial, panes: T.Texture) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.panes = { value: panes }
    shader.uniforms.avenue = avenue
    shader.fragmentShader =
      'uniform sampler2D panes;uniform samplerCube avenue;\n' +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
 #include <roughnessmap_fragment>
 vec2 cell=floor(vec2(vMapUv.x,1.-vMapUv.y)*4.);
 float tile=dot(cell,vec2(1.,4.));
 vec2 coords=fract(vec2(vMapUv.x,1.-vMapUv.y)*4.);
 vec2 uvGlass=(vec2(mod(tile,3.),floor(tile/3.))+coords)/3.;
 float office=texture2D(panes,vec2(uvGlass.x,1.-uvGlass.y)).r;
 float shop=step(8.5,tile)*step(tile,12.5)*step(.265,coords.y)*step(coords.y,.94);
 float pane=tile<8.5?office:shop;
 vec3 displayLight=vec3(0.);
 if(shop>.5){
   vec3 look=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
   vec3 outward=inverseTransformDirection(normalize(vNormal),viewMatrix);
   vec3 right=normalize(cross(vec3(0.,1.,0.),outward)+vec3(.00001));
   float depth=.095/max(.33,dot(look,outward));
   vec2 inside=coords-vec2(dot(look,right),look.y*1.65)*depth;
   inside=vec2(fract(inside.x),clamp(inside.y,.269,.936));
   vec2 shopUV=(cell+inside)*.25;
   vec3 room=texture2D(map,vec2(shopUV.x,1.-shopUV.y),.1).rgb;
   float rail=abs(fract(coords.x*8.)-.5);
   float bars=smoothstep(.46,.485,rail);
   pane*=1.-bars;
   diffuseColor.rgb=mix(room*.52,vec3(.043,.045,.046),bars);
   displayLight=room*(.17+.85*smoothstep(.34,.85,room.g))*pane;
 }
 // Exposed concrete cores and steel joists across the cut faces.
 if(tile>14.5&&abs(vColor.r-.095)<.001&&abs(vColor.g-.095)<.001){
   vec2 web=abs(fract(coords*vec2(7.,10.))-.5);
   float beam=smoothstep(.408,.44,max(web.x,web.y));
   float vents=smoothstep(.29,.32,web.y)*step(.19,web.x);
   vec3 deck=texture2D(map,vec2(.25,0.)+coords*.249).rgb;
   diffuseColor.rgb=mix(deck*.24,vec3(.021,.027,.033),beam);
   diffuseColor.rgb+=vec3(.08,.073,.053)*vents;
 }
 vec2 panels=floor(coords*vec2(12.,6.));
 float variation=fract(52.982*fract(dot(panels,vec2(.06711,.00584))));
 roughnessFactor=mix(roughnessFactor,.095+variation*.115,pane);
 diffuseColor.rgb*=mix(1.,.49+.32*variation,pane);
 `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
 #include <metalnessmap_fragment>
 metalnessFactor=mix(.08,.48,pane);
 `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
 // A second, parallax-shifted facade lobe gives reflected windows a
 // different motion from the fixed blinds behind each pane.
 vec3 refl=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
 float cosView=max(0.,dot(normalize(vViewPosition),normal));
 vec2 address=fract(vec2(refl.x+refl.z,refl.y)*vec2(.83,.87)+variation*.006);
 vec3 opposite=texture2D(map,vec2(.252,.752)+address*.246).rgb;
 float edge=.21+.085*sin(7.*refl.x-4.*refl.z);
 vec3 skyline=mix(opposite*vec3(.63,.81,1.),vec3(.34,.48,.65),smoothstep(edge,edge+.018,refl.y));
 float fresnel=.19+.81*pow(1.-clamp(cosView,0.,1.),4.);
 vec3 reflected=textureCube(avenue,normalize(refl+vec3(.013,0.,-.009)*(variation-.5)),.42).rgb;
 vec3 outlook=mix(reflected*1.27,skyline,step(tile,8.)*smoothstep(.08,.55,refl.y)*.65);
 outgoingLight+=pane*(fresnel+.16)*(outlook+vec3(.009,.016,.022));
 outgoingLight+=displayLight;
 // Warm light leaking out of occupied offices.
 outgoingLight+=pane*step(.952,variation)*step(tile,8.)*vec3(.15,.074,.021);
 #include <opaque_fragment>
 `,
        )
  }
}

// Use the road's tiled coordinates so weathering stays on the surface
// when the street folds. The low preset uses the same markings with a
// single filtered albedo sample.
export function weather(mat: T.MeshStandardMaterial) {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        `
 #include <roughnessmap_fragment>
 float crossStreet=abs(mod(vMapUv.x*8.-4.,56.)-28.);
 float curb=smoothstep(6.4,8.85,crossStreet)*(1.-smoothstep(9.,10.,crossStreet));
 float wheel=abs(mod(crossStreet+.07,4.2)-2.1);
 float track=1.-smoothstep(.02,.54,abs(wheel-.78));
 vec2 grain=texture2D(map,vMapUv*vec2(.23,.12),1.3).rg;
 float damp=1.-smoothstep(.05,.35,grain.x-.065*curb);
 damp=(.46+.54*damp)*(.44+.44*curb);
 diffuseColor.rgb*=1.-.29*track-.26*damp-.26*curb;
 roughnessFactor=.73-.19*damp;
 `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
 #include <normal_fragment_maps>
 normal=normalize(mix(normal,nonPerturbedNormal,.89*damp));
 `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
 vec3 r=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
 float grazing=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
 float skyStrip=1.-smoothstep(.035,.45,abs(r.x));
 outgoingLight+=vec3(.19,.22,.27)*grazing*damp*(.08+skyStrip*.32);
 #include <opaque_fragment>
 gl_FragColor.a=.25+.5*damp;
 `,
      )
  }
}
