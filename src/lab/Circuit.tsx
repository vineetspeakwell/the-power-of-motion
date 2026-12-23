import { useEffect, useMemo, useRef, useState } from 'react'
import { smooth, TAU } from '@/core/physics'
import { sound } from '@/core/audio'
import { Slider, useTick } from '@/ui/kit'
import { useWidth } from '@/ui/Chart'
import { Bench, Goals, Learned, type LabProps } from './shared'

type T = 'g1' | 'g2' | 's1' | 's2' | 'b1' | 'b2'
const NAMES: Record<T, string> = { g1: 'generator, first terminal', g2: 'generator, second terminal', s1: 'switch, left', s2: 'switch, right', b1: 'bulb, first terminal', b2: 'bulb, second terminal' }
const WIDE = { vb: [640, 440], g: [130, 250], s: [320, 92], b: [508, 236], t: { g1: [130, 150], g2: [130, 352], s1: [246, 92], s2: [394, 92], b1: [470, 322], b2: [546, 322] } }
const TALL = { vb: [400, 470], g: [92, 290], s: [200, 74], b: [306, 262], t: { g1: [92, 190], g2: [92, 392], s1: [128, 74], s2: [272, 74], b1: [270, 352], b2: [342, 352] } }

const same = (a: [T, T], b: [T, T]) => (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0])

/** Union-find over the terminals: which points are joined by metal? */
function solve(wires: [T, T][], closed: boolean) {
  const up: Record<string, string> = {}
  const find = (x: string): string => ((up[x] ??= x) === x ? x : (up[x] = find(up[x]!)))
  const join = (a: string, b: string) => void (up[find(a)] = find(b))
  wires.forEach(([a, b]) => join(a, b))
  if (closed) join('s1', 's2')
  const [g1, g2, b1, b2] = ['g1', 'g2', 'b1', 'b2'].map(find)
  const short = g1 === g2
  return { short, lit: !short && b1 !== b2 && ((b1 === g1 && b2 === g2) || (b1 === g2 && b2 === g1)) }
}

