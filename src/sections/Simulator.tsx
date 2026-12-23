import { useEffect, useMemo, useRef, useState } from 'react'
import { engine } from '@/core/engine'
import { energy, num, power } from '@/core/format'
import { BETZ, clamp, homeKW, HOMES, operate, ratedKW, ratedRPM, REF, sweptArea, windPowerKW } from '@/core/physics'
import { rotor } from '@/core/rotorControl'
import { sim } from '@/core/sim'
import { sound } from '@/core/audio'
import { ui, useUI } from '@/core/store'
import { FORM } from '@/content/sections'
import { LineChart, niceMax } from '@/ui/Chart'
import { Icon } from '@/ui/icons'
import { Eng, Headline, Live, Section, Slider, useTick } from '@/ui/kit'

const PRESETS = [
  { id: 'calm', name: 'Calm Morning', v: 2.2 },
  { id: 'breeze', name: 'Gentle Breeze', v: 6 },
  { id: 'strong', name: 'Strong Wind', v: 10 },
  { id: 'rated', name: 'Rated Operation', v: 13 },
  { id: 'storm', name: 'Severe Storm', v: 29 },
]

/** A run of the plant: simulated hours pass, and energy adds up. */
const run = { hour: 0, kwh: 0, done: false, pts: [[0, 0]] as [number, number][] }
const resetRun = () => Object.assign(run, { hour: 0, kwh: 0, done: false, pts: [[0, 0]] })
const farmKW = () => sim.elec * sim.count

const STATES = [
  { id: 'calm', name: 'Waiting for wind', on: () => !sim.tripped && sim.op.state === 'calm', c: '#BFCAD6' },
  { id: 'gen', name: 'Generating', on: () => !sim.tripped && sim.op.state === 'generating' && sim.restarting <= 0, c: '#00FFAB' },
  { id: 'rated', name: 'At rated power', on: () => !sim.tripped && sim.op.state === 'rated', c: '#FFE600' },
  { id: 'storm', name: 'Storm shutdown', on: () => sim.tripped, c: '#FF6B57' },
  { id: 'restart', name: 'Safe restart', on: () => !sim.tripped && sim.restarting > 0, c: '#00E5FF' },
]

/** Lit tiles, the way control rooms show plant status. */
function Annunciator() {
  const refs = useRef<(HTMLLIElement | null)[]>([])
  const [say, setSay] = useState('')
  const last = useRef('')
  const host = useTick(() => {
    STATES.forEach((s, i) => {
      const el = refs.current[i]
      const on = s.on()
      if (el && el.dataset.on !== String(on)) el.dataset.on = String(on)
      if (on && last.current !== s.id) {
        last.current = s.id
        setSay(s.name)
        if (s.id === 'storm') sound.wrong()
      }
    })
  })
  return (
    <div>
      <ul ref={host} className="flex flex-wrap gap-1.5" aria-hidden="true">
        {STATES.map((s, i) => (
          <li
            key={s.id}
            ref={(n) => void (refs.current[i] = n)}
            data-on="false"
            style={{ ['--c' as string]: s.c }}
            className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-night/55 px-3 py-2 text-[0.86rem] font-medium text-mist backdrop-blur-sm transition-all duration-300 data-[on=true]:border-[var(--c)] data-[on=true]:bg-[color-mix(in_srgb,var(--c)_22%,rgb(5_8_16/0.7))] data-[on=true]:text-white"
          >
            <span className="h-2 w-2 rounded-full bg-[var(--c)] opacity-30 [[data-on=true]>&]:opacity-100 [[data-on=true]>&]:shadow-[0_0_10px_2px_var(--c)]" />
            {s.name}
          </li>
        ))}
      </ul>
      <p className="sr-only" aria-live="polite">
        Plant status: {say}
      </p>
    </div>
  )
}

