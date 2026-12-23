import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { APPLIANCES, STOPS } from '@/content/journey'
import { FORM } from '@/content/sections'
import { sound } from '@/core/audio'
import { engine } from '@/core/engine'
import { num } from '@/core/format'
import { clamp, clamp01, lineLoss, smooth, TAU, transformer } from '@/core/physics'
import { views } from '@/core/views'
import { Draw, Eng, Headline, Section, Slider, Track, useTick } from '@/ui/kit'

const J = views.journey

export function goToStop(i: number) {
  const t = engine.track('journey')
  engine.scrollTo(t.top + (t.height - engine.vh) * ((i + 0.16 + 0.75) / 12.1))
}

/** Markers that sit on the 3D scene. */
function Markers({ active }: { active: number }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const uses = useRef<(HTMLDivElement | null)[]>([])
  const [on, setOn] = useState({ ...J.on })
  const host = useTick(() => {
    const tr = engine.track('journey')
    const show = tr.cover > 0.9 ? smooth(-0.15, 0.08, tr.p * 12.1 - 0.75) : 0
    refs.current.forEach((el, i) => {
      if (!el) return
      const p = views.point(`stop:${i}`)
      const a = p.on && show ? clamp01(1.15 - Math.abs(J.pos - i) * 1.7) * (1 - smooth(8.3, 8.7, J.pos)) * show : 0
      el.style.opacity = String(a)
      el.style.pointerEvents = a > 0.3 ? 'auto' : 'none'
      el.style.visibility = a < 0.02 ? 'hidden' : 'visible'
      el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`
    })
    const end = clamp((tr.p * 12.1 - 0.75 - 9.4) / 0.4, 0, 1)
    uses.current.forEach((el, i) => {
      if (!el) return
      const p = views.point(`use:${APPLIANCES[i]!.id}`)
      const a = p.on && show ? smooth(8.72, 8.98, J.pos) * (1 - end) * show : 0
      el.style.opacity = String(a)
      el.style.pointerEvents = a > 0.3 ? 'auto' : 'none'
      el.style.visibility = a < 0.02 ? 'hidden' : 'visible'
      el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`
    })
  })
  return (
    <div ref={host} className="pointer-events-none absolute inset-0">
      {STOPS.slice(0, 9).map((s, i) => (
        <button key={s.name} ref={(n) => void (refs.current[i] = n)} type="button" tabIndex={-1} data-cursor="inspect" onClick={() => goToStop(i)} className="invisible absolute left-0 top-0 opacity-0">
          <span className="absolute -left-[7px] -top-[7px] h-3.5 w-3.5 rounded-full border-2 border-yellow bg-night" />
          <span className="absolute bottom-[8px] left-0 h-7 w-px bg-yellow/60" />
          <span className={`absolute bottom-[34px] left-0 -translate-x-1/2 whitespace-nowrap rounded-md bg-night/75 px-2.5 py-1 text-[0.86rem] font-medium backdrop-blur-sm ${active === i ? 'text-white' : 'text-silver'}`}>{s.name}</span>
        </button>
      ))}
      {APPLIANCES.map((a, i) => (
        <div key={a.id} ref={(n) => void (uses.current[i] = n)} className="invisible absolute left-0 top-0 opacity-0">
          <button
            type="button"
            role="switch"
            aria-checked={on[a.id]}
            aria-label={`${a.name}, ${a.watts} watts`}
            data-cursor="power"
            onClick={() => {
              const v = !J.on[a.id]
              J.on[a.id] = v
              setOn({ ...J.on })
              if (v) sound.spark()
              else sound.click(420)
            }}
            className={`absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border px-3 py-1.5 text-[0.82rem] font-medium backdrop-blur-md transition-colors max-sm:px-2 max-sm:py-1 max-sm:text-[0.7rem] ${on[a.id] ? 'border-yellow bg-yellow text-night' : 'border-silver/50 bg-night/75 text-silver hover:border-white'}`}
          >
            {a.name}
          </button>
        </div>
      ))}
    </div>
  )
}

