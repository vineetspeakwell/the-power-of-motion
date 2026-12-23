import {
  clamp,
  ease,
  equivalentWind,
  noise1,
  operate,
  radToRpm,
  ratedKW,
  REF,
  refConfig,
  rpmToRad,
  TAU,
  type Operating,
  type TurbineConfig,
} from './physics'
import { ui, type ControlMode } from './store'

/** Fastest the rotor may be driven by hand, rad/s (50 rpm). */
export const HAND_MAX = rpmToRad(50)
/** Below this speed the generator is not connected. */
const GEN_CUT_IN_RPM = 6

/**
 * The single source of truth for the turbine. Mutable on purpose: it changes
 * every frame, and React only ever reads it through small DOM writers.
 */
class TurbineSim {
  mode: ControlMode = 'auto'
  /** Wind the visitor asked for, m/s */
  windSet = 7.5
  /** Wind right now, with gusts, m/s */
  wind = 6
  windAvg = 6
  /** Wind made by sweeping the mouse, m/s */
  handWind = 0
  /** Unit direction of the hand-made wind on screen, for the particles */
  handDirX = 1
  handDirY = 0

  cfg: TurbineConfig = refConfig()
  count = 1
  hours = 24

  /** Rotor speed, rad/s. Positive is clockwise seen from the front. */
  omega = rpmToRad(4)
  angle = 0
  /** Blade pitch shown in 3D, degrees */
  pitch = 0
  tripped = false
  restarting = 0

  op: Operating = operate(6, this.cfg)
  /** Electrical output of one turbine, kW */
  elec = 0
  mech = 0
  /** Slowly smoothed output used for lights and glow, 0 to 1 of rated */
  level = 0
  energyKWh = 0
  peakKW = 0

  /** Input from the rotor controller */
  hand = { active: false, omega: 0, weight: 0 }
  grab = { active: false, target: 0 }

  get rpm() {
    return radToRpm(this.omega)
  }
  get manual() {
    return this.mode === 'circle' || this.mode === 'drag'
  }
  get rated() {
    return this.manual ? REF.ratedKW : ratedKW(this.cfg.radius)
  }
  get status(): string {
    if (this.manual) {
      if (Math.abs(this.rpm) > 42) return 'Overspeed: output held at its limit'
      if (this.elec >= REF.ratedKW * 0.995) return 'At rated power'
      if (this.elec > 0) return 'Generating from your motion'
      return Math.abs(this.rpm) > 0.4 ? 'Turning, below generating speed' : 'At rest'
    }
    if (this.tripped) return 'Stopped: storm protection'
    if (this.restarting > 0) return 'Restarting after high wind'
    if (this.op.state === 'calm') return 'Waiting for wind'
    if (this.op.state === 'rated') return 'At rated power'
    return 'Generating'
  }

  setMode(m: ControlMode) {
    if (this.mode === m) return
    this.mode = m
    this.grab.active = false
    this.hand.active = false
    this.tripped = false
    if (ui().mode !== m) ui().set({ mode: m })
  }

  /** Give the rotor a push, used by the keyboard and button alternatives. */
  push(direction: 1 | -1, strength = 1) {
    if (!this.manual) this.setMode('circle')
    this.omega = clamp(this.omega + direction * strength * 0.55, -HAND_MAX, HAND_MAX)
  }

  stop() {
    this.omega *= 0.2
  }

  private acc = 0
  step(time: number, dt: number) {
    // Fixed sub-steps keep the feel identical at 30, 60 or 144 frames per second.
    this.acc += dt
    const h = 1 / 120
    let n = 0
    while (this.acc >= h && n < 12) {
      this.advance(time, h)
      this.acc -= h
      n++
    }
    if (n === 12) this.acc = 0
    this.energyKWh += (this.elec * dt) / 3600
    if (this.elec > this.peakKW) this.peakKW = this.elec
    this.level += (clamp(this.elec / this.rated, 0, 1) - this.level) * ease(dt, 0.45)
  }

  private advance(time: number, dt: number) {
    if (this.manual) this.advanceManual(dt)
    else this.advanceWind(time, dt)
    this.angle = (this.angle + this.omega * dt) % (TAU * 1000)
  }

