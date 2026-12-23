import { useMemo, useState } from 'react'
import { GLOSSARY, SOURCES } from '@/content/glossary'
import { FORM } from '@/content/sections'
import { engine } from '@/core/engine'
import { restartExperience } from '@/ui/Nav'
import { Button, Headline, Section } from '@/ui/kit'

export function Sources() {
  const [f, setF] = useState('')
  const list = useMemo(() => {
    const q = f.trim().toLowerCase()
    return q ? GLOSSARY.filter(([a, b]) => a.toLowerCase().includes(q) || b.toLowerCase().includes(q)) : GLOSSARY
  }, [f])
  return (
    <Section id="sources" label="Glossary and sources" accent={FORM.air} className="solid">
      <div className="wrap pb-10 pt-[clamp(90px,15vh,190px)]">
        <div className="grid gap-x-16 gap-y-8 lg:grid-cols-[0.8fr_1.5fr]">
          <div>
            <div className="lg:sticky lg:top-[110px]">
              <Headline className="display d2 max-w-[7em]">Words worth knowing.</Headline>
              <label htmlFor="find-word" className="mt-8 block text-[0.92rem] font-medium text-silver">
                Find a word
              </label>
              <input id="find-word" type="search" value={f} onChange={(e) => setF(e.target.value)} placeholder="Try torque" className="mt-1.5 h-[50px] w-full max-w-[21rem] rounded-xl border border-silver/35 bg-transparent px-4 outline-none transition-colors placeholder:text-mist/70 focus:border-cyan" />
              <p className="small mt-2" role="status">
                {f && (list.length ? `${list.length} ${list.length === 1 ? 'word' : 'words'} found` : 'No match. Try a shorter word.')}
              </p>
            </div>
          </div>
          <dl className="gap-x-12 sm:columns-2">
            {list.map(([a, b]) => (
              <div key={a} className="mb-6 break-inside-avoid">
                <dt className="font-display text-[1.12rem] font-medium tracking-[-0.015em]">{a}</dt>
                <dd className="m-0 mt-1 leading-relaxed text-mist">{b}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-[clamp(80px,14vh,160px)] grid gap-x-16 gap-y-8 lg:grid-cols-[0.8fr_1.5fr]">
          <div>
            <h2 className="display d2 max-w-[8em]">Where the facts come from.</h2>
            <p className="body mt-6">The machines on this site are models: simplified, and labelled where they are. The physics behind them, and the figures for real homes and grids, come from these pages.</p>
          </div>
          <ul className="border-t border-[var(--line)]">
            {SOURCES.map((s) => (
              <li key={s.url} className="border-b border-[var(--line)]">
                <a href={s.url} target="_blank" rel="noreferrer noopener" className="group grid gap-x-8 gap-y-0.5 py-3.5 transition-colors hover:bg-silver/[0.05] sm:grid-cols-[1.25fr_1fr]">
                  <span>
                    <span className="font-medium underline decoration-silver/40 underline-offset-4 group-hover:decoration-cyan">{s.title}</span>
                    <span className="block text-[0.9rem] text-mist">{s.who}</span>
                  </span>
                  <span className="text-[0.92rem] leading-snug text-mist sm:pt-0.5">{s.used}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>

        <footer className="mt-[clamp(80px,14vh,160px)] flex flex-wrap items-end justify-between gap-x-12 gap-y-7 border-t border-[var(--line)] pt-8">
          <div>
            <p className="font-display text-[1.35rem] font-medium tracking-[-0.02em]">The Power of Motion</p>
            <p className="small mt-1.5 !max-w-[56ch]">Every model, texture and sound on this site is made in code, in your browser. Progress is saved on this device only.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button small onClick={() => engine.scrollTo(0)}>
              Back to the top
            </Button>
            <Button small onClick={restartExperience}>
              Restart the experience
            </Button>
          </div>
        </footer>
      </div>
    </Section>
  )
}