function HomeUse() {
  const ref = useRef<HTMLSpanElement>(null)
  const w = useRef(0)
  const host = useTick((_t, dt) => {
    const goal = APPLIANCES.reduce((s, a) => s + (J.on[a.id] ? a.watts : 0), 0)
    w.current += (goal - w.current) * (1 - Math.exp(-dt / 0.15))
    if (ref.current) ref.current.textContent = num(w.current)
  })
  return (
    <div ref={host} className="mt-1 whitespace-nowrap text-[2rem] leading-none max-lg:text-[1.6rem]">
      <span ref={ref} className="num text-yellow" />
      <span className="unit">W in use</span>
    </div>
  )
}

function Body({ i }: { i: number }) {
  const s = STOPS[i]!
  return (
    <>
      {s.volts ? (
        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3">
          <span className="num text-[1.7rem] leading-none text-yellow max-lg:text-[1.35rem]">{s.volts}</span>
          <span className="text-[0.88rem] text-mist">{s.note}</span>
        </div>
      ) : (
        <HomeUse />
      )}
      <p className="mt-2.5 text-[0.98rem] leading-relaxed text-white/85 max-lg:mt-2 max-lg:text-[0.94rem] max-lg:leading-snug">{s.text}</p>
      <Eng>
        <p className="small mt-2">{s.eng}</p>
      </Eng>
    </>
  )
}

