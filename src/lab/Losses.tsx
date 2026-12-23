import { useRef, useState } from 'react'
import { ease, TAU } from '@/core/physics'
import { num } from '@/core/format'
import { sound } from '@/core/audio'
import { Draw, Slider } from '@/ui/kit'
import { disc, glow, INK, rgba, text, type G } from './draw'
import { Bench, Goals, Learned, type LabProps } from './shared'

/** Share of the power that turns into heat at each step. Simplified on purpose. */
function chain(grease: number, magnets: number, copper: number) {
  const friction = 0.24 * (1 - grease / 100) ** 1.4 + 0.02
  const conv = 0.17 * (1 - magnets / 100) ** 1.3 + 0.035
  const wire = Math.min(0.6, 0.9 / copper)
  const a = 1 - friction
  const b = a * (1 - conv)
  const c = b * (1 - wire)
  return { a, b, c, lost: [friction, a * conv, b * wire] as const }
}

export default function Losses({ onDone, done }: LabProps) {
  const [grease, setGrease] = useState(20)
  const [magnets, setMagnets] = useState(15)
  const [copper, setCopper] = useState(3)
  const v = chain(grease, magnets, copper)
  const [won, setWon] = useState(false)
  const ref = useRef(v)
  ref.current = v
  const s = useRef({ a: 1, b: 1, c: 1, dots: [] as { u: number; y: number; dead: number; x: number; py: number; vy: number; l: number }[], hold: 0, acc: 0, spin: 0 })
  const win = useRef(won)
  win.current = won

  const paint = (g: G, w: number, h: number, t: number, dt: number) => {
    const q = s.current
    const k = ease(dt, 0.18)
    q.a += (ref.current.a - q.a) * k
    q.b += (ref.current.b - q.b) * k
    q.c += (ref.current.c - q.c) * k
    if (ref.current.c >= 0.85) {
      q.hold += dt
      if (q.hold > 0.7 && !win.current) {
        win.current = true
        setWon(true)
        if (!done) onDone()
        else sound.success()
      }
    } else q.hold = 0
    q.spin += dt * 2.2
    g.clearRect(0, 0, w, h)
    const tall = w < 620
    const cy = h * (tall ? 0.36 : 0.4)
    const H = Math.min(h * 0.36, 190)
    const X = [0, 0.13, 0.34, 0.58, 0.82, 1].map((f) => f * w)
    const W = [1, 1, q.a, q.b, q.c, q.c]
    // The river of power gets narrower at each step
    const edge = (sgn: number, g2: G, rev = false) => {
      const list = rev ? [5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5]
      list.forEach((i, n) => {
        const x = X[i]!
        const y = cy + (sgn * W[i]! * H) / 2
        if (n === 0) return void (rev ? g2.lineTo(x, y) : g2.moveTo(x, y))
        const p = X[list[n - 1]!]!
        const py = cy + (sgn * W[list[n - 1]!]! * H) / 2
        const m = (p + x) / 2
        g2.bezierCurveTo(m, py, m, y, x, y)
      })
    }
    const f = g.createLinearGradient(0, 0, w, 0)
    f.addColorStop(0, rgba(INK.silver, 0.34))
    f.addColorStop(0.14, rgba(INK.cyan, 0.5))
    f.addColorStop(0.42, rgba(INK.cyan, 0.46))
    f.addColorStop(0.6, rgba(INK.yellow, 0.55))
    f.addColorStop(0.86, rgba(INK.yellow, 0.6))
    f.addColorStop(1, rgba(INK.green, 0.7))
    g.beginPath()
    edge(-1, g)
    edge(1, g, true)
    g.closePath()
    g.fillStyle = f
    g.fill()
    // Moving points: some of them leave as heat at each station
    q.acc += dt * 64
    while (q.acc > 1 && q.dots.length < 420) {
      q.acc -= 1
      q.dots.push({ u: 0, y: Math.random() * 2 - 1, dead: 0, x: 0, py: 0, vy: 0, l: 1 })
    }
    const widthAt = (x: number) => {
      let i = 0
      while (i < 4 && x > X[i + 1]!) i++
      const z = (x - X[i]!) / (X[i + 1]! - X[i]!)
      const e = z * z * (3 - 2 * z)
      return W[i]! + (W[i + 1]! - W[i]!) * e
    }
    const gates = [X[2]! - w * 0.06, X[3]! - w * 0.06, X[4]! - w * 0.06]
    const lost = [1 - q.a, 1 - q.b / q.a, 1 - q.c / q.b]
    for (let i = q.dots.length - 1; i >= 0; i--) {
      const p = q.dots[i]!
      if (!p.dead) {
        const x0 = p.x
        p.x += w * 0.2 * dt
        gates.forEach((gx, n) => {
          if (x0 < gx && p.x >= gx && Math.random() < lost[n]!) {
            p.dead = 1
            p.py = cy + (p.y * widthAt(p.x) * H) / 2
            p.vy = 26 + Math.random() * 30
          }
        })
        if (p.dead) continue
        const y = cy + (p.y * 0.93 * widthAt(p.x) * H) / 2
        g.fillStyle = p.x < X[1]! ? '#e9f1f8' : p.x < X[3]! - w * 0.05 ? INK.cyan : p.x < X[4]! ? INK.yellow : INK.green
        g.beginPath()
        g.arc(p.x, y, 1.9, 0, TAU)
        g.fill()
        if (p.x > w + 4) q.dots.splice(i, 1)
      } else {
        p.vy += 60 * dt
        p.py += p.vy * dt
        p.x += (w * 0.05 + Math.sin(t * 5 + p.y * 9) * 18) * dt
        p.l -= dt * 0.62
        if (p.l <= 0) {
          q.dots.splice(i, 1)
          continue
        }
        g.fillStyle = `rgba(255,${Math.round(96 + 80 * p.l)},32,${Math.min(1, p.l * 1.3)})`
        g.beginPath()
        g.arc(p.x, p.py, 2.4, 0, TAU)
        g.fill()
      }
    }
    // Stations
    const names = tall ? ['Rotor', 'Gearbox', 'Generator', 'Cable'] : ['Rotor', 'Bearings and gearbox', 'Generator', 'Cable']
    const base = h * (tall ? 0.8 : 0.84)
    ;[X[1]!, X[2]!, X[3]!, X[4]!].forEach((x, i) => {
      g.strokeStyle = 'rgba(191,202,214,.35)'
      g.lineWidth = 1
      g.setLineDash([3, 5])
      g.beginPath()
      g.moveTo(x, cy - H * 0.62)
      g.lineTo(x, cy + H * 0.62)
      g.stroke()
      g.setLineDash([])
      text(g, names[i]!, x, cy - H * 0.62 - 14, { size: tall ? 11.5 : 14, color: '#fff' })
      if (i > 0) {
        const p = ref.current.lost[i - 1]!
        glow(g, x, base - 8, 46, INK.hot, Math.min(0.55, p * 2.6))
        text(g, `${num(p * 100, 1)}%`, x, base, { size: tall ? 15 : 19, mono: true, color: p > 0.08 ? '#ffa45c' : INK.silver })
        text(g, 'as heat', x, base + 20, { size: 12, color: INK.mist })
      }
    })
    // House at the end
    const hx = w - Math.min(w * 0.075, 58)
    const hs = Math.min(34, w * 0.05)
    glow(g, hx, cy, hs * 3.4, INK.green, q.c * 0.5)
    g.fillStyle = '#0a1a2c'
    g.strokeStyle = INK.green
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(hx - hs, cy + hs * 0.9)
    g.lineTo(hx - hs, cy - hs * 0.1)
    g.lineTo(hx, cy - hs)
    g.lineTo(hx + hs, cy - hs * 0.1)
    g.lineTo(hx + hs, cy + hs * 0.9)
    g.closePath()
    g.fill()
    g.stroke()
    for (const d of [-0.45, 0.45]) {
      g.fillStyle = `rgba(255,216,122,${0.15 + 0.85 * q.c})`
      g.fillRect(hx + d * hs - hs * 0.22, cy + hs * 0.08, hs * 0.44, hs * 0.44)
    }
    // Rotor icon at the start
    for (let i = 0; i < 3; i++) {
      const a = q.spin + (i * TAU) / 3
      g.strokeStyle = '#fff'
      g.lineWidth = 4
      g.lineCap = 'round'
      g.beginPath()
      g.moveTo(X[1]!, cy)
      g.lineTo(X[1]! + Math.cos(a) * H * 0.3, cy + Math.sin(a) * H * 0.3)
      g.stroke()
    }
    disc(g, X[1]!, cy, 6, '#fff')
  }
  return (
    <Bench stage={<Draw paint={paint} label={`Power flowing from the rotor to a house. ${num(v.c * 100)} percent arrives.`} data-cursor="inspect" />}>
      <p className="text-[1.02rem] leading-relaxed">Old bearings, weak magnets, thin wire. Fix the machine until at least 85% of the shaft power reaches the house.</p>
      <Slider label="Lubrication of the bearings" unit="%" min={0} max={100} value={grease} onChange={setGrease} />
      <Slider label="Quality of the magnets" unit="%" min={0} max={100} value={magnets} onChange={setMagnets} accent={INK.blue} />
      <Slider label="Cable cross-section" unit="mm²" min={1.5} max={35} step={0.5} value={copper} show={num(copper, 1)} onChange={setCopper} accent={INK.copper} />
      <div>
        <div className="text-[0.82rem] text-mist">Reaches the house</div>
        <div className="num text-[2.1rem] leading-tight text-green">
          {num(v.c * 100, 1)}
          <span className="unit">%</span>
        </div>
      </div>
      <Goals items={[{ text: 'Deliver 85% or more', ok: won || done }]} />
      <Learned show={won || done}>You can shrink losses, never remove them. No energy disappears: what does not reach the house warms the bearings, the coils, the cable and the air around them.</Learned>
    </Bench>
  )
}
