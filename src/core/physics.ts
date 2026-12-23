/**
 * Pure physics used across the site. No state and no DOM in here, so every
 * number on the page can be traced back to one of these functions.
 *
 * All values are illustrative: they describe one invented, internally
 * consistent 500 kW machine, not a product.
 */

export const TAU = Math.PI * 2
export const G = 9.81
/** Betz limit: no open rotor can take more than 16/27 of the wind's power. */
export const BETZ = 16 / 27

/** The reference turbine. Everything on the page is measured against it. */
export const REF = {
  radius: 20, // m
  hubHeight: 40, // m
  ratedKW: 500,
  cutIn: 3, // m/s
  rated: 12, // m/s
  cutOut: 25, // m/s
  restart: 20, // m/s, wind must fall below this before the machine restarts
  cp: 0.42,
  etaDrive: 0.96,
  etaGen: 0.94,
  ratedRPM: 35,
  tsr: 7, // design tip-speed ratio
  gear: 43,
  density: 1.225, // kg/m3 at sea level, 15 C
} as const

export interface TurbineConfig {
  radius: number
  density: number
  cp: number
  etaDrive: number
  etaGen: number
}

export const refConfig = (): TurbineConfig => ({
  radius: REF.radius,
  density: REF.density,
  cp: REF.cp,
  etaDrive: REF.etaDrive,
  etaGen: REF.etaGen,
})

export type OpState = 'calm' | 'generating' | 'rated' | 'storm'

export interface Operating {
  state: OpState
  /** Swept area, m2 */
  area: number
  /** Power carried by the wind through the rotor disc, kW */
  available: number
  /** Power on the main shaft, kW */
  mech: number
  /** Power at the terminals, kW */
  elec: number
  rpm: number
  /** Main-shaft torque, kN m */
  torque: number
  lossGear: number
  lossGen: number
  ratedKW: number
}

export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x)
export const clamp01 = (x: number) => clamp(x, 0, 1)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
/** Frame-rate independent smoothing factor for a time constant in seconds. */
export const ease = (dt: number, tau: number) => 1 - Math.exp(-dt / tau)
export const rpmToRad = (rpm: number) => (rpm * TAU) / 60
export const radToRpm = (w: number) => (w * 60) / TAU

/** A = pi r^2 */
export const sweptArea = (r: number) => Math.PI * r * r
/** P = 1/2 rho A v^3, returned in kW */
export const windPowerKW = (v: number, r: number, rho: number) => (0.5 * rho * sweptArea(r) * v ** 3) / 1000
/** The model keeps a constant rating per square metre of rotor. */
export const ratedKW = (r: number) => REF.ratedKW * (r / REF.radius) ** 2
/** Longer blades turn slower: tip speed is what stays constant. */
export const ratedRPM = (r: number) => (REF.ratedRPM * REF.radius) / r

/** Steady-state operating point of the model turbine at wind speed v. */
export function operate(v: number, c: TurbineConfig, stopped = false): Operating {
  const area = sweptArea(c.radius)
  const available = windPowerKW(v, c.radius, c.density)
  const eta = c.etaDrive * c.etaGen
  const rated = ratedKW(c.radius)
  const base = { area, available, ratedKW: rated }
  if (stopped || v > REF.cutOut)
    return { ...base, state: 'storm', mech: 0, elec: 0, rpm: 0, torque: 0, lossGear: 0, lossGen: 0 }
  if (v < REF.cutIn)
    return {
      ...base,
      state: 'calm',
      mech: 0,
      elec: 0,
      rpm: ratedRPM(c.radius) * 0.1 * (v / REF.cutIn),
      torque: 0,
      lossGear: 0,
      lossGen: 0,
    }
  const cp = Math.min(c.cp, BETZ)
  let mech = available * cp
  let state: OpState = 'generating'
  if (mech * eta >= rated) {
    mech = rated / eta
    state = 'rated'
  }
  const rpm = Math.min(ratedRPM(c.radius), radToRpm((REF.tsr * v) / c.radius))
  return {
    ...base,
    state,
    mech,
    elec: mech * eta,
    rpm,
    torque: mech / rpmToRad(rpm),
    lossGear: mech * (1 - c.etaDrive),
    lossGen: mech * c.etaDrive * (1 - c.etaGen),
  }
}

