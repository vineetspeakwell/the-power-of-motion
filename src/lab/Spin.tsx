import { useRef, useState } from 'react'
import { clamp, ease, TAU } from '@/core/physics'
import { num } from '@/core/format'
import { sound } from '@/core/audio'
import { Draw, Hold, Live } from '@/ui/kit'
import { bulb, disc, glow, INK, local, metal, text, wire, type G } from './draw'
import { Bench, Goals, Learned, type LabProps } from './shared'

const BULBS = [
  { name: 'Night light', w: 1, kind: 'led' as const, size: 0.62 },
  { name: 'LED bulb', w: 9, kind: 'led' as const, size: 1 },
  { name: 'Filament bulb', w: 60, kind: 'filament' as const, size: 1 },
]
/** Crank speed, rad/s, at which a bulb reaches full brightness */
const FULL = 8
const wrap = (a: number) => ((a + Math.PI * 3) % TAU) - Math.PI

export default function Spin({ onDone }: LabProps) {
  const [plug, setPlug] = useState(0)
  const [lit, setLit] = useState([false, false, false])
  const s = useRef({ th: -0.6, w: 0, on: false, a: 0, aw: 0, lead: 0, push: 0, watts: 0, torque: 0, ph: 0, glow: 0, x: 0, y: 0, R: 1, spots: [] as [number, number, number][] })
  const all = lit.every(Boolean)

  const paint = (g: G, w: number, h: number, _t: number, dt: number) => {
    const q = s.current
    const tall = w < 620
    const R = tall ? Math.min(w * 0.27, h * 0.24) : Math.min(w * 0.19, h * 0.3)
    const cx = tall ? w * 0.36 : w * 0.27
    const cy = tall ? h * 0.33 : h * 0.47
    Object.assign(q, { x: cx, y: cy, R })
    // Mechanics: a flywheel, your hand, and the generator pushing back
    const B = BULBS[plug]!
    const n = 4
    for (let i = 0; i < n; i++) {
      const d = dt / n
      const hand = q.on ? clamp(q.lead * 42 + (q.aw - q.w) * 1.4, -15, 15) : q.push > 0 ? 9.5 : 0
      const sp = Math.abs(q.w)
      q.watts = Math.min(B.w, B.w * (sp / FULL) ** 2)
      const load = sp > 0.05 ? (q.watts / sp) * Math.sign(q.w) : 0
      const drag = (0.12 + 0.03 * sp) * Math.sign(q.w)
      q.torque = Math.abs(load)
      q.w += ((hand - load - (sp > 0.02 || hand ? drag : 0)) / 0.62) * d
      if (!hand && Math.abs(q.w) < 0.03) q.w = 0
      q.th += q.w * d
      // How far the hand is ahead of the wheel. Bounded, so a wild spin cannot wind it up.
      q.lead = clamp(q.lead - q.w * d, -0.9, 0.9)
    }
    q.push = Math.max(0, q.push - dt)
    q.aw *= 1 - ease(dt, 0.08)
    const level = q.watts / B.w
    q.glow += (level ** 1.4 - q.glow) * ease(dt, 0.08)
    q.ph += dt * (30 + 160 * level) * (level > 0.01 ? 1 : 0)
    if (level > 0.97 && !lit[plug]) {
      const m = lit.map((v, i) => v || i === plug)
      setLit(m)
      sound.spark()
      if (m.every(Boolean)) onDone()
    }

    g.clearRect(0, 0, w, h)
    // Belt and small generator
    const gx = tall ? w * 0.8 : w * 0.53
    const gy = tall ? h * 0.33 : h * 0.47
    const pr = R * 0.17
    g.strokeStyle = '#0a1322'
    g.lineWidth = 7
    const an = Math.asin((R - pr) / Math.hypot(gx - cx, gy - cy))
    g.beginPath()
    g.moveTo(cx + Math.sin(an) * R, cy - Math.cos(an) * R)
    g.lineTo(gx + Math.sin(an) * pr, gy - Math.cos(an) * pr)
    g.moveTo(cx + Math.sin(an) * R, cy + Math.cos(an) * R)
    g.lineTo(gx + Math.sin(an) * pr, gy + Math.cos(an) * pr)
    g.stroke()
    g.strokeStyle = '#6b8098'
    g.lineWidth = 2
    g.setLineDash([12, 10])
    g.lineDashOffset = -q.th * R
    g.stroke()
    g.setLineDash([])
    // Wires to the chosen bulb
    const r = tall ? Math.min(w * 0.075, 30) : Math.min(h * 0.062, 38)
    q.spots = BULBS.map((b, i) => (tall ? [w * (0.2 + 0.3 * i), h * 0.76, r * b.size] : [w * 0.82, h * (0.2 + 0.29 * i), r * b.size]))
    const [bx, by, br] = q.spots[plug]!
    for (const o of [-5, 5]) {
      if (tall) wire(g, [[gx + o, gy + R * 0.3], [gx + o, h * 0.6], [bx + o, h * 0.6], [bx + o, by + br * 1.2]], level, q.ph)
      else wire(g, [[gx + R * 0.3, gy + o], [w * 0.7, gy + o], [w * 0.68, by + br * 1.45 + o], [bx - br * 0.35, by + br * 1.45 + o]], level, q.ph)
    }
    // Generator body
    g.fillStyle = metal(g, gx - R * 0.3, gy - R * 0.3, gx + R * 0.3, gy + R * 0.3, 'dark')
    g.beginPath()
    g.roundRect(gx - R * 0.32, gy - R * 0.32, R * 0.64, R * 0.64, 12)
    g.fill()
    glow(g, gx, gy, R * 0.55, INK.blue, 0.55 * level)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU
      disc(g, gx + Math.cos(a) * R * 0.23, gy + Math.sin(a) * R * 0.23, R * 0.05, metal(g, gx, gy - 20, gx, gy + 20, 'copper'))
    }
    g.save()
    g.translate(gx, gy)
    g.rotate((q.th * R) / pr)
    g.fillStyle = '#dfe7ef'
    g.fillRect(-R * 0.14, -R * 0.045, R * 0.14, R * 0.09)
    g.fillStyle = INK.blue
    g.fillRect(0, -R * 0.045, R * 0.14, R * 0.09)
    g.restore()
    disc(g, gx, gy, pr * 0.32, '#0b1626')
    // Flywheel
    disc(g, cx, cy, R + 5, '#0a1322')
    g.strokeStyle = metal(g, cx - R, cy - R, cx + R, cy + R)
    g.lineWidth = R * 0.13
    g.beginPath()
    g.arc(cx, cy, R * 0.93, 0, TAU)
    g.stroke()
    g.save()
    g.translate(cx, cy)
    g.rotate(q.th)
    for (let i = 0; i < 5; i++) {
      g.rotate(TAU / 5)
      g.fillStyle = '#7f93a8'
      g.beginPath()
      g.moveTo(-R * 0.05, 0)
      g.lineTo(-R * 0.035, R * 0.88)
      g.lineTo(R * 0.035, R * 0.88)
      g.lineTo(R * 0.05, 0)
      g.fill()
    }
    g.restore()
    disc(g, cx, cy, R * 0.16, metal(g, cx - 20, cy - 20, cx + 20, cy + 20))
    // Handle
    const hx = cx + Math.cos(q.th) * R * 0.74
    const hy = cy + Math.sin(q.th) * R * 0.74
    if (!q.on) glow(g, hx, hy, R * 0.42, INK.cyan, 0.35 + 0.15 * Math.sin(_t * 4))
    disc(g, hx, hy, R * 0.13, metal(g, hx - 14, hy - 14, hx + 14, hy + 14), INK.cyan, 2.5)
    // Bulbs
    BULBS.forEach((b, i) => {
      const [x, y, rr] = q.spots[i]!
      bulb(g, x, y, rr, i === plug ? q.glow : 0, b.kind)
      const on = i === plug
      if (tall) {
        text(g, b.name, x, y + rr * 1.9 + 16, { size: 12.5, color: on ? '#fff' : INK.mist })
        text(g, `${b.w} W`, x, y + rr * 1.9 + 34, { size: 13, mono: true, color: on ? INK.yellow : INK.mist })
      } else {
        text(g, b.name, x + r * 1.5, y - 2, { size: 14.5, align: 'left', color: on ? '#fff' : INK.mist })
        text(g, `${b.w} W`, x + r * 1.5, y + 20, { size: 15, align: 'left', mono: true, color: on ? INK.yellow : INK.mist })
      }
    })
  }

  const at = (e: React.PointerEvent) => {
    const [x, y] = local(e)
    return Math.atan2(y - s.current.y, x - s.current.x)
  }
  return (
    <Bench
      stage={
        <Draw
          paint={paint}
          label="A hand crank turns a generator that is wired to one of three light bulbs"
          data-cursor="rotate"
          className="touch-none"
          onPointerDown={(e) => {
            const q = s.current
            const [x, y] = local(e)
            const hit = q.spots.findIndex(([bx, by, r]) => Math.hypot(x - bx, y - by - r * 0.5) < Math.max(r * 1.9, 40))
            if (hit >= 0) {
              setPlug(hit)
              sound.click(500 + hit * 120)
              return
            }
            if (Math.hypot(x - q.x, y - q.y) > q.R * 1.5) return
            e.currentTarget.setPointerCapture(e.pointerId)
            q.on = true
            q.a = at(e)
            q.aw = q.w
            q.lead = 0
          }}
          onPointerMove={(e) => {
            const q = s.current
            if (!q.on) return
            const a = at(e)
            const d = wrap(a - q.a)
            q.aw = clamp(q.aw + (d * 60 - q.aw) * 0.25, -14, 14)
            q.lead = clamp(q.lead + d, -0.9, 0.9)
            q.a = a
          }}
          onPointerUp={() => (s.current.on = false)}
          onPointerCancel={() => (s.current.on = false)}
        />
      }
    >
      <p className="text-[1.02rem] leading-relaxed">Grab the handle and turn it in a circle. Then click another bulb and feel the difference.</p>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <div className="text-[0.82rem] text-mist">Power you make</div>
          <div className="text-[1.6rem] leading-tight">
            <Live className="num text-yellow" get={() => num(s.current.watts, s.current.watts < 10 ? 1 : 0)} />
            <span className="unit">W</span>
          </div>
        </div>
        <div>
          <div className="text-[0.82rem] text-mist">It pushes back with</div>
          <div className="text-[1.6rem] leading-tight">
            <Live get={() => num(s.current.torque, 1)} />
            <span className="unit">N·m</span>
          </div>
        </div>
      </div>
      <Hold label="Hold to turn the crank" onHold={() => (s.current.push = 0.16)} className="self-start">
        Hold to turn
      </Hold>
      <Goals items={BULBS.map((b, i) => ({ text: `Light the ${b.name.startsWith('LED') ? b.name : b.name.toLowerCase()}`, ok: lit[i]! }))} />
      <Learned show={all}>The LED and the filament bulb give about the same light, yet the filament bulb needs almost seven times the power. Your hand feels it: the harder a generator is loaded, the harder it is to turn.</Learned>
    </Bench>
  )
}
