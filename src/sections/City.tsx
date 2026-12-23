import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { BUILDINGS, city, clockText, groupOn, groupStats, KIND_LIST, KINDS, loads, MAX_BATTERY, MAX_TURBINES, setBattery, setGroup, startChallenge, stepCity, stopChallenge, windLocked, type ChallengeId, type Kind } from '@/core/city'
import { FORM } from '@/content/sections'
import { sound } from '@/core/audio'
import { engine } from '@/core/engine'
import { join, num, power } from '@/core/format'
import { clamp, ease, smooth } from '@/core/physics'
import { pointer } from '@/core/pointer'
import { ui, useUI } from '@/core/store'
import { views } from '@/core/views'
import { Icon } from '@/ui/icons'
import { Button, Headline, Live, Section, Slider, Track, useTick } from '@/ui/kit'

const V = views.city

export const CHALLENGES: { id: ChallengeId; name: string; goal: string; won: string }[] = [
  { id: 'homes', name: 'Power 100 Homes', goal: 'Light all 100 houses at once. It is evening, and you start with no turbines.', won: 'All 100 houses have light. At this hour they need a little over 200 kW together, less than half of what one turbine makes in a strong wind.' },
  { id: 'hospital', name: 'Power a Hospital and School', goal: 'Keep both running from 07:00 to 17:00 without a single interruption. The weather is not on your side.', won: 'Ten hours without a flicker. When the wind dropped around noon, stored energy carried both buildings.' },
  { id: 'day', name: 'Keep the City Running for 24 Hours', goal: 'One full day, every building. Outages may add up to one hour at most.', won: 'A whole day of balance. You stored the night wind and spent it in the calm afternoon.' },
]

/** Lets React components follow the simulation without drawing every frame. */
function useCity<T>(read: () => T, every = 0.12): T {
  const [v, set] = useState(read)
  const last = useRef(0)
  useEffect(
    () =>
      engine.add((t) => {
        if (t - last.current < every) return
        last.current = t
        set((o) => {
          const n = read()
          return JSON.stringify(n) === JSON.stringify(o) ? o : n
        })
      }, 20),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [every],
  )
  return v
}

/* ---------- The 3D view: drag to turn, click a building to switch it ---------- */

