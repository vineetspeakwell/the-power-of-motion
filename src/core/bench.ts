import { clamp, ease, TAU } from './physics'
import { views } from './views'

/**
 * The induction bench: one magnet, one coil, one lamp.
 *
 * Flux is worked out from the magnet's angle and distance, and the voltage is
 * its measured rate of change, so turning the magnet and sliding it both induce
 * a voltage without any special cases.
 */
const A = Math.PI * 0.03 ** 2 // coil area, m2
const LAMP = 14.4 // ohm: a 12 V, 10 W lamp
const R_TURN = 0.012 // ohm per turn
const J = 0.0032 // moment of inertia of the magnet, kg m2
export const LAMP_W = 10

/** Slider 0..1 to metres between magnet and coil. */
export const gapM = (d: number) => 0.022 + (1 - d) * 0.13
/** How much of the magnet's field reaches the coil. */
export const reach = (d: number) => (1 + (gapM(d) / 0.05) ** 2) ** -1.5

export const SCOPE = 480
export const scope = {
  flux: new Float32Array(SCOPE),
  emf: new Float32Array(SCOPE),
  amps: new Float32Array(SCOPE),
  i: 0,
  /** seconds covered by the buffer */
  span: 4,
}
export const benchState = {
  w: 0, // rad/s
  hand: false,
  time: 0,
  slowK: 1,
  peak: 0,
  dist: 0.8,
}
let prev: number | null = null
let acc = 0
let sampleAcc = 0

export function stepBench(dt: number) {
  const b = views.gen
  const s = benchState
  s.slowK += ((b.slow ? 0.14 : 1) - s.slowK) * ease(dt, 0.12)
  const real = dt * s.slowK
  s.time += real
  const h = 1 / 480
  acc += real
  let guard = 0
  while (acc >= h && guard++ < 60) {
    acc -= h
    if (b.held === 'magnet') {
      // Angle is set directly by the pointer; w is measured by the stage.
    } else if (s.hand) {
      const drag = 0.25 * Math.sign(s.w) + 0.14 * s.w
      const brake = Math.abs(s.w) > 0.05 ? (b.amps * b.emf) / (J * s.w) : 0
      const dw = (drag + brake) * h
      s.w = Math.abs(dw) >= Math.abs(s.w) && Math.abs(s.w) < 0.4 ? 0 : s.w - dw
      b.angle += s.w * h
    } else {
      const want = ((b.motor * TAU) / 60) * (b.reverse ? 1 : -1)
      s.w += (want - s.w) * ease(h, 0.35)
      b.angle += s.w * h
    }
    s.dist += (b.distance - s.dist) * ease(h, b.held === 'slide' ? 0.02 : 0.06)
    const flux = b.field * A * reach(s.dist) * Math.cos(b.angle)
    const raw = prev === null ? 0 : (-b.turns * (flux - prev)) / h
    prev = flux
    // A few milliseconds of coil inductance keeps the trace clean.
    b.emf += (clamp(raw, -60, 60) - b.emf) * ease(h, 0.004)
    const loop = LAMP + R_TURN * b.turns
    const target = b.load ? b.emf / loop : 0
    b.amps += (target - b.amps) * ease(h, 0.004)
    b.flux = flux
    b.watts += (b.amps * b.amps * LAMP - b.watts) * ease(h, 0.12)
    sampleAcc += h
    if (sampleAcc >= scope.span / SCOPE) {
      sampleAcc -= scope.span / SCOPE
      scope.flux[scope.i] = flux * 1000
      scope.emf[scope.i] = b.emf
      scope.amps[scope.i] = b.amps
      scope.i = (scope.i + 1) % SCOPE
    }
  }
  if (guard >= 60) acc = 0
  b.freq = Math.abs(s.w) / TAU
  b.rpm = (Math.abs(s.w) * 60) / TAU
  s.peak = b.turns * b.field * A * reach(s.dist) * Math.abs(s.w)
}

/** Brightness the eye would see, 0 to 1. */
export const glowOf = (w: number) => clamp((w / LAMP_W) ** 0.42, 0, 1.15)