function Route() {
  const [i, setI] = useState(0)
  const title = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const done = useRef<HTMLDivElement>(null)
  const shade = useRef<HTMLDivElement>(null)
  const fill = useRef<HTMLSpanElement>(null)
  const items = useRef<(HTMLLIElement | null)[]>([])
  const host = useTick(() => {
    const t = engine.track('journey')
    const q = t.p * 12.1 - 0.75
    const n = clamp(Math.round(J.pos), 0, 9)
    if (n !== i) setI(n)
    const a = (1 - smooth(-0.42, -0.12, q)) * smooth(0.72, 1, t.cover)
    const c = smooth(9.7, 10.4, q)
    const b = smooth(-0.2, 0.06, q) * (1 - smooth(9.45, 9.8, q))
    if (title.current) {
      title.current.style.opacity = String(a)
      title.current.style.visibility = a < 0.01 ? 'hidden' : 'visible'
    }
    if (list.current) {
      list.current.style.opacity = String(b)
      list.current.style.visibility = b < 0.01 ? 'hidden' : 'visible'
    }
    if (done.current) {
      done.current.style.opacity = String(c)
      done.current.style.visibility = c < 0.01 ? 'hidden' : 'visible'
    }
    // The bright living room needs a darker edge behind the text
    if (shade.current) shade.current.style.opacity = String(smooth(7.4, 8.6, J.pos) * b)
    // The lit part of the route follows the light in the scene
    if (fill.current) {
      const k = Math.floor(J.pos)
      const y0 = items.current[k]?.offsetTop ?? 0
      const y1 = items.current[Math.min(9, k + 1)]?.offsetTop ?? y0
      fill.current.style.height = `${(y0 + (y1 - y0) * (J.pos - k)).toFixed(1)}px`
    }
  })
  return (
    <Track id="journey" stage="journey" vh={1180}>
      <div ref={host} className="absolute inset-0">
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgb(5_8_16/0.93),rgb(5_8_16/0.74)_27%,transparent_50%)] max-lg:bg-[linear-gradient(0deg,rgb(5_8_16/0.96),rgb(5_8_16/0.78)_42%,transparent_60%)]" />
        <div ref={shade} className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgb(5_8_16/0.92)_20%,rgb(5_8_16/0.6)_32%,transparent_46%)] opacity-0 max-lg:hidden" />
        <Markers active={i} />
        <div ref={title} className="wrap pointer-events-none absolute inset-0 flex flex-col justify-center max-lg:justify-end max-lg:pb-[14vh]">
          <Headline className="display d1 max-w-[7.4em]">The Journey of a Single Watt.</Headline>
          <p className="lead mt-6 !max-w-[27em]">A watt is really a rate: one joule every second. So follow one joule from a hillside to a living room. It crosses the grid at close to the speed of light. You can take your time.</p>
        </div>
        <div ref={list} className="wrap pointer-events-none invisible absolute inset-0 flex items-center pt-[72px] max-lg:items-end max-lg:pb-[84px]">
          <div className="pointer-events-auto w-full max-w-[25.5rem] max-lg:max-w-none">
            {/* Wide screens: the whole route */}
            <div className="relative max-lg:hidden">
              <span className="absolute left-[7px] top-[13px] h-[calc(100%-34px)] w-[2px] bg-silver/20" aria-hidden="true" />
              <span ref={fill} className="absolute left-[7px] top-[13px] w-[2px] bg-yellow shadow-[0_0_12px_#FFE600]" aria-hidden="true" />
              <ol className="relative">
                {STOPS.map((s, k) => (
                  <li key={s.name} ref={(n) => void (items.current[k] = n)} className="relative pl-8">
                    <span className={`absolute left-0 top-[6px] h-4 w-4 rounded-full border-2 transition-colors duration-300 ${k <= i ? 'border-yellow bg-yellow' : 'border-silver/40 bg-night'} ${k === i ? 'shadow-[0_0_16px_2px_rgb(255_230_0/0.6)]' : ''}`} aria-hidden="true" />
                    <button type="button" onClick={() => goToStop(k)} aria-current={k === i ? 'step' : undefined} className={`block w-full py-[3px] text-left font-display leading-snug tracking-[-0.015em] transition-all duration-300 ${k === i ? 'text-[1.7rem] font-medium text-white' : 'text-[1rem] text-mist hover:text-white'}`}>
                      {s.name}
                    </button>
                    <AnimatePresence initial={false}>
                      {k === i && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }} className="overflow-hidden">
                          <div className="pb-4 pt-0.5">
                            <Body i={k} />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </li>
                ))}
              </ol>
            </div>
            {/* Small screens: one stop at a time */}
            <div className="lg:hidden">
              <div className="flex gap-1.5" role="group" aria-label="Stops on the route">
                {STOPS.map((s, k) => (
                  <button key={s.name} type="button" onClick={() => goToStop(k)} aria-label={s.name} aria-current={k === i ? 'step' : undefined} className="grid h-9 flex-1 place-items-center">
                    <span className={`h-1.5 w-full rounded-full transition-colors ${k <= i ? 'bg-yellow' : 'bg-silver/25'}`} />
                  </button>
                ))}
              </div>
              <h3 className="display mt-1 text-[1.75rem]">{STOPS[i]!.name}</h3>
              <div className="min-h-[13rem]">
                <Body i={i} />
              </div>
            </div>
          </div>
        </div>
        <div ref={done} className="pointer-events-none invisible absolute inset-x-0 top-0 bg-[linear-gradient(rgb(5_8_16/0.94),rgb(5_8_16/0.72)_55%,transparent)] px-[var(--gutter)] pb-[16vh] pt-[15vh] text-center opacity-0">
          <p className="display d2 mx-auto max-w-[13em]">Every light here is something spinning, somewhere else.</p>
        </div>
      </div>
    </Track>
  )
}

/* ---------- Transformer ---------- */

