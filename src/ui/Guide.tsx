import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { engine } from '@/core/engine'
import { HOMES, type HomeBasis } from '@/core/physics'
import { ui, useUI, type Tier } from '@/core/store'
import { Icon } from './icons'
import { Choice, Toggle } from './kit'

const Hand = ({ children }: { children?: ReactNode }) => (
  <g fill="#fff" stroke="#050810" strokeWidth="1.2">
    <path d="M0 0c-1.5 0-2.6 1.1-2.6 2.6V15l-2-2.3c-1-1.2-2.7-1.3-3.8-.3-1 1-1.1 2.5-.3 3.6l6.5 9.3c1.3 1.9 3.4 3 5.7 3h3.6c3.7 0 6.7-3 6.7-6.7v-7.2c0-1.4-1.1-2.5-2.5-2.5-.6 0-1.1.2-1.5.5-.2-1.2-1.2-2-2.4-2-.7 0-1.3.3-1.8.7-.4-1-1.3-1.6-2.4-1.6-.5 0-.9.1-1.3.3V2.6C1.9 1.1 1.5 0 0 0Z" />
    {children}
  </g>
)
const Rotor = ({ className = 'spin', d = '3s' }: { className?: string; d?: string }) => (
  <g className={className} style={{ ['--d' as string]: d, transformBox: 'view-box', transformOrigin: '160px 100px' }}>
    {[0, 120, 240].map((a) => (
      <path key={a} transform={`rotate(${a} 160 100)`} d="M156 100c-2-10-1-22 1-34 1-12 2-22 3-34 2 12 4 23 5 35 0 12 0 23-3 33z" fill="#E9F1F8" />
    ))}
    <circle cx="160" cy="100" r="6" fill="#E9F1F8" />
  </g>
)