  private advanceManual(dt: number) {
    let w = this.omega
    if (this.grab.active) {
      // The blade is held: a stiff, critically damped spring to the pointer.
      const gap = this.grab.target - this.angle
      const k = 190
      const c = 2 * Math.sqrt(k)
      w += clamp(k * gap - c * w + c * this.hand.omega, -140, 140) * dt
    } else if (this.hand.active) {
      // The pointer drags the rotor round like a hand on a heavy wheel.
      const target = clamp(this.hand.omega, -HAND_MAX, HAND_MAX)
      const faster = Math.abs(target) > Math.abs(w) || target * w < 0
      const pull = (target - w) / (faster ? 0.3 : 0.75)
      w += clamp(pull, -11, 11) * this.hand.weight * dt
    } else {
      // Coasting: bearing friction, air drag, and the load on the generator.
      const s = Math.sign(w)
      const load = (this.elec / REF.ratedKW) * 0.1
      const drag = 0.035 + 0.13 * Math.abs(w) + 0.022 * w * w + load
      const dv = drag * dt
      w = Math.abs(w) <= dv ? 0 : w - s * dv
    }
    this.omega = clamp(w, -HAND_MAX, HAND_MAX)

    const n = Math.abs(this.rpm)
    // Along the best-efficiency line, rotor speed tracks wind speed, so power goes with the cube.
    const elec = n < GEN_CUT_IN_RPM ? 0 : REF.ratedKW * Math.min(1, (n / REF.ratedRPM) ** 3)
    this.elec = elec
    const c = refConfig()
    this.mech = elec / (c.etaDrive * c.etaGen)
    this.wind += (equivalentWind(elec, c) - this.wind) * ease(dt, 0.12)
    this.windAvg = this.wind
    this.op = {
      ...operate(this.wind, c),
      mech: this.mech,
      elec,
      rpm: n,
      torque: n > 1 ? this.mech / rpmToRad(n) : 0,
      state: elec >= REF.ratedKW * 0.995 ? 'rated' : elec > 0 ? 'generating' : 'calm',
      lossGear: this.mech * (1 - c.etaDrive),
      lossGen: this.mech * c.etaDrive * (1 - c.etaGen),
    }
    this.pitch += (0 - this.pitch) * ease(dt, 0.8)
  }

  private advanceWind(time: number, dt: number) {
    const target = this.mode === 'wind' ? this.handWind : this.windSet
    const gust = 1 + 0.055 * noise1(time * 0.45, 1) + 0.03 * noise1(time * 1.7, 2)
    this.wind += (target * gust - this.wind) * ease(dt, this.mode === 'wind' ? 0.25 : 0.7)
    this.windAvg += (this.wind - this.windAvg) * ease(dt, 0.9)

    if (!this.tripped && this.windAvg > REF.cutOut) this.tripped = true
    if (this.tripped && this.windAvg < REF.restart) {
      this.tripped = false
      this.restarting = 3
    }
    if (this.restarting > 0) this.restarting -= dt

    const op = operate(this.wind, this.cfg, this.tripped)
    const goal = rpmToRad(op.rpm)
    const tau = this.tripped ? 1.6 : goal > this.omega ? 1.7 : 2.6
    this.omega += (goal - this.omega) * ease(dt, tau)

    // Output follows the rotor as it spins up or down.
    const ratio = goal > 0.05 ? clamp(this.omega / goal, 0, 1) ** 3 : 0
    this.elec = op.elec * ratio
    this.mech = op.mech * ratio
    this.op = { ...op, elec: this.elec, mech: this.mech, lossGear: op.lossGear * ratio, lossGen: op.lossGen * ratio }

    const over = this.op.state === 'rated' ? clamp((this.wind - REF.rated) * 1.7, 0, 22) : 0
    const want = this.tripped ? 86 : op.state === 'calm' ? 0 : over
    this.pitch += (want - this.pitch) * ease(dt, 0.9)
  }

  resetConfig() {
    this.cfg = refConfig()
    this.count = 1
    this.hours = 24
    this.windSet = 7.5
    this.tripped = false
  }
}

export const sim = new TurbineSim()

/** Copy session bests into saved progress now and then. */
let since = 0
let base = { peak: ui().peakKW, energy: ui().energyKWh }
export function saveStats(dt: number) {
  since += dt
  if (since < 2) return
  since = 0
  const peakKW = Math.max(base.peak, sim.peakKW)
  const energyKWh = base.energy + sim.energyKWh
  const s = ui()
  if (peakKW !== s.peakKW || Math.abs(energyKWh - s.energyKWh) > 0.01) s.set({ peakKW, energyKWh })
}
export function resetStats() {
  base = { peak: 0, energy: 0 }
  sim.energyKWh = 0
  sim.peakKW = 0
}
