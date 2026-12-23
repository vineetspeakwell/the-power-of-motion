import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { engine, gsap } from '@/core/engine'
import { energy, num, power } from '@/core/format'
import { clamp, ease, homeKW, REF, smooth } from '@/core/physics'
import { pointer } from '@/core/pointer'
import { rotor } from '@/core/rotorControl'
import { sim } from '@/core/sim'
import { ui, useUI, type ControlMode } from '@/core/store'
import { views } from '@/core/views'
import { haptic, RotorZone } from '@/ui/RotorZone'
import { Icon } from '@/ui/icons'
import { Button, Choice, Eng, Headline, Hold, Live, Readout, Section, Slider, Toggle, Track, useTick } from '@/ui/kit'
import { FORM } from '@/content/sections'

const MODES: { id: ControlMode; label: string; short: string; text: string }[] = [
  { id: 'auto', label: 'Automatic Wind', short: 'Wind', text: 'The wind model is in charge. Set a wind speed and watch how the machine answers.' },
  { id: 'circle', label: 'Mouse-Controlled Rotation', short: 'Circle', text: 'Move in circles around the hub. The rotor takes up your direction and speed, like a heavy flywheel.' },
  { id: 'drag', label: 'Click and Drag', short: 'Drag', text: 'Take hold of a blade, pull it round and let go. It carries on with the momentum you gave it.' },
  { id: 'wind', label: 'Create Wind', short: 'Make wind', text: 'Sweep across the scene. Faster sweeps make stronger wind, and the rotor responds to it.' },
]

/** Start generating from anywhere on the page. */
export function takeControl(mode: ControlMode = 'circle') {
  engine.scrollTo(0)
  rotor.explicit = true
  sim.setMode(mode)
  ui().set({ focus: true })
}

const CHAIN: { t: string; s: string; c: string; id: string }[] = [
  { t: 'Natural energy', s: 'Moving air carries kinetic energy.', c: FORM.air, id: 'aero' },
  { t: 'Turbine rotation', s: 'Blades turn that push into spin.', c: FORM.motion, id: 'anatomy' },
  { t: 'Mechanical energy', s: 'A steel shaft carries the torque.', c: FORM.motion, id: 'drivetrain' },
  { t: 'Generator rotation', s: 'Gears raise the speed.', c: FORM.motion, id: 'drivetrain' },
  { t: 'Electromagnetic induction', s: 'Moving magnets push charge.', c: FORM.magnetism, id: 'generator' },
  { t: 'Electrical energy', s: 'Current flows when a circuit is connected.', c: FORM.electricity, id: 'simulator' },
  { t: 'Transformer', s: 'Voltage goes up so losses go down.', c: FORM.electricity, id: 'grid' },
  { t: 'Transmission lines', s: 'Power crosses the country in milliseconds.', c: FORM.electricity, id: 'grid' },
  { t: 'Homes and cities', s: 'You flip a switch.', c: FORM.delivered, id: 'city' },
]

function Meter() {
  const manual = useUI((s) => s.mode === 'circle' || s.mode === 'drag')
  const basis = useUI((s) => s.homeBasis)
  const cells = [
    { l: manual ? 'Equivalent wind' : 'Wind speed', g: () => num(sim.wind, 1), u: 'm/s' },
    { l: 'Rotor speed', g: () => num(Math.abs(sim.rpm), 1), u: 'rpm' },
    { l: 'Power output', g: () => num(sim.elec), u: 'kW', hot: true },
    { l: 'Energy generated', g: () => energy(sim.energyKWh)[0], u: 'kWh' },
    { l: 'Homes supplied', g: () => num(sim.elec / homeKW(basis)), u: '' },
  ]
  const bar = useRef<HTMLDivElement>(null)
  const host = useTick(() => bar.current?.style.setProperty('transform', `scaleX(${sim.level})`))
  return (
    <div ref={host} className="glass pointer-events-auto relative grid grid-cols-3 gap-y-3 overflow-clip px-1 py-3 sm:grid-cols-5" role="group" aria-label="Live measurements">
      {cells.map((c, i) => (
        <Readout key={c.l + i} label={c.l} get={c.g} unit={c.u} className={`px-3 sm:px-5 ${i ? 'sm:border-l sm:border-[var(--line)]' : ''} ${c.hot ? '[&_.num]:text-yellow' : ''} ${i === 0 ? 'max-sm:order-2' : i === 2 ? 'max-sm:order-1' : 'max-sm:order-3'} ${i === 3 ? 'max-sm:hidden' : ''} ${i === 4 ? 'max-sm:hidden' : ''}`} />
      ))}
      <div ref={bar} className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-yellow" aria-hidden="true" />
    </div>
  )
}