const STEPS: { id: string; title: string; text: string; art: ReactNode }[] = [
  {
    id: 'circle',
    title: 'Circle the rotor',
    text: 'Move your mouse in circles around the hub. The rotor follows the direction and pace of your hand, then coasts when you stop. On a phone, press Start Generating and circle with a finger.',
    art: (
      <>
        <circle cx="160" cy="100" r="82" fill="none" stroke="#00E5FF" strokeOpacity=".35" strokeWidth="1.5" strokeDasharray="3 7" />
        <Rotor d="3.2s" />
        <g>
          <animateMotion dur="3.2s" repeatCount="indefinite" path="M160 18a82 82 0 1 1-.1 0" />
          <circle r="13" fill="#00E5FF" opacity=".25" />
          <Hand />
        </g>
      </>
    ),
  },
  {
    id: 'drag',
    title: 'Grab a blade and throw it',
    text: 'Press on a blade, pull it round, and let go. It keeps the speed you gave it, then friction and the generator slow it down.',
    art: (
      <>
        <g>
          <animateTransform attributeName="transform" type="rotate" values="0 160 100;-34 160 100;300 160 100;360 160 100" keyTimes="0;.25;.75;1" dur="4s" repeatCount="indefinite" calcMode="spline" keySplines=".4 0 .2 1;.5 0 .3 1;.2 .6 .4 1" />
          {[0, 120, 240].map((a) => (
            <path key={a} transform={`rotate(${a} 160 100)`} d="M156 100c-2-10-1-22 1-34 1-12 2-22 3-34 2 12 4 23 5 35 0 12 0 23-3 33z" fill={a ? '#E9F1F8' : '#00E5FF'} />
          ))}
          <circle cx="160" cy="100" r="6" fill="#E9F1F8" />
        </g>
        <g>
          <animateTransform attributeName="transform" type="rotate" values="0 160 100;-34 160 100;40 160 100;40 160 100" keyTimes="0;.25;.45;1" dur="4s" repeatCount="indefinite" />
          <g transform="translate(161 46)">
            <Hand />
          </g>
        </g>
      </>
    ),
  },
  {
    id: 'wind',
    title: 'Make your own wind',
    text: 'Choose Create Wind, then sweep the mouse across the scene. Faster sweeps make stronger wind. On a phone, swipe.',
    art: (
      <>
        <Rotor d="2.4s" />
        {[44, 74, 104, 134, 164].map((y, i) => (
          <path key={y} d={`M10 ${y}C70 ${y - 14} 110 ${y + 12} 310 ${y - 4}`} fill="none" stroke="#BFCAD6" strokeWidth="1.6" className="flow" style={{ ['--d' as string]: `${0.7 + i * 0.13}s`, strokeDasharray: '22 18' }} />
        ))}
        <g>
          <animateMotion dur="1.9s" repeatCount="indefinite" path="M36 120C90 70 200 150 288 74" calcMode="spline" keySplines=".4 0 .2 1" keyTimes="0;1" />
          <Hand />
        </g>
      </>
    ),
  },
  {
    id: 'parts',
    title: 'Open the machine',
    text: 'Select any point on the turbine to see what it does. Move the mouse over the housing in the anatomy section to look through it. In the exploded view, drag to turn the model and pinch or use the buttons to zoom.',
    art: (
      <>
        <rect x="70" y="66" width="180" height="70" rx="20" fill="#E9F1F8" opacity=".16" stroke="#E9F1F8" />
        <circle cx="150" cy="101" r="22" fill="none" stroke="#00E5FF" strokeWidth="2">
          <animate attributeName="cx" values="110;210;110" dur="5s" repeatCount="indefinite" />
        </circle>
        <rect x="92" y="97" width="60" height="8" rx="3" fill="#BFCAD6" />
        <rect x="152" y="84" width="34" height="34" rx="5" fill="#54708f" />
        <rect x="194" y="80" width="42" height="42" rx="8" fill="#e08a4a" />
        <circle cx="169" cy="80" r="5" fill="#00E5FF">
          <animate attributeName="r" values="4;8;4" dur="1.6s" repeatCount="indefinite" />
        </circle>
        <path d="M169 74V40h46" stroke="#00E5FF" fill="none" strokeWidth="1.2" />
        <text x="220" y="44" fill="#fff" fontSize="13" fontFamily="Inter">
          Gearbox
        </text>
      </>
    ),
  },
  {
    id: 'sliders',
    title: 'Change the numbers',
    text: 'Every slider feeds the same physics model, so the 3D scene, the charts and the readouts always agree. Presets jump straight to interesting conditions.',
    art: (
      <>
        {[56, 100, 144].map((y, i) => (
          <g key={y}>
            <path d={`M50 ${y}H270`} stroke="#BFCAD6" strokeOpacity=".3" strokeWidth="3" />
            <path d={`M50 ${y}H270`} stroke={['#00E5FF', '#FFE600', '#00FFAB'][i]} strokeWidth="3" strokeDasharray="220" strokeDashoffset="110">
              <animate attributeName="stroke-dashoffset" values={['170;40;170', '60;150;60', '120;20;120'][i]} dur={`${4 + i}s`} repeatCount="indefinite" />
            </path>
            <rect y={y - 11} width="9" height="22" rx="3" fill="#F2F7FC" x="95">
              <animate attributeName="x" values={['95;225;95', '205;115;205', '145;245;145'][i]} dur={`${4 + i}s`} repeatCount="indefinite" />
            </rect>
          </g>
        ))}
      </>
    ),
  },
  {
    id: 'keys',
    title: 'Use the keyboard',
    text: 'Tab reaches every control. With the rotor focused, the left and right arrows push it and the space bar slows it. Arrow keys move sliders. Buttons do everything that dragging does.',
    art: (
      <>
        {(
          [
            [92, 'M108 100l12-9v18z'],
            [186, 'M224 100l-12-9v18z'],
          ] as const
        ).map(([x, d], i) => (
          <g key={x}>
            <rect x={x} y="74" width="42" height="42" rx="9" fill="#0c1d36" stroke="#BFCAD6" strokeOpacity=".6">
              <animate attributeName="y" values="74;78;74;74" dur="1.6s" begin={`${i * 0.8}s`} repeatCount="indefinite" />
            </rect>
            <path d={d} fill="#00E5FF" transform={i ? 'translate(-11 -5)' : 'translate(-1 -5)'} />
          </g>
        ))}
        <rect x="100" y="132" width="120" height="26" rx="8" fill="#0c1d36" stroke="#BFCAD6" strokeOpacity=".6" />
        <Rotor d="6s" />
      </>
    ),
  },
]

export function GuideButton() {
  const ready = useUI((s) => s.ready)
  const active = useUI((s) => s.active)
  const [skip, setSkip] = useState<string | null>(null)
  useEffect(
    () =>
      engine.add(() => {
        // Offer a way past long pinned sequences
        let id: string | null = null
        for (const t of engine.tracks.values())
          if (t.pinned && t.el?.isConnected && t.height > engine.vh * 1.9 && t.p > 0.03 && t.p < 0.93 && t.cover > 0.95) id = t.id
        setSkip((s) => (s === id ? s : id))
      }, 21),
    [],
  )
  if (!ready) return null
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-40 flex items-center gap-2 max-sm:bottom-3 max-sm:right-3">
      <AnimatePresence>
        {skip && active !== 'overview' && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="chip pointer-events-auto !rounded-full bg-night/70 backdrop-blur-md"
            onClick={() => {
              const t = engine.tracks.get(skip)
              if (t) engine.scrollTo(t.top + t.height - engine.vh * 0.02)
            }}
          >
            Skip animation <Icon.skip />
          </motion.button>
        )}
      </AnimatePresence>
      <button type="button" className="chip pointer-events-auto !rounded-full bg-night/70 backdrop-blur-md" onClick={() => ui().set({ guideOpen: true, seenGuide: true })}>
        <Icon.help /> <span className="max-sm:sr-only">How to Interact</span>
      </button>
    </div>
  )
}

