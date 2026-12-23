import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { benchState, gapM, scope, SCOPE } from '@/core/bench'
import { engine } from '@/core/engine'
import { num } from '@/core/format'
import { clamp, ease, lerp, smooth, TAU } from '@/core/physics'
import { sound } from '@/core/audio'
import { ui } from '@/core/store'
import { views } from '@/core/views'
import { FORM } from '@/content/sections'
import { Draw, Eng, Headline, Live, Readout, Section, Slider, Toggle, Track, useTick } from '@/ui/kit'

const V = views.gen

const STEPS = [
  { t: 'Mechanical rotation turns the generator rotor.', x: 'The shaft from the turbine spins a rotor carrying strong magnetic poles: north, south, north, south, all the way round.', e: 'This cutaway shows a simplified permanent-magnet machine with 8 poles and 12 stator teeth, a combination used in real small generators.' },
  { t: 'The rotor creates a changing magnetic field.', x: 'Magnetism reaches out of each north pole, passes through the steel ring and returns to the next south pole. As the rotor turns, the whole pattern sweeps past the still copper.', e: 'Steel guides magnetic field far better than air, so the gap between rotor and stator is kept very small.' },
  { t: 'Magnetic flux through the coils changes.', x: 'Watch the blue coil. Magnetism through it builds, fades, then reverses as each pole goes by. How much passes through is called flux.', e: 'Flux linkage of one coil varies almost as a cosine of the electrical angle, which advances four times per turn because there are four pole pairs.' },
  { t: 'An electrical voltage is induced.', x: 'A changing flux pushes on the charges in the copper. The push is strongest when the flux is changing fastest, not when it is largest. Yellow and cyan show the two directions of push.', e: 'Voltage is the time derivative of flux linkage, so the two curves are a quarter of a cycle apart.' },
  { t: 'Current flows when a circuit is connected.', x: 'Voltage alone moves nothing. Connect a lamp and close the loop, and charge flows. Energy leaves the generator, and the rotor becomes harder to turn.', e: 'The induced current makes its own field that resists the rotor. The mechanical power needed equals the electrical power out, plus losses.' },
]

