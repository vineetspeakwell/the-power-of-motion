import { useRef, useState } from 'react'
import { FORM } from '@/content/sections'
import { BUILDINGS } from '@/core/city'
import { engine, gsap } from '@/core/engine'
import { energy, num, power } from '@/core/format'
import { clamp01, ease, smooth } from '@/core/physics'
import { sound } from '@/core/audio'
import { ui, useUI } from '@/core/store'
import { views } from '@/core/views'
import { CertificateDialog } from '@/ui/Certificate'
import { Button, Section, Track, useTick } from '@/ui/kit'
import { takeControl } from './Hero'
import { showTurbine } from './Types'

const WORDS = ['You', 'Generated', 'More', 'Than', 'Electricity.', 'You', 'Discovered', 'How', 'the', 'World', 'Works.']

const STATS: { label: string; get: () => [number, (n: number) => [string, string]] }[] = [
  { label: 'Energy generated', get: () => [ui().energyKWh, (n) => energy(n)] },
  { label: 'Highest power', get: () => [ui().peakKW, (n) => power(n)] },
  { label: 'Buildings illuminated', get: () => [ui().buildings, (n) => [num(n), `of ${BUILDINGS}`]] },
  { label: 'Experiments completed', get: () => [ui().experiments.length, (n) => [num(n), 'of 7']] },
  { label: 'Challenges completed', get: () => [ui().challenges.length, (n) => [num(n), 'of 3']] },
  { label: 'Knowledge score', get: () => (ui().quizScore === null ? [0, () => ['Quiz', 'not taken yet']] : [ui().quizScore!, (n) => [num(n), 'of 10']]) },
]

/** The camera leaves the town, crosses the valley and comes back to the first turbine at sunrise. */
let flight: gsap.core.Tween | null = null
function flyHome(then: () => void) {
  if (flight) return
  const H = views.hero
  engine.lenis?.stop()
  flight = gsap.to(H, {
    fly: 1,
    duration: ui().reduced ? 0.4 : 5.2 * (1 - H.fly * 0.6),
    ease: 'power2.inOut',
    onComplete() {
      flight = null
      engine.lenis?.start()
      engine.scrollTo(0, true)
      // One frame later the opening shot has taken over from the same position
      requestAnimationFrame(() => {
        H.fly = 0
        then()
      })
    },
  })
}

