import { useRef, useState } from 'react'
import { clamp, ease, equivalentWind, operate, refConfig, smooth, TAU } from '@/core/physics'
import { num } from '@/core/format'
import { sound } from '@/core/audio'
import { Draw, Slider } from '@/ui/kit'
import { disc, glow, INK, metal, rgba, text, type G } from './draw'
import { Bench, Goals, Learned, type LabProps } from './shared'

const cfg = refConfig()
const ROUNDS = [
  { kw: 60, text: 'Make 60 kW' },
  { kw: 120, text: 'Twice as much: 120 kW' },
  { kw: 480, text: 'Eight times the first: 480 kW' },
]
const kwAt = (v: number) => operate(v, cfg).elec

export default function Wind({ onDone }: LabProps) {
  const [v, setV] = useState(3.5)
  const [round, setRound] = useState(0)
  const [got, setGot] = useState<number[]>([])
  const s = useRef({ v: 3.5, a: 0, hold: 0, flash: 0, lines: [] as { x: number; y: number; l: number; s: number }[] })
  const ref = useRef({ v, round, got })
  ref.current = { v, round, got }

  const paint = (g: G, w: number, h: number, _t: number, dt: number) => {
    const q = s.current
    q.v += (ref.current.v - q.v) * ease(dt, 0.5)
    const o = operate(q.v, cfg)
    q.a += ((o.rpm * TAU) / 60) * dt
    const target = ROUNDS[Math.min(2, ref.current.round)]!.kw
    const open = ref.current.round < 3
    const inside = open && Math.abs(o.elec - target) < Math.max(4, target * 0.05)
    q.hold = inside ? q.hold + dt : Math.max(0, q.hold - dt * 2)
    q.flash = Math.max(0, q.flash - dt * 1.2)
    if (q.hold > 1.3) {
      q.hold = 0
      q.flash = 1
      const r = ref.current.round
      const next = [...ref.current.got, q.v]
      ref.current = { ...ref.current, round: r + 1, got: next }
      setRound(r + 1)
      setGot(next)
      if (r === 2) onDone()
      else sound.click(1000)
    }
    g.clearRect(0, 0, w, h)
    // Air
    const gy = h * 0.66
    while (q.lines.length < Math.min(90, w / 9)) q.lines.push({ x: Math.random() * w, y: Math.random() * gy * 0.96 + 8, l: 14 + Math.random() * 50, s: 0.6 + Math.random() * 0.8 })
    for (const p of q.lines) {
      p.x += (20 + q.v * 46) * p.s * dt
      if (p.x - p.l > w) {
        p.x = -10
        p.y = Math.random() * gy * 0.96 + 8
      }
      const l = p.l * (0.3 + q.v * 0.17)
      const e = g.createLinearGradient(p.x - l, 0, p.x, 0)
      e.addColorStop(0, 'rgba(214,230,244,0)')
      e.addColorStop(1, `rgba(214,230,244,${0.14 + 0.3 * p.s * smooth(0, 12, q.v)})`)
      g.strokeStyle = e
      g.lineWidth = 1.6
      g.beginPath()
      g.moveTo(p.x - l, p.y)
      g.lineTo(p.x, p.y)
      g.stroke()
    }
    // Turbine
    const R = Math.min(w * 0.2, gy * 0.4)
    const cx = w * 0.5
    const cy = gy * 0.46
    g.fillStyle = metal(g, cx - 9, 0, cx + 9, 0)
    g.beginPath()
    g.moveTo(cx - R * 0.035, cy)
    g.lineTo(cx - R * 0.065, gy)
    g.lineTo(cx + R * 0.065, gy)
    g.lineTo(cx + R * 0.035, cy)
    g.fill()
    disc(g, cx, cy, R * 1.0, rgba(INK.cyan, 0.03 + 0.05 * (o.rpm / 35)))
    for (let i = 0; i < 3; i++) {
      g.save()
      g.translate(cx, cy)
      g.rotate(q.a + (i * TAU) / 3)
      g.fillStyle = '#e9f0f7'
      g.beginPath()
      g.moveTo(0, -R * 0.03)
      g.quadraticCurveTo(R * 0.2, -R * 0.09, R * 0.5, -R * 0.045)
      g.lineTo(R, 0)
      g.quadraticCurveTo(R * 0.4, R * 0.05, 0, R * 0.035)
      g.fill()
      g.restore()
    }
    disc(g, cx, cy, R * 0.08, metal(g, cx - 10, cy - 10, cx + 10, cy + 10))
    // Power scale with the target band
    const x0 = Math.max(26, w * 0.06)
    const x1 = w - x0
    const by = h * 0.83
    const bh = Math.min(44, h * 0.09)
    const X = (kw: number) => x0 + (x1 - x0) * clamp(kw / 500, 0, 1)
    g.fillStyle = 'rgba(191,202,214,.10)'
    g.beginPath()
    g.roundRect(x0, by - bh / 2, x1 - x0, bh, 8)
    g.fill()
    if (open) {
      const half = Math.max(4, target * 0.05)
      const a = X(target - half) - 2
      const b = X(target + half) + 2
      g.fillStyle = rgba(INK.green, 0.28 + 0.3 * clamp(q.hold / 1.3, 0, 1))
      g.fillRect(a, by - bh / 2 - 7, b - a, bh + 14)
      g.strokeStyle = INK.green
      g.lineWidth = 2
      g.strokeRect(a, by - bh / 2 - 7, b - a, bh + 14)
      text(g, `${target} kW`, clamp(X(target), x0 + 26, x1 - 26), by - bh / 2 - 21, { size: 15, mono: true, color: INK.green })
    }
    const fill = g.createLinearGradient(x0, 0, x1, 0)
    fill.addColorStop(0, rgba(INK.yellow, 0.35))
    fill.addColorStop(1, INK.yellow)
    g.fillStyle = fill
    g.beginPath()
    g.roundRect(x0, by - bh / 2, Math.max(4, X(o.elec) - x0), bh, 8)
    g.fill()
    glow(g, X(o.elec), by, 40, INK.yellow, 0.4)
    g.fillStyle = '#fff'
    g.fillRect(X(o.elec) - 1.5, by - bh / 2 - 4, 3, bh + 8)
    for (let k = 0; k <= 5; k++) {
      const x = x0 + ((x1 - x0) * k) / 5
      g.fillStyle = 'rgba(191,202,214,.5)'
      g.fillRect(x - 0.5, by + bh / 2 + 5, 1, 6)
      text(g, String(k * 100), x, by + bh / 2 + 21, { size: 12, mono: true, color: INK.mist })
    }
    if (q.hold > 0.05 || q.flash > 0) {
      g.strokeStyle = rgba(INK.green, q.flash > 0 ? q.flash : 1)
      g.lineWidth = 5
      g.beginPath()
      g.arc(cx, cy, R * (1.12 + (1 - q.flash) * (q.flash > 0 ? 0.5 : 0)), -Math.PI / 2, -Math.PI / 2 + TAU * (q.flash > 0 ? 1 : q.hold / 1.3))
      g.stroke()
    }
  }

  return (
    <Bench stage={<Draw paint={paint} label={`Turbine in a wind of ${num(v, 1)} metres per second with a power scale and a green target zone`} data-cursor="inspect" />}>
      <p className="text-[1.02rem] leading-relaxed">Set the wind so that the power stays inside the green zone. The rotor needs a moment to follow.</p>
      <Slider label="Wind speed" unit="m/s" min={3} max={13} step={0.05} value={v} show={num(v, 2)} onChange={setV} accent="#BFCAD6" />
      <div>
        <div className="text-[0.82rem] text-mist">Electrical power</div>
        <div className="num text-[1.7rem] leading-tight text-yellow">
          {num(kwAt(v))}
          <span className="unit">kW when settled</span>
        </div>
      </div>
      <Goals items={ROUNDS.map((r, i) => ({ text: got[i] ? `${r.text} (needed ${num(equivalentWind(r.kw, cfg), 1)} m/s)` : r.text, ok: round > i }))} />
      <Learned show={round >= 3}>Twice the power took only about a quarter more wind. Twice the wind gave eight times the power. Available power follows the cube of wind speed, so a slightly windier site is worth a lot.</Learned>
    </Bench>
  )
}
