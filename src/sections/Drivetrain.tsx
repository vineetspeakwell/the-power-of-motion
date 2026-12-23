import { useRef, useState } from 'react'
import { driveNow, gearRatio, PINIONS } from '@/core/drive'
import { engine } from '@/core/engine'
import { num } from '@/core/format'
import { clamp, ease, lerp, smooth, TAU } from '@/core/physics'
import { rotor } from '@/core/rotorControl'
import { sim } from '@/core/sim'
import { ui, useUI } from '@/core/store'
import { views } from '@/core/views'
import { FORM } from '@/content/sections'
import { Icon } from '@/ui/icons'
import { Draw, Eng, Headline, Hold, Live, Readout, Section, Slider, Toggle, Track, useTick } from '@/ui/kit'
import { RotorZone } from '@/ui/RotorZone'

const COLS: Record<string, number> = { in: 0.225, gear: 0.42, out: 0.605, gen: 0.795 }

function Gauges() {
  const refs = useRef<Record<string, HTMLDivElement | null>>({})
  const lines = useRef<Record<string, SVGPathElement | null>>({})
  const box = useRef<HTMLDivElement>(null)
  const room = useRef(0)
  const host = useTick((t) => {
    // Stay clear of the control panel on low screens
    if (t % 0.5 < 0.05 || !room.current) room.current = engine.vh - (document.getElementById('drive-panel')?.offsetHeight ?? 170) - 92
    const base = Math.min(views.point('drive:base').y, room.current - 34)
    if (box.current) box.current.style.opacity = String(smooth(0.16, 0.4, engine.track('drive').p))
    for (const k of Object.keys(COLS)) {
      const el = refs.current[k]
      const p = views.point('drive:' + k)
      const x = engine.vw * COLS[k]!
      if (el) el.style.transform = `translate(${x.toFixed(1)}px,${(base + 34).toFixed(1)}px) translateX(-50%)`
      lines.current[k]?.setAttribute('d', `M${p.x.toFixed(1)} ${(base - 14).toFixed(1)}V${(base + 4).toFixed(1)}L${x.toFixed(1)} ${(base + 22).toFixed(1)}v8`)
    }
  })
  const D = () => driveNow()
  const sets = {
    in: { name: 'Main shaft', rows: [['Input speed', () => num(D().nIn, 1), 'rpm'], ['Torque', () => num(D().tIn, D().tIn < 10 ? 1 : 0), 'kN·m']] },
    gear: { name: 'Gears', rows: [['Ratio', () => num(D().ratio, D().ratio < 10 ? 1 : 0), ': 1'], ['Efficiency', () => num(D().eff * 100, 1), '%']] },
    out: { name: 'High-speed shaft', rows: [['Output speed', () => num(D().nOut), 'rpm'], ['Torque', () => num(D().tOut, 2), 'kN·m']] },
    gen: { name: 'Generator', rows: [['Shaft power', () => num(D().pIn), 'kW'], ['Electricity', () => num(D().pOut), 'kW']] },
  } as const
  return (
    <div
      ref={(n) => {
        box.current = n
        return host(n)
      }}
      className="pointer-events-none absolute inset-0 max-lg:relative max-lg:mx-3 max-lg:mt-auto max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-5 max-lg:gap-y-3 max-lg:rounded-2xl max-lg:bg-night/60 max-lg:p-4"
    >
      <svg className="absolute inset-0 h-full w-full max-lg:hidden" aria-hidden="true">
        {Object.keys(COLS).map((k) => (
          <path key={k} ref={(n) => void (lines.current[k] = n)} fill="none" stroke="#00E5FF" strokeOpacity=".7" />
        ))}
      </svg>
      {Object.entries(sets).map(([k, s]) => (
        <div key={k} ref={(n) => void (refs.current[k] = n)} className="absolute left-0 top-0 w-max text-center max-lg:relative max-lg:!transform-none max-lg:text-left">
          <div className="font-display text-[1rem] font-medium">{s.name}</div>
          <div className="mt-1.5 flex gap-5 max-lg:gap-4">
            {s.rows.map(([l, g, u], i) => (
              <Readout key={l} label={l} get={g} unit={u} className={k === 'gen' && i === 1 ? '[&_.num]:text-yellow' : ''} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/* ---------- Geared and direct drive, on the same turbine ---------- */

const CMP = { rpm: 24, split: 0.5, a: 0, fast: 0, t: 0 }
const PAIRS = { geared: 2, direct: 43 }

function paintCompare(g: CanvasRenderingContext2D, w: number, h: number, _t: number, dt: number) {
  const run = ui().paused ? 0 : 1
  CMP.a += ((CMP.rpm * TAU) / 60) * dt * 0.5 * run
  CMP.fast += clamp(CMP.rpm * 0.55, 0, 15) * dt * run
  CMP.t += dt * run
  g.clearRect(0, 0, w, h)
  const cy = h * 0.5
  let H = 1
  let x0 = 0
  let x1 = 1
  /** Fit a whole machine into its share of the screen. */
  const frame = (a: number, b: number) => {
    const rw = Math.max(40, b - a)
    H = Math.min(h * 0.32, rw * 0.165)
    const cx = (a + b) / 2 + H * 0.3
    x0 = cx - H * 2.35
    x1 = cx + H * 2.5
  }
  const steel = (y0: number, y1: number) => {
    const q = g.createLinearGradient(0, y0, 0, y1)
    q.addColorStop(0, '#5d6f83')
    q.addColorStop(0.3, '#f0f5fa')
    q.addColorStop(0.55, '#9fb0c2')
    q.addColorStop(1, '#3a4a5d')
    return q
  }
  // Cylinder seen from the side with stripes that slide as it turns
  const drum = (xa: number, xb: number, r: number, turn: number, stripes: number, col: string, base?: string | CanvasGradient) => {
    g.fillStyle = base ?? steel(cy - r, cy + r)
    g.fillRect(xa, cy - r, xb - xa, r * 2)
    g.fillStyle = col
    for (let i = 0; i < stripes; i++) {
      const a = ((turn + (i / stripes) * TAU) % TAU + TAU) % TAU
      if (a > Math.PI) continue
      const y = -Math.cos(a) * r
      const hh = Math.max(1, Math.sin(a) * r * (2.1 / stripes))
      g.globalAlpha = 0.25 + 0.75 * Math.sin(a)
      g.fillRect(xa, cy + y - hh / 2, xb - xa, hh)
    }
    g.globalAlpha = 1
  }
  const hull = () => {
    g.beginPath()
    g.moveTo(x0 + H * 0.2, cy - H * 0.72)
    g.quadraticCurveTo(x0 + H * 0.5, cy - H, x0 + H * 0.95, cy - H)
    g.lineTo(x1 - H * 0.3, cy - H)
    g.quadraticCurveTo(x1, cy - H, x1, cy - H * 0.6)
    g.lineTo(x1, cy + H * 0.6)
    g.quadraticCurveTo(x1, cy + H, x1 - H * 0.3, cy + H)
    g.lineTo(x0 + H * 0.95, cy + H)
    g.quadraticCurveTo(x0 + H * 0.5, cy + H, x0 + H * 0.2, cy + H * 0.72)
    g.closePath()
  }
  const label = (x: number, y: number, s: string) => {
    if (H < 58) return
    g.font = `500 ${H < 90 ? 12 : 15}px Inter`
    g.textAlign = 'center'
    g.fillStyle = '#fff'
    g.fillText(s, x, y)
  }
  const common = () => {
    // Tower, blades edge-on, hub
    g.fillStyle = steel(cy, h)
    const tx = lerp(x0, x1, 0.53)
    const tg = g.createLinearGradient(tx - H * 0.4, 0, tx + H * 0.4, 0)
    tg.addColorStop(0, '#6b7c90')
    tg.addColorStop(0.35, '#e8eef5')
    tg.addColorStop(1, '#4a5a6e')
    g.fillStyle = tg
    g.fillRect(tx - H * 0.36, cy + H, H * 0.72, h)
    for (let i = 0; i < 3; i++) {
      const c = Math.cos(CMP.a + (i * TAU) / 3)
      const L = c * h * 0.9
      g.fillStyle = Math.sin(CMP.a + (i * TAU) / 3) > 0 ? '#eef3f8' : '#a9b8c8'
      g.beginPath()
      g.moveTo(x0 - H * 0.24, cy)
      g.lineTo(x0 - H * 0.05, cy)
      g.lineTo(x0 - H * 0.12, cy - L)
      g.lineTo(x0 - H * 0.16, cy - L)
      g.fill()
    }
    g.fillStyle = steel(cy - H * 0.6, cy + H * 0.6)
    g.beginPath()
    g.ellipse(x0 + H * 0.05, cy, H * 0.62, H * 0.56, 0, Math.PI * 0.5, Math.PI * 1.5)
    g.lineTo(x0 + H * 0.14, cy - H * 0.56)
    g.lineTo(x0 + H * 0.14, cy + H * 0.56)
    g.fill()
  }
  const at = (f: number) => lerp(x0, x1, f)
  const box = (xa: number, xb: number, r: number, fill: string, stroke = 'rgba(191,202,214,.55)') => {
    g.fillStyle = fill
    g.strokeStyle = stroke
    g.lineWidth = 1.5
    g.beginPath()
    g.roundRect(xa, cy - r, xb - xa, r * 2, 8)
    g.fill()
    g.stroke()
  }
  const coilGlow = (k: number, ph: number) => `rgba(255,${Math.round(150 + 80 * (0.5 + 0.5 * Math.sin(ph)))},40,${0.35 + 0.65 * k * (0.5 + 0.5 * Math.sin(ph))})`
  const lv = clamp(CMP.rpm / 35, 0, 1) ** 1.5

  const side = (geared: boolean) => {
    g.save()
    g.beginPath()
    if (geared) g.rect(0, 0, w * CMP.split, h)
    else g.rect(w * CMP.split, 0, w, h)
    g.clip()
    if (geared) frame(0, w * CMP.split)
    else frame(w * CMP.split, w)
    const bg = g.createLinearGradient(0, 0, 0, h)
    bg.addColorStop(0, geared ? '#071a33' : '#04242e')
    bg.addColorStop(1, '#050810')
    g.fillStyle = bg
    g.fillRect(0, 0, w, h)
    common()
    hull()
    g.fillStyle = 'rgba(6,16,32,.93)'
    g.fill()
    g.strokeStyle = 'rgba(233,240,247,.85)'
    g.lineWidth = 2.5
    g.stroke()
    if (geared) {
      drum(at(0.03), at(0.27), H * 0.2, CMP.a, 3, '#e8c200')
      box(at(0.26), at(0.48), H * 0.66, '#13294a')
      drum(at(0.285), at(0.345), H * 0.56, CMP.a, 26, 'rgba(5,8,16,.75)')
      drum(at(0.385), at(0.445), H * 0.2, CMP.fast, 9, 'rgba(5,8,16,.75)', '#e8b948')
      drum(at(0.48), at(0.62), H * 0.065, CMP.fast, 2, '#e8c200')
      box(at(0.61), at(0.87), H * 0.5, '#13294a')
      drum(at(0.64), at(0.84), H * 0.27, CMP.fast, 4, '#0a7be6')
      g.fillStyle = coilGlow(lv, CMP.t * 11)
      g.fillRect(at(0.635), cy - H * 0.44, at(0.845) - at(0.635), H * 0.12)
      g.fillRect(at(0.635), cy + H * 0.32, at(0.845) - at(0.635), H * 0.12)
      label(at(0.37), cy + H * 1.2, 'Gearbox')
      label(at(0.74), cy + H * 1.2, 'Small, fast generator')
    } else {
      drum(at(0.03), at(0.13), H * 0.3, CMP.a, 3, '#e8c200')
      box(at(0.12), at(0.36), H * 0.92, '#0e2f3f')
      drum(at(0.15), at(0.33), H * 0.7, CMP.a, 43, '#0a7be6')
      g.fillStyle = coilGlow(lv, CMP.t * 5.5)
      g.fillRect(at(0.145), cy - H * 0.86, at(0.335) - at(0.145), H * 0.12)
      g.fillRect(at(0.145), cy + H * 0.74, at(0.335) - at(0.145), H * 0.12)
      box(at(0.62), at(0.86), H * 0.46, '#0e2f3f')
      // Converter cabinet: uneven wave in, grid wave out
      g.lineWidth = 2
      for (const [a, b, f, c] of [[0.64, 0.735, 1, '#FFE600'], [0.745, 0.84, 2, '#00FFAB']] as const) {
        g.strokeStyle = c
        g.beginPath()
        for (let i = 0; i <= 40; i++) {
          const x = lerp(at(a), at(b), i / 40)
          const y = cy - Math.sin((i / 40) * TAU * f - CMP.t * 5) * H * 0.18 * (f === 1 ? lv : 1)
          if (i) g.lineTo(x, y)
          else g.moveTo(x, y)
        }
        g.stroke()
      }
      label(at(0.24), cy + H * 1.2, 'Wide, slow ring generator')
      label(at(0.74), cy + H * 1.2, 'Power electronics')
      label(at(0.49), cy + 5, 'No gearbox')
    }
    g.restore()
  }
  side(true)
  side(false)
  const sx = w * CMP.split
  g.fillStyle = '#fff'
  g.fillRect(sx - 1, 0, 2, h)
}

function Compare() {
  const [rpm, setRpm] = useState(CMP.rpm)
  const [split, setSplit] = useState(0.5)
  const box = useRef<HTMLDivElement>(null)
  const move = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    const v = clamp((e.clientX - r.left) / r.width, 0.04, 0.96)
    CMP.split = v
    setSplit(v)
  }
  const rows: [string, string, string][] = [
    ['Rotor speed', `${rpm} rpm`, `${rpm} rpm`],
    ['Generator speed', `${num(rpm * 43)} rpm`, `${rpm} rpm`],
    ['Pairs of magnetic poles', String(PAIRS.geared), String(PAIRS.direct)],
    ['Raw frequency', `${num((rpm * 43 * PAIRS.geared) / 60, 1)} Hz`, `${num((rpm * PAIRS.direct) / 60, 1)} Hz`],
    ['Strengths', 'Compact, lighter generator', 'Fewer moving parts, no gear losses'],
    ['Trade-offs', 'Gears need oil, cooling and upkeep', 'Large, heavy generator with more copper and magnet material'],
  ]
  return (
    <div className="solid pb-[clamp(70px,10vh,130px)] pt-[clamp(70px,11vh,140px)]">
      <div className="wrap grid items-end gap-x-14 gap-y-5 lg:grid-cols-[1fr_1fr]">
        <Headline className="display d2">Two ways to reach the same current.</Headline>
        <p className="lead">Drag the divider. On the left, gears multiply a slow turn for a small generator. On the right, the rotor drives a wide generator directly, and many magnetic poles do the job the gears did.</p>
      </div>
      <div
        ref={box}
        className="relative mt-9 h-[clamp(300px,52vh,560px)] w-full cursor-ew-resize touch-pan-y select-none overflow-clip border-y border-[var(--line)]"
        data-cursor="drag"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          move(e)
        }}
        onPointerMove={(e) => e.buttons && move(e)}
      >
        <Draw paint={paintCompare} label="Side view of a geared and a direct-drive wind turbine, split by a movable divider" />
        <span className="pointer-events-none absolute top-5 -translate-x-full pr-6 font-display text-[1.25rem] font-semibold transition-opacity" style={{ left: `${split * 100}%`, opacity: split > 0.24 ? 1 : 0 }}>
          Geared
        </span>
        <span className="pointer-events-none absolute right-[var(--gutter)] top-5 font-display text-[1.25rem] font-semibold transition-opacity" style={{ opacity: split < 0.76 ? 1 : 0 }}>
          Direct drive
        </span>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Divider between geared and direct drive"
          aria-valuemin={4}
          aria-valuemax={96}
          aria-valuenow={Math.round(split * 100)}
          onKeyDown={(e) => {
            const d = e.key === 'ArrowRight' ? 0.05 : e.key === 'ArrowLeft' ? -0.05 : 0
            if (!d) return
            e.preventDefault()
            CMP.split = clamp(split + d, 0.04, 0.96)
            setSplit(CMP.split)
          }}
          className="absolute top-1/2 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-night shadow-[0_0_30px_rgb(0_229_255/.5)]"
          style={{ left: `${split * 100}%` }}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="m9 7-5 5 5 5M15 7l5 5-5 5" />
          </svg>
        </div>
      </div>
      <div className="wrap mt-8 grid gap-x-14 gap-y-8 lg:grid-cols-[1fr_1.9fr]">
        <div>
          <Slider label="Rotor speed, both turbines" unit="rpm" min={4} max={35} value={rpm} onChange={(v) => setRpm((CMP.rpm = v))} note="Drawn slower than real so you can follow the motion." />
          <Eng>
            <p className="small mt-4">Frequency is pole pairs × speed ÷ 60. Gears raise the speed; direct drive raises the number of poles. Either way, a converter usually conditions the output before it meets a 50 or 60 Hz grid.</p>
          </Eng>
        </div>
        <table className="w-full border-collapse text-left text-[0.96rem]">
          <thead>
            <tr className="text-silver">
              <th className="w-[26%] pb-3 pr-4 font-medium">
                <span className="sr-only">Property</span>
              </th>
              <th className="pb-3 pr-4 font-display text-[1.1rem] font-semibold text-white">Geared</th>
              <th className="pb-3 font-display text-[1.1rem] font-semibold text-white">Direct drive</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([k, a, b], i) => (
              <tr key={k} className="border-t border-[var(--line)] align-top">
                <th scope="row" className="py-2.5 pr-4 font-normal text-mist">
                  {k}
                </th>
                <td className={`py-2.5 pr-4 ${i < 4 ? 'num text-[0.95rem]' : ''}`}>{a}</td>
                <td className={`py-2.5 ${i < 4 ? 'num text-[0.95rem]' : ''}`}>{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function Drivetrain() {
  const [idx, setIdx] = useState(PINIONS.indexOf(views.drive.pinion))
  const [slow, setSlow] = useState(true)
  const mode = useUI((s) => s.mode)
  const head = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const drag = useRef<number | null>(null)
  const manual = mode === 'circle' || mode === 'drag'
  const host = useTick((_t, dt) => {
    const t = engine.track('drive')
    const k = smooth(0.14, 0.4, t.p)
    if (head.current) {
      head.current.style.opacity = String(1 - k)
      head.current.style.transform = `translate3d(0,${-k * 60}px,0)`
      head.current.style.visibility = k > 0.99 ? 'hidden' : 'visible'
    }
    if (panel.current) panel.current.style.opacity = String(smooth(0.4, 0.85, t.enter))
    if (drag.current === null) views.drive.yaw += (0 - views.drive.yaw) * ease(dt, 1.4)
  })
  const ratio = gearRatio(PINIONS[idx]!)
  return (
    <Section id="drivetrain" label="Mechanical energy transfer" accent={FORM.motion}>
      <Track id="drive" stage="drive" vh={230}>
        <div ref={host} className="absolute inset-0 flex flex-col">
          <div
            className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
            data-cursor="rotate"
            onPointerDown={(e) => {
              drag.current = e.clientX
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => {
              if (drag.current === null) return
              views.drive.yaw = clamp(views.drive.yaw + (e.clientX - drag.current) * 0.005, -1.1, 1.1)
              drag.current = e.clientX
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          />
          <RotorZone hub="drive:hub" tip="drive:tip" lock />
          <div ref={head} className="wrap pointer-events-none absolute inset-x-0 top-[96px]">
            <Headline className="display d1">Follow the Force.</Headline>
            <p className="lead mt-4">Power is turning force multiplied by speed. Gears swap one for the other. Spin the rotor and watch the swap happen.</p>
          </div>
          <Gauges />
          <div ref={panel} id="drive-panel" className="wrap pointer-events-none relative mt-auto pb-[72px] opacity-0 max-lg:mt-3 max-lg:pb-[66px] lg:absolute lg:inset-x-0 lg:bottom-0">
            <div className="glass pointer-events-auto mx-auto grid max-w-[1120px] items-center gap-x-8 gap-y-3 px-5 py-4 lg:grid-cols-[1.25fr_auto_1.1fr]">
              <Slider
                label="Gear ratio"
                value={idx}
                min={0}
                max={PINIONS.length - 1}
                show={num(ratio, ratio < 10 ? 1 : 0)}
                unit=": 1"
                onChange={(i) => {
                  setIdx(i)
                  views.drive.pinion = PINIONS[i]!
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="chip"
                  aria-pressed={mode === 'auto'}
                  onClick={() => {
                    rotor.explicit = true
                    sim.setMode('auto')
                  }}
                >
                  Wind drives it
                </button>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={manual}
                  onClick={() => {
                    rotor.explicit = true
                    sim.setMode('circle')
                  }}
                >
                  I drive it
                </button>
                {manual ? (
                  <Hold label="Push the rotor" onHold={() => sim.push(1, 0.34)}>
                    Push <Icon.cw />
                  </Hold>
                ) : (
                  <Toggle on={slow} onChange={(v) => setSlow((views.drive.slow = v))}>
                    Slow motion
                  </Toggle>
                )}
              </div>
              <p className="small lg:border-l lg:border-[var(--line)] lg:pl-6" aria-live="polite">
                <Live get={() => driveNow().note} className="text-white" every={0.4} />{' '}
                <Eng>
                  Friction turns <Live get={() => num(driveNow().heat, 1)} className="num text-white" /> kW into heat in the gears.
                </Eng>
                {!manual && slow && ' Shown 15 times slower than real.'}
              </p>
            </div>
          </div>
        </div>
      </Track>
      <Compare />
    </Section>
  )
}
