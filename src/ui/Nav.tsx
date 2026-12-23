import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { engine } from '@/core/engine'
import { sim, resetStats } from '@/core/sim'
import { sound } from '@/core/audio'
import { useUI, ui, type Level } from '@/core/store'
import { rotor } from '@/core/rotorControl'
import { views } from '@/core/views'
import { SECTIONS } from '@/content/sections'
import { Icon } from './icons'

export function restartExperience() {
  sim.resetConfig()
  sim.setMode('auto')
  rotor.explicit = false
  rotor.turns = 0
  resetStats()
  Object.assign(views.exploded, { manual: null, yaw: 0, pitch: 0, zoom: 1, solid: 1, part: null, paused: false })
  ui().set({ focus: false, part: null, paused: false })
  engine.scrollTo(0)
}

function toggleFull() {
  const d = document
  if (d.fullscreenElement) void d.exitFullscreen()
  else void d.documentElement.requestFullscreen?.().catch(() => undefined)
}

/** iPhones and some embedded viewers do not offer it */
const canFull = document.fullscreenEnabled

const LEVELS: { id: Level; label: string }[] = [
  { id: 'beginner', label: 'Beginner' },
  { id: 'engineering', label: 'Engineering' },
]

export function LevelSwitch({ id }: { id: string }) {
  const level = useUI((s) => s.level)
  return (
    <div role="radiogroup" aria-label="Level of detail" className="relative flex rounded-[11px] bg-silver/10 p-[3px]">
      {LEVELS.map((l) => (
        <button
          key={l.id}
          type="button"
          role="radio"
          aria-checked={level === l.id}
          onClick={() => {
            ui().set({ level: l.id })
            sound.click(l.id === 'engineering' ? 980 : 720)
          }}
          className={`relative min-h-[34px] rounded-[9px] px-3 text-[0.84rem] font-medium transition-colors ${level === l.id ? 'text-night' : 'text-silver hover:text-white'}`}
        >
          {level === l.id && <motion.span layoutId={`lvl-${id}`} className="absolute inset-0 rounded-[9px] bg-white" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
          <span className="relative">{l.label}</span>
        </button>
      ))}
    </div>
  )
}

/** Tiny rotor that turns with the real one. */
function Mark() {
  const ref = useRef<SVGGElement>(null)
  useEffect(() => engine.add(() => ref.current?.setAttribute('transform', `rotate(${((sim.angle * 180) / Math.PI) % 360} 16 14)`), 20), [])
  return (
    <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
      <path d="M15.3 15h1.4l.8 15h-3z" fill="#BFCAD6" />
      <g ref={ref} fill="#fff">
        {[0, 120, 240].map((a) => (
          <path key={a} d="M15.2 14c-.5-3.5-.2-8 .8-12.6 1 4 1.6 8.6 1 12.6z" transform={`rotate(${a} 16 14)`} />
        ))}
      </g>
      <circle cx="16" cy="14" r="1.7" fill="#00E5FF" />
    </svg>
  )
}

export function Nav() {
  const active = useUI((s) => s.active)
  const on = useUI((s) => s.sound)
  const ready = useUI((s) => s.ready)
  const [open, setOpen] = useState(false)
  const bar = useRef<HTMLDivElement>(null)

  useEffect(
    () =>
      engine.add(() => {
        bar.current?.style.setProperty('--sp', `${(100 - engine.progress * 100).toFixed(2)}%`)
        let cur = SECTIONS[0]!.id
        for (const s of SECTIONS) {
          const el = engine.sections.get(s.id)
          if (el && el.getBoundingClientRect().top < engine.vh * 0.45) cur = s.id
        }
        if (cur !== ui().active) {
          ui().set({ active: cur })
          document.documentElement.style.setProperty('--accent', SECTIONS.find((s) => s.id === cur)!.accent)
        }
      }, 20),
    [],
  )
  useEffect(() => {
    if (!open) return
    engine.lenis?.stop()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    addEventListener('keydown', esc)
    return () => {
      engine.lenis?.start()
      removeEventListener('keydown', esc)
    }
  }, [open])

  const idx = SECTIONS.findIndex((s) => s.id === active)
  // Sections without their own nav entry light up the entry before them.
  let navId = active
  for (let i = idx; i >= 0; i--)
    if (SECTIONS[i]!.nav) {
      navId = SECTIONS[i]!.id
      break
    }
  const go = (id: string) => {
    setOpen(false)
    sound.click()
    if (id === 'overview') engine.scrollTo(0)
    else requestAnimationFrame(() => engine.goTo(id))
  }
  const setSound = () => {
    const next = !on
    if (sound.toggle(next)) ui().set({ sound: next })
  }

  return (
    <>
      <motion.header
        className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-3"
        initial={{ y: -90 }}
        animate={{ y: ready ? 0 : -90 }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.3 }}
      >
        <div ref={bar} className="glass pointer-events-auto relative flex h-14 w-full max-w-[1480px] items-center gap-2 overflow-clip !rounded-2xl pl-3 pr-2">
          <button type="button" onClick={() => go('overview')} className="flex shrink-0 items-center gap-2 rounded-lg pr-2" aria-label="The Power of Motion, back to the start">
            <Mark />
            <span className="font-display text-[0.98rem] font-semibold leading-none tracking-[-0.03em] max-[420px]:hidden min-[1240px]:max-[1500px]:hidden">The Power of Motion</span>
          </button>

          <nav aria-label="Sections" className="mx-auto hidden min-[1240px]:block">
            <ul className="flex items-center">
              {SECTIONS.filter((s) => s.nav).map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => go(s.id)}
                    aria-current={navId === s.id ? 'true' : undefined}
                    className={`relative h-9 whitespace-nowrap rounded-[10px] px-[0.55rem] text-[0.845rem] font-medium transition-colors ${navId === s.id ? 'text-white' : 'text-mist hover:text-white'}`}
                  >
                    {navId === s.id && (
                      <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-[10px]" style={{ background: 'color-mix(in srgb, var(--accent) 20%, transparent)', boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--accent) 55%, transparent)' }} transition={{ type: 'spring', stiffness: 380, damping: 34 }} />
                    )}
                    <span className="relative">{s.nav}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <div className="min-w-0 flex-1 truncate text-center text-[0.88rem] text-silver min-[1240px]:hidden">
            {SECTIONS[idx]?.title}
          </div>

          <span className="hidden shrink-0 whitespace-nowrap text-[0.82rem] tabular-nums text-mist sm:inline" aria-label={`Section ${idx + 1} of ${SECTIONS.length}`}>
            {idx + 1} of {SECTIONS.length}
          </span>
          <div className="hidden min-[1240px]:block">
            <LevelSwitch id="nav" />
          </div>
          <button type="button" className="iconbtn" aria-pressed={on} aria-label={on ? 'Turn sound off' : 'Turn sound on'} title={on ? 'Sound is on' : 'Sound is off'} onClick={setSound}>
            {on ? <Icon.sound /> : <Icon.mute />}
          </button>
          {canFull && (
            <button type="button" className="iconbtn max-[640px]:!hidden" aria-label="Full screen" title="Full screen" onClick={toggleFull}>
              <Icon.full />
            </button>
          )}
          <button type="button" className="iconbtn max-[640px]:!hidden" aria-label="Restart experience" title="Restart experience" onClick={restartExperience}>
            <Icon.restart />
          </button>
          <button type="button" className="iconbtn min-[1240px]:!hidden" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
            <Icon.menu />
          </button>
          <div className="absolute inset-x-0 bottom-0 h-[2px]" aria-hidden="true" style={{ clipPath: 'inset(0 var(--sp, 100%) 0 0)', background: 'linear-gradient(90deg,#BFCAD6 2%,#00E5FF 14%,#008CFF 42%,#FFE600 60%,#00FFAB 92%)' }} />
        </div>
      </motion.header>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-night/95 px-[var(--gutter)] pb-8 pt-4 backdrop-blur-xl"
            data-lenis-prevent
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div className="flex items-center justify-between">
              <LevelSwitch id="menu" />
              <button type="button" className="iconbtn" aria-label="Close menu" autoFocus onClick={() => setOpen(false)}>
                <Icon.close />
              </button>
            </div>
            <ul className="mt-5 grow">
              {SECTIONS.map((s, i) => (
                <motion.li key={s.id} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i }}>
                  <button type="button" onClick={() => go(s.id)} className={`display w-full py-[0.36em] text-left text-[clamp(1.35rem,6vw,2.1rem)] ${active === s.id ? 'text-white' : 'text-mist'}`}>
                    <span className="mr-3 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: s.accent, opacity: active === s.id ? 1 : 0.35 }} />
                    {s.title}
                  </button>
                </motion.li>
              ))}
            </ul>
            <div className="mt-6 flex flex-wrap gap-2">
              {canFull && (
                <button type="button" className="chip" onClick={toggleFull}>
                  <Icon.full /> Full screen
                </button>
              )}
              <button
                type="button"
                className="chip"
                onClick={() => {
                  setOpen(false)
                  restartExperience()
                }}
              >
                <Icon.restart /> Restart experience
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
