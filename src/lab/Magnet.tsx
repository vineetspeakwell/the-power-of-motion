import { useRef, useState } from 'react'
import { clamp, ease, TAU } from '@/core/physics'
import { num } from '@/core/format'
import { sound } from '@/core/audio'
import { Draw, Slider, Toggle } from '@/ui/kit'
import { disc, glow, INK, local, metal, rgba, text, type G } from './draw'
import { Bench, Goals, Learned, type LabProps } from './shared'

export default function Magnet({ onDone }: LabProps) {
  const [turns, setTurns] = useState(7)
  const [flip, setFlip] = useState(false)
  const [ok, setOk] = useState([false, false, false])
  const s = useRef({ x: -1.7, tx: -1.7, v: 0, hold: false, off: 0, emf: 0, still: 0, log: [] as number[], acc: 0, cx: 0, cy: 0, S: 1, ww: 1 })
  const cfg = useRef({ turns, flip, ok })
  cfg.current = { turns, flip, ok }

  const mark = (i: number) => {
    if (cfg.current.ok[i]) return
    const m = cfg.current.ok.map((v, k) => v || k === i)
    cfg.current.ok = m
    setOk(m)
    sound.click(900)
    if (m.every(Boolean)) onDone()
  }

  const paint = (g: G, w: number, h: number, _t: number, dt: number) => {
    const q = s.current
    const { turns: N, flip: F } = cfg.current
    const tall = w < 620
    // One unit is the coil radius
    const S = tall ? Math.min(w * 0.15, h * 0.14) : Math.min(w * 0.1, h * 0.17)
    const cx = tall ? w * 0.5 : w * 0.36
    const cy = tall ? h * 0.27 : h * 0.4
    const reach = tall ? (w * 0.5) / S - 1.35 : Math.min(3.4, cx / S - 1.4)
    Object.assign(q, { cx, cy, S, ww: reach })
    const x0 = q.x
    q.tx = clamp(q.tx, -reach, reach)
    q.x += (q.tx - q.x) * ease(dt, 0.035)
    q.v += ((q.x - x0) / Math.max(dt, 1e-3) - q.v) * ease(dt, 0.03)
    // Flux through the coil from a short bar magnet on its axis, averaged over the coil's length
    let flux = 0
    let slope = 0
    for (let i = -2; i <= 2; i++) {
      const u = q.x - i * 0.14 * (N / 7)
      flux += 0.2 * (1 + u * u) ** -1.5
      slope += 0.2 * -3 * u * (1 + u * u) ** -2.5
    }
    const sign = F ? 1 : -1
    const emf = sign * slope * q.v * (N / 7) * 0.55
    q.emf += (emf - q.emf) * ease(dt, 0.025)
    if (Math.abs(q.v) < 0.02 && Math.abs(q.x) < 0.55) {
      q.still += dt
      if (q.still > 0.9) mark(2)
    } else q.still = 0
    if (q.emf > 0.45) mark(0)
    if (q.emf < -0.45) mark(1)
    q.acc += dt
    while (q.acc > 1 / 60) {
      q.acc -= 1 / 60
      q.log.push(q.emf)
      if (q.log.length > 300) q.log.shift()
    }

    g.clearRect(0, 0, w, h)
    const K = clamp(q.emf, -1.6, 1.6)
    // Rail
    g.strokeStyle = 'rgba(191,202,214,.18)'
    g.lineWidth = 2
    g.setLineDash([4, 7])
    g.beginPath()
    g.moveTo(cx - (reach + 1.1) * S, cy)
    g.lineTo(cx + (reach + 1.1) * S, cy)
    g.stroke()
    g.setLineDash([])
    // Field lines travel with the magnet
    const mx = cx + q.x * S
    g.lineWidth = 1.4
    for (const d of [-1, 1])
      for (let i = 0; i < 4; i++) {
        g.strokeStyle = rgba(INK.blue, 0.5 - i * 0.09)
        g.beginPath()
        g.ellipse(mx, cy + d * S * (0.42 + i * 0.27), S * (0.95 + i * 0.36), S * (0.3 + i * 0.27), 0, d > 0 ? 0.12 : Math.PI + 0.12, d > 0 ? Math.PI - 0.12 : TAU - 0.12)
        g.stroke()
      }
    const loop = (front: boolean) => {
      for (let i = 0; i < N; i++) {
        const lx = cx + (i - (N - 1) / 2) * S * 0.16
        g.beginPath()
        g.ellipse(lx, cy, S * 0.28, S, 0, front ? -Math.PI / 2 : Math.PI / 2, front ? Math.PI / 2 : (Math.PI * 3) / 2)
        g.strokeStyle = front ? metal(g, lx, cy - S, lx, cy + S, 'copper') : '#7a4319'
        g.lineWidth = S * 0.085
        g.stroke()
        if (Math.abs(K) > 0.04) {
          g.strokeStyle = rgba(K > 0 ? INK.yellow : INK.cyan, Math.min(1, Math.abs(K)) * (front ? 0.9 : 0.4))
          g.lineWidth = S * 0.05
          g.stroke()
        }
      }
    }
    loop(false)
    // Bar magnet
    const ml = S * 0.95
    const mh = S * 0.36
    const half = (x: number, c0: string, c1: string, name: string, dark: boolean) => {
      const m = g.createLinearGradient(0, cy - mh, 0, cy + mh)
      m.addColorStop(0, c0)
      m.addColorStop(1, c1)
      g.fillStyle = m
      g.fillRect(x, cy - mh, ml, mh * 2)
      text(g, name, x + ml / 2, cy + 1, { size: S * 0.42, weight: 700, color: dark ? '#0b1626' : '#fff' })
    }
    const N1 = (): [string, string] => ['#ffffff', '#aebccb']
    const S1 = (): [string, string] => ['#2aa0ff', '#0759ad']
    const [l, r] = F ? ['S', 'N'] : ['N', 'S']
    half(mx - ml, ...(l === 'N' ? N1() : S1()), l!, l === 'N')
    half(mx, ...(r === 'N' ? N1() : S1()), r!, r === 'N')
    if (!q.hold && !cfg.current.ok[0]) glow(g, mx, cy, S * 1.7, INK.cyan, 0.2 + 0.1 * Math.sin(_t * 4))
    loop(true)

    // Voltmeter
    const px = tall ? w * 0.27 : w * 0.82
    const py = tall ? h * 0.7 : h * 0.4
    const pr = tall ? Math.min(w * 0.2, h * 0.16) : Math.min(w * 0.12, h * 0.21)
    const e = Math.min(1, Math.abs(K) * 1.2)
    g.strokeStyle = '#54708f'
    g.lineWidth = 3
    g.beginPath()
    const xl = cx + (N / 2) * S * 0.16
    if (tall) {
      g.moveTo(cx - S * 0.4, cy + S)
      g.bezierCurveTo(cx - S * 0.4, cy + S * 1.9, px - pr * 0.5, py - pr * 2, px - pr * 0.5, py - pr * 0.9)
      g.moveTo(cx + S * 0.4, cy + S)
      g.bezierCurveTo(cx + S * 0.4, cy + S * 2.1, px + pr * 0.5, py - pr * 2, px + pr * 0.5, py - pr * 0.9)
    } else {
      g.moveTo(xl, cy - S * 0.96)
      g.bezierCurveTo(xl + S, cy - S * 1.8, px - pr * 2, py - pr * 0.6, px - pr * 0.9, py - pr * 0.3)
      g.moveTo(xl, cy + S * 0.96)
      g.bezierCurveTo(xl + S, cy + S * 1.7, px - pr * 2, py + pr * 0.6, px - pr * 0.9, py + pr * 0.25)
    }
    g.stroke()
    if (e > 0.03) {
      g.strokeStyle = rgba(K > 0 ? INK.yellow : INK.cyan, e)
      g.lineWidth = 2
      g.stroke()
    }
    disc(g, px, py, pr * 1.12, metal(g, px - pr, py - pr, px + pr, py + pr, 'dark'))
    disc(g, px, py, pr, '#f1f5f9')
    g.strokeStyle = '#22384f'
    for (let i = -10; i <= 10; i++) {
      const a = -Math.PI / 2 + i * 0.105
      const big = i % 5 === 0
      g.lineWidth = big ? 2 : 1
      g.beginPath()
      g.moveTo(px + Math.cos(a) * pr * 0.86, py + pr * 0.2 + Math.sin(a) * pr * 0.86)
      g.lineTo(px + Math.cos(a) * pr * (big ? 0.7 : 0.78), py + pr * 0.2 + Math.sin(a) * pr * (big ? 0.7 : 0.78))
      g.stroke()
    }
    text(g, 'V', px, py + pr * 0.56, { size: pr * 0.26, color: '#22384f', weight: 600 })
    const a = -Math.PI / 2 + clamp(K * 1.15, -1.12, 1.12)
    g.strokeStyle = '#d0342c'
    g.lineWidth = 3
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(px, py + pr * 0.2)
    g.lineTo(px + Math.cos(a) * pr * 0.82, py + pr * 0.2 + Math.sin(a) * pr * 0.82)
    g.stroke()
    disc(g, px, py + pr * 0.2, pr * 0.09, '#22384f')

    // Trace of the last five seconds
    const tx = tall ? w * 0.52 : w * 0.06
    const tw = tall ? w * 0.42 : w * 0.88
    const ty = tall ? h * 0.7 : h * 0.83
    const th = tall ? h * 0.13 : h * 0.12
    g.strokeStyle = INK.line
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(tx, ty)
    g.lineTo(tx + tw, ty)
    g.stroke()
    text(g, 'Voltage over time', tx, ty - th - 10, { size: 12.5, align: 'left', color: INK.mist })
    g.beginPath()
    q.log.forEach((v, i) => {
      const X = tx + tw - ((q.log.length - 1 - i) / 300) * tw
      const Y = ty - clamp(v, -1.5, 1.5) * (th / 1.5)
      i ? g.lineTo(X, Y) : g.moveTo(X, Y)
    })
    g.strokeStyle = INK.yellow
    g.lineWidth = 2.2
    g.lineJoin = 'round'
    g.stroke()
    const vy = ty - clamp(q.emf, -1.5, 1.5) * (th / 1.5)
    glow(g, tx + tw, vy, 14, INK.yellow, 0.8)
    disc(g, tx + tw, vy, 3.5, '#fff')
  }

  return (
    <Bench
      stage={
        <Draw
          paint={paint}
          label="A bar magnet that slides through a copper coil connected to a voltmeter. Use the left and right arrow keys to move it."
          data-cursor="drag"
          tabIndex={0}
          className="touch-pan-y cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            const q = s.current
            const [x, y] = local(e)
            if (Math.abs(y - q.cy) > q.S * 1.7) return
            e.currentTarget.setPointerCapture(e.pointerId)
            q.hold = true
            const u = (x - q.cx) / q.S
            q.off = Math.abs(u - q.x) < 1.3 ? q.x - u : 0
            q.tx = u + q.off
          }}
          onPointerMove={(e) => {
            const q = s.current
            if (q.hold) q.tx = (local(e)[0] - q.cx) / q.S + q.off
          }}
          onPointerUp={() => (s.current.hold = false)}
          onPointerCancel={() => (s.current.hold = false)}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
            e.preventDefault()
            s.current.tx += e.key === 'ArrowRight' ? 0.5 : -0.5
          }}
        />
      }
    >
      <p className="text-[1.02rem] leading-relaxed">Drag the magnet through the coil. Watch what speed and direction do to the needle.</p>
      <Slider label="Turns of wire" min={2} max={12} value={turns} show={num(turns)} onChange={setTurns} accent="#e08a45" />
      <Toggle on={flip} onChange={setFlip} className="self-start">
        Flip the magnet
      </Toggle>
      <Goals
        items={[
          { text: 'Make the needle swing to the right', ok: ok[0]! },
          { text: 'Make it swing to the left', ok: ok[1]! },
          { text: 'Rest the magnet inside the coil and watch the needle', ok: ok[2]! },
        ]}
      />
      <Learned show={ok.every(Boolean)}>Voltage appears only while the magnetism through the coil is changing. A resting magnet gives nothing, however strong it is. Faster movement, more turns or a stronger magnet all raise the voltage. That is Faraday’s law.</Learned>
    </Bench>
  )
}
