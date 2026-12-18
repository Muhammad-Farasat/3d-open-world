import * as T from 'three'
import type { City } from './city'

// Capture the street once, before adding moving actors. Using the low-detail
// materials avoids reading the same texture while the cube is being rendered.
export const avenue = { value: null as T.CubeTexture | null }
export function captureAvenue(renderer: T.WebGLRenderer, scene: T.Scene, city: City) {
  const map = new T.WebGLCubeRenderTarget(384, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const probe = new T.CubeCamera(0.2, 410, map)
  probe.position.set(-1.4, 1.65, -62)
  const shadows = renderer.shadowMap.enabled
  renderer.shadowMap.enabled = false
  city.lod(probe.position, 0)
  probe.update(renderer, scene)
  renderer.shadowMap.enabled = shadows
  avenue.value = map.texture
}