function Row({ label, get, unit, hot, note }: { label: string; get: () => string; unit?: () => string; hot?: string; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-[var(--line)] py-[0.62rem] first:border-t-0">
      <dt className="text-[0.92rem] text-silver">
        {label}
        {note && <span className="block text-[0.78rem] text-mist">{note}</span>}
      </dt>
      <dd className="whitespace-nowrap text-right text-[1.22rem]" style={{ color: hot }}>
        <Live get={get} />
        {unit && (
          <span className="unit">
            <Live get={unit} className="" />
          </span>
        )}
      </dd>
    </div>
  )
}

function Losses() {
  const refs = useRef<(HTMLDivElement | null)[]>([])
  const rows = [
    { name: 'Wind that carries on past the rotor', c: '#7f92a8', get: () => (sim.op.available ? (sim.op.available - sim.op.mech) / sim.op.available : 1) },
    { name: 'Friction in the gearbox', c: '#00E5FF', get: () => (sim.op.available ? sim.op.lossGear / sim.op.available : 0) },
    { name: 'Heat in the generator', c: '#1e90ff', get: () => (sim.op.available ? sim.op.lossGen / sim.op.available : 0) },
    { name: 'Electricity delivered', c: '#FFE600', get: () => (sim.op.available ? sim.op.elec / sim.op.available : 0) },
  ]
  const host = useTick(() =>
    rows.forEach((r, i) => {
      const el = refs.current[i]
      if (el) el.style.width = `${clamp(r.get(), 0, 1) * 100}%`
    }),
  )
  return (
    <figure ref={host} className="m-0">
      <figcaption className="font-display text-[1.02rem] font-medium">Where the wind’s power goes</figcaption>
      <dl className="mt-3 space-y-3.5">
        {rows.map((r, i) => (
          <div key={r.name}>
            <div className="flex justify-between gap-3 text-[0.88rem]">
              <dt className="text-silver">{r.name}</dt>
              <dd>
                <Live get={() => num(clamp(r.get(), 0, 1) * 100, r.get() < 0.1 ? 1 : 0)} />
                <span className="unit">%</span>
              </dd>
            </div>
            <div className="mt-1.5 h-2.5 w-full rounded-r bg-silver/12">
              <div ref={(n) => void (refs.current[i] = n)} className="h-full min-w-[2px] rounded-r transition-[width] duration-200" style={{ background: r.c }} />
            </div>
          </div>
        ))}
      </dl>
    </figure>
  )
}

function EnergyChart({ hours }: { hours: number }) {
  const [pts, setPts] = useState<[number, number][]>([[0, 0]])
  const [done, setDone] = useState(false)
  const t = useRef(0)
  const host = useTick((_n, dt) => {
    if (run.done || ui().paused) return
    // The whole run takes about 14 seconds, however many hours it covers.
    const step = (hours / 14) * dt
    const h = Math.min(hours, run.hour + step)
    run.kwh += farmKW() * (h - run.hour)
    run.hour = h
    t.current += dt
    if (t.current > 0.12 || h >= hours) {
      t.current = 0
      run.pts = [...run.pts, [run.hour, run.kwh]]
      setPts(run.pts)
    }
    if (h >= hours) {
      run.done = true
      setDone(true)
    }
  })
  useEffect(() => {
    resetRun()
    setPts(run.pts)
    setDone(false)
  }, [hours])
  const [top, ticks] = niceMax(Math.max(run.kwh, sim.rated * sim.count * hours * 0.12, 1))
  const big = top >= 20000
  return (
    <div ref={host}>
      <LineChart
        title="Energy generated over time"
        lines={[{ name: 'Energy', color: '#00FFAB', pts, area: true }]}
        x={[0, hours]}
        y={[0, top]}
        xTicks={[0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * hours * 10) / 10)}
        yTicks={ticks}
        xLabel="hours of running"
        yLabel={big ? 'MWh' : 'kWh'}
        fy={(v) => (big ? num(v / 1000, v / 1000 < 10 && v ? 1 : 0) : num(v))}
        fx={(v) => num(v, v % 1 ? 1 : 0)}
      />
      <div className="mt-1 flex items-center gap-3">
        <button
          type="button"
          className="chip !min-h-9 whitespace-nowrap"
          onClick={() => {
            resetRun()
            setPts(run.pts)
            setDone(false)
          }}
        >
          <Icon.restart /> {done ? 'Run again' : 'Restart run'}
        </button>
        <p className="small">Steeper means more power. kW is the slope, kWh is the height.</p>
      </div>
    </div>
  )
}