function TransformerDemo() {
  const [np, setNp] = useState(12)
  const [ns, setNs] = useState(36)
  const [vp, setVp] = useState(80)
  const vs = transformer(vp, np, ns)
  const live = useRef({ np, ns, vp, vs, a: 0, b: 0 })
  Object.assign(live.current, { np, ns, vp, vs })
  const P = 240 // watts passing through
  const kind = ns > np ? 'Step-up: more volts, fewer amps.' : ns < np ? 'Step-down: fewer volts, more amps.' : 'Equal turns: nothing changes.'
  const paint = (g: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number) => {
    const L = live.current
    g.clearRect(0, 0, w, h)
    const cx = w / 2
    const cy = h * 0.5
    const bw = Math.min(330, w * 0.52)
    const bh = Math.min(h * 0.86, 300)
    const k = Math.max(28, bw * 0.165)
    const x0 = cx - bw / 2
    const y0 = cy - bh / 2
    const phase = t * 2.4
    const s = Math.sin(phase)
    // Laminated core
    g.save()
    g.beginPath()
    g.rect(x0, y0, bw, bh)
    g.rect(x0 + k, y0 + k, bw - 2 * k, bh - 2 * k)
    g.fillStyle = '#26364a'
    g.fill('evenodd')
    g.clip('evenodd')
    g.strokeStyle = 'rgba(5,8,16,.5)'
    g.lineWidth = 1
    for (let i = 0; i < k; i += 4) {
      g.strokeRect(x0 + i + 0.5, y0 + i + 0.5, bw - 2 * i, bh - 2 * i)
    }
    // Magnetic flux running round the core
    const glow = 0.2 + 0.8 * Math.abs(s)
    g.strokeStyle = `rgba(0,140,255,${0.32 * glow})`
    g.lineWidth = k * 0.8
    g.strokeRect(x0 + k / 2, y0 + k / 2, bw - k, bh - k)
    g.strokeStyle = `rgba(160,215,255,${0.95 * glow})`
    g.lineWidth = 3
    g.setLineDash([10, 20])
    live.current.a -= s * dt * 95
    for (const o of [0.32, 0.68]) {
      g.lineDashOffset = live.current.a + o * 40
      g.strokeRect(x0 + k * o, y0 + k * o, bw - 2 * k * o, bh - 2 * k * o)
    }
    g.setLineDash([])
    g.restore()
    // Windings: every loop drawn is one turn
    const coil = (x: number, n: number, dir: number, col: string) => {
      const top = y0 + k * 1.22
      const span = bh - k * 2.44
      const gap = n > 1 ? span / (n - 1) : 0
      const lw = clamp(gap * 0.62, 1.6, 9)
      const r = k * 0.5 + lw * 0.5 + 5
      g.lineCap = 'round'
      for (let i = 0; i < n; i++) {
        const y = n > 1 ? top + i * gap : cy
        const gr = g.createLinearGradient(x - r, 0, x + r, 0)
        gr.addColorStop(0, '#7a3f17')
        gr.addColorStop(0.35, '#f0a35c')
        gr.addColorStop(0.6, '#c96f2c')
        gr.addColorStop(1, '#6a3412')
        g.strokeStyle = gr
        g.lineWidth = lw
        g.beginPath()
        g.moveTo(x - r, y - 1.5)
        g.quadraticCurveTo(x, y + lw * 0.9 + 2, x + r, y - 1.5)
        g.stroke()
        // A pulse of current runs along the coil
        const ph = ((((i / n) * 3 - (phase / TAU) * dir * 1.2) % 1) + 1) % 1
        if (ph < 0.3) {
          g.globalAlpha = (1 - ph / 0.3) * 0.9
          g.strokeStyle = col
          g.lineWidth = Math.max(1.2, lw * 0.45)
          g.stroke()
          g.globalAlpha = 1
        }
      }
      return { top, bottom: top + span, r }
    }
    const a = coil(x0 + k / 2, L.np, 1, '#FFE600')
    const b = coil(x0 + bw - k / 2, L.ns, -1, '#FFE600')
    // Waves: both on the same scale, so their heights can be compared
    const big = Math.max(L.vp, L.vs)
    const amp = Math.min(h * 0.4, 138)
    const wave = (from: number, to: number, v: number, sgn: number) => {
      const A = (v / big) * amp
      g.beginPath()
      const n = 90
      for (let i = 0; i <= n; i++) {
        const u = i / n
        const x = from + (to - from) * u
        const env = smooth(0, 0.18, u) * (1 - 0.0 * u)
        const y = cy - Math.sin(phase + (sgn * Math.abs(x - from)) / 34) * A * env
        i ? g.lineTo(x, y) : g.moveTo(x, y)
      }
      g.strokeStyle = 'rgba(255,230,0,.2)'
      g.lineWidth = 9
      g.stroke()
      g.strokeStyle = '#FFE600'
      g.lineWidth = 2.5
      g.stroke()
    }
    const lx = x0 - (a.r - k / 2) - 4
    const rx = x0 + bw + (b.r - k / 2) + 4
    wave(lx, 0, L.vp, 1)
    wave(rx, w, L.vs, -1)
    g.strokeStyle = 'rgba(191,202,214,.22)'
    g.lineWidth = 1
    g.setLineDash([3, 5])
    g.beginPath()
    g.moveTo(0, cy)
    g.lineTo(lx, cy)
    g.moveTo(rx, cy)
    g.lineTo(w, cy)
    g.stroke()
    g.setLineDash([])
  }
  return (
    <div className="solid min-h-[104svh] overflow-x-clip pb-[8vh] pt-[calc(64px+5vh)]">
      <div className="wrap text-center">
        <Headline className="display d2 mx-auto max-w-[12em]">Two coils that never touch.</Headline>
        <p className="lead mx-auto mt-5">Alternating current in the first coil makes a magnetic field that keeps growing, shrinking and flipping. The iron carries it through the second coil, where the change creates a new voltage. The ratio of turns sets how high.</p>
      </div>
      <div className="mt-[3vh] h-[clamp(210px,34vh,340px)]" data-cursor="inspect">
        <Draw paint={paint} label={`Transformer with ${np} primary turns and ${ns} secondary turns. ${num(vp)} volts in, ${num(vs)} volts out.`} />
      </div>
      <div className="wrap mt-[2vh] grid gap-x-12 gap-y-7 md:grid-cols-[1fr_auto_1fr] md:items-end">
        <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2 md:grid-cols-1 xl:grid-cols-2">
          <Slider label="Input voltage" unit="V" min={10} max={240} step={5} value={vp} onChange={setVp} accent={FORM.electricity} />
          <Slider label="Primary turns" min={4} max={48} value={np} onChange={setNp} accent="#e08a45" />
        </div>
        <div className="text-center max-md:order-first">
          <div className="text-[0.9rem] text-mist">Output voltage</div>
          <div className="num text-[clamp(2.6rem,5vw,4.4rem)] leading-none text-yellow">
            {num(vs, vs < 100 ? 1 : 0)}
            <span className="unit !text-[0.42em]">V</span>
          </div>
          <div className="mt-2 text-[0.95rem] text-silver">{kind}</div>
        </div>
        <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2 md:grid-cols-1 xl:grid-cols-2 [direction:ltr]">
          <Slider label="Secondary turns" min={4} max={48} value={ns} onChange={setNs} accent="#e08a45" />
          <div>
            <div className="text-[0.9rem] font-medium text-silver">Current for {P} W</div>
            <div className="num mt-1 text-[1.05rem]">
              {num(P / vp, 2)}
              <span className="unit">A in</span>
              <span className="ml-4">{num(P / vs, 2)}</span>
              <span className="unit">A out</span>
            </div>
          </div>
        </div>
      </div>
      <p className="small wrap mt-6 text-center">
        Output voltage = input voltage × secondary turns ÷ primary turns. This is an ideal transformer, with the same power on both sides. Large real ones come close, losing around 1% or less.
        <Eng> It only works with changing current: a steady direct current gives a steady field, and a steady field induces nothing.</Eng>
      </p>
    </div>
  )
}