export function Finale() {
  const webgl = useUI((s) => s.webgl)
  const score = useUI((s) => s.quizScore)
  const [cert, setCert] = useState(false)
  const words = useRef<(HTMLSpanElement | null)[]>([])
  const head = useRef<HTMLDivElement>(null)
  const veil = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const vals = useRef<(HTMLSpanElement | null)[]>([])
  const units = useRef<(HTMLSpanElement | null)[]>([])
  const cur = useRef(STATS.map(() => 0))
  const host = useTick((_t, dt) => {
    const t = engine.track('finale')
    const busy = !!flight
    // Scrolling on from the statistics flies the camera home
    if (!busy) views.hero.fly = t.cover > 0.5 ? smooth(0.8, 0.99, t.p) : 0
    const fly = views.hero.fly
    const p = t.p
    words.current.forEach((w, i) => {
      if (!w) return
      const a = smooth(0, 1, clamp01((p + t.enter * 0.05 - 0.03 - i * 0.022) / 0.06))
      w.style.opacity = String(a)
      w.style.transform = `translateY(${((1 - a) * 0.5).toFixed(3)}em)`
      w.style.filter = a < 0.99 ? `blur(${((1 - a) * 12).toFixed(1)}px)` : 'none'
    })
    const up = smooth(0.4, 0.52, p)
    const show = smooth(0.46, 0.56, p) * (1 - smooth(0.02, 0.2, fly))
    if (veil.current) veil.current.style.opacity = String(1 - smooth(0.02, 0.3, fly))
    if (head.current) {
      head.current.style.transform = `translateY(${(-4 - up * 14).toFixed(2)}vh) scale(${(1 - up * 0.36).toFixed(3)})`
      // On a phone the numbers need the room
      head.current.style.opacity = String((1 - smooth(0.02, 0.24, fly)) * (engine.vw < 640 ? 1 - up : 1))
    }
    if (panel.current) {
      panel.current.style.opacity = String(show)
      panel.current.style.visibility = show < 0.02 ? 'hidden' : 'visible'
      panel.current.style.transform = `translateY(${((1 - show) * 34).toFixed(1)}px)`
    }
    if (end.current) {
      const e = smooth(0.84, 0.97, fly) * (busy ? 0 : 1)
      end.current.style.opacity = String(e)
      end.current.style.visibility = e < 0.02 ? 'hidden' : 'visible'
    }
    STATS.forEach((s, i) => {
      const [goal, fmt] = s.get()
      const c = cur.current
      const k = smooth(0.48 + i * 0.012, 0.52 + i * 0.012, p) > 0.4 ? 1 : 0
      c[i]! += (goal * k - c[i]!) * ease(dt, ui().reduced ? 0.01 : 0.35)
      if (Math.abs(goal * k - c[i]!) < Math.max(0.004, goal * 0.002)) c[i] = goal * k
      const whole = i >= 2
      const [a, b] = fmt(whole ? Math.round(c[i]!) : c[i]!)
      if (vals.current[i] && vals.current[i]!.textContent !== a) vals.current[i]!.textContent = a
      if (units.current[i] && units.current[i]!.textContent !== b) units.current[i]!.textContent = b
    })
  })
  const again = () => {
    sound.success()
    if (webgl) flyHome(() => takeControl('circle'))
    else takeControl('circle')
  }
  return (
    <Section id="finale" label="The whole journey" accent={FORM.delivered}>
      <Track id="finale" stage="world" vh={520}>
        <div ref={host} className="absolute inset-0">
          <div ref={veil} className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_46%,rgb(5_8_16/0.8),rgb(5_8_16/0.5)_38%,transparent_70%)]" />
          <div ref={head} className="wrap pointer-events-none absolute inset-0 grid origin-center place-content-center text-center">
            <h2 className="display text-[clamp(2.6rem,7vw,7.4rem)] max-sm:text-[2.7rem]" aria-label={WORDS.join(' ')}>
              {WORDS.map((w, i) => (
                <span key={i} aria-hidden="true">
                  <span ref={(n) => void (words.current[i] = n)} className="inline-block opacity-0">
                    {w}
                  </span>
                  {i === 4 ? <br /> : ' '}
                </span>
              ))}
            </h2>
          </div>
          <div ref={panel} className="wrap invisible absolute inset-x-0 bottom-[clamp(70px,10vh,120px)] opacity-0 max-sm:bottom-[84px]">
            <div className="pointer-events-none absolute -inset-x-[10vw] -bottom-[14vh] -top-16 -z-10 bg-[linear-gradient(0deg,rgb(5_8_16/0.2),rgb(5_8_16/0.5)_34%,rgb(5_8_16/0.82)_56%,rgb(5_8_16/0.7)_72%,transparent)]" />
            <dl className="mx-auto grid max-w-[1180px] grid-cols-6 gap-x-6 gap-y-6 max-lg:grid-cols-3 max-sm:grid-cols-2 max-sm:gap-y-3.5">
              {STATS.map((s, i) => (
                <div key={s.label} className="border-t border-white/30 pt-3">
                  <dt className="text-[0.88rem] leading-tight text-silver">{s.label}</dt>
                  <dd className="m-0 mt-1.5 whitespace-nowrap text-[clamp(1.5rem,2.1vw,2.1rem)] leading-none">
                    <span ref={(n) => void (vals.current[i] = n)} className="num text-yellow" />
                    <span ref={(n) => void (units.current[i] = n)} className="unit !text-[0.42em]" />
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-[clamp(24px,4.4vh,44px)] flex flex-wrap justify-center gap-3 max-sm:grid max-sm:grid-cols-1 max-sm:gap-2">
              <Button kind="go" cursor="generate" onClick={again}>
                Generate Again
              </Button>
              <Button cursor="explore" onClick={() => engine.goTo('anatomy')}>
                Explore the Turbine
              </Button>
              <Button cursor="explore" onClick={() => showTurbine(1)}>
                Try Another Energy Source
              </Button>
              <Button cursor="power" onClick={() => (score === null ? engine.goTo('quiz') : setCert(true))}>
                {score === null ? 'Take the quiz for your certificate' : 'Download My Certificate'}
              </Button>
            </div>
          </div>
          <div ref={end} className="wrap invisible absolute inset-x-0 bottom-[14vh] text-center opacity-0">
            <p className="display d3">The wind is still blowing.</p>
            <div className="mt-6">
              <Button kind="go" cursor="generate" onClick={again}>
                Generate Again
              </Button>
            </div>
          </div>
        </div>
      </Track>
      <CertificateDialog open={cert} onClose={() => setCert(false)} />
    </Section>
  )
}
