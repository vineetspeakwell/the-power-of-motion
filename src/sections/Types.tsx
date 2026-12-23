import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { COMPARE, TURBINES, type TurbineId } from '@/content/turbines'
import { engine } from '@/core/engine'
import { num, power } from '@/core/format'
import { clamp, ease, smooth } from '@/core/physics'
import { plant } from '@/core/plants'
import { sound } from '@/core/audio'
import { views } from '@/core/views'
import { FORM } from '@/content/sections'
import { Eng, Headline, Live, Readout, Section, Slider, Track, useTick } from '@/ui/kit'

const V = views.types

/** Scroll to one of the four exhibits. */
export function showTurbine(i: number) {
  const t = engine.track('types')
  engine.scrollTo(t.top + (t.height - engine.vh) * ((i + 0.38) / 3.6))
}

const TEXTURE: Record<TurbineId, CSSProperties> = {
  wind: { backgroundImage: 'repeating-linear-gradient(98deg,#ffffff 0 9px,#a9ddf5 9px 22px,#e9f6ff 22px 58px,#6fb6da 58px 66px,#f5fbff 66px 120px)', backgroundSize: '480px 100%' },
  hydro: { backgroundImage: 'repeating-radial-gradient(ellipse at 50% 160%,#0a6fc2 0 14px,#2ea8ee 14px 26px,#8fe0ff 26px 30px,#1583d6 30px 48px)', backgroundSize: '520px 200%' },
  steam: { backgroundImage: 'radial-gradient(closest-side,#ffffff,#ffffff00),radial-gradient(closest-side,#e8eef4,#ffffff00),linear-gradient(#93a6ba,#c5d1dd)', backgroundSize: '190px 210px,260px 170px,100% 100%' },
  gas: { backgroundImage: 'radial-gradient(closest-side,#fff3b8,#ffe60000),radial-gradient(closest-side,#ffb52e,#ff7a1f00),linear-gradient(0deg,#ffe600,#ff7a1f 80%)', backgroundSize: '120px 240px,170px 200px,100% 100%' },
}

