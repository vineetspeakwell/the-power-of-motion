import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, Reorder } from 'motion/react'
import { QUIZ, type Question } from '@/content/quiz'
import { FORM } from '@/content/sections'
import { sound } from '@/core/audio'
import { num } from '@/core/format'
import { clamp, ease, operate, refConfig, TAU } from '@/core/physics'
import { ui, useUI } from '@/core/store'
import { ART, BlueprintDefs, BlueprintStyle, type P } from '@/ui/blueprint'
import { CertificateCard, scoreLine } from '@/ui/Certificate'
import { Icon } from '@/ui/icons'
import { Button, Draw, Headline, Section, Slider } from '@/ui/kit'

type AnswerProps<K extends Question['kind']> = { q: Extract<Question, { kind: K }>; locked: boolean; onAnswer: (ok: boolean) => void }

/* ---------- Progress: a power line that reaches a house ---------- */

function PowerLine({ at, results }: { at: number; results: Record<number, boolean> }) {
  const n = QUIZ.length
  const X = (i: number) => 60 + (i * 860) / n
  const right = Object.values(results).filter(Boolean).length
  return (
    <svg viewBox="0 0 1000 92" className="block w-full" role="img" aria-label={`Question ${Math.min(at + 1, n)} of ${n}, ${right} right so far`}>
      <path d="M20 84H980" stroke="rgba(191,202,214,.2)" />
      <path d="M32 30h4l2 54h-8Z" fill="#dfe8f1" />
      {/* The rotor speeds up with every right answer */}
      <g className="spin" style={{ ['--d' as string]: right ? `${Math.max(0.8, 5 - right * 0.45)}s` : '9s', transformBox: 'view-box', transformOrigin: '34px 30px' }}>
        {[0, 120, 240].map((a) => (
          <path key={a} d="M34 30C31 24 32 16 34 6 36 16 37 24 34 30Z" fill="#fff" transform={`rotate(${a} 34 30)`} />
        ))}
      </g>
      {QUIZ.map((_, i) => {
        const r = results[i]
        const x0 = i ? X(i) : 40
        const x1 = X(i + 1)
        const y = 34
        return (
          <g key={i}>
            <path d={`M${x1} 84V28M${x1 - 9} 34h18M${x1 - 6} 42h12`} stroke={i === at ? '#fff' : '#6b8098'} strokeWidth="2.5" strokeLinecap="round" />
            <path d={`M${x0} ${y}Q${(x0 + x1) / 2} ${y + 13} ${x1} ${y}`} fill="none" stroke="#33475d" strokeWidth="2.5" />
            {r !== undefined && (
              <motion.path
                d={`M${x0} ${y}Q${(x0 + x1) / 2} ${y + 13} ${x1} ${y}`}
                fill="none"
                stroke={r ? FORM.electricity : '#ff9a3c'}
                strokeWidth={r ? 4 : 2.5}
                strokeLinecap="round"
                strokeDasharray={r ? undefined : '3 7'}
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
                style={r ? { filter: 'drop-shadow(0 0 6px #ffe600)' } : undefined}
              />
            )}
            {i === at && (
              <circle cx={x1} cy={y - 14} r="4" fill="#fff">
                <animate attributeName="r" values="3;5.5;3" dur="1.4s" repeatCount="indefinite" />
              </circle>
            )}
          </g>
        )
      })}
      <g transform="translate(934 46)">
        <path d="M0 38V14L20-4 40 14v24Z" fill="#0f2136" stroke="#8fa3b5" strokeWidth="2" />
        {[8, 24].map((x) => (
          <rect key={x} x={x} y="18" width="9" height="9" fill="#ffd77a" opacity={0.12 + (0.88 * right) / n} style={right ? { filter: `drop-shadow(0 0 ${right}px #ffb93f)` } : undefined} />
        ))}
        <path d="M-14-12-0-1" stroke={right ? FORM.electricity : '#33475d'} strokeWidth="2.5" />
      </g>
    </svg>
  )
}

/* ---------- Answer types ---------- */