function Console() {
  const mode = useUI((s) => s.mode)
  const [wind, setWind] = useState(sim.windSet)
  const [buzz, setBuzz] = useState(false)
  const info = MODES.find((m) => m.id === mode)!
  const manual = mode === 'circle' || mode === 'drag'
  const canBuzz = typeof navigator.vibrate === 'function' && matchMedia('(pointer: coarse)').matches
  return (
    <div className="glass pointer-events-auto w-full p-4 sm:w-[340px] sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="d4">You have control</h2>
        <button type="button" className="iconbtn -mr-1.5 -mt-1" aria-label="Leave the controls" onClick={() => ui().set({ focus: false })}>
          <Icon.close />
        </button>
      </div>
      <Choice<ControlMode>
        label="Control mode"
        className="mt-3 max-sm:mt-2 max-sm:!grid max-sm:grid-cols-4 max-sm:!gap-1.5 max-sm:[&>button]:!px-1 max-sm:[&>button]:text-[0.84rem]"
        value={mode}
        options={MODES.map((m) => ({ id: m.id, label: m.short, title: m.label }))}
        onChange={(m) => {
          rotor.explicit = true
          sim.setMode(m)
        }}
      />
      <p className="small mt-3 max-sm:hidden">
        <strong className="font-semibold text-white">{info.label}.</strong> {info.text}
      </p>
      {mode === 'auto' && (
        <div className="mt-3">
          <Slider label="Wind speed" value={wind} min={0} max={30} step={0.5} unit="m/s" show={num(wind, 1)} onChange={(v) => setWind((sim.windSet = v))} note={wind > REF.cutOut ? 'Above 25 m/s the turbine protects itself and stops.' : wind < REF.cutIn ? 'Below 3 m/s there is too little power to run.' : undefined} />
        </div>
      )}
      {manual && (
        <div className="mt-3 flex flex-wrap gap-2 max-sm:mt-2">
          <Hold label="Push the rotor anticlockwise" onHold={() => sim.push(-1, 0.34)}>
            <Icon.ccw /> <span className="max-sm:hidden">Push</span>
          </Hold>
          <Hold label="Push the rotor clockwise" onHold={() => sim.push(1, 0.34)}>
            <span className="max-sm:hidden">Push</span> <Icon.cw />
          </Hold>
          <Hold label="Slow the rotor down" onHold={() => sim.stop()}>
            Slow
          </Hold>
          {canBuzz && (
            <Toggle
              on={buzz}
              onChange={(v) => {
                haptic.on = v
                setBuzz(v)
              }}
            >
              Vibration
            </Toggle>
          )}
        </div>
      )}
      <div className="rule mt-4 pt-3 max-sm:hidden">
        <p className="small">
          {manual ? (
            <>
              This is a demonstration. Your hand stands in for the push of the wind; energy comes from whatever turns the shaft, never from the rotation itself.{' '}
              <Eng>
                At this power the real shaft would need <Live get={() => num(sim.op.torque)} className="num text-white" /> kN·m of torque. Output is modelled as P ∝ n³, held at 500 kW.
              </Eng>
            </>
          ) : (
            <>
              Realistic simulation of one illustrative 500 kW turbine with 20 m blades. It starts at 3 m/s, reaches full power at 12 m/s and stops above 25 m/s.
            </>
          )}
        </p>
      </div>
    </div>
  )
}