function Intro() {
  return (
    <div className="solid flex min-h-[112svh] flex-col justify-center py-[12vh]">
      <style>{`
        @keyframes tx-x{to{background-position:480px 0}}
        @keyframes tx-w{to{background-position:0 -192px}}
        @keyframes tx-s{to{background-position:60px -210px,-90px -170px,0 0}}
        @keyframes tx-g{to{background-position:0 -240px,40px -200px,0 0}}
        .tx{-webkit-background-clip:text;background-clip:text;color:transparent;animation-timing-function:linear;animation-iteration-count:infinite}
        .tx-wind{animation-name:tx-x;animation-duration:7s}.tx-hydro{animation-name:tx-w;animation-duration:6s}
        .tx-steam{animation-name:tx-s;animation-duration:9s}.tx-gas{animation-name:tx-g;animation-duration:2.6s}
        .group:hover .tx{animation-duration:1.4s}
        @media (prefers-reduced-motion:reduce){.tx{animation:none}}
      `}</style>
      <div className="wrap">
        <Headline className="display d3 max-w-[22em]">Something flows. Blades turn. A magnet spins inside copper. Only the first step changes.</Headline>
        <ul className="mt-[5vh]">
          {TURBINES.map((t, i) => (
            <li key={t.id} className="border-t border-[var(--line)] last:border-b">
              <button type="button" data-cursor="explore" onClick={() => showTurbine(i)} className="group flex w-full items-baseline justify-between gap-6 py-[0.6vh] text-left">
                <span className={`tx tx-${t.id} font-display text-[clamp(3.2rem,min(15.5vh,21vw),11rem)] font-bold leading-[1.04] tracking-[-0.055em] transition-transform duration-500 group-hover:translate-x-3`} style={TEXTURE[t.id]}>
                  {t.word}
                </span>
                <span className="text-right text-[1.02rem] text-silver">{t.hint}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function Tags() {
  const refs = useRef<Record<string, HTMLDivElement | null>>({})
  const host = useTick(() => {
    const cover = engine.track('types').cover
    TURBINES.forEach((t, i) => {
      const a = (1 - smooth(0.12, 0.36, Math.abs(V.x - i))) * smooth(0.75, 0.98, cover)
      for (const [id] of t.tags) {
        const el = refs.current[id]
        if (!el) continue
        const p = views.point('type:' + id)
        const v = p.on ? a : 0
        el.style.opacity = String(v)
        el.style.visibility = v < 0.02 ? 'hidden' : 'visible'
        el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`
      }
    })
  })
  return (
    <div ref={host} className="pointer-events-none absolute inset-0">
      {TURBINES.flatMap((t) =>
        t.tags.map(([id, label]) => (
          <div key={id} ref={(n) => void (refs.current[id] = n)} className="invisible absolute left-0 top-0 opacity-0">
            <span className="absolute -left-[3px] -top-[3px] h-1.5 w-1.5 rounded-full bg-white shadow-[0_0_10px_2px_#00E5FF]" />
            <span className="absolute bottom-1 left-0 h-6 w-px bg-white/50 max-sm:h-3" />
            <span className="absolute bottom-[28px] left-0 -translate-x-1/2 whitespace-nowrap rounded-md bg-night/70 px-2 py-0.5 text-[0.82rem] font-medium backdrop-blur-sm max-sm:bottom-3 max-sm:px-1.5 max-sm:text-[0.72rem]">{label}</span>
          </div>
        )),
      )}
    </div>
  )
}

function Panel({ i }: { i: number }) {
  const t = TURBINES[i]!
  const [s, setS] = useState({ wind: V.wind, pitch: V.pitch, gate: V.gate, head: V.head, heat: V.heat, steam: V.steam, air: V.air, fuel: V.fuel })
  const put = (p: Partial<typeof s>) => {
    Object.assign(V, p)
    setS((o) => ({ ...o, ...p }))
  }
  const pc = (x: number) => Math.round(x * 100)
  return (
    <div>
      <h3 className="display d2 !text-[clamp(2.1rem,4.4vw,4.4rem)] max-lg:!text-[1.8rem]">{t.name}</h3>
      <p className="mt-4 text-[1.02rem] leading-relaxed text-white/85 max-lg:mt-1.5 max-lg:line-clamp-4 max-lg:text-[0.9rem] max-lg:leading-snug">{t.text}</p>
      <Eng>
        <p className="small mt-2 max-lg:hidden">{t.eng}</p>
      </Eng>
      <ol className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.86rem] max-lg:hidden" aria-label="Energy conversions">
        {t.chain.map((c, k) => (
          <li key={c} className="flex items-center gap-2">
            {k > 0 && (
              <svg width="16" height="8" viewBox="0 0 16 8" aria-hidden="true">
                <path d="M0 4h13M10 1l3.5 3L10 7" stroke="#A6B3C5" fill="none" />
              </svg>
            )}
            <span className={k === t.chain.length - 1 ? 'text-yellow' : 'text-silver'}>{c}</span>
          </li>
        ))}
      </ol>
      <div className="mt-6 flex flex-wrap gap-x-9 gap-y-4 max-lg:mt-3 max-lg:gap-x-6">
        <Readout big label="Electrical output" get={() => power(V.out[i]!)[0]} unit={<Live get={() => power(V.out[i]!)[1]} className="" />} className="[&_.num]:text-yellow max-lg:[&_.num]:!text-[1.5rem]" />
        {t.id === 'wind' && <Readout label="Rotor speed" get={() => num(plant.wind.rpm, 1)} unit="rpm" />}
        {t.id === 'wind' && <Readout label="Wind now" get={() => num(V.wind + V.gust, 1)} unit="m/s" />}
        {t.id === 'hydro' && <Readout label="Water flow" get={() => num(plant.hydro.flow, 1)} unit="m³/s" />}
        {t.id === 'steam' && <Readout label="Steam made" get={() => num(plant.steam.made)} unit="kg/s" />}
        {t.id === 'steam' && <Readout label="Boiler pressure" get={() => num(plant.steam.bar)} unit="bar" />}
        {t.id === 'gas' && <Readout label="Gas temperature" get={() => num(plant.gas.t3)} unit="°C" />}
        {t.id === 'gas' && <Readout label="Used by the compressor" get={() => num(plant.gas.comp)} unit="MW" />}
      </div>
      <div className="mt-5 space-y-2 max-lg:mt-2 max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-4 max-lg:space-y-0">
        {t.id === 'wind' && (
          <>
            <Slider label="Wind speed" unit="m/s" min={0} max={28} step={0.5} value={s.wind} show={num(s.wind, 1)} onChange={(v) => put({ wind: v })} accent={FORM.air} />
            <Slider label="Blade pitch" unit="°" min={0} max={35} value={s.pitch} onChange={(v) => put({ pitch: v })} />
          </>
        )}
        {t.id === 'hydro' && (
          <>
            <Slider label="Water gate" unit="% open" min={0} max={100} value={pc(s.gate)} onChange={(v) => put({ gate: v / 100 })} accent="#4cc3f5" />
            <Slider label="Water head" unit="m" min={20} max={120} value={s.head} onChange={(v) => put({ head: v })} accent="#4cc3f5" />
          </>
        )}
        {t.id === 'steam' && (
          <>
            <Slider label="Heat input" unit="MW" min={0} max={100} value={pc(s.heat)} show={num(s.heat * 300)} onChange={(v) => put({ heat: v / 100 })} accent="#ff9a3c" />
            <Slider label="Steam valve" unit="% open" min={0} max={100} value={pc(s.steam)} onChange={(v) => put({ steam: v / 100 })} accent="#ffffff" />
          </>
        )}
        {t.id === 'gas' && (
          <>
            <Slider label="Air flow" unit="kg/s" min={0} max={100} value={pc(s.air)} show={num(40 + s.air * 400)} onChange={(v) => put({ air: v / 100 })} accent="#8fdcff" />
            <Slider label="Fuel flow" unit="kg/s" min={0} max={100} value={pc(s.fuel)} show={num(s.fuel * 10, 1)} onChange={(v) => put({ fuel: v / 100 })} accent="#FFC45A" />
          </>
        )}
      </div>
      {(t.id === 'steam' || t.id === 'gas') && (
        <p className="small mt-3 min-h-[2.8em] max-lg:hidden">
          <Live every={0.4} className="" get={() => (t.id === 'steam' ? plant.steam.note : plant.gas.note)} />
        </p>
      )}
    </div>
  )
}

function Gallery() {
  const [i, setI] = useState(0)
  const drag = useRef<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const host = useTick((_t, dt) => {
    const n = clamp(Math.round(V.x), 0, 3)
    if (n !== i) setI(n)
    const t = engine.track('types')
    if (box.current) box.current.style.opacity = String(smooth(0.55, 0.95, t.cover))
    if (drag.current === null) V.yaw += (0 - V.yaw) * ease(dt, 1.6)
  })
  return (
    <Track id="types" stage="types" vh={560}>
      <div ref={host} className="absolute inset-0">
        <div
          className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
          data-cursor={i === 0 ? 'generate' : 'rotate'}
          onPointerDown={(e) => {
            drag.current = e.clientX
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (drag.current === null) return
            V.yaw = clamp(V.yaw - (e.clientX - drag.current) * 0.006, -0.9, 0.9)
            drag.current = e.clientX
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgb(5_8_16/0.88),rgb(5_8_16/0.55)_30%,transparent_52%)] max-lg:bg-[linear-gradient(0deg,rgb(5_8_16/0.95),rgb(5_8_16/0.72)_50%,transparent_64%)]" />
        <Tags />
        <div ref={box} className="wrap pointer-events-none relative flex h-full flex-col justify-center pb-[70px] pt-[84px] max-lg:justify-end">
          <div role="tablist" aria-label="Turbine types" className="nobar pointer-events-auto absolute left-1/2 top-[86px] flex max-w-full -translate-x-1/2 gap-1.5 overflow-x-auto px-3 lg:left-auto lg:right-[var(--gutter)] lg:translate-x-0">
            {TURBINES.map((t, k) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={k === i}
                onClick={() => {
                  sound.click(620 + k * 80)
                  showTurbine(k)
                }}
                className="chip shrink-0 bg-night/60 backdrop-blur-md"
                data-on={k === i}
              >
                {t.word}
              </button>
            ))}
          </div>
          <div className="pointer-events-auto w-full max-w-[27.5rem] max-lg:max-w-none" role="tabpanel" aria-live="polite">
            <AnimatePresence mode="wait">
              <motion.div key={i} initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}>
                <Panel i={i} />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </Track>
  )
}

function Table() {
  const [on, setOn] = useState<TurbineId[]>(() => (innerWidth < 760 ? ['wind', 'hydro'] : ['wind', 'hydro', 'steam', 'gas']))
  const [row, setRow] = useState<string | null>(null)
  const cols = TURBINES.filter((t) => on.includes(t.id))
  return (
    <div className="solid min-h-[108svh] pb-[clamp(80px,12vh,150px)] pt-[clamp(80px,13vh,160px)]">
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
          <Headline className="display d2 max-w-[11em]">Compare them side by side.</Headline>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Choose which turbines to compare">
            {TURBINES.map((t) => (
              <button
                key={t.id}
                type="button"
                className="chip"
                aria-pressed={on.includes(t.id)}
                onClick={() => {
                  sound.click()
                  setOn((o) => (o.includes(t.id) ? (o.length > 1 ? o.filter((x) => x !== t.id) : o) : [...o, t.id]))
                }}
              >
                {t.word}
              </button>
            ))}
          </div>
        </div>
        <div className="scroll-x mt-9">
          <table className="w-full border-collapse text-left align-top text-[0.97rem] leading-snug" style={{ minWidth: 150 + cols.length * 190 }}>
            <thead>
              <tr>
                <th className="w-[15%] min-w-[120px] pb-4 pr-5">
                  <span className="sr-only">Property</span>
                </th>
                {cols.map((t) => (
                  <th key={t.id} scope="col" className="pb-4 pr-6 font-display text-[1.25rem] font-semibold tracking-[-0.02em]">
                    <span className="mb-3 block h-1 w-14 rounded-full" style={{ background: t.color }} />
                    {t.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody onPointerLeave={() => setRow(null)}>
              {COMPARE.map((r) => (
                <tr key={r.k} onPointerEnter={() => setRow(r.k)} className={`border-t border-[var(--line)] transition-colors ${row === r.k ? 'bg-silver/[0.07]' : ''}`}>
                  <th scope="row" className="py-4 pr-5 align-top font-medium text-silver">
                    {r.k}
                  </th>
                  {cols.map((t) => (
                    <td key={t.id} className={`py-4 pr-6 align-top transition-colors ${row && row !== r.k ? 'text-mist' : 'text-white/90'}`}>
                      {r.v[t.id]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small mt-6">Outputs in the exhibits come from simplified energy balances with typical round numbers. They are for comparing ideas, not for engineering. All heat and combustion here is simulated.</p>
      </div>
    </div>
  )
}

export function Types() {
  useEffect(() => () => void (V.gust = 0), [])
  return (
    <Section id="types" label="Different types of turbines" accent={FORM.motion}>
      <Intro />
      <Gallery />
      <Table />
    </Section>
  )
}