function Choice({ q, locked, onAnswer }: AnswerProps<'choice'>) {
  const [pick, setPick] = useState<number | null>(null)
  return (
    <ul className="space-y-2.5">
      {q.options.map((o, i) => {
        const right = locked && i === q.answer
        const wrong = locked && i === pick && i !== q.answer
        return (
          <li key={o}>
            <button
              type="button"
              disabled={locked}
              data-cursor="power"
              onClick={() => {
                setPick(i)
                onAnswer(i === q.answer)
              }}
              className={`flex min-h-[62px] w-full items-center gap-4 rounded-2xl border px-5 py-3 text-left text-[1.06rem] leading-snug transition-all duration-300 disabled:cursor-default ${right ? 'border-green bg-green/12' : wrong ? 'border-[#ff9a3c] bg-[#ff9a3c]/10' : locked ? 'border-[var(--line)] text-mist' : 'border-[var(--line)] bg-silver/[0.04] hover:translate-x-1.5 hover:border-white hover:bg-silver/10'}`}
            >
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border ${right ? 'border-green bg-green text-night' : wrong ? 'border-[#ff9a3c] text-[#ff9a3c]' : 'border-silver/40'}`}>{right ? <Icon.check /> : wrong ? <Icon.close /> : null}</span>
              {o}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function Find({ q, locked, onAnswer }: AnswerProps<'find'>) {
  const [pick, setPick] = useState<P | null>(null)
  const names: Record<P, string> = { rotor: 'Rotor', shaft: 'Shaft', gearbox: 'Gearbox', generator: 'Generator', tower: 'Tower', cable: 'Cable' }
  const areas: [P, number, number, number, number][] = [['rotor', 168, 4, 60, 308], ['tower', 312, 206, 60, 270], ['shaft', 228, 128, 70, 62], ['gearbox', 299, 114, 79, 88], ['generator', 382, 110, 108, 94], ['cable', 430, 330, 84, 164]]
  return (
    <div className="mx-auto max-w-[620px]">
      <BlueprintStyle />
      <svg viewBox="120 -4 420 500" className="block max-h-[56vh] w-full" role="group" aria-label="Cutaway of a wind turbine">
        <BlueprintDefs />
        <path d="M226 112c40-12 200-14 262-6 16 2 22 12 22 30v48c0 16-8 24-22 25-84 6-210 5-262-5Z" fill="rgb(0 140 255 / .07)" stroke="#6fb6ec" strokeWidth="1.5" />
        {(['tower', 'cable', 'shaft', 'generator', 'gearbox', 'rotor'] as P[]).map((p) => (
          <g key={p} opacity={locked && p !== q.answer ? 0.35 : 1} style={{ transition: 'opacity .4s' }}>
            {ART[p](false)}
          </g>
        ))}
        {areas.map(([p, x, y, w, h]) => {
          const right = locked && p === q.answer
          const wrong = locked && pick === p && p !== q.answer
          return (
            <g key={p}>
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                rx="9"
                role="button"
                tabIndex={locked ? -1 : 0}
                aria-label={`Part ${areas.findIndex((a) => a[0] === p) + 1}`}
                data-cursor="inspect"
                fill={right ? 'rgb(0 255 171 / .12)' : 'transparent'}
                stroke={right ? '#00FFAB' : wrong ? '#ff9a3c' : 'transparent'}
                strokeWidth="2.5"
                className={locked ? '' : 'cursor-pointer hover:fill-white/10 hover:stroke-white focus-visible:stroke-white'}
                onClick={() => {
                  if (locked) return
                  setPick(p)
                  onAnswer(p === q.answer)
                }}
                onKeyDown={(e) => {
                  if (locked || (e.key !== 'Enter' && e.key !== ' ')) return
                  e.preventDefault()
                  setPick(p)
                  onAnswer(p === q.answer)
                }}
              />
              {(right || wrong) && (
                <text x={x + w / 2} y={y - 10} textAnchor="middle" fill={right ? '#00FFAB' : '#ff9a3c'} fontSize="17" fontWeight="600">
                  {names[p]}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

const shuffle = <T,>(a: T[], seed: number) => {
  const o = [...a]
  let s = seed
  for (let i = o.length - 1; i > 0; i--) {
    s = (s * 16807) % 2147483647
    const j = s % (i + 1)
    ;[o[i], o[j]] = [o[j]!, o[i]!]
  }
  return o
}

function Order({ q, locked, onAnswer }: AnswerProps<'order'>) {
  const [list, setList] = useState(() => shuffle(q.items, 7 + Math.floor(Math.random() * 9000)))
  const move = (i: number, d: number) => {
    const j = clamp(i + d, 0, list.length - 1)
    const n = [...list]
    ;[n[i], n[j]] = [n[j]!, n[i]!]
    setList(n)
    sound.click(600)
  }
  return (
    <div>
      <Reorder.Group axis="y" values={list} onReorder={(v) => !locked && setList(v)} className="space-y-2">
        {list.map((t, i) => {
          const ok = q.items[i] === t
          return (
            <Reorder.Item
              key={t}
              value={t}
              dragListener={!locked}
              whileDrag={{ scale: 1.03, boxShadow: '0 18px 50px rgb(0 229 255 / .35)' }}
              data-cursor="drag"
              className={`flex min-h-[50px] touch-none select-none items-center gap-3.5 rounded-xl border bg-[#0b1b30] px-3 ${locked ? (ok ? 'border-green' : 'border-[#ff9a3c]') : 'cursor-grab border-[var(--line)] active:cursor-grabbing'}`}
            >
              <span className="num w-6 text-center text-mist">{i + 1}</span>
              <span className="flex-1 text-[1.04rem]">{t}</span>
              {locked ? (
                !ok && <span className="num text-[0.86rem] text-[#ff9a3c]">place {q.items.indexOf(t) + 1}</span>
              ) : (
                <span className="flex">
                  <button type="button" className="iconbtn" aria-label={`Move ${t} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 15 6-6 6 6" /></svg>
                  </button>
                  <button type="button" className="iconbtn" aria-label={`Move ${t} down`} disabled={i === list.length - 1} onClick={() => move(i, 1)}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                  </button>
                </span>
              )}
            </Reorder.Item>
          )
        })}
      </Reorder.Group>
      {!locked && (
        <div className="mt-4">
          <Button cursor="power" onClick={() => onAnswer(list.every((t, i) => t === q.items[i]))}>
            Check the order
          </Button>
        </div>
      )}
    </div>
  )
}

function Sort({ q, locked, onAnswer }: AnswerProps<'sort'>) {
  const items = useMemo(() => shuffle(q.items, 91), [q])
  const [bin, setBin] = useState<Record<string, 0 | 1>>({})
  const [held, setHeld] = useState<string | null>(null)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const drag = useRef<{ t: string; moved: number; x: number; y: number } | null>(null)
  const bins = useRef<(HTMLDivElement | null)[]>([])
  const drop = (t: string, b: 0 | 1) => {
    setBin((o) => ({ ...o, [t]: b }))
    setHeld(null)
    sound.click(b ? 780 : 640)
  }
  useEffect(() => {
    const mv = (e: PointerEvent) => {
      const d = drag.current
      if (!d) return
      d.moved += Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y)
      d.x = e.clientX
      d.y = e.clientY
      setPos({ x: e.clientX, y: e.clientY })
    }
    const up = (e: PointerEvent) => {
      const d = drag.current
      drag.current = null
      if (!d || d.moved < 9) return
      const i = bins.current.findIndex((b) => {
        const r = b?.getBoundingClientRect()
        return r && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top - 10 && e.clientY < r.bottom + 10
      })
      if (i >= 0) drop(d.t, i as 0 | 1)
      else setHeld(null)
    }
    addEventListener('pointermove', mv)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    return () => {
      removeEventListener('pointermove', mv)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
    }
  })
  const chip = (t: string) => {
    const item = q.items.find((x) => x.t === t)!
    const ok = bin[t] === item.bin
    return (
      <button
        key={t}
        type="button"
        disabled={locked}
        aria-pressed={held === t}
        data-cursor="drag"
        onPointerDown={(e) => {
          if (locked) return
          e.currentTarget.releasePointerCapture?.(e.pointerId)
          drag.current = { t, moved: 0, x: e.clientX, y: e.clientY }
          setPos({ x: e.clientX, y: e.clientY })
          setHeld(t)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return
          e.preventDefault()
          setHeld(held === t ? null : t)
        }}
        className={`touch-none select-none rounded-xl border px-4 py-2.5 text-left text-[0.98rem] leading-snug transition-colors ${locked ? (ok ? 'border-green bg-green/10' : 'border-[#ff9a3c] bg-[#ff9a3c]/10') : held === t ? 'border-cyan bg-cyan/15' : 'cursor-grab border-silver/35 bg-[#0f2238] hover:border-white'}`}
      >
        {t}
      </button>
    )
  }
  const open = items.filter((x) => bin[x.t] === undefined)
  return (
    <div>
      <div className="flex min-h-[54px] flex-wrap gap-2.5">{open.map((x) => chip(x.t))}</div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {q.bins.map((b, i) => (
          <div
            key={b}
            ref={(n) => void (bins.current[i] = n)}
            role="button"
            tabIndex={held ? 0 : -1}
            aria-label={`Put it under ${b}`}
            onClick={() => held && !drag.current && drop(held, i as 0 | 1)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && held && (e.preventDefault(), drop(held, i as 0 | 1))}
            className={`flex min-h-[190px] flex-col gap-2 rounded-2xl border-2 border-dashed p-4 transition-colors ${held ? 'border-cyan bg-cyan/[0.06]' : 'border-silver/25'}`}
          >
            <span className="font-display text-[1.2rem] font-medium">{b}</span>
            {items.filter((x) => bin[x.t] === i).map((x) => chip(x.t))}
          </div>
        ))}
      </div>
      {!locked && (
        <div className="mt-4">
          <Button cursor="power" disabled={open.length > 0} onClick={() => onAnswer(q.items.every((x) => bin[x.t] === x.bin))}>
            Check
          </Button>
        </div>
      )}
      {held && drag.current && drag.current.moved > 6 && (
        <div className="pointer-events-none fixed left-0 top-0 z-[120] rounded-xl border border-cyan bg-[#0f2238] px-4 py-2.5 text-[0.98rem] shadow-[0_16px_40px_rgb(0_229_255/0.4)]" style={{ transform: `translate(${pos.x}px,${pos.y}px) translate(-50%,-50%) rotate(-2deg)` }}>
          {held}
        </div>
      )}
    </div>
  )
}

function Predict({ q, locked, onAnswer }: AnswerProps<'predict'>) {
  const [v, setV] = useState(2)
  const box = useRef<SVGSVGElement>(null)
  const held = useRef(false)
  const H = 300
  const Y = (n: number) => H - (n / 10) * (H - 24)
  const at = (e: React.PointerEvent) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(box.current!.getScreenCTM()!.inverse())
    setV(clamp(Math.round(((H - p.y) / (H - 24)) * 20) / 2, 1, 10))
  }
  return (
    <div>
      <svg
        ref={box}
        viewBox={`0 0 520 ${H + 40}`}
        className="block max-h-[46vh] w-full touch-none"
        role="img"
        aria-label={`Bar chart. At 5 metres per second: 1. Your guess for 10 metres per second: ${v} times.`}
        data-cursor="drag"
        onPointerDown={(e) => {
          if (locked) return
          held.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          at(e)
        }}
        onPointerMove={(e) => held.current && !locked && at(e)}
        onPointerUp={() => (held.current = false)}
        onPointerCancel={() => (held.current = false)}
      >
        {[0, 2, 4, 6, 8, 10].map((n) => (
          <g key={n}>
            <path d={`M44 ${Y(n)}H516`} stroke="#BFCAD6" strokeOpacity={n ? 0.13 : 0.5} />
            <text x="34" y={Y(n) + 5} textAnchor="end" fill="#A6B3C5" fontSize="14" fontFamily="JetBrains Mono">
              {n}x
            </text>
          </g>
        ))}
        <rect x="90" y={Y(1)} width="96" height={H - Y(1)} rx="5" fill="#BFCAD6" />
        <text x="138" y={H + 26} textAnchor="middle" fill="#fff" fontSize="16">
          5 m/s
        </text>
        <rect x="246" y={Y(v)} width="96" height={H - Y(v)} rx="5" fill="#00E5FF" fillOpacity={locked ? 0.45 : 0.9} />
        <text x="294" y={H + 26} textAnchor="middle" fill="#fff" fontSize="16">
          10 m/s{locked ? ', your guess' : ''}
        </text>
        {!locked && (
          <g transform={`translate(294 ${Y(v)})`}>
            <rect x="-34" y="-7" width="68" height="14" rx="7" fill="#fff" stroke="#00E5FF" strokeWidth="3" />
            <path d="M-6-14 0-21 6-14M-6 14 0 21 6 14" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          </g>
        )}
        <text x="294" y={Y(v) - 28} textAnchor="middle" fill="#fff" fontSize="19" fontFamily="JetBrains Mono">
          {num(v, v % 1 ? 1 : 0)}x
        </text>
        {locked && (
          <g>
            <motion.rect x="402" width="96" rx="5" fill="#FFE600" initial={{ y: H, height: 0 }} animate={{ y: Y(q.answer), height: H - Y(q.answer) }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} />
            <text x="450" y={H + 26} textAnchor="middle" fill="#fff" fontSize="16">
              Actual
            </text>
            <text x="450" y={Y(q.answer) - 12} textAnchor="middle" fill="#FFE600" fontSize="19" fontFamily="JetBrains Mono">
              {q.answer}x
            </text>
          </g>
        )}
      </svg>
      {!locked && (
        <div className="mt-2 grid items-end gap-x-6 gap-y-3 sm:grid-cols-[1fr_auto]">
          <Slider label="Available power" min={1} max={10} step={0.5} value={v} show={num(v, v % 1 ? 1 : 0)} unit="times" onChange={setV} accent={FORM.motion} />
          <Button cursor="power" onClick={() => onAnswer(Math.abs(v - q.answer) <= 1)}>
            That is my guess
          </Button>
        </div>
      )}
    </div>
  )
}

function Steer({ locked, onAnswer }: AnswerProps<'steer'>) {
  const [v, setV] = useState(6)
  const s = useRef({ v: 6, a: 0, w: 0, pow: 0 })
  const ref = useRef(v)
  ref.current = v
  const cfg = useMemo(refConfig, [])
  const o = operate(v, cfg, v > 25)
  const paint = (g: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number) => {
    const q = s.current
    q.v += (ref.current - q.v) * ease(dt, 0.35)
    const p = operate(q.v, cfg, q.v > 25)
    q.w += (p.rpm - q.w) * ease(dt, 0.7)
    q.pow += (p.elec / 500 - q.pow) * ease(dt, 0.4)
    q.a += ((q.w * TAU) / 60) * dt
    g.clearRect(0, 0, w, h)
    const cx = w * 0.3
    const cy = h * 0.4
    const R = Math.min(w * 0.23, h * 0.36)
    // Wind streaks
    for (let i = 0; i < 34; i++) {
      const y = 12 + ((i * 53) % (h * 0.8))
      const x = ((i * 137 + t * q.v * 34 * (0.7 + (i % 5) * 0.13)) % (w + 120)) - 60
      const l = 10 + q.v * 4
      const e = g.createLinearGradient(x - l, 0, x, 0)
      e.addColorStop(0, 'rgba(214,230,244,0)')
      e.addColorStop(1, `rgba(214,230,244,${0.1 + Math.min(0.5, q.v * 0.02)})`)
      g.strokeStyle = e
      g.lineWidth = 1.6
      g.beginPath()
      g.moveTo(x - l, y)
      g.lineTo(x, y - q.v * 0.1)
      g.stroke()
    }
    g.fillStyle = '#dfe8f1'
    g.beginPath()
    g.moveTo(cx - 3.5, cy)
    g.lineTo(cx - 7, h * 0.9)
    g.lineTo(cx + 7, h * 0.9)
    g.lineTo(cx + 3.5, cy)
    g.fill()
    for (let i = 0; i < 3; i++) {
      g.save()
      g.translate(cx, cy)
      g.rotate(q.a + (i * TAU) / 3)
      const storm = q.v > 25
      g.fillStyle = storm ? '#ff9a3c' : '#fff'
      g.beginPath()
      g.moveTo(0, -R * 0.03)
      g.quadraticCurveTo(R * 0.2, -R * (storm ? 0.03 : 0.09), R * 0.5, -R * 0.04)
      g.lineTo(R, 0)
      g.quadraticCurveTo(R * 0.4, R * 0.05, 0, R * 0.035)
      g.fill()
      g.restore()
    }
    g.fillStyle = '#54708f'
    g.beginPath()
    g.arc(cx, cy, R * 0.07, 0, TAU)
    g.fill()
    // A street of windows shows how much power arrives, without giving the number away
    const n = 8
    const bw = (w * 0.42) / n
    for (let i = 0; i < n; i++) {
      const bh = h * (0.24 + 0.34 * Math.abs(Math.sin(i * 1.7 + 1)))
      const x = w * 0.55 + i * bw
      g.fillStyle = '#0e2238'
      g.fillRect(x, h * 0.9 - bh, bw - 5, bh)
      for (let a = 5; a < bw - 12; a += 10)
        for (let b = 8; b < bh - 8; b += 14) {
          const k = Math.abs(Math.sin(i * 91.7 + a * 12.3 + b * 7.1))
          g.fillStyle = k < q.pow * 1.02 ? '#ffd77a' : 'rgba(150,175,200,.13)'
          g.fillRect(x + a, h * 0.9 - bh + b, 5, 7)
        }
    }
    g.strokeStyle = 'rgba(191,202,214,.35)'
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(0, h * 0.9)
    g.lineTo(w, h * 0.9)
    g.stroke()
  }
  return (
    <div>
      <div className="h-[min(44vh,340px)] overflow-hidden rounded-2xl bg-[#0a1a2e]">
        <Draw paint={paint} label={`Turbine in wind of ${num(v, 1)} metres per second beside a street of windows`} />
      </div>
      <div className="mt-4 grid items-end gap-x-6 gap-y-3 sm:grid-cols-[1fr_auto]">
        <div className={locked ? 'pointer-events-none opacity-70' : ''}>
          <Slider label="Wind speed" unit="m/s" min={0} max={32} step={0.5} value={v} show={num(v, 1)} onChange={setV} accent={FORM.air} />
        </div>
        {locked ? (
          <span className="num pb-2 text-[1.2rem] text-yellow">
            {num(o.elec)}
            <span className="unit">kW</span>
          </span>
        ) : (
          <Button cursor="power" onClick={() => onAnswer(o.state === 'rated')}>
            Hold it there
          </Button>
        )}
      </div>
    </div>
  )
}

const BODY = { choice: Choice, find: Find, order: Order, sort: Sort, predict: Predict, steer: Steer } as const

/* ---------- Celebration ---------- */

function Sparks({ n }: { n: number }) {
  const p = useRef<{ x: number; y: number; vx: number; vy: number; l: number; c: string; s: number }[]>([])
  const left = useRef(n * 26)
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <Draw
        label=""
        paint={(g, w, h, _t, dt) => {
          g.clearRect(0, 0, w, h)
          for (let i = 0; i < 6 && left.current > 0; i++) {
            left.current--
            const side = left.current % 2
            p.current.push({ x: side ? 0 : w, y: h * 0.66, vx: (side ? 1 : -1) * (240 + Math.random() * 620), vy: -420 - Math.random() * 520, l: 2.6, c: ['#FFE600', '#00FFAB', '#00E5FF', '#ffffff'][left.current % 4]!, s: 1.6 + Math.random() * 2.4 })
          }
          p.current = p.current.filter((q) => q.l > 0)
          for (const q of p.current) {
            q.l -= dt
            q.vy += 760 * dt
            q.vx *= 1 - dt * 0.5
            const x0 = q.x
            const y0 = q.y
            q.x += q.vx * dt
            q.y += q.vy * dt
            g.globalAlpha = clamp(q.l, 0, 1)
            g.strokeStyle = q.c
            g.lineWidth = q.s
            g.lineCap = 'round'
            g.beginPath()
            g.moveTo(x0 - q.vx * dt * 1.4, y0 - q.vy * dt * 1.4)
            g.lineTo(q.x, q.y)
            g.stroke()
          }
          g.globalAlpha = 1
        }}
      />
    </div>
  )
}

function Result({ score, onRetry, fresh }: { score: number; onRetry: () => void; fresh: boolean }) {
  const reduced = useUI((s) => s.reduced)
  const [n, setN] = useState(fresh && !reduced ? 0 : score)
  useEffect(() => {
    if (n >= score) return
    const t = setTimeout(() => {
      setN(n + 1)
      sound.click(420 + n * 90)
    }, 170)
    return () => clearTimeout(t)
  }, [n, score])
  return (
    <div className="relative">
      {fresh && !reduced && <Sparks n={score} />}
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
        <div>
          <p className="display flex items-baseline gap-4 text-[clamp(6rem,17vw,15rem)] !leading-[0.8] text-yellow">
            {n}
            <span className="text-[0.26em] tracking-[-0.02em] text-silver">of 10</span>
          </p>
          <p className="display d3 mt-7">{scoreLine(score)}</p>
        </div>
        <Button onClick={onRetry} cursor="power">
          <Icon.restart /> Try the quiz again
        </Button>
      </div>
      <div className="mt-[clamp(40px,7vh,80px)]">
        <CertificateCard />
      </div>
    </div>
  )
}

export function Quiz() {
  const saved = useUI((s) => s.quizAnswers)
  const score = useUI((s) => s.quizScore)
  const set = useUI((s) => s.set)
  const first = () => QUIZ.findIndex((_, i) => ui().quizAnswers[i] === undefined)
  const [at, setAt] = useState<number>(() => (score !== null ? 10 : Object.keys(ui().quizAnswers).length ? first() : -1))
  const [locked, setLocked] = useState<boolean | null>(null)
  const [fresh, setFresh] = useState(false)
  const next = useRef<HTMLDivElement>(null)

  // Restarting the whole experience also clears the quiz
  useEffect(() => {
    if (score === null && Object.keys(saved).length === 0 && (at === 10 || (at > 0 && locked === null))) setAt(-1)
  }, [saved, score, at, locked])

  const answer = (ok: boolean) => {
    if (locked !== null) return
    setLocked(ok)
    set({ quizAnswers: { ...ui().quizAnswers, [at]: ok } })
    if (ok) sound.success()
    else sound.wrong()
    setTimeout(() => next.current?.scrollIntoView({ block: 'nearest', behavior: ui().reduced ? 'auto' : 'smooth' }), 260)
  }
  const go = () => {
    setLocked(null)
    if (at >= QUIZ.length - 1) {
      const s = Object.values(ui().quizAnswers).filter(Boolean).length
      set({ quizScore: s })
      setFresh(true)
      setAt(10)
      if (s >= 5) sound.success()
    } else setAt(at + 1)
  }
  const restart = () => {
    set({ quizAnswers: {}, quizScore: null })
    setLocked(null)
    setFresh(false)
    setAt(0)
  }
  const q = QUIZ[at]
  const Body = q ? (BODY[q.kind] as (p: AnswerProps<Question['kind']>) => React.ReactNode) : null

  return (
    <Section id="quiz" label="Quiz" accent={FORM.delivered} className="solid">
      <div className="wrap flex min-h-[100svh] flex-col justify-center py-[clamp(100px,14vh,170px)]">
        {at === -1 && (
          <div className="grid items-end gap-x-14 gap-y-8 lg:grid-cols-[1.3fr_1fr]">
            <Headline className="display d1">What do you know now?</Headline>
            <div>
              <p className="lead">Ten questions. Some you answer, some you drag into place, and one you steer. Each right answer lights another stretch of the line to the house.</p>
              <div className="mt-7">
                <Button kind="go" cursor="power" onClick={() => setAt(0)}>
                  Start the quiz
                </Button>
              </div>
            </div>
            <div className="lg:col-span-2 lg:mt-[6vh]">
              <PowerLine at={-1} results={{}} />
            </div>
          </div>
        )}
        {q && Body && (
          <>
            <PowerLine at={at} results={saved} />
            <AnimatePresence mode="wait">
              <motion.div key={at} initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }} className="mt-[clamp(26px,5vh,54px)] grid gap-x-16 gap-y-8 lg:grid-cols-[1fr_1.12fr]">
                <div>
                  <p className="num text-mist">
                    {at + 1} of {QUIZ.length}
                  </p>
                  <h2 className="display d3 mt-3 max-w-[15em]">{q.q}</h2>
                  <div ref={next} className="mt-8 min-h-[2rem]" role="status" aria-live="polite">
                    {locked !== null && (
                      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className={`border-l-2 pl-5 ${locked ? 'border-green' : 'border-[#ff9a3c]'}`}>
                        <p className="font-display text-[1.35rem] font-medium tracking-[-0.02em]">{locked ? 'Right.' : 'Not quite.'}</p>
                        <p className="mt-1.5 max-w-[34em] leading-relaxed text-silver">{q.why}</p>
                        <div className="mt-5">
                          <Button kind="go" cursor="power" onClick={go}>
                            {at === QUIZ.length - 1 ? 'See your score' : 'Next question'}
                          </Button>
                        </div>
                      </motion.div>
                    )}
                  </div>
                </div>
                <div>
                  <Body q={q} locked={locked !== null} onAnswer={answer} />
                </div>
              </motion.div>
            </AnimatePresence>
          </>
        )}
        {at === 10 && score !== null && <Result score={score} onRetry={restart} fresh={fresh} />}
      </div>
    </Section>
  )
}