function Tag({ at, show, children }: { at: string; show: () => number; children: string }) {
  const el = useRef<HTMLDivElement>(null)
  const host = useTick(() => {
    const p = views.point(at)
    const e = el.current
    if (!e) return
    const a = p.on ? show() : 0
    e.style.opacity = String(a)
    e.style.visibility = a < 0.02 ? 'hidden' : 'visible'
    e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`
  })
  return (
    <div
      ref={(n) => {
        el.current = n
        return host(n)
      }}
      className="pointer-events-none invisible absolute left-0 top-0 opacity-0"
    >
      <span className="absolute -left-1 -top-1 h-2 w-2 rounded-full bg-white shadow-[0_0_10px_2px_#008CFF]" />
      <span className="absolute left-3 top-0 -translate-y-1/2 whitespace-nowrap rounded-md bg-night/70 px-2 py-0.5 text-[0.84rem] font-medium backdrop-blur-sm">{children}</span>
    </div>
  )
}

/** Flux and voltage of the highlighted coil, drawn as they happen. */
function paintPair() {
  const buf = { f: [] as number[], e: [] as number[], t: 0 }
  return (g: CanvasRenderingContext2D, w: number, h: number, _t: number, dt: number) => {
    buf.t += dt
    if (buf.t > 0.03) {
      buf.t = 0
      buf.f.push(V.show.flux)
      buf.e.push(V.show.emf * clamp(V.show.w / 0.9, 0.35, 1))
      if (buf.f.length > 150) {
        buf.f.shift()
        buf.e.shift()
      }
    }
    g.clearRect(0, 0, w, h)
    const mid = h / 2
    g.strokeStyle = 'rgba(191,202,214,.25)'
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(0, mid)
    g.lineTo(w - 74, mid)
    g.stroke()
    const line = (a: number[], c: string, on: number) => {
      g.globalAlpha = on
      g.strokeStyle = c
      g.lineWidth = 2.5
      g.beginPath()
      a.forEach((v, i) => {
        const x = ((i + 150 - a.length) / 149) * (w - 78)
        const y = mid - v * h * 0.4
        if (i) g.lineTo(x, y)
        else g.moveTo(x, y)
      })
      g.stroke()
      const y = mid - (a[a.length - 1] ?? 0) * h * 0.4
      g.fillStyle = c
      g.beginPath()
      g.arc(w - 78, y, 4.5, 0, TAU)
      g.fill()
      g.globalAlpha = 1
      return y
    }
    const volts = smooth(3.5, 4.1, V.step)
    let a = line(buf.f, '#3aa6ff', 1)
    let b = volts > 0 ? line(buf.e, '#FFE600', volts) : -99
    if (Math.abs(a - b) < 18) {
      const m = (a + b) / 2
      const s = a < b ? -9 : 9
      a = m + s
      b = m - s
    }
    g.font = '500 13px Inter'
    g.textAlign = 'left'
    g.fillStyle = '#fff'
    g.fillText('Flux', w - 66, a + 4)
    g.globalAlpha = volts
    g.fillText('Voltage', w - 66, b + 4)
    g.globalAlpha = 1
  }
}

function Cutaway() {
  const [i, setI] = useState(-1)
  const title = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<number | null>(null)
  const [paint] = useState(paintPair)
  const host = useTick((_t, dt) => {
    const t = engine.track('generator')
    const b = engine.track('bench')
    V.step = clamp(t.p * 5.75, 0, 5.4)
    const a = smooth(0.4, 0.9, t.enter) * (1 - smooth(0.5, 0.85, V.step))
    if (title.current) {
      title.current.style.opacity = String(a)
      title.current.style.transform = `translate3d(0,${-smooth(0.4, 0.95, V.step) * 70}px,0)`
      title.current.style.visibility = a < 0.01 ? 'hidden' : 'visible'
    }
    if (box.current) {
      const o = smooth(0.75, 1.0, V.step) * (1 - smooth(0, 0.4, b.enter))
      box.current.style.opacity = String(o)
      box.current.style.visibility = o < 0.01 ? 'hidden' : 'visible'
    }
    const n = V.step < 0.8 ? -1 : clamp(Math.floor(V.step + 0.12) - 1, 0, 4)
    if (n !== i) {
      setI(n)
      if (n === 4) sound.spark()
    }
    if (drag.current === null) V.yaw += (0 - V.yaw) * ease(dt, 1.2)
  })
  const s = STEPS[Math.max(0, i)]!
  const between = (a: number, b: number) => () => smooth(a, a + 0.25, V.step) * (1 - smooth(b - 0.25, b, V.step)) * (1 - smooth(0, 0.3, engine.track('bench').enter))
  return (
    <Track id="generator" stage="generator" vh={600}>
      <div ref={host} className="absolute inset-0">
        <div
          className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
          data-cursor="rotate"
          onPointerDown={(e) => {
            drag.current = e.clientX
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (drag.current === null) return
            V.yaw = clamp(V.yaw - (e.clientX - drag.current) * 0.006, -1.3, 1.3)
            drag.current = e.clientX
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgb(5_8_16/0.8),rgb(5_8_16/0.45)_30%,transparent_52%)] max-lg:hidden" />
        <Tag at="gen:shaft" show={between(0.9, 1.9)}>Rotating shaft</Tag>
        <Tag at="gen:rotor" show={between(0.9, 2.9)}>Magnetic poles on the rotor</Tag>
        <Tag at="gen:stator" show={between(0.9, 2.9)}>Stator: steel ring that stays still</Tag>
        <Tag at="gen:coil" show={between(1.9, 4.9)}>Copper winding</Tag>
        <Tag at="gen:gap" show={between(1.9, 2.95)}>Magnetic field lines</Tag>
        <Tag at="gen:term" show={between(4.7, 9)}>Electrical terminals</Tag>
        <Tag at="gen:bulb" show={between(4.7, 9)}>Electrical load</Tag>

        <div ref={title} className="wrap pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 max-lg:top-auto max-lg:bottom-[12vh] max-lg:translate-y-0">
          <div className="max-w-[8.2em]" style={{ fontSize: 'clamp(3rem,7.2vw,7.4rem)' }}>
            <Headline className="display">Where Motion Becomes Electricity.</Headline>
          </div>
          <p className="lead mt-6">Nothing touches the copper. Magnets sweep past it, and a current appears. Michael Faraday showed how in 1831.</p>
        </div>

        <div ref={box} className="wrap pointer-events-none invisible absolute inset-0 flex items-center opacity-0 max-lg:items-end max-lg:pb-[74px]">
          <div className="pointer-events-auto w-full max-w-[27rem] max-lg:max-w-none max-lg:rounded-2xl max-lg:bg-night/65 max-lg:p-4 max-lg:backdrop-blur-sm">
            <ol className="flex items-center gap-1" aria-label="Steps of electromagnetic induction">
              {STEPS.map((x, k) => (
                <li key={x.t}>
                  <button
                    type="button"
                    aria-label={`Step ${k + 1}: ${x.t}`}
                    aria-current={k === i ? 'step' : undefined}
                    onClick={() => {
                      const t = engine.track('generator')
                      engine.scrollTo(t.top + (t.height - engine.vh) * ((k + 1.25) / 5.75))
                    }}
                    className={`grid h-10 w-10 place-items-center rounded-full border font-display text-[1rem] font-semibold transition-colors ${k === i ? 'border-blue bg-blue text-night' : k < i ? 'border-blue/60 text-white' : 'border-[var(--line)] text-mist hover:text-white'}`}
                  >
                    {k + 1}
                  </button>
                </li>
              ))}
            </ol>
            <div className="mt-5 min-h-[17.5rem] max-lg:mt-3 max-lg:min-h-[11rem]" aria-live="polite">
              <AnimatePresence mode="wait">
                <motion.div key={i} initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -18 }} transition={{ duration: 0.28 }}>
                  <h3 className="display d3">{s.t}</h3>
                  <p className="lead mt-4 !text-[1.08rem] max-lg:mt-2 max-lg:!text-[0.98rem]">{s.x}</p>
                  <Eng>
                    <p className="small mt-3">{s.e}</p>
                  </Eng>
                </motion.div>
              </AnimatePresence>
            </div>
            <div className={`h-[96px] transition-opacity duration-500 max-lg:h-[64px] ${i >= 2 ? 'opacity-100' : 'opacity-0'}`} aria-hidden={i < 2}>
              <Draw paint={paint} label="Live curves of magnetic flux through the blue coil and the voltage induced in it" />
            </div>
          </div>
        </div>
      </div>
    </Track>
  )
}

/* ---------- The bench ---------- */

const NICE = [0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50]
const fit = { flux: 1, emf: 1, amps: 0.1 }

function paintScope(g: CanvasRenderingContext2D, w: number, h: number) {
  g.clearRect(0, 0, w, h)
  const rows = [
    { k: 'flux', name: 'Magnetic flux', u: 'mWb', c: '#3aa6ff', a: scope.flux },
    { k: 'emf', name: 'Induced voltage', u: 'V', c: '#FFE600', a: scope.emf },
    { k: 'amps', name: 'Alternating current', u: 'A', c: '#00FFAB', a: scope.amps },
  ] as const
  const axis = 20
  const rh = (h - axis) / 3
  const x0 = 38
  rows.forEach((r, j) => {
    const y0 = j * rh
    const top = y0 + 23
    const bot = y0 + rh - 7
    const mid = (top + bot) / 2
    let m = 0
    for (let i = 0; i < SCOPE; i += 2) m = Math.max(m, Math.abs(r.a[i]!))
    const want = NICE.find((n) => n >= m * 1.02) ?? 50
    fit[r.k] += (want - fit[r.k]) * 0.18
    const R = fit[r.k]
    g.lineWidth = 1
    g.strokeStyle = 'rgba(191,202,214,.14)'
    for (const f of [-1, 1]) {
      g.beginPath()
      g.moveTo(x0, mid - (f * (bot - top)) / 2)
      g.lineTo(w, mid - (f * (bot - top)) / 2)
      g.stroke()
    }
    g.strokeStyle = 'rgba(191,202,214,.34)'
    g.beginPath()
    g.moveTo(x0, mid)
    g.lineTo(w, mid)
    g.stroke()
    g.font = '500 12.5px Inter'
    g.textAlign = 'left'
    g.fillStyle = '#fff'
    g.fillText(r.name, x0 + 14, y0 + 13)
    g.fillStyle = r.c
    g.fillRect(x0, y0 + 7.5, 9, 3)
    g.font = '500 11px "JetBrains Mono"'
    g.textAlign = 'right'
    g.fillStyle = '#A6B3C5'
    const lab = want >= 1 ? String(want) : want.toFixed(want < 0.1 ? 2 : 1)
    g.fillText(lab, x0 - 6, top + 4)
    g.fillText('0', x0 - 6, mid + 4)
    g.fillText('−' + lab, x0 - 6, bot + 4)
    g.fillText(r.u, w - 2, y0 + 13)
    g.save()
    g.beginPath()
    g.rect(x0, top - 3, w - x0, bot - top + 6)
    g.clip()
    g.strokeStyle = r.c
    g.lineWidth = 2
    g.lineJoin = 'round'
    g.beginPath()
    for (let i = 0; i < SCOPE; i++) {
      const v = r.a[(scope.i + i) % SCOPE]!
      const x = x0 + (i / (SCOPE - 1)) * (w - x0 - 6)
      const y = mid - (v / R) * ((bot - top) / 2)
      if (i) g.lineTo(x, y)
      else g.moveTo(x, y)
    }
    g.stroke()
    g.restore()
    const last = r.a[(scope.i + SCOPE - 1) % SCOPE]!
    g.fillStyle = r.c
    g.beginPath()
    g.arc(w - 6, mid - clamp(last / R, -1, 1) * ((bot - top) / 2), 4, 0, TAU)
    g.fill()
  })
  g.font = '500 11px "JetBrains Mono"'
  g.fillStyle = '#A6B3C5'
  g.textAlign = 'left'
  g.fillText(`−${scope.span} s`, x0, h - 4)
  g.textAlign = 'center'
  g.fillText(`−${scope.span / 2} s`, (x0 + w) / 2, h - 4)
  g.textAlign = 'right'
  g.fillText('now', w - 2, h - 4)
}

function Bench() {
  const [s, setS] = useState({ motor: V.motor, field: V.field, turns: V.turns, distance: V.distance, load: V.load, slow: V.slow, reverse: V.reverse, hand: false })
  const put = (p: Partial<typeof s>) => {
    const { hand, ...rest } = p
    Object.assign(V, rest)
    if (hand !== undefined) benchState.hand = hand
    setS((o) => ({ ...o, ...p }))
  }
  const panel = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const host = useTick(() => {
    const t = engine.track('bench')
    if (panel.current) panel.current.style.opacity = String(smooth(0.5, 0.95, t.enter))
    // The magnet can also be moved in the scene, so keep the slider in step
    if (V.held === 'slide' && Math.abs(V.distance - s.distance) > 0.004) setS((o) => ({ ...o, distance: V.distance }))
    if (benchState.hand !== s.hand) setS((o) => ({ ...o, hand: benchState.hand }))
  })
  useEffect(() => {
    const el = area.current!
    const stop = (e: TouchEvent) => V.held && e.cancelable && e.preventDefault()
    el.addEventListener('touchmove', stop, { passive: false })
    return () => el.removeEventListener('touchmove', stop)
  }, [])
  return (
    <Track id="bench" stage="generator" vh={190}>
      <div ref={host} className="absolute inset-0">
        <div
          ref={area}
          data-surface
          className="absolute inset-0 touch-pan-y"
          onPointerDown={(e) => {
            const h = V.hitTest?.(e.clientX, e.clientY)
            if (!h) return
            e.currentTarget.setPointerCapture(e.pointerId)
            V.grabAt?.(e.clientX, e.clientY, h)
          }}
          onPointerMove={(e) => V.held && V.dragTo?.(e.clientX, e.clientY)}
          onPointerUp={() => (V.held = null)}
          onPointerCancel={() => (V.held = null)}
        />
        <div ref={panel} className="pointer-events-none absolute inset-0 flex flex-col px-[var(--gutter)] pb-[72px] pt-[86px] opacity-0 max-lg:px-3 max-lg:pb-[62px]">
          <div className="grid min-h-0 flex-1 gap-x-8 lg:grid-cols-[1fr_minmax(330px,27vw)] max-lg:grid-rows-[1fr_auto]">
            <div className="max-w-[36rem]">
              <h3 className="display d3">Make your own voltage</h3>
              <p className="body mt-3 text-[1rem] max-lg:hidden">Spin the magnet with your mouse, or slide its stand along the rail. The faster the magnetism through the coil changes, the harder it pushes.</p>
            </div>
            <div className="glass pointer-events-auto flex min-h-0 flex-col p-4 max-lg:h-[180px] max-lg:p-3 lg:max-h-[470px]">
              <div className="min-h-0 flex-1">
                <Draw paint={paintScope} label="Oscilloscope with flux, induced voltage and current over the last four seconds" />
              </div>
              <div className="rule mt-3 grid grid-cols-3 gap-3 pt-3 max-lg:hidden">
                <Readout label="Frequency" get={() => num(V.freq, 2)} unit="Hz" />
                <Readout label="Peak voltage" get={() => num(benchState.peak, 2)} unit="V" />
                <Readout label="Lamp" get={() => num(V.watts, 2)} unit="W" />
              </div>
            </div>
          </div>
          <div className="glass pointer-events-auto mt-4 grid grid-cols-2 gap-x-8 gap-y-2 px-5 py-4 max-lg:mt-2 max-lg:gap-x-4 max-lg:p-3 lg:grid-cols-4">
            <Slider label="Rotational speed" unit="rpm" min={0} max={240} step={5} value={s.motor} show={s.hand ? num(V.rpm) : String(s.motor)} onChange={(v) => put({ motor: v, hand: false })} accent={FORM.motion} />
            <Slider label="Field strength" unit="T" min={0.1} max={1} step={0.05} value={s.field} show={num(s.field, 2)} onChange={(v) => put({ field: v })} />
            <Slider label="Coil turns" min={30} max={300} step={10} value={s.turns} onChange={(v) => put({ turns: v })} accent="#e08a4a" />
            <Slider label="Gap to the coil" unit="cm" min={0} max={1} step={0.01} value={1 - s.distance} show={num(gapM(s.distance) * 100, 1)} onChange={(v) => put({ distance: 1 - v })} accent={FORM.air} />
            <div className="nobar col-span-2 mt-1 flex flex-wrap items-center gap-2 max-lg:flex-nowrap max-lg:overflow-x-auto max-lg:[&>button]:shrink-0 max-lg:[&>button]:!px-3 max-lg:[&>button]:text-[0.84rem] lg:col-span-4">
              <Toggle on={s.load} onChange={(v) => { put({ load: v }); if (v) sound.spark() }}>
                Lamp connected
              </Toggle>
              <Toggle on={s.reverse} onChange={(v) => put({ reverse: v, hand: false })}>
                Reverse direction
              </Toggle>
              <Toggle on={s.slow} onChange={(v) => put({ slow: v })}>
                Slow motion
              </Toggle>
              {s.hand && (
                <button type="button" className="chip" onClick={() => put({ hand: false })}>
                  Use the motor again
                </button>
              )}
              <p className="small ml-auto max-lg:hidden" aria-live="polite">
                {s.hand ? (s.load ? 'You are turning it. Release it and notice how the lamp brings it to a stop.' : 'You are turning it. With no load, it spins on for longer.') : s.motor === 0 ? 'The magnet is still. Its field is strong, but nothing changes, so there is no voltage.' : s.load ? 'A motor turns the magnet at a steady speed.' : 'Voltage without current: the circuit is open.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </Track>
  )
}

/* ---------- Faraday's law, one symbol at a time ---------- */

const TERMS = [
  { id: 'emf', s: 'EMF', n: 'Electromotive force', x: 'The push that sets charge moving around a circuit. In spite of its name it is not a force: it is measured in volts.' },
  { id: 'minus', s: '−', n: 'The minus sign', x: 'The induced current always works against the change that caused it. That is why a generator gets harder to turn when you connect a lamp. The energy in the light has to come from the hand on the crank.' },
  { id: 'n', s: 'N', n: 'Number of turns', x: 'How many times the wire goes round the coil. Every turn adds its own share, so 200 turns give twice the voltage of 100.' },
  { id: 'dphi', s: 'dΦ', n: 'Change in magnetic flux', x: 'Flux, written with the Greek letter phi, is how much magnetic field passes through the coil. It is measured in webers. Only a change in it makes a voltage.' },
  { id: 'dt', s: 'dt', n: 'The time the change takes', x: 'Do the same change in half the time and the voltage doubles. This is why speed matters, and why a still magnet makes nothing.' },
]

function Law() {
  const [id, setId] = useState('dphi')
  const t = TERMS.find((x) => x.id === id)!
  const T = ({ k, children }: { k: string; children: string }) => (
    <button type="button" data-cursor="explore" aria-pressed={id === k} onClick={() => setId(k)} onPointerEnter={(e) => e.pointerType === 'mouse' && setId(k)} className={`rounded-lg px-[0.06em] transition-colors duration-300 ${id === k ? 'text-yellow' : 'text-white hover:text-silver'}`}>
      {children}
    </button>
  )
  return (
    <div className="solid py-[clamp(80px,14vh,170px)]">
      <div className="wrap">
        <p className="d4 text-mist">Faraday’s law puts it in one line</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-[0.24em] font-display text-[clamp(3rem,11.5vw,12rem)] font-medium leading-none tracking-[-0.04em]" aria-label="EMF equals minus N times d phi by d t">
          <T k="emf">EMF</T>
          <span className="text-mist">=</span>
          <span className="flex items-center">
            <T k="minus">−</T>
            <T k="n">N</T>
          </span>
          <span className="text-[0.6em] text-mist">×</span>
          <span className="inline-flex flex-col items-center text-[0.62em] leading-[1.05]" style={{ fontFamily: 'Inter, sans-serif', letterSpacing: '-0.05em' }}>
            <T k="dphi">dΦ</T>
            <span className="h-[0.05em] w-full bg-white" aria-hidden="true" />
            <T k="dt">dt</T>
          </span>
        </div>
        <div className="mt-10 grid gap-x-14 gap-y-6 lg:grid-cols-[1.35fr_1fr]">
          <div className="min-h-[9.5rem]" aria-live="polite">
            <h3 className="d4 text-yellow">{t.n}</h3>
            <p className="mt-2 max-w-[34em] text-[clamp(1.2rem,1.9vw,1.7rem)] leading-[1.4] text-pretty">{t.x}</p>
          </div>
          <div className="self-start border-l border-[var(--line)] pl-6">
            <p className="small">On the bench right now</p>
            <p className="num mt-2 text-[1.12rem] leading-relaxed">
              <Live get={() => String(V.turns)} /> turns × <Live get={() => num((benchState.peak / Math.max(1, V.turns)) * 1000, 1)} /> mWb/s
              <br />= <Live get={() => num(benchState.peak, 2)} className="num text-yellow" /> V at the peak
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ---------- Charge wobbles, energy travels ---------- */

const AC = { amps: 0.6, t: 0 }
function paintAC(g: CanvasRenderingContext2D, w: number, h: number, _t: number, dt: number) {
  AC.t += ui().paused ? 0 : dt
  g.clearRect(0, 0, w, h)
  const x0 = w * 0.13
  const x1 = w * 0.87
  const top = h * 0.24
  const bot = h * 0.76
  const s = Math.sin(AC.t * 2.6)
  const k = AC.amps
  const pw = s * s * k
  // Energy streams through the space between the wires, always toward the lamp
  const n = Math.round((x1 - x0) / 46)
  for (let r = 0; r < 4; r++)
    for (let i = 0; i < n; i++) {
      const f = ((i + r * 0.37) / n + AC.t * 0.16) % 1
      const x = lerp(x0 + 26, x1 - 34, f)
      const y = lerp(top + 24, bot - 24, (r + 0.5) / 4)
      const a = Math.sin(f * Math.PI) ** 0.5 * (0.15 + 0.85 * k)
      g.globalAlpha = a
      g.strokeStyle = '#FFE600'
      g.lineWidth = 2.4
      g.beginPath()
      g.moveTo(x - 7, y - 6)
      g.lineTo(x, y)
      g.lineTo(x - 7, y + 6)
      g.stroke()
    }
  g.globalAlpha = 1
  // The wires, with charges that only shuffle in place
  for (const [y, d] of [[top, 1], [bot, -1]] as const) {
    const q = g.createLinearGradient(0, y - 15, 0, y + 15)
    q.addColorStop(0, '#5b3016')
    q.addColorStop(0.45, '#e39a62')
    q.addColorStop(1, '#4b2711')
    g.fillStyle = q
    g.beginPath()
    g.roundRect(x0, y - 14, x1 - x0, 28, 8)
    g.fill()
    const m = Math.round((x1 - x0) / 30)
    for (let i = 0; i < m; i++) {
      const bx = lerp(x0 + 16, x1 - 16, (i + 0.5) / m) - Math.cos(AC.t * 2.6) * 11 * k * d
      g.fillStyle = '#d8f5ff'
      g.beginPath()
      g.arc(bx, y + ((i * 7) % 5) - 2, 4.4, 0, TAU)
      g.fill()
      g.fillStyle = '#083048'
      g.fillRect(bx - 2.2, y + ((i * 7) % 5) - 2.6, 4.4, 1.3)
    }
  }
  g.strokeStyle = '#e39a62'
  g.lineWidth = 9
  g.beginPath()
  g.moveTo(x0 + 6, top)
  g.lineTo(x0 - w * 0.03, top)
  g.lineTo(x0 - w * 0.03, bot)
  g.lineTo(x0 + 6, bot)
  g.moveTo(x1 - 6, top)
  g.lineTo(x1 + w * 0.03, top)
  g.lineTo(x1 + w * 0.03, bot)
  g.lineTo(x1 - 6, bot)
  g.stroke()
  // Generator symbol
  const R = Math.min(h * 0.15, 46)
  g.fillStyle = '#081426'
  g.strokeStyle = '#3aa6ff'
  g.lineWidth = 3
  g.beginPath()
  g.arc(x0 - w * 0.03, h / 2, R, 0, TAU)
  g.fill()
  g.stroke()
  g.strokeStyle = '#fff'
  g.lineWidth = 2.4
  g.beginPath()
  for (let i = 0; i <= 30; i++) {
    const x = x0 - w * 0.03 + ((i / 30 - 0.5) * 2 * R) * 0.6
    const y = h / 2 - Math.sin((i / 30) * TAU) * R * 0.32
    if (i) g.lineTo(x, y)
    else g.moveTo(x, y)
  }
  g.stroke()
  // Lamp
  const lx = x1 + w * 0.03
  const gl = g.createRadialGradient(lx, h / 2, 0, lx, h / 2, R * 3.4)
  gl.addColorStop(0, `rgba(255,220,120,${0.15 + pw * 0.55 + k * 0.2})`)
  gl.addColorStop(1, 'transparent')
  g.fillStyle = gl
  g.fillRect(lx - R * 4, h / 2 - R * 4, R * 8, R * 8)
  g.fillStyle = `rgba(255,${Math.round(225 + 25 * pw)},${Math.round(140 + 80 * pw)},${0.35 + 0.65 * Math.max(pw, k * 0.5)})`
  g.beginPath()
  g.arc(lx, h / 2, R * 0.86, 0, TAU)
  g.fill()
  g.strokeStyle = '#fff'
  g.lineWidth = 2
  g.stroke()
}

function ChargeEnergy() {
  const [a, setA] = useState(AC.amps)
  return (
    <div className="solid border-t border-[var(--line)] pb-[clamp(70px,11vh,140px)] pt-[clamp(60px,9vh,110px)]">
      <div className="wrap grid items-end gap-x-14 gap-y-4 lg:grid-cols-2">
        <Headline className="display d2">Charge wobbles. Energy travels.</Headline>
        <p className="lead">In an alternating circuit, the charges in the wire shuffle back and forth by far less than the width of a hair. The energy goes one way, from generator to lamp, carried by the electric and magnetic fields around the wires.</p>
      </div>
      <div className="mt-6 h-[clamp(240px,38vh,400px)] w-full">
        <Draw paint={paintAC} label="Two copper wires between a generator and a lamp. Charges oscillate in place while energy arrows move steadily toward the lamp." />
      </div>
      <div className="wrap mt-6 grid items-start gap-x-14 gap-y-5 lg:grid-cols-[1fr_2fr]">
        <Slider label="Current" min={5} max={100} value={Math.round(a * 100)} unit="%" onChange={(v) => setA((AC.amps = v / 100))} />
        <p className="small max-w-[60em]">
          Movement of the charges is exaggerated here so you can see it. Everywhere else on this page, moving light along a cable stands for energy on its way, not for electrons making the trip.
          <Eng> For 1 A in a 1.5 mm² copper wire at 50 Hz, each electron drifts only about 0.2 micrometres either side of its resting point.</Eng>
        </p>
      </div>
    </div>
  )
}

export function Generator() {
  return (
    <Section id="generator" label="Inside the electric generator" accent={FORM.magnetism}>
      <Cutaway />
      <Bench />
      <Law />
      <ChargeEnergy />
    </Section>
  )
}
