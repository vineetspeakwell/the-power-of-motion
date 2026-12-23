import { clamp01 } from './physics'
import { engine } from './engine'
import { sim } from './sim'
import { BUILDINGS, city } from './city'

/**
 * All sound is synthesised in the browser with the Web Audio API: no files to
 * download. It stays silent until the visitor switches it on.
 */
class Sound {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private g: Record<string, GainNode> = {}
  private gear: OscillatorNode[] = []
  private windFilter!: BiquadFilterNode
  private on = false

  private build() {
    const c = new AudioContext()
    this.ctx = c
    this.master = c.createGain()
    this.master.gain.value = 0
    const comp = c.createDynamicsCompressor()
    this.master.connect(comp).connect(c.destination)

    const len = c.sampleRate * 4
    const buf = c.createBuffer(1, len, c.sampleRate)
    const d = buf.getChannelData(0)
    let b0 = 0
    let b1 = 0
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1
      b0 = 0.985 * b0 + w * 0.1
      b1 = 0.9 * b1 + w * 0.2
      d[i] = (b0 + b1 * 0.5) * 0.8
    }
    const noise = (name: string, type: BiquadFilterType, freq: number, q: number) => {
      const s = c.createBufferSource()
      s.buffer = buf
      s.loop = true
      s.playbackRate.value = 0.8 + Math.random() * 0.4
      const f = c.createBiquadFilter()
      f.type = type
      f.frequency.value = freq
      f.Q.value = q
      const g = c.createGain()
      g.gain.value = 0
      s.connect(f).connect(g).connect(this.master)
      s.start()
      this.g[name] = g
      return f
    }
    this.windFilter = noise('wind', 'bandpass', 420, 0.5)
    noise('blade', 'lowpass', 520, 0.7)
    noise('city', 'lowpass', 240, 0.3)

    const tone = (name: string, types: [OscillatorType, number, number][], cut: number) => {
      const g = c.createGain()
      g.gain.value = 0
      const f = c.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = cut
      f.connect(g).connect(this.master)
      this.g[name] = g
      return types.map(([type, freq, vol]) => {
        const o = c.createOscillator()
        o.type = type
        o.frequency.value = freq
        const v = c.createGain()
        v.gain.value = vol
        o.connect(v).connect(f)
        o.start()
        return o
      })
    }
    tone('hum', [['sine', 50, 0.7], ['triangle', 100, 0.5], ['sine', 150, 0.16], ['sawtooth', 100, 0.05]], 700)
    this.gear = tone('gear', [['sawtooth', 90, 0.35], ['square', 141, 0.14]], 620)
  }

  toggle(on: boolean) {
    this.on = on
    if (on && !this.ctx) {
      try {
        this.build()
      } catch {
        return false
      }
    }
    if (!this.ctx) return false
    if (on) void this.ctx.resume().catch(() => undefined)
    this.master.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.25)
    if (on) this.click(620)
    return true
  }

  tick() {
    if (!this.on || !this.ctx) return
    const now = this.ctx.currentTime
    const set = (n: string, v: number, tau = 0.12) => this.g[n]?.gain.setTargetAtTime(v, now, tau)
    const id = engine.stage?.id ?? ''
    const stage = engine.stage?.stage
    const near = stage ? 1 : 0.25
    const w = clamp01(sim.wind / 26)
    const spin = clamp01(Math.abs(sim.rpm) / 40)
    set('wind', (0.04 + w * 0.5) * (stage === 'world' || stage === 'types' ? 1 : 0.25) * near)
    this.windFilter.frequency.setTargetAtTime(260 + w * 900, now, 0.4)
    // Each blade passing gives one soft swoosh: three per turn.
    const beat = 0.5 + 0.5 * Math.cos(3 * sim.angle)
    set('blade', spin * (0.25 + 0.75 * beat ** 3) * 0.55 * (stage === 'world' ? 1 : 0.2), 0.03)
    const inside = id === 'exploded' || stage === 'drive' ? 1 : id === 'anatomy' ? 0.4 : 0
    set('gear', spin * 0.1 * inside)
    this.gear[0]?.frequency.setTargetAtTime(38 + Math.abs(sim.rpm) * 4.2, now, 0.1)
    this.gear[1]?.frequency.setTargetAtTime(59 + Math.abs(sim.rpm) * 6.4, now, 0.1)
    const gen = stage === 'generator' || stage === 'drive' ? 1 : stage === 'world' || stage === 'journey' ? 0.4 : 0
    set('hum', sim.level * 0.14 * gen)
    // The town murmurs louder as more of it has power
    set('city', stage === 'city' ? 0.12 + 0.5 * (city.powered / BUILDINGS) : id === 'finale' ? 0.35 : 0, 0.5)
  }

  private blip(freq: number, at: number, dur: number, vol: number, type: OscillatorType = 'sine', to = freq) {
    if (!this.on || !this.ctx) return
    const c = this.ctx
    const t = c.currentTime + at
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    o.frequency.exponentialRampToValueAtTime(to, t + dur)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur)
    o.connect(g).connect(this.master)
    o.start(t)
    o.stop(t + dur + 0.02)
  }
  click(f = 880) {
    this.blip(f, 0, 0.07, 0.1, 'triangle', f * 0.7)
  }
  spark() {
    for (let i = 0; i < 5; i++) this.blip(1400 + Math.random() * 2600, i * 0.028, 0.04, 0.07, 'sawtooth', 300)
  }
  success() {
    ;[392, 494, 587, 784].forEach((f, i) => this.blip(f, i * 0.085, 0.7, 0.13, 'triangle'))
  }
  wrong() {
    this.blip(190, 0, 0.22, 0.13, 'triangle', 120)
  }
}

export const sound = new Sound()
