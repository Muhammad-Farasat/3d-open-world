import { camera } from './render'
import { V, Y } from './art'
import type { Vector3 } from 'three'
class Soundscape {
  ctx?: AudioContext
  master!: GainNode
  ambience!: BiquadFilterNode
  noise!: AudioBuffer
  muted = false
  volume = 0.65
  start() {
    if (this.ctx) {
      void this.ctx.resume()
      this.adjust()
      return
    }
    const c = (this.ctx = new AudioContext())
    this.master = c.createGain()
    this.master.connect(c.destination)
    this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate)
    const a = this.noise.getChannelData(0)
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1
    const wind = c.createBufferSource()
    wind.buffer = this.noise
    wind.loop = true
    this.ambience = c.createBiquadFilter()
    this.ambience.frequency.value = 410
    wind.connect(this.ambience).connect(this.master)
    wind.start()
    this.adjust()
  }
  adjust() {
    if (this.ctx)
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.62, this.ctx.currentTime, 0.04)
  }
  burst(hz: number, length: number, gain = 0.45, pos?: Vector3, noise = false) {
    const c = this.ctx
    if (!c || this.muted) return
    const t = c.currentTime,
      env = c.createGain(),
      filter = c.createBiquadFilter()
    let source: AudioScheduledSourceNode
    if (noise) {
      const src = c.createBufferSource()
      src.buffer = this.noise
      source = src
      filter.frequency.value = hz
    } else {
      const src = c.createOscillator()
      src.type = 'triangle'
      src.frequency.setValueAtTime(hz, t)
      src.frequency.exponentialRampToValueAtTime(hz * 0.34, t + length)
      source = src
      filter.frequency.value = hz * 2
    }
    source.connect(filter).connect(env)
    if (pos) {
      const pan = c.createPanner()
      pan.refDistance = 7
      pan.setPosition(pos.x, pos.y, pos.z)
      env.connect(pan).connect(this.master)
    } else env.connect(this.master)
    env.gain.setValueAtTime(0.001, t)
    env.gain.linearRampToValueAtTime(gain, t + Math.min(0.12, length * 0.18))
    env.gain.exponentialRampToValueAtTime(0.001, t + length)
    source.start(t)
    source.stop(t + length)
  }
  tick(rate: number) {
    if (!this.ctx) return
    const c = this.ctx,
      p = camera.position,
      d = camera.getWorldDirection(new V()),
      u = Y.clone().applyQuaternion(camera.quaternion)
    c.listener.setPosition(p.x, p.y, p.z)
    c.listener.setOrientation(d.x, d.y, d.z, u.x, u.y, u.z)
    this.ambience.frequency.setTargetAtTime(rate < 0 ? 1900 : rate * 390 + 55, c.currentTime, 0.15)
  }
}
export const audio = new Soundscape()
