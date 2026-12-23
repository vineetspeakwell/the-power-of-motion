import { lazy, Suspense, useEffect } from 'react'
import { MotionConfig } from 'motion/react'
import { skipBoot, useBoot } from '@/core/boot'
import { engine } from '@/core/engine'
import { initPointer, tickPointer } from '@/core/pointer'
import { rotor } from '@/core/rotorControl'
import { saveStats, sim } from '@/core/sim'
import { sound } from '@/core/audio'
import { ui, useUI } from '@/core/store'
import { Cursor } from '@/ui/Cursor'
import { Guide, GuideButton } from '@/ui/Guide'
import { Loader } from '@/ui/Loader'
import { Nav } from '@/ui/Nav'
import { Hero } from '@/sections/Hero'
import { Anatomy } from '@/sections/Anatomy'
import { Exploded } from '@/sections/Exploded'
import { Aero } from '@/sections/Aero'
import { Drivetrain } from '@/sections/Drivetrain'
import { Generator } from '@/sections/Generator'
import { Simulator } from '@/sections/Simulator'
import { Types } from '@/sections/Types'
import { Grid } from '@/sections/Grid'
import { City } from '@/sections/City'
import { Lab } from '@/sections/Lab'
import { Quiz } from '@/sections/Quiz'
import { Finale } from '@/sections/Finale'
import { Sources } from '@/sections/Sources'

const Stage = lazy(() => import('@/three/Stage'))
const Flat = lazy(() => import('@/ui/Flat').then((m) => ({ default: m.Flat })))

let started = false
function start() {
  if (started) return
  started = true
  initPointer()
  rotor.init()
  engine.start(!ui().reduced && matchMedia('(hover: hover)').matches)
  engine.add(tickPointer, -30)
  engine.add((t, dt) => rotor.tick(t, dt), -20)
  engine.add((t, dt) => {
    if (ui().paused) return
    sim.step(t, dt)
    saveStats(dt)
  }, -10)
  engine.add(() => sound.tick(), 70)
}

export function App() {
  const webgl = useUI((s) => s.webgl)
  const reduced = useUI((s) => s.reduced)
  const paused = useUI((s) => s.paused)

  useEffect(() => {
    start()
    const boot = useBoot.getState().set
    const wait = Promise.all(['500 40px "Space Grotesk"', '500 16px Inter', '500 16px "JetBrains Mono"'].map((f) => document.fonts.load(f)))
    void Promise.race([wait, new Promise((r) => setTimeout(r, 4000))]).then(() => boot('fonts', 1, 'Starting the engine'))
  }, [])
  useEffect(() => {
    if (!webgl) skipBoot(['engine', 'world', 'build', 'compile'])
  }, [webgl])
  useEffect(() => {
    document.documentElement.dataset.paused = String(paused)
  }, [paused])

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <a href="#anatomy" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-night">
        Skip to the content
      </a>
      <Suspense fallback={null}>{webgl ? <Stage /> : <Flat />}</Suspense>
      <Nav />
      <main className="relative z-[1]">
        <Hero />
        <Anatomy />
        <Exploded />
        <Aero />
        <Drivetrain />
        <Generator />
        <Simulator />
        <Types />
        <Grid />
        <City />
        <Lab />
        <Quiz />
        <Finale />
        <Sources />
      </main>
      <GuideButton />
      <Guide />
      <Loader />
      <Cursor />
    </MotionConfig>
  )
}
