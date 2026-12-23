import { clamp, ease, TAU } from './physics'
import { pointer } from './pointer'
import { HAND_MAX, sim } from './sim'

/**
 * Turns pointer movement into rotor input.
 *
 * `probe` converts a screen point to an angle and radius in the plane of the
 * rotor. The 3D stage supplies one that casts a ray onto the real rotor plane,
 * so the angle is right even when the turbine is seen at a slant.
 */
export interface Polar {
  /** Radians, 0 at the top, growing clockwise */
  a: number
  /** 1 at the blade tip */
  r: number
}

const wrap = (d: number) => {
  // Shortest way round, so crossing the -180/+180 line never counts as a leap.
  while (d > Math.PI) d -= TAU
  while (d < -Math.PI) d += TAU
  return d
}

const DEAD = 0.1
const REACH = 2.1

class RotorControl {
  probe: ((x: number, y: number) => Polar | null) | null = null
  /** Only while a rotor is on screen and the page is not covered by a dialog */
  enabled = false
  /** Total turns made by hand, used to retire the on-screen guide */
  turns = 0
  /** The visitor picked a mode on purpose, so do not switch it for them */
  explicit = false
  dragging = false
  /** Pointer position on the rotor plane, for the 3D guide ring */
  at: Polar = { a: 0, r: 9 }
  over = false
  idle = 99

  private last: number | null = null
  private sum = 0
  private weight = 1
  private quiet = 1
  private want = 0
  private omega = 0
  private offset = 0
  private abs = 0

  init() {
    addEventListener('pointermove', (e) => this.move(e.clientX, e.clientY), { passive: true })
    const up = () => this.release()
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    addEventListener('blur', up)
  }

  private move(x: number, y: number) {
    if (!this.enabled || !this.probe) {
      this.last = null
      return
    }
    const p = this.probe(x, y)
    if (!p) {
      this.last = null
      return
    }
    this.at = p
    this.over = p.r < 1.15
    // Right over the hub a tiny movement is a huge angle: ignore it.
    if (p.r < DEAD || p.r > REACH) {
      this.last = null
      return
    }
    if (this.last !== null) {
      const d = wrap(p.a - this.last)
      // Fade in just outside the dead zone, fade out at the edge of reach.
      const w = clamp((p.r - DEAD) / 0.12, 0, 1) * clamp((REACH - p.r) / 0.4, 0, 1)
      this.sum += d
      this.abs += d
      this.weight = w
      this.quiet = 0
    }
    this.last = p.a
  }

  /** Is the pointer close enough to a blade to grab it? */
  bladeUnder(): boolean {
    if (this.at.r < DEAD || this.at.r > 1.06) return false
    const third = TAU / 3
    const rel = (((this.at.a - sim.angle) % third) + third) % third
    const off = Math.min(rel, third - rel) * this.at.r
    return off < 0.13
  }

  /** Try to take hold. Returns true if the rotor is now held. */
  grab(x: number, y: number, anywhere = false): boolean {
    if (!this.enabled || !this.probe) return false
    const p = this.probe(x, y)
    if (!p || p.r < DEAD || p.r > 1.12) return false
    this.at = p
    if (!anywhere && !this.bladeUnder()) return false
    if (sim.mode !== 'drag') sim.setMode('drag')
    this.dragging = true
    this.last = p.a
    this.sum = 0
    this.omega = sim.omega
    this.offset = 0
    sim.grab.active = true
    sim.grab.target = sim.angle
    return true
  }

  release() {
    if (!this.dragging) return
    this.dragging = false
    sim.grab.active = false
    // Leave with the speed the hand actually had, so a flick carries through.
    sim.omega = clamp(sim.omega * 0.35 + this.omega * 0.65, -HAND_MAX, HAND_MAX)
  }

  tick(_t: number, dt: number) {
    this.quiet += dt
    const raw = this.sum / dt
    const d = this.sum
    this.sum = 0
    // Pointer events arrive in bursts; a short filter turns them into a speed.
    this.want = clamp(raw, -14, 14)
    this.omega += (this.want - this.omega) * ease(dt, this.quiet < 0.05 ? 0.06 : 0.09)
    this.turns += Math.abs(d) / TAU

    if (this.dragging) {
      this.offset += d
      sim.grab.target += d
      // Do not let a wild flick wind the spring up by more than half a turn.
      sim.grab.target = clamp(sim.grab.target, sim.angle - 2.4, sim.angle + 2.4)
      sim.hand.omega = clamp(this.omega, -HAND_MAX, HAND_MAX)
      this.idle = 0
      return
    }

    // Someone circling the rotor clearly wants to turn it.
    this.abs *= Math.exp(-dt / 0.9)
    if (this.enabled && !this.explicit && sim.mode === 'auto' && !pointer.touch && Math.abs(this.abs) > 2.3) {
      sim.setMode('circle')
    }

    const active = this.enabled && sim.mode === 'circle' && this.quiet < 0.11 && Math.abs(this.omega) > 0.15
    sim.hand.active = active
    sim.hand.omega = this.omega
    sim.hand.weight = this.weight
    this.idle = active ? 0 : this.idle + dt

    if (sim.mode === 'wind') {
      const k = clamp(pointer.speed / 95, 0, 27)
      const tau = k > sim.handWind ? 0.35 : 2.4
      sim.handWind += (k - sim.handWind) * ease(dt, tau)
      if (pointer.speed > 40) {
        sim.handDirX += (pointer.vx / pointer.speed - sim.handDirX) * ease(dt, 0.15)
        sim.handDirY += (pointer.vy / pointer.speed - sim.handDirY) * ease(dt, 0.15)
      }
    }
  }
}

export const rotor = new RotorControl()