export default function Circuit({ onDone, done }: LabProps) {
  const [box, bw] = useWidth<HTMLDivElement>()
  const L = bw && bw < 560 ? TALL : WIDE
  const [wires, setWires] = useState<[T, T][]>([])
  const [closed, setClosed] = useState(true)
  const [speed, setSpeed] = useState(20)
  const [from, setFrom] = useState<T | null>(null)
  const [pull, setPull] = useState<[number, number] | null>(null)
  const [undone, setUndone] = useState(false)
  const svg = useRef<SVGSVGElement>(null)
  const rotor = useRef<SVGGElement>(null)
  const flow = useRef(0)
  const lines = useRef<SVGGElement>(null)
  const ang = useRef(0)

  const now = useMemo(() => solve(wires, closed), [wires, closed])
  const inLoop = useMemo(() => solve(wires, true).lit && !solve(wires, false).lit, [wires])
  const bright = now.lit ? smooth(28, 80, speed) : 0
  const won = inLoop && bright > 0.75
  useEffect(() => {
    if (won && !done) onDone()
  }, [won, done, onDone])

  const host = useTick((_t, dt) => {
    // A short circuit loads the generator so hard that it nearly stalls
    const v = (now.short ? 0.12 : 1) * (speed / 100)
    ang.current += dt * v * TAU * 1.9
    rotor.current?.setAttribute('transform', `rotate(${((ang.current * 180) / Math.PI).toFixed(1)})`)
    if (now.lit) flow.current -= dt * 90 * v
    lines.current?.querySelectorAll('[data-flow]').forEach((n) => n.setAttribute('stroke-dashoffset', flow.current.toFixed(1)))
  })

  const pos = (t: T) => L.t[t] as [number, number]
  const route = (a: [number, number], b: [number, number]) => {
    const d = Math.hypot(a[0] - b[0], a[1] - b[1])
    const k = Math.min(70, d * 0.3)
    const out = (p: [number, number]) => (p[1] < 130 ? 1 : p[1] > 300 ? 1 : -0.6)
    return `M${a[0]} ${a[1]}C${a[0]} ${a[1] + k * out(a)} ${b[0]} ${b[1] + k * out(b)} ${b[0]} ${b[1]}`
  }
  const at = (e: { clientX: number; clientY: number }): [number, number] => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())
    return [p.x, p.y]
  }
  const nearest = (p: [number, number]) => {
    let best: T | null = null
    let d = 34
    for (const k of Object.keys(L.t) as T[]) {
      const q = Math.hypot(p[0] - pos(k)[0], p[1] - pos(k)[1])
      if (q < d) {
        d = q
        best = k
      }
    }
    return best
  }
  const connect = (a: T, b: T) => {
    if (a === b) return
    if (wires.some((w) => same(w, [a, b]))) return
    const next: [T, T][] = [...wires, [a, b]]
    const was = solve(wires, closed)
    const r = solve(next, closed)
    if (r.short && !was.short) sound.wrong()
    else if (r.lit && !was.lit) sound.spark()
    else sound.click(720)
    setWires(next)
  }
  const message = now.short
    ? 'Short circuit. Current takes the easy way round and skips the bulb. Remove a wire by clicking it.'
    : now.lit
      ? bright < 0.05
        ? 'The loop is complete, but the generator turns too slowly.'
        : inLoop
          ? 'It works. Try the switch.'
          : 'The bulb is on, but the switch does nothing. Wire it into the loop.'
      : solve(wires, true).lit
        ? 'The loop is complete, but the switch is open.'
        : wires.length === 0
          ? 'Drag from one terminal to another to lay a wire.'
          : 'No current yet. Electricity needs a complete loop: out of the generator, through the bulb, and back.'

  return (
    <Bench
      stage={
        <div ref={box} className="absolute inset-0 grid place-items-center p-2">
          <svg
            ref={(n) => {
              svg.current = n
              return host(n)
            }}
            viewBox={`0 0 ${L.vb[0]} ${L.vb[1]}`}
            className="h-full w-full touch-none select-none"
            role="group"
            aria-label="Circuit board with a generator, a switch and a bulb"
            onPointerMove={(e) => from && setPull(at(e))}
            onPointerUp={(e) => {
              if (from && pull) {
                const n = nearest(at(e))
                if (n && n !== from) {
                  connect(from, n)
                  setFrom(null)
                } else if (Math.hypot(pull[0] - pos(from)[0], pull[1] - pos(from)[1]) > 24) setFrom(null)
              }
              setPull(null)
            }}
            onPointerCancel={() => {
              setFrom(null)
              setPull(null)
            }}
          >
            <defs>
              <radialGradient id="lb-g">
                <stop offset="0" stopColor="#fff6cf" />
                <stop offset=".25" stopColor="#ffd77a" stopOpacity=".55" />
                <stop offset="1" stopColor="#ffb93f" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="lb-m" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#6d839b" />
                <stop offset=".5" stopColor="#30435a" />
                <stop offset="1" stopColor="#1a2838" />
              </linearGradient>
            </defs>
            {/* Generator */}
            <g transform={`translate(${L.g[0]} ${L.g[1]})`}>
              <rect x="-72" y="-72" width="144" height="144" rx="26" fill="url(#lb-m)" stroke="#7d92aa" strokeWidth="1.5" />
              <circle r="56" fill="#0b1626" />
              {Array.from({ length: 12 }, (_, i) => {
                const a = (i / 12) * TAU
                return <circle key={i} cx={(Math.cos(a) * 46).toFixed(2)} cy={(Math.sin(a) * 46).toFixed(2)} r="7" fill="#e08a45" stroke="#7a4319" strokeWidth="1.5" />
              })}
              <g ref={rotor}>
                <path d="M-33 0a33 33 0 0 1 66 0Z" fill="#e8eef4" />
                <path d="M-33 0a33 33 0 0 0 66 0Z" fill="#008CFF" />
                <circle r="8" fill="#54708f" />
              </g>
            </g>
            <text x={L.g[0]} y={L.g[1]! + 94} textAnchor="middle" fill="#A6B3C5" fontSize="14" dx={L === TALL ? 0 : 58} dy={L === TALL ? 32 : 0}>
              Generator
            </text>
            {/* Switch */}
            <g transform={`translate(${L.s[0]} ${L.s[1]})`}>
              <rect x="-62" y="-26" width="124" height="52" rx="14" fill="url(#lb-m)" stroke="#7d92aa" strokeWidth="1.5" />
              <circle cx="-38" r="7" fill="#e8b948" />
              <circle cx="38" r="7" fill="#e8b948" />
              <path d="M-38 0H38" stroke="#f1f5f9" strokeWidth="8" strokeLinecap="round" style={{ transform: `rotate(${closed ? 0 : -32}deg)`, transformOrigin: '-38px 0px', transition: 'transform .18s' }} />
              <rect
                x="-34"
                y="-52"
                width="68"
                height="84"
                fill="transparent"
                role="switch"
                tabIndex={0}
                aria-checked={closed}
                aria-label="Switch"
                className="cursor-pointer"
                data-cursor="power"
                onClick={() => {
                  sound.click(closed ? 420 : 980)
                  setClosed(!closed)
                  if (closed && now.lit) setUndone(true)
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return
                  e.preventDefault()
                  setClosed(!closed)
                }}
              />
            </g>
            <text x={L.s[0]} y={L.s[1]! + 48} textAnchor="middle" fill="#A6B3C5" fontSize="14">
              Switch, {closed ? 'closed' : 'open'}
            </text>
            {/* Bulb */}
            <g transform={`translate(${L.b[0]} ${L.b[1]})`}>
              <circle r="190" fill="url(#lb-g)" opacity={bright * 0.75} pointerEvents="none" />
              <path d="M-30 86V60h60v26Z" fill="#54708f" />
              <path d="M-17 60V40C-17 27-42 19-42-8a42 42 0 0 1 84 0c0 27-25 35-25 48v20Z" fill={`rgb(255 ${Math.round(214 + 30 * bright)} ${Math.round(150 + 60 * bright)} / ${0.12 + 0.8 * bright})`} stroke="#dfe8f1" strokeWidth="2" />
              <path d="M-9 52-15-2 -7 -12 0 -2 7 -12 15 -2 9 52" fill="none" stroke={bright > 0.03 ? '#fff' : '#8496a8'} strokeWidth="2.5" strokeLinejoin="round" />
              <rect x="-19" y="42" width="38" height="22" rx="4" fill="#A6B3C5" />
            </g>
            {/* Wires */}
            <g ref={lines}>
              {wires.map((w) => (
                <g
                  key={w.join()}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={`Remove the wire from ${NAMES[w[0]]} to ${NAMES[w[1]]}`}
                  data-cursor="connect"
                  onClick={() => {
                    sound.click(400)
                    setWires((o) => o.filter((x) => x !== w))
                  }}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === 'Delete') && setWires((o) => o.filter((x) => x !== w))}
                >
                  <path d={route(pos(w[0]), pos(w[1]))} fill="none" stroke="transparent" strokeWidth="26" />
                  <path d={route(pos(w[0]), pos(w[1]))} fill="none" stroke="#03060c" strokeWidth="11" strokeLinecap="round" />
                  <path d={route(pos(w[0]), pos(w[1]))} fill="none" stroke={now.short ? '#ff7a1a' : '#5f7a96'} strokeWidth="7" strokeLinecap="round" />
                  {now.lit && <path data-flow d={route(pos(w[0]), pos(w[1]))} fill="none" stroke="#FFE600" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="8 14" opacity={0.25 + 0.75 * bright} />}
                </g>
              ))}
              {from && pull && <path d={`M${pos(from).join(' ')}L${pull.join(' ')}`} stroke="#00E5FF" strokeWidth="6" strokeLinecap="round" opacity=".85" pointerEvents="none" />}
            </g>
            {/* Terminals */}
            {(Object.keys(L.t) as T[]).map((k) => (
              <g key={k} transform={`translate(${pos(k).join(' ')})`}>
                <circle
                  r="27"
                  fill="transparent"
                  className="cursor-pointer"
                  data-cursor="connect"
                  role="button"
                  tabIndex={0}
                  aria-pressed={from === k}
                  aria-label={`Terminal: ${NAMES[k]}`}
                  onPointerDown={(e) => {
                    ;(e.target as Element).releasePointerCapture?.(e.pointerId)
                    if (from && from !== k) {
                      connect(from, k)
                      setFrom(null)
                      return
                    }
                    setFrom(k)
                    setPull(at(e))
                    sound.click(560)
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return
                    e.preventDefault()
                    if (from && from !== k) {
                      connect(from, k)
                      setFrom(null)
                    } else setFrom(from === k ? null : k)
                  }}
                />
                <circle r="12" fill="#e8b948" stroke={from === k ? '#00E5FF' : '#5c4210'} strokeWidth={from === k ? 5 : 2.5} pointerEvents="none" />
                <circle r="4" fill="#5c4210" pointerEvents="none" />
              </g>
            ))}
          </svg>
        </div>
      }
    >
      <p className="min-h-[4.6em] text-[1.02rem] leading-relaxed" role="status">
        {message}
      </p>
      <Slider label="Generator speed" unit="%" min={0} max={100} value={speed} onChange={setSpeed} />
      <button
        type="button"
        className="chip self-start"
        disabled={!wires.length}
        onClick={() => {
          setWires([])
          setFrom(null)
          sound.click(400)
        }}
      >
        Remove all wires
      </button>
      <Goals
        items={[
          { text: 'Close a loop through generator, switch and bulb', ok: inLoop || done },
          { text: 'Turn the generator fast enough for full light', ok: won || done },
          { text: 'Break the loop with the switch', ok: undone },
        ]}
      />
      <Learned show={done}>Current flows only round a complete loop. Open it anywhere and everything stops at once. A switch is simply a gap you can close.</Learned>
    </Bench>
  )
}
