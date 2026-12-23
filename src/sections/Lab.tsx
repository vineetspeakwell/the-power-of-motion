import { lazy, Suspense, useRef, useState, type ComponentType, type LazyExoticComponent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { FORM } from '@/content/sections'
import { sound } from '@/core/audio'
import { useUI } from '@/core/store'
import type { LabProps } from '@/lab/shared'
import { Icon } from '@/ui/icons'
import { Headline, Section } from '@/ui/kit'

interface Exp {
  id: string
  name: string
  line: string
  C: LazyExoticComponent<ComponentType<LabProps>>
}
export const EXPERIMENTS: Exp[] = [
  { id: 'spin', name: 'Spin to light', line: 'Turn a crank. Light a bulb.', C: lazy(() => import('@/lab/Spin')) },
  { id: 'magnet', name: 'Magnet and coil', line: 'The discovery of 1831, by hand.', C: lazy(() => import('@/lab/Magnet')) },
  { id: 'blades', name: 'Bigger blades', line: 'Twice as long. How much more?', C: lazy(() => import('@/lab/Blades')) },
  { id: 'wind', name: 'Wind speed challenge', line: 'Hit the target. Hold it there.', C: lazy(() => import('@/lab/Wind')) },
  { id: 'circuit', name: 'Connect the circuit', line: 'Three wires and a switch.', C: lazy(() => import('@/lab/Circuit')) },
  { id: 'losses', name: 'Energy losses', line: 'Find where the power goes.', C: lazy(() => import('@/lab/Losses')) },
  { id: 'build', name: 'Build a turbine', line: 'Six parts, one right order.', C: lazy(() => import('@/lab/Build')) },
]

export function Lab() {
  const [i, setI] = useState(0)
  const done = useUI((s) => s.experiments)
  const complete = useUI((s) => s.completeExperiment)
  const bench = useRef<HTMLDivElement>(null)
  const E = EXPERIMENTS[i]!
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const pick = (n: number) => {
    sound.click(560 + n * 60)
    setI(n)
    const el = tabs.current[n]
    const row = el?.parentElement
    if (el && row) row.scrollTo({ left: el.offsetLeft - (row.clientWidth - el.clientWidth) / 2, behavior: 'smooth' })
  }
  const next = EXPERIMENTS.findIndex((e) => !done.includes(e.id))
  return (
    <Section id="lab" label="Interactive energy lab" accent={FORM.electricity} className="solid">
      <style>{`@keyframes lab-in{from{opacity:0;transform:translateY(12px)}}`}</style>
      <div className="wrap min-h-[100svh] pb-[clamp(80px,12vh,150px)] pt-[clamp(90px,14vh,170px)]">
        <div className="flex flex-wrap items-end justify-between gap-x-14 gap-y-5">
          <Headline className="display d1">Energy lab</Headline>
          <p className="lead !max-w-[23em] pb-2">
            Seven short experiments. Nothing here can break, so try the wrong thing first. <span className="whitespace-nowrap text-white">{done.length} of 7 done.</span>
          </p>
        </div>

        {/* Row of drawers: the open one shows its experiment on the bench below */}
        <div role="tablist" aria-label="Experiments" className="nobar relative mt-[clamp(28px,5vh,56px)] flex overflow-x-auto max-lg:-mx-[var(--gutter)] max-lg:px-[var(--gutter)]">
          {EXPERIMENTS.map((e, n) => {
            const on = n === i
            const ok = done.includes(e.id)
            return (
              <button
                key={e.id}
                ref={(b) => void (tabs.current[n] = b)}
                type="button"
                role="tab"
                aria-selected={on}
                aria-controls="lab-bench"
                data-cursor="explore"
                onClick={() => pick(n)}
                className={`relative flex min-w-[9.6rem] flex-1 flex-col justify-start border-t-2 px-3 pb-4 pt-3 text-left transition-colors ${on ? 'border-yellow bg-[#0a1a2e]' : 'border-[var(--line)] hover:border-silver/60 hover:bg-silver/[0.04]'}`}
              >
                <span className="flex items-center gap-2 text-[0.98rem] font-medium leading-tight">
                  {e.name}
                  {ok && (
                    <span className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-green text-night [&_svg]:h-3 [&_svg]:w-3">
                      <Icon.check />
                      <span className="sr-only">done</span>
                    </span>
                  )}
                </span>
                <span className={`mt-1 block text-[0.83rem] leading-snug ${on ? 'text-silver' : 'text-mist'}`}>{e.line}</span>
              </button>
            )
          })}
        </div>
        <div
          ref={bench}
          id="lab-bench"
          role="tabpanel"
          aria-label={E.name}
          className="relative overflow-clip rounded-b-[26px] border border-t-0 border-[var(--line)] bg-[#0a1a2e] max-lg:-mx-[calc(var(--gutter)-8px)]"
          style={{ backgroundImage: 'radial-gradient(circle at center, rgb(191 202 214 / 0.13) 1.2px, transparent 1.7px)', backgroundSize: '30px 30px' }}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={E.id} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.28 }}>
              <Suspense fallback={<div className="min-h-[560px]" />}>
                <E.C
                  done={done.includes(E.id)}
                  onDone={() => {
                    complete(E.id)
                    sound.success()
                  }}
                />
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <p className="small" role="status">
            {done.length === 7 ? 'All seven done. You have run the whole laboratory.' : done.includes(E.id) ? `${E.name} is complete.` : ''}
          </p>
          {next >= 0 && done.includes(E.id) && (
            <button type="button" className="btn btn-go btn-sm" data-cursor="explore" onClick={() => pick(next)}>
              Next: {EXPERIMENTS[next]!.name}
            </button>
          )}
        </div>
      </div>
    </Section>
  )
}