function Surface() {
  const start = useRef<{ x: number; y: number; px: number; py: number; moved: number } | null>(null)
  const pinch = useRef(0)
  const touches = useRef(new Map<number, { x: number; y: number }>())
  const tip = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState(-1)
  const host = useTick(() => {
    const el = tip.current
    if (!el) return
    const p = views.point('city:hover')
    el.style.opacity = V.hover >= 0 && p.on ? '1' : '0'
    el.style.transform = `translate(${clamp(p.x, 110, engine.vw - 110).toFixed(1)}px,${p.y.toFixed(1)}px)`
  })
  const look = (x: number, y: number) => {
    const n = V.pick?.(x, y) ?? -1
    if (n !== V.hover) {
      V.hover = n
      setOver(n)
    }
    return n
  }
  const l = over >= 0 ? loads[over] : undefined
  return (
    <div ref={host} className="absolute inset-0">
      <div
        className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
        data-cursor={over >= 0 ? 'power' : 'rotate'}
        role="application"
        tabIndex={0}
        aria-label="Island city. Arrow keys turn the view, plus and minus zoom. Buildings can also be switched in the list."
        onPointerDown={(e) => {
          touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          start.current = { x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, moved: 0 }
          e.currentTarget.setPointerCapture(e.pointerId)
          V.dragging = true
        }}
        onPointerMove={(e) => {
          if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          if (touches.current.size === 2) {
            const [a, b] = [...touches.current.values()]
            const d = Math.hypot(a!.x - b!.x, a!.y - b!.y)
            if (pinch.current) V.zoom = clamp(V.zoom * (d / pinch.current), 0.75, 2.6)
            pinch.current = d
            if (start.current) start.current.moved = 99
            return
          }
          const s = start.current
          if (s && V.dragging) {
            const dx = e.clientX - s.px
            const dy = e.clientY - s.py
            s.moved += Math.abs(dx) + Math.abs(dy)
            s.px = e.clientX
            s.py = e.clientY
            V.yaw -= dx * 0.0055
            if (e.pointerType === 'mouse') V.tilt = clamp(V.tilt + dy * 0.003, 0.16, 1.05)
            if (s.moved > 6) look(-9, -9)
          } else if (e.pointerType === 'mouse') look(e.clientX, e.clientY)
        }}
        onPointerUp={(e) => {
          touches.current.delete(e.pointerId)
          pinch.current = 0
          const s = start.current
          start.current = null
          V.dragging = false
          if (!s || s.moved > 6) return
          const n = look(e.clientX, e.clientY)
          if (n >= 0) {
            const b = loads[n]!
            b.on = !b.on
            if (b.on) sound.spark()
            else sound.click(380)
          }
        }}
        onPointerCancel={(e) => {
          touches.current.delete(e.pointerId)
          start.current = null
          pinch.current = 0
          V.dragging = false
        }}
        onPointerLeave={() => !V.dragging && look(-9, -9)}
        onKeyDown={(e) => {
          const k: Record<string, () => void> = {
            ArrowLeft: () => (V.yaw += 0.12),
            ArrowRight: () => (V.yaw -= 0.12),
            '+': () => (V.zoom = clamp(V.zoom * 1.12, 0.75, 2.6)),
            '=': () => (V.zoom = clamp(V.zoom * 1.12, 0.75, 2.6)),
            '-': () => (V.zoom = clamp(V.zoom / 1.12, 0.75, 2.6)),
          }
          if (k[e.key]) {
            e.preventDefault()
            k[e.key]!()
          }
        }}
      />
      <div ref={tip} className="pointer-events-none absolute left-0 top-0 opacity-0">
        {l && (
          <div className="absolute bottom-2 left-0 -translate-x-1/2 whitespace-nowrap rounded-lg border border-[var(--line)] bg-night/85 px-3 py-1.5 text-[0.85rem] backdrop-blur-md">
            <span className="font-medium">{KINDS[l.kind].one}</span> <Live className="num text-yellow" every={0.2} get={() => join(power(loads[over]?.need ?? 0))} />
            <span className="block text-[0.78rem] text-mist">
              <Live className="" every={0.15} get={() => (!loads[over]?.on ? 'Switched off. Click to switch on.' : loads[over]?.got ? 'Has power. Click to switch off.' : 'No power: demand is higher than supply.')} />
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

/* ---------- Controls ---------- */

function TurbinePicker() {
  const id = useId()
  const n = useCity(() => city.turbines)
  const set = (v: number) => {
    const x = clamp(v, 0, MAX_TURBINES)
    if (x !== city.turbines) sound.click(500 + x * 40)
    city.turbines = x
  }
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-[0.9rem] font-medium text-silver" id={id}>
          Wind turbines
        </span>
        <span className="num text-[1rem]">
          {n}
          <span className="unit">of {MAX_TURBINES}</span>
        </span>
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-labelledby={id}
        aria-valuemin={0}
        aria-valuemax={MAX_TURBINES}
        aria-valuenow={n}
        data-cursor="generate"
        className="mt-1 flex touch-pan-y rounded-lg"
        onKeyDown={(e) => {
          const d = ['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowDown'].includes(e.key) ? -1 : 0
          if (d) {
            e.preventDefault()
            set(city.turbines + d)
          }
        }}
      >
        {Array.from({ length: MAX_TURBINES }, (_, i) => (
          <button key={i} type="button" tabIndex={-1} aria-label={`${i + 1} turbines`} onClick={() => set(city.turbines === i + 1 ? i : i + 1)} className="group grid h-11 min-w-0 flex-1 place-items-end justify-items-center">
            <svg viewBox="0 0 20 40" className={`h-10 w-full max-w-[26px] transition-opacity duration-300 ${i < n ? 'opacity-100' : 'opacity-25 group-hover:opacity-60'}`} aria-hidden="true">
              <path d="M9.3 14 8.7 39h2.6L10.7 14Z" fill="#dfe8f1" />
              <g className={i < n ? 'spin' : ''} style={{ ['--d' as string]: `${2.4 + (i % 3) * 0.3}s`, transformBox: 'view-box', transformOrigin: '10px 13px' }}>
                {[0, 120, 240].map((a) => (
                  <path key={a} d="M10 13 8.9 9 9.7 2.2 10.9 9Z" fill={i < n ? '#00E5FF' : '#dfe8f1'} transform={`rotate(${a} 10 13)`} />
                ))}
              </g>
              <circle cx="10" cy="13" r="1.3" fill="#fff" />
            </svg>
          </button>
        ))}
      </div>
    </div>
  )
}

function Supply() {
  const s = useCity(() => ({ wind: Math.round(city.wind * 2) / 2, battery: city.battery, speed: city.speed, day: city.clock > 6.5 && city.clock < 18.2, lock: windLocked(), run: city.run?.state === 'run' }))
  return (
    <div className="space-y-2">
      <TurbinePicker />
      <div className={s.lock ? 'pointer-events-none opacity-60' : ''}>
        <Slider label={s.lock ? 'Wind, set by the weather' : 'Wind speed'} unit="m/s" min={0} max={28} step={0.5} value={s.wind} show={num(s.wind, 1)} onChange={(v) => (city.wind = v)} accent={FORM.air} />
      </div>
      <Slider label="Battery storage" unit="MWh" min={0} max={MAX_BATTERY} value={s.battery} onChange={setBattery} accent={FORM.delivered} />
      <div className="flex items-center gap-2 pt-1">
        <div className="num mr-auto text-[1.7rem] leading-none" aria-label="Simulated time of day">
          <Live every={0.1} className="" get={clockText} />
        </div>
        {!s.run && (
          <button type="button" className="chip !min-h-10 whitespace-nowrap !px-3 !text-[0.84rem]" onClick={() => { sound.click(); city.clock = s.day ? 20.4 : 11 }}>
            {s.day ? 'Go to night' : 'Go to day'}
          </button>
        )}
        <button type="button" className="chip !min-h-10 !w-11 !px-0" aria-label={s.speed ? 'Pause the clock' : 'Start the clock'} onClick={() => { sound.click(); city.speed = s.speed ? 0 : 1 }}>
          {s.speed ? <Icon.pause /> : <Icon.play />}
        </button>
        <button type="button" className="chip num !min-h-10 !w-12 !px-0" aria-pressed={s.speed === 3} aria-label="Run the clock three times faster" onClick={() => { sound.click(); city.speed = s.speed === 3 ? 1 : 3 }}>
          3x
        </button>
      </div>
    </div>
  )
}

function Groups() {
  const list = useCity(() => KIND_LIST.map((k) => ({ k, ...groupStats(k), kw: Math.round(groupStats(k).kw), live: groupOn(k) })), 0.2)
  return (
    <ul className="max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-3">
      {list.map((g) => {
        const state = !g.live ? 'off' : g.fed === g.on ? 'on' : g.fed ? 'part' : 'dark'
        return (
          <li key={g.k}>
            <button
              type="button"
              role="switch"
              aria-checked={g.live}
              data-cursor="power"
              className="group flex min-h-[34px] w-full items-center gap-2.5 text-left text-[0.92rem] short:lg:min-h-[31px] max-lg:min-h-11 max-lg:text-[0.84rem] max-lg:leading-tight"
              onClick={() => {
                setGroup(g.k as Kind, !g.live)
                if (g.live) sound.click(380)
                else sound.spark()
              }}
            >
              <span className={`relative h-[18px] w-8 shrink-0 rounded-full transition-colors ${g.live ? 'bg-green' : 'bg-silver/25'}`} aria-hidden="true">
                <span className={`absolute top-[3px] h-3 w-3 rounded-full transition-all ${g.live ? 'left-[17px] bg-night' : 'left-[3px] bg-silver'}`} />
              </span>
              <span className={`min-w-0 flex-1 lg:truncate ${g.live ? '' : 'text-mist'}`}>{KINDS[g.k].name}</span>
              <span className={`num whitespace-nowrap text-[0.84rem] ${state === 'dark' || state === 'part' ? 'text-[#ff9a3c]' : 'text-silver'}`}>
                {state === 'off' ? 'off' : state === 'dark' ? 'dark' : state === 'part' ? `${g.fed}/${g.on} lit` : `${num(g.kw)} kW`}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function ChallengeList({ onStart }: { onStart?: () => void }) {
  const done = useUI((s) => s.challenges)
  const run = useCity(() => city.run?.id ?? null)
  return (
    <ol className="space-y-1.5">
      {CHALLENGES.map((c, i) => (
        <li key={c.id}>
          <button
            type="button"
            data-cursor="power"
            aria-pressed={run === c.id}
            onClick={() => {
              sound.click(700)
              startChallenge(c.id)
              onStart?.()
            }}
            className={`flex min-h-11 w-full items-center gap-3 rounded-xl border px-3 py-1.5 short:lg:min-h-9 short:lg:py-0.5 text-left text-[0.95rem] leading-snug transition-colors ${run === c.id ? 'border-green bg-green/10' : 'border-[var(--line)] bg-night/65 hover:border-silver/60'}`}
          >
            <span className={`num grid h-7 w-7 shrink-0 place-items-center rounded-full text-[0.85rem] ${done.includes(c.id) ? 'bg-green text-night' : 'border border-silver/40 text-silver'}`}>{done.includes(c.id) ? <Icon.check /> : i + 1}</span>
            {c.name}
          </button>
        </li>
      ))}
    </ol>
  )
}

/* ---------- Supply and demand on a balance ---------- */

function Balance() {
  const beam = useRef<SVGGElement>(null)
  const pans = useRef<(SVGGElement | null)[]>([])
  const blocks = useRef<(SVGRectElement | null)[]>([])
  const fill = useRef<SVGRectElement>(null)
  const flow = useRef<SVGPathElement>(null)
  const st = useRef({ a: 0, g: 0, d: 0 })
  const text = useRef<HTMLParagraphElement>(null)
  const host = useTick((_t, dt) => {
    const s = st.current
    const k = ease(dt, 0.22)
    s.g += (city.gen - s.g) * k
    s.d += (city.demand - s.d) * k
    const tilt = clamp(((s.d - s.g) / Math.max(s.d, s.g, 150)) * 13, -11, 11)
    s.a += (tilt - s.a) * ease(dt, 0.3)
    beam.current?.setAttribute('transform', `rotate(${s.a.toFixed(2)} 230 62)`)
    const r = (s.a * Math.PI) / 180
    ;[-1, 1].forEach((d, i) => {
      const x = 230 + d * 165 * Math.cos(r)
      const y = 62 + d * 165 * Math.sin(r)
      pans.current[i]?.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`)
      const w = clamp(Math.sqrt(i ? s.d : s.g) * 0.72, 0, 56)
      const b = blocks.current[i]
      b?.setAttribute('width', w.toFixed(1))
      b?.setAttribute('height', w.toFixed(1))
      b?.setAttribute('x', (-w / 2).toFixed(1))
      b?.setAttribute('y', (-w - 5).toFixed(1))
    })
    const lv = city.battery ? city.charge / city.battery : 0
    fill.current?.setAttribute('width', (56 * lv).toFixed(1))
    fill.current?.setAttribute('fill', lv < 0.15 ? '#ff7a1a' : '#00FFAB')
    if (flow.current) {
      const f = city.flow
      flow.current.style.opacity = Math.abs(f) > 2 ? '1' : '0'
      flow.current.setAttribute('d', f > 0 ? 'M230 70V84M225 79l5 6 5-6' : 'M230 85V71M225 76l5-6 5 6')
    }
    if (text.current) {
      const c = city
      const m = c.gen < 1 && c.demand > 1 && c.flow > -1 ? 'Nothing is generating.' : c.deficit > 1 ? `Short of ${join(power(c.deficit))}. The least urgent loads go dark first.` : c.flow < -2 ? `The battery is covering ${join(power(-c.flow))}.` : c.flow > 2 ? `Balanced. ${join(power(c.flow))} is charging the battery.` : c.surplus > 2 ? 'Balanced. The turbines are holding back the rest.' : 'Balanced.'
      if (text.current.textContent !== m) text.current.textContent = m
    }
  })
  return (
    <div ref={host}>
      <svg viewBox="0 0 460 122" className="block w-full" role="img" aria-label="Balance with generation on the left and consumption on the right">
        <path d="M230 62 212 88h36Z" fill="#54708f" />
        <rect x="196" y="88" width="68" height="28" rx="5" fill="#0b1a2c" stroke="#7d92aa" strokeWidth="1.5" />
        <rect x="264" y="97" width="4" height="10" rx="1.5" fill="#7d92aa" />
        <rect ref={fill} x="202" y="94" height="16" rx="2.5" width="28" fill="#00FFAB" />
        <path ref={flow} stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <g ref={beam}>
          <rect x="62" y="59.5" width="336" height="5" rx="2.5" fill="#dfe8f1" />
          <circle cx="230" cy="62" r="6" fill="#fff" stroke="#54708f" strokeWidth="2" />
        </g>
        {[0, 1].map((i) => (
          <g key={i} ref={(n) => void (pans.current[i] = n)}>
            <rect ref={(n) => void (blocks.current[i] = n)} rx="4" fill={i ? FORM.delivered : FORM.electricity} />
            <rect x="-38" y="-5" width="76" height="5" rx="2.5" fill="#A6B3C5" />
          </g>
        ))}
      </svg>
      <div className="-mt-6 flex justify-between text-center">
        <div className="w-[8.5rem]">
          <div className="text-[1.35rem] leading-none">
            <Live get={() => power(city.gen)[0]} />
            <Live className="unit" get={() => power(city.gen)[1]} />
          </div>
          <div className="mt-1 text-[0.8rem] text-mist">Total generation</div>
        </div>
        <div className="w-[8.5rem]">
          <div className="text-[1.35rem] leading-none">
            <Live get={() => power(city.demand)[0]} />
            <Live className="unit" get={() => power(city.demand)[1]} />
          </div>
          <div className="mt-1 text-[0.8rem] text-mist">Total consumption</div>
        </div>
      </div>
      <p ref={text} className="mt-1.5 min-h-[1.5em] text-center text-[0.9rem] text-silver" role="status" />
    </div>
  )
}

function Meters() {
  const cell = (label: ReactNode, get: () => string, unit: () => string) => (
    <div className="min-w-0">
      <div className="whitespace-nowrap text-[0.78rem] text-mist max-sm:text-[0.7rem]">{label}</div>
      <div className="whitespace-nowrap text-[1.05rem] leading-tight">
        <Live get={get} />
        <Live className="unit" get={unit} />
      </div>
    </div>
  )
  return (
    <div className="grid grid-cols-4 gap-x-4 border-t border-[var(--line)] pt-2.5">
      {cell('Surplus', () => power(Math.round(city.surplus))[0], () => power(city.surplus)[1])}
      {cell('Deficit', () => power(Math.round(city.deficit))[0], () => power(city.deficit)[1])}
      {cell('Battery', () => (city.battery ? num((city.charge / city.battery) * 100) : '0'), () => '%')}
      {cell('Grid balance', () => num(city.hz, 2), () => 'Hz')}
    </div>
  )
}

/* ---------- Challenge banner ---------- */

function RunBanner() {
  const r = useCity(() => (city.run ? { ...city.run, progress: Math.round(city.run.progress * 200) / 200, hours: Math.floor(city.run.hours * 4) / 4, out: Math.round(city.run.out * 60), hold: 0, homes: city.homes } : null), 0.1)
  const c = r && CHALLENGES.find((x) => x.id === r.id)
  const next = c && CHALLENGES[CHALLENGES.indexOf(c) + 1]
  return (
    <AnimatePresence mode="wait">
      {r && c && (
        <motion.div
          key={r.id + r.state}
          initial={{ opacity: 0, y: r.state === 'run' ? -14 : 26, scale: r.state === 'run' ? 1 : 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 210, damping: 22 }}
          className={`glass pointer-events-auto w-full p-4 ${r.state === 'won' ? '!border-green shadow-[0_0_70px_-10px_rgb(0_255_171/0.55)]' : ''} ${r.state === 'lost' ? '!border-[#ff9a3c]' : ''}`}
          role="status"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="font-display text-[1.15rem] font-medium leading-tight tracking-[-0.02em]">
                {r.state === 'won' ? 'Challenge complete' : r.state === 'lost' ? 'The lights went out' : c.name}
              </div>
              <p className="mt-1 max-w-[46ch] text-[0.9rem] leading-snug text-silver">{r.state === 'won' ? c.won : r.state === 'lost' ? r.text : c.goal}</p>
            </div>
            <button type="button" className="iconbtn -mr-1 -mt-1 shrink-0" aria-label="Leave the challenge" onClick={stopChallenge}>
              <Icon.close />
            </button>
          </div>
          {r.state === 'run' ? (
            <div className="mt-3">
              <div className="h-1.5 overflow-hidden rounded-full bg-silver/20">
                <div className="h-full rounded-full bg-green transition-[width] duration-150" style={{ width: `${r.progress * 100}%` }} />
              </div>
              <div className="num mt-1.5 flex justify-between text-[0.84rem] text-silver">
                {r.id === 'homes' ? (
                  <span>{r.homes} of 100 houses lit</span>
                ) : (
                  <span>
                    <Live className="text-white" every={0.1} get={clockText} /> {r.id === 'day' ? `hour ${Math.floor(r.hours)} of 24` : `hour ${Math.floor(r.hours)} of 10`}
                  </span>
                )}
                {r.id === 'day' && <span className={r.out > 40 ? 'text-[#ff9a3c]' : ''}>{r.out} of 60 min without power</span>}
              </div>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {r.state === 'won' && next && (
                <Button small kind="go" cursor="power" onClick={() => startChallenge(next.id)}>
                  Next: {next.name}
                </Button>
              )}
              <Button small kind={r.state === 'lost' ? 'go' : 'line'} cursor="power" onClick={() => startChallenge(r.id)}>
                Try again
              </Button>
              {r.state === 'won' && !next && (
                <Button small kind="go" onClick={() => engine.goTo('lab')}>
                  Go to the Energy Lab
                </Button>
              )}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Zoom() {
  return (
    <div className="flex gap-1.5">
      <button type="button" className="iconbtn glass !rounded-xl" aria-label="Zoom out" onClick={() => (V.zoom = clamp(V.zoom / 1.25, 0.75, 2.6))}>
        <Icon.minus />
      </button>
      <button type="button" className="iconbtn glass !rounded-xl" aria-label="Zoom in" onClick={() => (V.zoom = clamp(V.zoom * 1.25, 0.75, 2.6))}>
        <Icon.plus />
      </button>
    </div>
  )
}

function Play() {
  const webgl = useUI((s) => s.webgl)
  const [tab, setTab] = useState<'supply' | 'buildings' | 'challenges'>('supply')
  const hud = useRef<HTMLDivElement>(null)
  useEffect(() => {
    city.onWin = (id) => {
      ui().completeChallenge(id)
      sound.success()
    }
    city.onLose = () => sound.wrong()
    return () => {
      city.onWin = city.onLose = null
    }
  }, [])
  const host = useTick((t, dt) => {
    // Without 3D the island still runs; the scene normally drives it
    if (!webgl && !ui().paused) stepCity(t, dt)
    if (hud.current) hud.current.style.opacity = String(smooth(0.6, 0.98, engine.track('city').cover))
    if (pointer.touch) V.hover = -1
    if (city.powered > ui().buildings) ui().set({ buildings: city.powered })
  })
  const count = (
    <p className="text-[0.98rem] text-silver">
      <Live className="num text-[1.5rem] text-white" get={() => num(city.powered)} /> of {BUILDINGS} buildings have power
    </p>
  )
  return (
    <Track id="city" stage="city" vh={190}>
      <div ref={host} className="absolute inset-0">
        <Surface />
        <div ref={hud} className="pointer-events-none absolute inset-0">
          <div className="absolute left-0 top-0 h-[62vh] w-[min(60rem,100vw)] bg-[radial-gradient(ellipse_at_0%_0%,rgb(5_8_16/0.9),rgb(5_8_16/0.55)_38%,transparent_70%)]" />
          <div className="absolute inset-x-0 top-0 h-[24vh] bg-[linear-gradient(rgb(5_8_16/0.55),transparent)]" />
          <div className="absolute inset-x-0 bottom-0 h-[36vh] bg-[linear-gradient(0deg,rgb(5_8_16/0.9),rgb(5_8_16/0.5)_55%,transparent)]" />

          {/* Wide screens */}
          <div className="wrap absolute inset-0 pt-[84px] max-lg:hidden">
            <div className="max-w-[23rem]">
              <Headline className="display d3 !text-[clamp(2rem,3.3vw,3.2rem)]">Can You Power an Entire City?</Headline>
              <p className="mt-2.5 text-[0.95rem] leading-snug text-silver short:hidden">This island has no cable to anywhere else. Supply has to match demand every second of the day.</p>
              <div className="mt-2">{count}</div>
            </div>
            <div className="glass pointer-events-auto absolute bottom-5 left-[var(--gutter)] w-[20.5rem] p-4">
              <Supply />
            </div>
            <div className="pointer-events-auto absolute right-[var(--gutter)] top-[84px] w-[18.5rem]">
              <h3 className="mb-2 font-display text-[1.02rem] font-medium">Challenges</h3>
              <ChallengeList />
            </div>
            <div className="glass pointer-events-auto absolute bottom-[78px] right-[var(--gutter)] w-[18.5rem] px-4 py-2.5">
              <Groups />
            </div>
            <div className="absolute bottom-4 left-1/2 w-[27rem] -translate-x-1/2 max-xl:w-[22rem]">
              <Balance />
              <div className="mt-1.5">
                <Meters />
              </div>
            </div>
            <div className="absolute left-1/2 top-[84px] w-[27rem] -translate-x-1/2 max-xl:w-[21rem]">
              <RunBanner />
            </div>
          </div>

          {/* Small screens */}
          <div className="absolute inset-0 flex flex-col px-[var(--gutter)] pt-[76px] lg:hidden">
            <h2 className="display text-[1.85rem]">Can You Power an Entire City?</h2>
            <div className="mt-1">{count}</div>
            <div className="mt-2">
              <RunBanner />
            </div>
            <div className="mt-auto" />
            <div className="mb-1 flex justify-end">
              <div className="pointer-events-auto">
                <Zoom />
              </div>
            </div>
            <div className="mx-auto w-full max-w-[27rem]">
              <Balance />
            </div>
            <div className="glass pointer-events-auto mb-[74px] mt-1.5 p-3">
              <div role="tablist" className="mb-2 grid grid-cols-3 gap-1.5">
                {(['supply', 'buildings', 'challenges'] as const).map((k) => (
                  <button key={k} type="button" role="tab" aria-selected={tab === k} data-on={tab === k} className="chip !min-h-10 !px-1 capitalize" onClick={() => setTab(k)}>
                    {k}
                  </button>
                ))}
              </div>
              <div className="min-h-[13.2rem]">
                {tab === 'supply' && <Supply />}
                {tab === 'buildings' && <Groups />}
                {tab === 'challenges' && (
                  <>
                    <ChallengeList onStart={() => setTab('supply')} />
                    <div className="mt-3">
                      <Meters />
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Track>
  )
}

function Assumptions() {
  return (
    <div className="solid min-h-[104svh] pb-[clamp(80px,12vh,150px)] pt-[clamp(80px,14vh,170px)]">
      <div className="wrap grid gap-x-20 gap-y-10 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <Headline className="display d2 max-w-[9em]">What the island assumes.</Headline>
          <p className="lead mt-6">Every number in the city comes from this list. They are round, illustrative figures, chosen so that a dozen turbines can just carry the whole island.</p>
          <p className="body mt-5">Each building gets its own small variation, and demand follows the clock: kitchens in the evening, offices by day, streetlights after dark.</p>
          <p className="body mt-5">When supply falls short, the island switches loads off from the bottom of the list upward, and brings them back in reverse. Grid operators call this load shedding. A real hospital would also have its own backup generators.</p>
        </div>
        <dl className="border-t border-[var(--line)]">
          {[...KIND_LIST]
            .sort((a, b) => KINDS[a].rank - KINDS[b].rank)
            .map((k) => (
              <div key={k} className="grid gap-x-6 border-b border-[var(--line)] py-3 sm:grid-cols-[13rem_1fr]">
                <dt className="font-medium">{KINDS[k].name}</dt>
                <dd className="m-0 text-mist">{KINDS[k].basis}.</dd>
              </div>
            ))}
          <div className="grid gap-x-6 border-b border-[var(--line)] py-3 sm:grid-cols-[13rem_1fr]">
            <dt className="font-medium">Wind turbines</dt>
            <dd className="m-0 text-mist">The same 500 kW machine as in the rest of this site. Full power from 12 m/s, shut down above 25 m/s.</dd>
          </div>
          <div className="grid gap-x-6 border-b border-[var(--line)] py-3 sm:grid-cols-[13rem_1fr]">
            <dt className="font-medium">Battery</dt>
            <dd className="m-0 text-mist">Fills or empties in 4 hours at most. A full cycle returns about 88% of the energy.</dd>
          </div>
          <div className="grid gap-x-6 border-b border-[var(--line)] py-3 sm:grid-cols-[13rem_1fr]">
            <dt className="font-medium">Grid frequency</dt>
            <dd className="m-0 text-mist">50.00 Hz means supply and demand match. It sinks when demand wins and rises when nothing can absorb the surplus.</dd>
          </div>
        </dl>
      </div>
    </div>
  )
}

export function City() {
  return (
    <Section id="city" label="Power your own city" accent={FORM.delivered}>
      <Play />
      <Assumptions />
    </Section>
  )
}