export function Simulator() {
  const basis = useUI((s) => s.homeBasis)
  const [s, setS] = useState({ v: sim.windSet, r: sim.cfg.radius, rho: sim.cfg.density, cp: sim.cfg.cp, eta: sim.cfg.etaGen, n: sim.count, h: sim.hours })
  const track = useRef<HTMLDivElement>(null)
  const put = (p: Partial<typeof s>) =>
    setS((o) => {
      const q = { ...o, ...p }
      sim.windSet = q.v
      sim.cfg = { ...sim.cfg, radius: q.r, density: q.rho, cp: q.cp, etaGen: q.eta }
      sim.count = q.n
      sim.hours = q.h
      return q
    })
  // This part of the page floats over the 3D scene instead of pinning it.
  useEffect(() => {
    const t = engine.track('simulator')
    t.el = track.current!
    t.stage = 'world'
    t.pinned = false
    engine.measure()
    return () => void engine.tracks.delete('simulator')
  }, [])
  const inside = useRef(false)
  const host = useTick(() => {
    const t = engine.track('simulator')
    const now = t.cover > 0.3
    if (now && !inside.current) {
      // Hand the rotor back to the wind, and pick up any change made elsewhere
      rotor.explicit = true
      if (sim.mode !== 'auto') sim.setMode('auto')
      setS({ v: sim.windSet, r: sim.cfg.radius, rho: sim.cfg.density, cp: sim.cfg.cp, eta: sim.cfg.etaGen, n: sim.count, h: sim.hours })
    }
    inside.current = now
  })

  const cfg = { radius: s.r, density: s.rho, cp: s.cp, etaDrive: REF.etaDrive, etaGen: s.eta }
  const rated = ratedKW(s.r)
  const curve = useMemo(() => {
    const out: [number, number][] = []
    for (let v = 0; v <= 30.001; v += 0.25) out.push([v, operate(v, cfg).elec])
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.r, s.rho, s.cp, s.eta])
  const free = useMemo(() => curve.map(([v]) => [v, windPowerKW(v, s.r, s.rho)] as [number, number]), [curve, s.r, s.rho])
  const rpmCurve = useMemo(() => {
    const out: [number, number][] = []
    for (let v = 0; v <= 25; v += 0.1) {
      const o = operate(v, cfg)
      if (v < REF.cutIn) out.push([(o.rpm * v) / REF.cutIn, 0])
      else out.push([o.rpm, o.elec])
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.r, s.rho, s.cp, s.eta])
  const [yMax, yT] = niceMax(rated * 1.22)
  const mw = rated >= 2000
  const fk = (v: number) => (mw ? num(v / 1000, 1) : num(v))
  const near = PRESETS.reduce((a, b) => (Math.abs(b.v - s.v) < Math.abs(a.v - s.v) ? b : a))
  const w1 = windPowerKW(s.v, s.r, s.rho)
  const w2 = windPowerKW(s.v * 2, s.r, s.rho)
  const e1 = operate(s.v, cfg)
  const e2 = operate(s.v * 2, cfg)
  const [rpmTop, rpmT] = niceMax(ratedRPM(s.r) * 1.05)

  return (
    <Section id="simulator" label="Generate your own electricity" accent={FORM.electricity}>
      <div ref={track} className="relative">
        <div ref={host} className="wrap flex min-h-[94svh] flex-col justify-between pb-6 pt-[96px]">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[60svh] bg-[linear-gradient(180deg,rgb(5_8_16/0.72),transparent)]" />
          <div className="relative">
            <Headline className="display d2 max-w-[10em]">You Are Now the Power Plant Operator.</Headline>
            <p className="lead mt-4 max-w-[26em] !text-white/85">Set the weather. Size the machine. Every number on this console comes from the same model that is turning the blades.</p>
          </div>
          <div className="relative mt-[26svh]">
            <Annunciator />
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Weather presets">
              {PRESETS.map((p) => (
                <button key={p.id} type="button" data-cursor="power" aria-pressed={near.id === p.id && Math.abs(near.v - s.v) < 0.8} onClick={() => { put({ v: p.v }); sound.click(500 + p.v * 20) }} className="chip !min-h-[52px] !rounded-xl bg-night/60 !px-5 !text-[1rem] backdrop-blur-md max-sm:!min-h-[46px] max-sm:!px-3 max-sm:!text-[0.86rem]">
                  {p.name}
                  <span className="num text-[0.86rem] text-mist">{num(p.v, p.v % 1 ? 1 : 0)} m/s</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="wrap relative pb-[14svh]">
          <div className="glass grid gap-x-9 gap-y-8 !bg-[rgb(6_14_28/0.86)] p-5 sm:p-7 lg:grid-cols-[1.05fr_0.95fr_1.5fr]">
            <div className="space-y-2.5">
              <h3 className="d4 mb-3">Controls</h3>
              <Slider label="Wind speed" unit="m/s" min={0} max={30} step={0.1} value={s.v} show={num(s.v, 1)} onChange={(v) => put({ v })} accent={FORM.air} />
              <Slider label="Blade radius" unit="m" min={10} max={80} value={s.r} onChange={(r) => put({ r })} accent={FORM.motion} note={`Swept area ${num(sweptArea(s.r))} m², rated ${power(rated).join(' ')}`} />
              <Slider label="Air density" unit="kg/m³" min={0.9} max={1.35} step={0.005} value={s.rho} show={num(s.rho, 3)} onChange={(rho) => put({ rho })} accent={FORM.air} />
              <Slider label="Turbine efficiency (Cp)" unit="%" min={20} max={50} value={Math.round(s.cp * 100)} onChange={(v) => put({ cp: v / 100 })} accent={FORM.motion} note={`No open rotor can pass ${num(BETZ * 100, 1)}%, the Betz limit.`} />
              <Slider label="Generator efficiency" unit="%" min={80} max={98} value={Math.round(s.eta * 100)} onChange={(v) => put({ eta: v / 100 })} />
              <Slider label="Number of turbines" min={1} max={20} value={s.n} onChange={(n) => put({ n })} accent={FORM.motion} />
              <Slider label="Operating duration" unit="hours" min={1} max={72} value={s.h} onChange={(h) => put({ h })} accent={FORM.delivered} />
            </div>

            <div>
              <h3 className="d4 mb-2">{s.n > 1 ? `Results for all ${s.n} turbines` : 'Results'}</h3>
              <dl>
                <Row label="Available wind power" get={() => power(sim.op.available * sim.count)[0]} unit={() => power(sim.op.available * sim.count)[1]} />
                <Row label="Mechanical power" get={() => power(sim.op.mech * sim.count)[0]} unit={() => power(sim.op.mech * sim.count)[1]} hot="#7ff2ff" />
                <Row label="Electrical power" get={() => power(farmKW())[0]} unit={() => power(farmKW())[1]} hot="#FFE600" />
                <Row label="Rotor speed" get={() => num(sim.rpm, 1)} unit={() => 'rpm'} />
                <Row label="Energy this run" get={() => energy(run.kwh)[0]} unit={() => energy(run.kwh)[1]} hot="#7dffd2" note={`After ${s.h} hours, if you let it finish`} />
                <Row label="Homes it could supply" get={() => num(farmKW() / homeKW(basis))} note={`${HOMES[basis].label}: ${num(HOMES[basis].kwhYear)} kWh a year each`} />
                <Row label="Losses in the machine" get={() => power((sim.op.lossGear + sim.op.lossGen) * sim.count)[0]} unit={() => power((sim.op.lossGear + sim.op.lossGen) * sim.count)[1]} />
                <Row label="Status" get={() => sim.status} />
              </dl>
            </div>

            <div className="min-w-0">
              <LineChart
                title="Wind speed and power output"
                height={344}
                lines={[
                  { name: 'Output of one turbine', color: '#FFE600', pts: curve, area: true },
                  { name: 'Power in the wind', color: '#8fa4bb', pts: free.filter((p) => p[1] <= yMax), dashed: true },
                ]}
                x={[0, 30]}
                y={[0, yMax]}
                xTicks={[0, 5, 10, 15, 20, 25, 30]}
                yTicks={yT}
                xLabel="wind speed, m/s"
                yLabel={mw ? 'MW' : 'kW'}
                fx={(v) => num(v, v % 1 ? 2 : 0)}
                fy={fk}
                marks={[{ x: REF.cutIn, label: 'Starts' }, { x: REF.cutOut, label: 'Stops' }]}
                live={() => ({ x: sim.wind, y: sim.elec })}
                liveName="Operating point"
                note="The bright dot is where the turbine is running now. After a storm stop it waits until wind drops below 20 m/s before restarting."
              />
              <div className="rule mt-5 pt-4">
                <p className="text-[0.98rem] leading-relaxed">
                  <strong className="font-semibold">Double the wind, eight times the power.</strong>{' '}
                  <span className="text-silver">
                    At {num(s.v, 1)} m/s the air through this rotor carries {power(w1).join(' ')}. At {num(s.v * 2, 1)} m/s it would carry {power(w2).join(' ')}. The turbine itself would go from {power(e1.elec).join(' ')} to {power(e2.elec).join(' ')}
                    {s.v * 2 > REF.cutOut ? ', because it shuts down to survive.' : e2.state === 'rated' ? ', because the generator holds at its rating.' : '.'}
                  </span>
                </p>
                <Eng>
                  <p className="num mt-3 text-[0.96rem] leading-relaxed text-silver">
                    P = 0.5 × ρ × A × V³ × Cp × η
                    <br />
                    <span className="text-mist">
                      = 0.5 × {num(s.rho, 3)} × {num(sweptArea(s.r))} × {num(s.v, 1)}³ × {num(s.cp, 2)} × {num(REF.etaDrive * s.eta, 2)} = {num((w1 * s.cp * REF.etaDrive * s.eta), 0)} kW before limits
                    </span>
                  </p>
                </Eng>
              </div>
            </div>
          </div>

          <div className="glass mt-4 grid gap-x-10 gap-y-8 !bg-[rgb(6_14_28/0.86)] p-5 sm:p-7 md:grid-cols-2 xl:grid-cols-3">
            <LineChart
              title="Rotor speed and generator output"
              lines={[{ name: 'Output', color: '#00E5FF', pts: rpmCurve }]}
              x={[0, rpmTop]}
              y={[0, yMax]}
              xTicks={rpmT}
              yTicks={yT}
              xLabel="rotor speed, rpm"
              yLabel={mw ? 'MW' : 'kW'}
              fx={(v) => num(v, rpmTop < 12 ? 1 : 0)}
              fy={fk}
              live={() => ({ x: sim.rpm, y: sim.elec })}
              liveName="Operating point"
              note={`Speed is held at ${num(ratedRPM(s.r), 1)} rpm to limit noise and stress. Beyond that, torque does the rest.`}
            />
            <EnergyChart hours={s.h} />
            <div className="md:col-span-2 xl:col-span-1">
              <Losses />
            </div>
          </div>

          <p className="small mt-4 max-w-[80em] rounded-lg bg-night/60 px-3 py-2 backdrop-blur-sm">
            Illustrative turbine: 20 m blades and 500 kW rating by default. Rating grows with swept area. It starts at {REF.cutIn} m/s, reaches rated power at about {REF.rated} m/s, stops above {REF.cutOut} m/s and restarts below {REF.restart} m/s. Real machines differ, and wind farms lose a little more because turbines shelter one another.
          </p>
        </div>
      </div>
    </Section>
  )
}