function Status() {
  return (
    <div className="pointer-events-none text-right">
      <div className="num text-[clamp(3rem,6.4vw,6rem)] leading-[0.9] text-yellow">
        <Live get={() => power(sim.elec)[0]} className="" />
        <span className="unit !text-[0.3em]">
          <Live get={() => power(sim.elec)[1]} className="" />
        </span>
      </div>
      <p className="mt-2 text-silver">
        <Live get={() => sim.status} className="" />
      </p>
    </div>
  )
}

export function Hero() {
  const focus = useUI((s) => s.focus)
  const ready = useUI((s) => s.ready)
  const cover = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const word = useRef<HTMLSpanElement>(null)
  const steps = useRef<(HTMLLIElement | null)[]>([])
  const fill = useRef<HTMLDivElement>(null)
  const shown = useRef(0)

  const host = useTick((_t, dt) => {
    const p = engine.track('hero').p
    if (ui().focus && p > 0.16) ui().set({ focus: false })
    const f = views.hero.focus
    const out = smooth(0.06, 0.26, p)
    if (cover.current) {
      const a = clamp(1 - out - f * 1.6, 0, 1)
      cover.current.style.opacity = String(a)
      cover.current.style.transform = `translate3d(${(-f * 60 + pointer.sx * -8).toFixed(1)}px,${(-out * 90 + pointer.sy * 5).toFixed(1)}px,0)`
      cover.current.style.visibility = a < 0.01 ? 'hidden' : 'visible'
    }
    if (strip.current) {
      const a = clamp(1 - smooth(0.2, 0.36, p), 0, 1)
      strip.current.style.opacity = String(a)
      strip.current.style.visibility = a < 0.01 ? 'hidden' : 'visible'
    }
    // The headline word is lit by whatever the turbine is producing right now.
    shown.current += (sim.level - shown.current) * ease(dt, 0.12)
    const crackle = shown.current > 0.05 ? (Math.random() - 0.5) * 0.12 * shown.current : 0
    word.current?.style.setProperty('--power', (shown.current + crackle).toFixed(3))

    const q = clamp((p - 0.36) / 0.56, 0, 1)
    if (list.current) {
      const a = smooth(0.3, 0.42, p)
      list.current.style.opacity = String(a)
      list.current.style.visibility = a < 0.01 ? 'hidden' : 'visible'
    }
    if (fill.current) fill.current.style.transform = `scaleY(${q})`
    steps.current.forEach((el, i) => {
      if (!el) return
      const on = q >= (i + 0.35) / CHAIN.length
      if (el.dataset.on !== String(on)) el.dataset.on = String(on)
    })
  })

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && ui().focus && ui().set({ focus: false })
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [])

  // Once, after the opening, nudge the rotor so the scene is alive on arrival.
  useEffect(() => {
    if (!ready || ui().reduced) return
    const x = { v: sim.windSet }
    const tw = gsap.fromTo(x, { v: 9.5 }, { v: 7.5, duration: 6, ease: 'sine.inOut', onUpdate: () => sim.mode === 'auto' && !rotor.explicit && (sim.windSet = x.v) })
    return () => void tw.kill()
  }, [ready])

  return (
    <Section id="overview" label="From motion to electricity" accent={FORM.motion}>
      <Track id="hero" stage="world" vh={330}>
        <div ref={host} className="absolute inset-0">
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgb(5_8_16/0.62),rgb(5_8_16/0.2)_42%,transparent_62%)] max-sm:bg-[linear-gradient(0deg,rgb(5_8_16/0.86),rgb(5_8_16/0.5)_48%,transparent_66%)]" />
          <RotorZone hub="hub" tip="tip" lock={focus} />

          <div ref={cover} className="wrap pointer-events-none absolute inset-x-0 bottom-[clamp(128px,17.5vh,190px)] max-sm:bottom-[104px]">
            <Headline as="h1" className="display text-[clamp(2.9rem,6.7vw,7rem)]" delay={0.7}>
              From Motion
              <br />
              to{' '}
              <span ref={word} className="electric">
                Electricity.
              </span>
            </Headline>
            <p className="lead mt-5 !max-w-[31em] max-sm:mt-3 max-sm:text-[1rem]">
              Every light you switch on begins with a transformation of energy. Take control of a turbine and discover how motion becomes electricity.
            </p>
            <div className="pointer-events-auto mt-7 flex flex-wrap gap-3 max-sm:mt-4">
              <Button kind="go" cursor="generate" onClick={() => takeControl('circle')}>
                Start Generating
              </Button>
              <Button cursor="explore" onClick={() => engine.goTo('anatomy')}>
                Explore Inside
              </Button>
            </div>
          </div>

          <div className="wrap pointer-events-none absolute inset-x-0 bottom-[118px] top-[92px] flex items-start justify-between gap-6 max-sm:bottom-[96px] max-sm:items-end">
            <AnimatePresence>
              {focus && (
                <motion.div key="c" className="max-sm:w-full" initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.15 }}>
                  <Console />
                </motion.div>
              )}
              {focus && (
                <motion.div key="s" className="self-end max-sm:hidden" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 30 }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.25 }}>
                  <Status />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div ref={strip} className="wrap pointer-events-none absolute inset-x-0 bottom-5 pr-[calc(var(--gutter)+150px)] max-sm:bottom-3 max-sm:pr-[calc(var(--gutter)+44px)]">
            <Meter />
          </div>

          {/* The journey, one step per stretch of scroll */}
          <div ref={list} className="wrap invisible absolute inset-0 flex items-center opacity-0">
            <div className="grid w-full items-center gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,34rem)_1fr]">
              <div className="max-lg:rounded-2xl max-lg:bg-night/55 max-lg:p-5 max-lg:backdrop-blur-sm">
                <p className="display text-[clamp(1.55rem,2.7vw,2.6rem)] leading-[1.06]">Discover how the invisible forces of nature become the electricity that powers our world.</p>
                <ol className="relative mt-7 max-lg:mt-4">
                  <div className="absolute bottom-3 left-[7px] top-3 w-px bg-silver/25" aria-hidden="true" />
                  <div ref={fill} className="absolute bottom-3 left-[6px] top-3 w-[3px] origin-top scale-y-0 rounded" aria-hidden="true" style={{ background: `linear-gradient(${FORM.air},${FORM.motion} 22%,${FORM.magnetism} 50%,${FORM.electricity} 66%,${FORM.delivered})` }} />
                  {CHAIN.map((c, i) => (
                    <li key={c.t} ref={(el) => void (steps.current[i] = el)} data-on="false" className="group relative">
                      <button type="button" data-cursor="explore" onClick={() => engine.goTo(c.id)} className="flex w-full items-baseline gap-4 py-[0.42rem] pl-9 text-left opacity-45 transition-opacity duration-500 group-data-[on=true]:opacity-100 max-lg:py-1">
                        <span className="absolute left-0 top-[0.85rem] h-[15px] w-[15px] rounded-full border-2 bg-night transition-shadow duration-500 group-data-[on=true]:shadow-[0_0_18px_2px_var(--c)] max-lg:top-[0.55rem]" style={{ borderColor: c.c, ['--c' as string]: c.c }} />
                        <span className="font-display whitespace-nowrap text-[1.12rem] font-medium tracking-[-0.02em]">{c.t}</span>
                        <span className="small max-sm:hidden">{c.s}</span>
                      </button>
                    </li>
                  ))}
                </ol>
                <div className="mt-6 flex flex-wrap gap-3 max-lg:mt-4">
                  <Button kind="go" cursor="generate" onClick={() => takeControl('circle')}>
                    Generate Electricity
                  </Button>
                  <Button cursor="explore" onClick={() => engine.goTo('anatomy')}>
                    Explore the Science
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Track>
    </Section>
  )
}
