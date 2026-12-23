import { clamp, smooth } from './physics'

/**
 * Exact two-dimensional flow around a Joukowski airfoil.
 *
 * A circle with circulation has a textbook solution. The Joukowski map bends
 * that circle into a wing section and carries the flow with it, so streamlines
 * and pressures come from a formula rather than from a picture. It leaves out
 * friction, so stall (separated flow) is added on top as a visual model.
 */
export interface Foil {
  /** Circle centre and radius */
  ex: number
  dy: number
  a: number
  beta: number
}

export const makeFoil = (thickness: number, camber: number): Foil => {
  const ex = thickness * 0.77
  const dy = camber * 2
  const a = Math.hypot(1 + ex, dy)
  return { ex, dy, a, beta: Math.asin(dy / a) }
}

/** Surface outline in chord coordinates (chord from about -2 to 2). */
export function outline(f: Foil, n = 120): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2 - f.beta
    const x = -f.ex + f.a * Math.cos(t)
    const y = f.dy + f.a * Math.sin(t)
    const m = x * x + y * y
    out.push([x + x / m, y - y / m])
  }
  return out
}

/** 0 when the flow is attached, 1 when fully stalled. */
export const stallOf = (alphaDeg: number) => smooth(13.5, 22, Math.abs(alphaDeg))

export interface Vel {
  u: number
  v: number
  /** inside the solid */
  solid: boolean
}

/**
 * Velocity at a point in the wind-tunnel view (free stream along +x, speed 1).
 * The section is pitched nose-up by alpha radians.
 */
export function flowAt(f: Foil, alpha: number, stall: number, X: number, Y: number, out: Vel, hug = false): Vel {
  const ca = Math.cos(alpha)
  const sa = Math.sin(alpha)
  // Tunnel view to chord coordinates
  const zx = X * ca - Y * sa
  const zy = X * sa + Y * ca
  // zeta = (z +- sqrt(z^2 - 4)) / 2, choosing the root outside the circle
  const qx = zx * zx - zy * zy - 4
  const qy = 2 * zx * zy
  const m = Math.hypot(qx, qy)
  let sx = Math.sqrt(Math.max(0, (m + qx) / 2))
  let sy = Math.sqrt(Math.max(0, (m - qx) / 2))
  if (qy < 0) sy = -sy
  if (zx * sx + zy * sy < 0) {
    sx = -sx
    sy = -sy
  }
  let kx = (zx + sx) / 2
  let ky = (zy + sy) / 2
  let dx = kx + f.ex
  let dy = ky - f.dy
  let r2 = dx * dx + dy * dy
  if (hug && r2 < f.a * f.a * 1.02) {
    // For the pressure picture: use the nearest point just outside the surface
    const q = (f.a * 1.01) / Math.sqrt(r2)
    dx *= q
    dy *= q
    kx = dx - f.ex
    ky = dy + f.dy
    r2 = dx * dx + dy * dy
  } else if (r2 < f.a * f.a * 1.003) {
    out.u = 0
    out.v = 0
    out.solid = true
    return out
  }
  out.solid = false
  const G = 2 * f.a * Math.sin(alpha + f.beta) * (1 - 0.6 * stall)
  // dw/dzeta = e^{-ia} - e^{ia} a^2/(zeta-mu)^2 + i G/(zeta-mu)
  const ix = dx / r2
  const iy = -dy / r2
  const i2x = ix * ix - iy * iy
  const i2y = 2 * ix * iy
  const a2 = f.a * f.a
  let wx = ca - a2 * (ca * i2x - sa * i2y) - G * iy
  let wy = -sa - a2 * (ca * i2y + sa * i2x) + G * ix
  // dz/dzeta = 1 - 1/zeta^2
  const k2 = kx * kx + ky * ky
  const jx = kx / k2
  const jy = -ky / k2
  const ex = 1 - (jx * jx - jy * jy)
  const ey = -2 * jx * jy
  const e2 = ex * ex + ey * ey + 1e-4
  const tx = (wx * ex + wy * ey) / e2
  const ty = (wy * ex - wx * ey) / e2
  wx = tx
  wy = -ty // u - iv to (u, v)
  // Back to tunnel view
  out.u = wx * ca + wy * sa
  out.v = -wx * sa + wy * ca
  const s = Math.hypot(out.u, out.v)
  if (s > 3.2) {
    out.u *= 3.2 / s
    out.v *= 3.2 / s
  }
  return out
}

/** How deep a point sits in the separated wake, 0 to 1. Only used when stalled. */
export function wake(alpha: number, X: number, Y: number): number {
  const ca = Math.cos(alpha)
  const sa = Math.sin(alpha)
  const x = X * ca - Y * sa
  const y = X * sa + Y * ca
  if (x < -1.3) return 0
  const run = x + 1.3
  const top = 0.32 + run * 0.5
  const low = x < 2 ? -0.02 : -0.02 - (x - 2) * 0.28
  if (y < low || y > top) return 0
  return smooth(0, 0.5, run) * smooth(0, 0.22, Math.min(y - low, top - y)) * (1 - smooth(4, 8, x))
}

/** Lift and drag coefficients: thin-airfoil lift, capped and broken by stall. */
export function forces(f: Foil, alphaDeg: number, thickness: number) {
  const al = (alphaDeg * Math.PI) / 180
  const st = stallOf(alphaDeg)
  const cl = 2 * Math.PI * 0.92 * Math.sin(al + f.beta * 0.86) * (1 - 0.52 * st)
  const cd = 0.007 + 0.05 * thickness * thickness * 10 * 0.12 + 0.0095 * cl * cl * (1 - st) + st * 1.15 * Math.sin(Math.min(1.4, Math.abs(al) + 0.05))
  return { cl: clamp(cl, -1.6, 2), cd, st }
}