/** Wind speed that would give this electrical output from the reference machine. */
export const equivalentWind = (kw: number, c: TurbineConfig) =>
  Math.cbrt((kw * 1000) / (0.5 * c.density * sweptArea(c.radius) * c.cp * c.etaDrive * c.etaGen))

/**
 * Power coefficient as a function of tip-speed ratio and pitch, using the
 * widely published empirical fit by Heier, scaled so its peak matches REF.cp.
 */
export function cpCurve(lambda: number, pitchDeg: number): number {
  const b = Math.max(0, pitchDeg)
  const li = 1 / (1 / (lambda + 0.08 * b) - 0.035 / (b ** 3 + 1))
  const cp = 0.5176 * (116 / li - 0.4 * b - 5) * Math.exp(-21 / li) + 0.0068 * lambda
  // Negative pitch pushes the blade toward stall: a simple penalty is enough here.
  const stall = pitchDeg < 0 ? 1 - Math.min(0.75, (pitchDeg / 12) ** 2 * 1.4) : 1
  return clamp((cp * REF.cp * stall) / 0.48, 0, BETZ)
}

export interface AeroPoint {
  veff: number
  cp: number
  lambda: number
  rpm: number
  torque: number
  mech: number
  available: number
}

/** Steady operating point for the wind-tunnel section, with pitch and yaw error. */
export function aeroPoint(v: number, yawDeg: number, pitch: number, radius: number, rho: number): AeroPoint {
  const veff = v * Math.max(0, Math.cos((yawDeg * Math.PI) / 180))
  const available = windPowerKW(v, radius, rho)
  if (veff < 1.5) return { veff, cp: 0, lambda: 0, rpm: 0, torque: 0, mech: 0, available }
  // The generator loads the shaft with a torque proportional to speed squared.
  // Find the tip-speed ratio where blades and generator balance.
  const k = REF.cp / 8.1 ** 3
  let lo = 0.5
  let hi = 14
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2
    if (cpCurve(m, pitch) > k * m ** 3) lo = m
    else hi = m
  }
  let lambda = (lo + hi) / 2
  let cp = cpCurve(lambda, pitch)
  if (cp < 0.01) {
    lambda = 0
    cp = 0
  }
  // Scale the fitted curve's optimum (8.1) onto the model's design ratio (7).
  const omega = ((lambda * REF.tsr) / 8.1) * (veff / radius)
  const mech = windPowerKW(veff, radius, rho) * cp
  return { veff, cp, lambda, rpm: radToRpm(omega), torque: omega > 0.01 ? mech / omega : 0, mech, available }
}

/** P = rho g Q H eta, in kW */
export const hydroKW = (q: number, head: number, eta = 0.9) => (1000 * G * q * head * eta) / 1000

/** Ideal transformer. */
export const transformer = (vp: number, np: number, ns: number) => (vp * ns) / np

/** Resistive line loss for a three-phase line carrying p kW at v kV line to line. */
export function lineLoss(pKW: number, vKV: number, rOhm: number) {
  const amps = pKW / (Math.sqrt(3) * vKV)
  const lossKW = (3 * amps * amps * rOhm) / 1000
  return { amps, lossKW, percent: Math.min(100, (lossKW / pKW) * 100) }
}

/** Household demand bases, from the sources listed in the references section. */
export const HOMES = {
  us: { label: 'United States', short: 'US', kwhYear: 10500 },
  uk: { label: 'Great Britain', short: 'GB', kwhYear: 2700 },
  in: { label: 'India', short: 'India', kwhYear: 1080 },
} as const
export type HomeBasis = keyof typeof HOMES
/** Average demand of one home, kW. A yearly total spread over 8,760 hours. */
export const homeKW = (b: HomeBasis) => HOMES[b].kwhYear / 8760

/** Smooth, cheap value noise for gusts. */
export function noise1(x: number, seed = 0): number {
  const i = Math.floor(x)
  const f = x - i
  const h = (n: number) => {
    const s = Math.sin((n + seed * 57.3) * 127.1) * 43758.5453
    return (s - Math.floor(s)) * 2 - 1
  }
  const u = f * f * (3 - 2 * f)
  return h(i) * (1 - u) + h(i + 1) * u
}
