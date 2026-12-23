import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { PARTS, type PartInfo } from '@/content/parts'
import { engine } from '@/core/engine'
import { clamp, smooth } from '@/core/physics'
import { pointer } from '@/core/pointer'
import { sound } from '@/core/audio'
import { ui, useUI } from '@/core/store'
import { views } from '@/core/views'
import { Headline, Section, Track, useTick } from '@/ui/kit'
import { LevelSwitch } from '@/ui/Nav'
import { PartArt } from '@/ui/PartArt'
import { FORM } from '@/content/sections'

const pick = (id: string | null) => {
  views.anatomy.part = id
  if (ui().part !== id) {
    ui().set({ part: id })
    if (id) sound.click(720)
  }
}

/** A point on the machine with an annotation line running to its name. */
function Hotspot({ part, group }: { part: PartInfo; group: { v: number; i: number } }) {
  const el = useRef<HTMLDivElement>(null)
  const dot = useRef<HTMLSpanElement>(null)
  const active = useUI((s) => s.part === part.id)
  const [lx, ly] = part.at
  const host = useTick(() => {
    const e = el.current
    if (!e) return
    const p = views.point('part:' + part.id)
    const ex = engine.track('exploded')
    const seq = clamp(group.v * 6 - group.i * 0.42, 0, 1) * (1 - smooth(0.1, 0.5, ex.enter))
    const other = ui().part && ui().part !== part.id
    const a = p.on ? seq * (other ? 0 : 1) : 0
    e.style.opacity = String(a)
    e.style.pointerEvents = a > 0.5 ? 'auto' : 'none'
    e.style.visibility = a < 0.01 ? 'hidden' : 'visible'
    e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`
    e.style.setProperty('--draw', String(1 - seq))
    // Points grow as the pointer comes near
    const d = Math.hypot(pointer.x - p.x, pointer.y - p.y)
    const near = pointer.touch ? 0 : 1 - smooth(24, 150, d)
    if (dot.current) dot.current.style.transform = `scale(${1 + near * 0.75})`
  })
  const w = Math.hypot(lx, ly)
  return (
    <div
      ref={(n) => {
        el.current = n
        return host(n)
      }}
      className="invisible absolute left-0 top-0 opacity-0"
    >
      <svg className="pointer-events-none absolute left-0 top-0 overflow-visible max-lg:hidden" width="1" height="1" aria-hidden="true">
        <path d={`M0 0L${lx * 0.62} ${ly}L${lx} ${ly}`} fill="none" stroke={active ? '#fff' : '#00E5FF'} strokeWidth="1" strokeDasharray={w * 1.5} style={{ strokeDashoffset: `calc(var(--draw) * ${w * 1.5})` }} />
      </svg>
      <button
        type="button"
        data-cursor="inspect"
        aria-label={`${part.name}: show details`}
        aria-pressed={active}
        onClick={() => pick(active ? null : part.id)}
        className="absolute -left-[22px] -top-[22px] grid h-11 w-11 place-items-center rounded-full"
      >
        <span ref={dot} className="relative grid h-[13px] w-[13px] place-items-center rounded-full bg-cyan shadow-[0_0_18px_4px_rgb(0_229_255/0.55)]">
          <span className="absolute h-7 w-7 rounded-full border border-cyan/70" />
          <span className="h-[5px] w-[5px] rounded-full bg-night" />
        </span>
      </button>
      <button
        type="button"
        data-cursor="inspect"
        tabIndex={-1}
        onClick={() => pick(active ? null : part.id)}
        className={`absolute whitespace-nowrap rounded-md bg-night/70 px-2.5 py-1 text-[0.86rem] font-medium backdrop-blur-sm transition-colors hover:bg-cyan hover:text-night max-lg:hidden ${active ? 'text-cyan' : ''}`}
        style={{ left: lx, top: ly - 15, transform: lx < 0 ? 'translateX(-100%)' : undefined }}
      >
        {part.name}
      </button>
    </div>
  )
}

export function Detail({ part }: { part: PartInfo }) {
  const eng = useUI((s) => s.level) === 'engineering'
  return (
    <div>
      <div className="grid grid-cols-[1fr_auto] items-start gap-4">
        <h3 className="display d3">{part.name}</h3>
        <div className="w-[132px] rounded-xl bg-deep/60 p-1 sm:w-[168px]">
          <PartArt id={part.id} />
        </div>
      </div>
      <p className="mt-3 text-[1.02rem] leading-relaxed">{part.simple}</p>
      <p className="body mt-2 text-[0.96rem]">{part.adds}</p>
      <AnimatePresence initial={false}>
        {eng && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-clip">
            <p className="body rule mt-4 pt-3 text-[0.94rem]">{part.eng}</p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-[0.9rem]">
              {part.specs.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-mist">{k}</dt>
                  <dd className="num text-right text-[0.88rem]">{v}</dd>
                </div>
              ))}
            </dl>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function Anatomy() {
  const part = useUI((s) => s.part)
  const cur = PARTS.find((p) => p.id === part)
  const title = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const scrim = useRef<HTMLDivElement>(null)
  const hint = useRef<HTMLParagraphElement>(null)
  const groups = useRef<Record<'whole' | 'inside', number>>({ whole: 0, inside: 0 })
  const [view, setView] = useState<'whole' | 'inside'>('whole')
  const lastP = useRef(0)

  const host = useTick(() => {
    const t = engine.track('anatomy')
    const p = t.p
    const ex = engine.track('exploded').enter
    groups.current.whole = smooth(0.24, 0.36, p) * (1 - smooth(0.49, 0.54, p))
    groups.current.inside = smooth(0.6, 0.76, p)
    if (title.current) {
      const a = smooth(0.35, 0.9, t.enter) * (1 - smooth(0.13, 0.22, p))
      title.current.style.opacity = String(a)
      if (scrim.current) scrim.current.style.opacity = String(a)
      title.current.style.transform = `translate3d(0,${-smooth(0.1, 0.24, p) * 80}px,0)`
      title.current.style.visibility = a < 0.01 ? 'hidden' : 'visible'
    }
    if (panel.current) {
      const a = smooth(0.23, 0.31, p) * (1 - smooth(0.05, 0.45, ex))
      panel.current.style.opacity = String(a)
      panel.current.style.visibility = a < 0.01 ? 'hidden' : 'visible'
      panel.current.style.transform = `translate3d(${(1 - a) * 30}px,0,0)`
    }
    if (hint.current) hint.current.style.opacity = String(smooth(0.12, 0.17, p) * (1 - smooth(0.24, 0.28, p)) * (pointer.touch ? 0 : 1))
    const v = p > 0.55 ? 'inside' : 'whole'
    if (v !== view) setView(v)
    // Scrolling on puts a chosen part back and lets the story continue.
    if (views.anatomy.part && Math.abs(p - lastP.current) > 0.05) pick(null)
    if (!views.anatomy.part) lastP.current = p
    if (views.anatomy.part && (p <= 0.12 || ex > 0.35)) pick(null)
  })
  useEffect(() => () => void (views.anatomy.part = null), [])

  const choose = (p: PartInfo) => {
    const t = engine.track('anatomy')
    if (part === p.id) return pick(null)
    // Bring the right framing into view first, so the point is really on screen.
    const want = p.view === 'whole' ? 0.42 : 0.84
    if ((p.view === 'whole') !== (view === 'whole') || t.p < 0.24) {
      engine.scrollTo(t.top + (t.height - engine.vh) * want)
      lastP.current = want
      setTimeout(() => {
        lastP.current = engine.track('anatomy').p
        pick(p.id)
      }, 1250)
    } else {
      lastP.current = t.p
      pick(p.id)
    }
  }

  return (
    <Section id="anatomy" label="What is a turbine?" accent={FORM.motion}>
      <Track id="anatomy" stage="world" vh={440}>
        <div ref={host} className="absolute inset-0" data-surface data-cursor="inspect">
          <div ref={scrim} className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgb(5_8_16/0.7),rgb(5_8_16/0.3)_48%,transparent_70%)]" />
          <div ref={title} className="wrap pointer-events-none absolute inset-x-0 top-[17vh] max-sm:top-[12vh]">
            <Headline className="display d1 max-w-[9.5em]">A Machine That Captures Motion.</Headline>
            <p className="lead mt-6">A turbine takes the straight push of something that flows, such as wind, water, steam or hot gas, and turns it into rotation. A generator then turns that rotation into electricity.</p>
          </div>
          <p ref={hint} className="pointer-events-none absolute inset-x-0 bottom-[12vh] text-center text-silver opacity-0">Move the mouse over the housing to look through it.</p>

          {(['whole', 'inside'] as const).map((g) =>
            PARTS.filter((p) => p.view === g).map((p, i) => (
              <Hotspot
                key={p.id}
                part={p}
                group={{
                  get v() {
                    return groups.current[g]
                  },
                  i,
                }}
              />
            )),
          )}

          <aside ref={panel} className="invisible absolute bottom-[76px] right-[var(--gutter)] top-[92px] flex w-[min(410px,34vw)] flex-col justify-center opacity-0 max-lg:inset-x-3 max-lg:bottom-[66px] max-lg:top-auto max-lg:w-auto max-lg:justify-end">
            <div className="glass max-h-full overflow-y-auto p-5 max-lg:max-h-[52svh] max-lg:p-4" data-lenis-prevent-wheel={cur ? '' : undefined}>
              <div className="flex items-center justify-between gap-3">
                <p className="d4">{cur ? 'Component' : 'Thirteen parts, one job'}</p>
                <LevelSwitch id="anatomy" />
              </div>
              <ul className="nobar -mx-1 mt-3 flex flex-wrap gap-1.5 max-lg:flex-nowrap max-lg:overflow-x-auto" aria-label="Components">
                {PARTS.map((p) => (
                  <li key={p.id} className="shrink-0">
                    <button type="button" aria-pressed={part === p.id} data-cursor="inspect" onClick={() => choose(p)} className="chip !min-h-9 !px-3 text-[0.84rem]">
                      {p.name}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="rule mt-4 pt-4" aria-live="polite">
                <AnimatePresence mode="wait">
                  <motion.div key={cur?.id ?? 'none'} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22 }}>
                    {cur ? (
                      <Detail part={cur} />
                    ) : (
                      <p className="body text-[0.98rem]">
                        {view === 'whole'
                          ? 'From outside you see blades, a tower and very little else. Choose a point to find out what each piece is for, or keep scrolling to go inside.'
                          : 'Inside the housing, the slow turn of the rotor passes from left to right: shaft, bearings, gearbox, brake, generator.'}
                      </p>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </aside>
        </div>
      </Track>
    </Section>
  )
}