/* ---------- Why high voltage ---------- */

const LEVELS = [11, 33, 132, 400]
/** Ohms per kilometre and phase for a typical mid-sized conductor. */
const OHM_KM = 0.1

function Wire({ kv, mw, km }: { kv: number; mw: number; km: number }) {
  const r = lineLoss(mw * 1000, kv, OHM_KM * km)
  const fail = r.lossKW >= mw * 1000 * 0.75
  const live = useRef({ ...r, fail })
  live.current = { ...r, fail }
  const seen = useRef({ amps: r.amps, lost: r.percent, off: 0 })
  const heat = useRef<{ x: number; y: number; l: number; s: number }[]>([])
  const paint = (g: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number) => {
    const L = live.current
    const S = seen.current
    const k = 1 - Math.exp(-dt / 0.25)
    S.amps += (L.amps - S.amps) * k
    S.lost += (L.percent - S.lost) * k
    g.clearRect(0, 0, w, h)
    const y = (x: number) => h * 0.42 + Math.sin((x / w) * Math.PI) * h * 0.16
    const x0 = 26
    const x1 = w - Math.min(170, w * 0.32)
    // Hotter wire, brighter glow
    const hot = clamp01(Math.sqrt(S.lost / 60))
    const line = () => {
      g.beginPath()
      for (let i = 0; i <= 40; i++) {
        const x = x0 + ((x1 - x0) * i) / 40
        i ? g.lineTo(x, y(x)) : g.moveTo(x, y(x))
      }
    }
    line()
    g.strokeStyle = `rgba(255,${Math.round(90 + 60 * (1 - hot))},30,${0.42 * hot})`
    g.lineWidth = 6 + 20 * hot
    g.stroke()
    g.strokeStyle = hot > 0.05 ? `rgb(${Math.round(120 + 135 * hot)},${Math.round(140 - 10 * hot)},${Math.round(165 - 120 * hot)})` : '#78899c'
    g.lineWidth = 4
    g.stroke()
    // Dots are charge: their number follows the current
    const n = clamp(Math.round(S.amps / 6), 1, Math.floor((x1 - x0) / 5))
    S.off = (S.off + dt * 0.09) % 1
    g.fillStyle = '#FFE600'
    for (let i = 0; i < n; i++) {
      const u = (i / n + S.off) % 1
      const x = x0 + (x1 - x0) * u
      g.beginPath()
      g.arc(x, y(x), 2.3, 0, TAU)
      g.fill()
    }
    // Lost energy leaves as heat
    const P = heat.current
    if (Math.random() < hot * dt * 60 * 0.8 && P.length < 90) {
      const x = x0 + (x1 - x0) * Math.random()
      P.push({ x, y: y(x), l: 1, s: 2 + Math.random() * 5 })
    }
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]!
      p.l -= dt * 0.75
      p.y -= dt * 26
      p.x += Math.sin(t * 4 + p.s * 9) * dt * 14
      if (p.l <= 0) {
        P.splice(i, 1)
        continue
      }
      g.fillStyle = `rgba(255,${Math.round(110 + 90 * p.l)},50,${p.l * 0.4})`
      g.beginPath()
      g.arc(p.x, p.y, p.s * (1.4 - p.l * 0.6), 0, TAU)
      g.fill()
    }
    // Turbine at one end, ten homes at the other
    g.strokeStyle = '#dfe8f1'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(12, h - 5)
    g.lineTo(12, h * 0.36)
    g.stroke()
    for (let i = 0; i < 3; i++) {
      const a = t * 1.8 + (i * TAU) / 3
      g.beginPath()
      g.moveTo(12, h * 0.36)
      g.lineTo(12 + Math.cos(a) * 15, h * 0.36 + Math.sin(a) * 15)
      g.stroke()
    }
    const lit = L.fail ? 0 : Math.round((100 - S.lost) / 10)
    const hw = (w - x1 - 12) / 10
    for (let i = 0; i < 10; i++) {
      const hx = x1 + 12 + i * hw
      const s = Math.min(hw * 0.82, 14)
      const on = i < lit
      g.fillStyle = on ? '#FFD87A' : '#1d2b3d'
      g.beginPath()
      g.moveTo(hx, h * 0.68)
      g.lineTo(hx, h * 0.68 - s * 0.8)
      g.lineTo(hx + s / 2, h * 0.68 - s * 1.45)
      g.lineTo(hx + s, h * 0.68 - s * 0.8)
      g.lineTo(hx + s, h * 0.68)
      g.closePath()
      if (on) {
        g.shadowColor = '#ffb93f'
        g.shadowBlur = 12
      }
      g.fill()
      g.shadowBlur = 0
    }
  }
  return (
    <li className="grid items-center gap-x-6 gap-y-1 border-t border-[var(--line)] py-3 md:grid-cols-[7.5rem_1fr_15.5rem]">
      <div className="flex items-baseline gap-2 md:block">
        <span className="num text-[1.8rem] leading-none">{kv}</span>
        <span className="unit">kV</span>
      </div>
      <div className="h-[84px]">
        <Draw paint={paint} label={`${kv} kilovolt line carrying ${num(r.amps)} amps, losing ${fail ? 'most of the power' : num(r.percent, 1) + ' percent'}`} />
      </div>
      <div className="flex gap-7 max-md:-mt-1 max-md:mb-2">
        <div className="w-[6.2rem]">
          <div className="text-[0.8125rem] text-mist">Current</div>
          <div className="num text-[1.3rem]">
            {num(r.amps, r.amps < 100 ? 1 : 0)}
            <span className="unit">A</span>
          </div>
        </div>
        <div>
          <div className="text-[0.8125rem] text-mist">Lost as heat</div>
          <div className={`num whitespace-nowrap text-[1.3rem] ${fail ? 'text-[#ff9a3c]' : ''}`}>
            {fail ? 'Too much' : num(r.percent, r.percent < 1 ? 2 : 1)}
            {!fail && <span className="unit">%</span>}
          </div>
        </div>
      </div>
    </li>
  )
}