export function Guide() {
  const open = useUI((s) => s.guideOpen)
  const quality = useUI((s) => s.quality)
  const reduced = useUI((s) => s.reduced)
  const paused = useUI((s) => s.paused)
  const basis = useUI((s) => s.homeBasis)
  const [i, setI] = useState(0)
  const [auto, setAuto] = useState(true)
  const box = useRef<HTMLDivElement>(null)
  const from = useRef<Element | null>(null)
  const close = () => ui().set({ guideOpen: false })

  useEffect(() => {
    if (!open) return
    from.current = document.activeElement
    setI(0)
    setAuto(true)
    engine.lenis?.stop()
    box.current?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      if (e.key === 'Tab' && box.current) {
        const f = [...box.current.querySelectorAll<HTMLElement>('button,[tabindex="0"]')].filter((x) => x.tabIndex >= 0)
        const a = f[0]
        const z = f[f.length - 1]
        if (e.shiftKey && (document.activeElement === a || document.activeElement === box.current)) {
          e.preventDefault()
          z?.focus()
        } else if (!e.shiftKey && document.activeElement === z) {
          e.preventDefault()
          a?.focus()
        }
      }
    }
    addEventListener('keydown', key)
    return () => {
      engine.lenis?.start()
      removeEventListener('keydown', key)
      ;(from.current as HTMLElement | null)?.focus?.()
    }
  }, [open])
  useEffect(() => {
    if (!open || !auto) return
    const t = setTimeout(() => setI((x) => (x + 1) % STEPS.length), 5200)
    return () => clearTimeout(t)
  }, [open, auto, i])

  const s = STEPS[i]!
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] grid place-items-center overflow-y-auto bg-night/75 p-3 backdrop-blur-md" data-lenis-prevent initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onPointerDown={(e) => e.target === e.currentTarget && close()}>
          <motion.div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="guide-title" className="glass my-auto w-full max-w-[980px] !bg-navy/95 outline-none" initial={{ y: 40, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 20 }} transition={{ type: 'spring', stiffness: 260, damping: 28 }}>
            <div className="flex items-center justify-between px-5 pt-4 sm:px-7">
              <h2 id="guide-title" className="display d3">
                How to interact
              </h2>
              <button type="button" className="iconbtn" aria-label="Close" onClick={close}>
                <Icon.close />
              </button>
            </div>
            <div className="grid gap-x-6 px-5 pb-5 pt-3 sm:px-7 md:grid-cols-[250px_1fr]">
              <ul className="nobar flex gap-1 overflow-x-auto md:flex-col md:pt-2">
                {STEPS.map((x, k) => (
                  <li key={x.id} className="shrink-0">
                    <button
                      type="button"
                      aria-pressed={k === i}
                      onClick={() => {
                        setAuto(false)
                        setI(k)
                      }}
                      className={`relative w-full rounded-[10px] px-3 py-2.5 text-left text-[0.95rem] transition-colors ${k === i ? 'bg-silver/12 text-white' : 'text-mist hover:text-white'}`}
                    >
                      {x.title}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="min-h-[330px]">
                <div className="relative overflow-clip rounded-xl bg-[radial-gradient(circle_at_50%_40%,#10294a,#060d1a_75%)]">
                  <svg viewBox="0 0 320 200" className="block w-full" role="img" aria-label={`Animated demonstration: ${s.title}`} key={s.id}>
                    {s.art}
                  </svg>
                </div>
                <p className="body mt-3 min-h-[4.8em]">{s.text}</p>
              </div>
            </div>
            <div className="rule flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4 sm:px-7">
              <div className="flex items-center gap-2">
                <span className="small">Graphics</span>
                <Choice<Tier | 'auto'>
                  label="Graphics quality"
                  value={quality}
                  options={[
                    { id: 'auto', label: 'Auto' },
                    { id: 'high', label: 'High' },
                    { id: 'medium', label: 'Balanced' },
                    { id: 'low', label: 'Light' },
                  ]}
                  onChange={(q) => ui().set(q === 'auto' ? { quality: q } : { quality: q, tier: q })}
                />
              </div>
              <Toggle on={reduced} onChange={(v) => ui().set({ reduced: v })}>
                Reduce motion
              </Toggle>
              <Toggle on={paused} onChange={(v) => ui().set({ paused: v })}>
                Pause animations
              </Toggle>
              <div className="flex items-center gap-2">
                <span className="small">Compare with homes in</span>
                <Choice<HomeBasis> label="Household demand basis" value={basis} options={(Object.keys(HOMES) as HomeBasis[]).map((k) => ({ id: k, label: HOMES[k].short, title: `${HOMES[k].label}: ${HOMES[k].kwhYear.toLocaleString('en-US')} kWh a year` }))} onChange={(b) => ui().set({ homeBasis: b })} />
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
