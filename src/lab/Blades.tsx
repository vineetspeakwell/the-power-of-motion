import { useMemo, useRef, useState } from 'react'
import { clamp, ease, REF, sweptArea, TAU, windPowerKW } from '@/core/physics'
import { num, power } from '@/core/format'
import { sound } from '@/core/audio'
import { Draw, Slider } from '@/ui/kit'
import { disc, glow, INK, local, metal, rgba, text, type G } from './draw'
import { Bench, Goals, Learned, type LabProps } from './shared'

const WIND = 9
const START = 20
/** Each dot in the drawing stands for this much swept area, m² */
const CELL = 25
const out = (r: number) => windPowerKW(WIND, r, REF.density) * REF.cp * REF.etaDrive * REF.etaGen

export default function Blades({ onDone }: LabProps) {
  const [r, setR] = useState(START)
  const [guess, setGuess] = useState<number | null>(null)
  const [reached, setReached] = useState(false)
  const s = useRef({ r: START, a: 0.5, cx: 0, cy: 0, k: 1, hold: false })
  const ref = useRef({ r, guess })
  ref.current = { r, guess }
  const done = reached && guess !== null

  const change = (v: number) => {
    const x = clamp(Math.round(v * 2) / 2, 10, 40)
    if (x === ref.current.r) return
    ref.current.r = x
    setR(x)
    if (x >= 39.5 && !reached) {
      setReached(true)
      sound.click(900)
      if (ref.current.guess !== null) onDone()
    }
  }
  // Dots in a sunflower pattern: every one covers the same area
  const dots = useMemo(() => Array.from({ length: Math.ceil(sweptArea(40) / CELL) }, (_, i) => [Math.sqrt(((i + 0.5) * CELL) / Math.PI), i * 2.39996] as const), [])

  const paint = (g: G, w: number, h: number, t: number, dt: number) => {
    const q = s.current
    q.r += (ref.current.r - q.r) * ease(dt, 0.09)
    const k = Math.min(h / 104, w / 92)
    const cx = w * 0.47
    const cy = h * 0.47
    Object.assign(q, { cx, cy, k })
    const ground = cy + 50 * k
    const rpm = 220 / q.r
    q.a += ((rpm * TAU) / 60) * dt
    g.clearRect(0, 0, w, h)
    // Ground, with a bus and a house for scale
    g.fillStyle = 'rgba(0,255,171,.10)'
    g.fillRect(0, ground, w, h - ground)
    g.fillStyle = 'rgba(191,202,214,.5)'
    g.fillRect(0, ground, w, 1)
    const bus = cx + 25 * k
    g.fillStyle = '#d9a200'
    g.beginPath()
    g.roundRect(bus, ground - 3.4 * k, 12 * k, 3 * k, k * 0.6)
    g.fill()
    g.fillStyle = '#0b1626'
    for (let i = 0; i < 6; i++) g.fillRect(bus + (0.8 + i * 1.85) * k, ground - 2.8 * k, 1.3 * k, 1.1 * k)
    disc(g, bus + 2.5 * k, ground - 0.5 * k, 0.6 * k, '#0b1626')
    disc(g, bus + 9.5 * k, ground - 0.5 * k, 0.6 * k, '#0b1626')
    text(g, 'Bus, 12 m', bus + 6 * k, ground + 13, { size: 12, color: INK.mist })
    // Tower
    const tw = g.createLinearGradient(cx - 2 * k, 0, cx + 2 * k, 0)
    tw.addColorStop(0, '#6f8296')
    tw.addColorStop(0.4, '#eef3f8')
    tw.addColorStop(1, '#5b6d80')
    g.fillStyle = tw
    g.beginPath()
    g.moveTo(cx - 1.0 * k, cy)
    g.lineTo(cx - 1.9 * k, ground)
    g.lineTo(cx + 1.9 * k, ground)
    g.lineTo(cx + 1.0 * k, cy)
    g.fill()
    // Swept area as countable dots
    const R = q.r * k
    disc(g, cx, cy, R, rgba(INK.cyan, 0.07), rgba(INK.cyan, 0.85), 2)
    for (const [d, a] of dots) {
      if (d > q.r - 0.6) break
      const near = Math.max(0, 1 - Math.abs(((((a + q.a) % (TAU / 3)) + TAU / 3) % (TAU / 3)) - 0.2) / 0.5)
      const base = d < START - 0.6
      g.fillStyle = base ? `rgba(191,214,234,${0.42 + 0.4 * near})` : rgba(INK.yellow, 0.5 + 0.5 * near)
      g.beginPath()
      g.arc(cx + Math.cos(a) * d * k, cy + Math.sin(a) * d * k, Math.max(1.4, k * 0.62), 0, TAU)
      g.fill()
    }
    // Where it started
    g.strokeStyle = 'rgba(255,255,255,.75)'
    g.lineWidth = 1.5
    g.setLineDash([5, 6])
    g.beginPath()
    g.arc(cx, cy, START * k, 0, TAU)
    g.stroke()
    g.setLineDash([])
    // Blades
    for (let i = 0; i < 3; i++) {
      g.save()
      g.translate(cx, cy)
      g.rotate(q.a + (i * TAU) / 3)
      const b = g.createLinearGradient(0, -1.4 * k, 0, 1.4 * k)
      b.addColorStop(0, '#ffffff')
      b.addColorStop(1, '#93a5b8')
      g.fillStyle = b
      g.beginPath()
      g.moveTo(0, -0.7 * k)
      g.quadraticCurveTo(R * 0.2, -1.7 * k, R * 0.5, -0.85 * k)
      g.lineTo(R, -0.12 * k)
      g.lineTo(R, 0.12 * k)
      g.quadraticCurveTo(R * 0.4, 1.0 * k, 0, 0.75 * k)
      g.fill()
      g.restore()
    }
    disc(g, cx, cy, 1.9 * k, metal(g, cx - 2 * k, cy - 2 * k, cx + 2 * k, cy + 2 * k))
    // Handle on the rim
    const hx = cx + R * 0.7071
    const hy = cy - R * 0.7071
    glow(g, hx, hy, 34, INK.cyan, q.hold ? 0.6 : 0.3 + 0.15 * Math.sin(t * 4))
    disc(g, hx, hy, 10, '#fff', INK.cyan, 3)
    g.strokeStyle = '#0b1626'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(hx - 3.5, hy + 3.5)
    g.lineTo(hx + 3.5, hy - 3.5)
    g.stroke()
    text(g, `${num(ref.current.r, 1)} m`, hx + 18, hy - 14, { size: 15, mono: true, align: 'left', color: '#fff' })
  }

  const [p, u] = power(out(r))
  const pickGuess = (n: number) => {
    sound.click(700)
    setGuess(n)
    ref.current.guess = n
    if (reached) onDone()
  }
  return (
    <Bench
      stage={
        <Draw
          paint={paint}
          label={`Turbine with blades ${r} metres long, sweeping ${num(sweptArea(r))} square metres`}
          data-cursor="drag"
          className="touch-none cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            const q = s.current
            const [x, y] = local(e)
            const d = Math.hypot(x - q.cx, y - q.cy) / q.k
            if (Math.abs(d - q.r) > 7) return
            q.hold = true
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            const q = s.current
            if (!q.hold) return
            const [x, y] = local(e)
            change(Math.hypot(x - q.cx, y - q.cy) / q.k)
          }}
          onPointerUp={() => (s.current.hold = false)}
          onPointerCancel={() => (s.current.hold = false)}
        />
      }
    >
      <div>
        <p className="text-[1.02rem] leading-relaxed">First a guess. Blades twice as long, same wind: how much more power?</p>
        <div className="mt-3 grid grid-cols-4 gap-2" role="group" aria-label="Your guess">
          {[2, 3, 4, 8].map((n) => (
            <button key={n} type="button" className="chip num !px-0" aria-pressed={guess === n} onClick={() => pickGuess(n)}>
              {n}x
            </button>
          ))}
        </div>
      </div>
      <Slider label="Blade length" unit="m" min={10} max={40} step={0.5} value={r} show={num(r, 1)} onChange={change} />
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        {[
          ['Swept area', num(sweptArea(r)), 'm²'],
          ['Power at 9 m/s', p, u],
          ['Compared with 20 m', num((r / START) ** 2, 1), 'times'],
        ].map(([a, b, c], i) => (
          <div key={a} className={i === 2 ? 'col-span-2' : ''}>
            <dt className="text-[0.82rem] text-mist">{a}</dt>
            <dd className={`num m-0 text-[1.4rem] leading-tight ${i === 2 ? 'text-yellow' : ''}`}>
              {b}
              <span className="unit">{c}</span>
            </dd>
          </div>
        ))}
      </dl>
      <Goals
        items={[
          { text: 'Make a guess', ok: guess !== null },
          { text: 'Pull the blades out to 40 m', ok: reached },
        ]}
      />
      <Learned show={done}>
        {guess === 4 ? 'Good guess: four times. ' : `Four times, not ${guess ?? ''}. `}
        Area grows with the square of the radius, and each dot of area catches the same share of wind. That is why turbines keep getting bigger.
      </Learned>
    </Bench>
  )
}