function HighVoltage() {
  const [mw, setMw] = useState(10)
  const [km, setKm] = useState(80)
  return (
    <div className="solid pb-[clamp(90px,15vh,190px)] pt-[clamp(70px,11vh,140px)]">
      <div className="wrap">
        <div className="grid items-end gap-x-16 gap-y-7 lg:grid-cols-[1.15fr_1fr]">
          <Headline className="display d2">Same power, four wires. One stays cool.</Headline>
          <p className="lead">Raise the voltage and the same power needs less current. Heat in a wire grows with the current squared, so a tenth of the current wastes only a hundredth of the energy.</p>
        </div>
        <div className="mt-9 grid gap-x-14 gap-y-3 md:max-w-[820px] md:grid-cols-2">
          <Slider label="Power sent" unit="MW" min={1} max={60} value={mw} onChange={setMw} accent={FORM.electricity} />
          <Slider label="Distance" unit="km" min={5} max={200} step={5} value={km} onChange={setKm} accent={FORM.electricity} />
        </div>
        <ul className="mt-8 border-b border-[var(--line)]">
          {LEVELS.map((v) => (
            <Wire key={v} kv={v} mw={mw} km={km} />
          ))}
        </ul>
        <p className="small mt-5 !max-w-[78ch]">
          Each yellow dot stands for the same amount of current, and each house for a tenth of the power sent. All four lines use the same wire, {num(OHM_KM, 1)} Ω per kilometre. “Too much” means the line could not carry that power in practice.
          <Eng> For three phases: current = P ÷ (√3 × V), loss = 3 × I² × R, at unity power factor and with voltage drop ignored.</Eng>
        </p>
      </div>
    </div>
  )
}

export function Grid() {
  return (
    <Section id="grid" label="From generator to your home" accent={FORM.electricity}>
      <Route />
      <TransformerDemo />
      <HighVoltage />
    </Section>
  )
}
