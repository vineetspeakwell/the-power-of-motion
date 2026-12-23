import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { clamp } from '@/core/physics'
import { useTick } from './kit'

/** Width of an element, kept current. */
export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.round(e!.contentRect.width)))
    if (ref.current) ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

export interface LineSpec {
  name: string
  color: string
  pts: [number, number][]
  area?: boolean
  dashed?: boolean
}

/**
 * Line chart with a live marker, crosshair and tooltip. Arrow keys move the
 * crosshair, and a hidden table carries the same numbers for screen readers.
 */
export function LineChart({ title, note, lines, x, y, xTicks, yTicks, xLabel, yLabel, height = 200, marks = [], live, liveName, fx = String, fy = String }: {
  title: ReactNode
  note?: ReactNode
  lines: LineSpec[]
  x: [number, number]
  y: [number, number]
  xTicks: number[]
  yTicks: number[]
  xLabel: string
  yLabel: string
  height?: number
  marks?: { x: number; label: string }[]
  /** Current operating point, read every frame */
  live?: () => { x: number; y: number }
  liveName?: string
  fx?: (v: number) => string
  fy?: (v: number) => string
}) {
  const [box, w] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const id = useId()
  const m = { l: 46, r: 12, t: 26, b: 38 }
  const iw = Math.max(10, w - m.l - m.r)
  const ih = height - m.t - m.b
  const X = (v: number) => m.l + ((v - x[0]) / (x[1] - x[0])) * iw
  const Y = (v: number) => m.t + ih - ((clamp(v, y[0], y[1]) - y[0]) / (y[1] - y[0])) * ih
  const paths = useMemo(
    () => lines.map((l) => l.pts.map(([a, b], i) => `${i ? 'L' : 'M'}${X(a).toFixed(1)} ${Y(b).toFixed(1)}`).join('')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lines, w, x[0], x[1], y[0], y[1], height],
  )
  const dot = useRef<SVGGElement>(null)
  const drop = useRef<SVGPathElement>(null)
  const pos = useRef({ x: 0, y: 0, init: false })
  const host = useTick((_t, dt) => {
    if (!live || !dot.current || w < 40) return
    const p = live()
    const tx = X(clamp(p.x, x[0], x[1]))
    const ty = Y(p.y)
    const q = pos.current
    const k = q.init ? 1 - Math.exp(-dt / 0.12) : 1
    q.init = true
    q.x += (tx - q.x) * k
    q.y += (ty - q.y) * k
    dot.current.setAttribute('transform', `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})`)
    drop.current?.setAttribute('d', `M${q.x.toFixed(1)} ${q.y.toFixed(1)}V${m.t + ih}`)
  })
  const main = lines[0]!
  const at = (px: number) => {
    const v = x[0] + ((px - m.l) / iw) * (x[1] - x[0])
    let best = 0
    main.pts.forEach((p, i) => {
      if (Math.abs(p[0] - v) < Math.abs(main.pts[best]![0] - v)) best = i
    })
    return best
  }
  const h = hover !== null ? main.pts[hover] : undefined
  return (
    <figure ref={host} className="m-0 min-w-0">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="font-display text-[1.02rem] font-medium tracking-[-0.01em]">{title}</span>
        {lines.length > 1 && (
          <span className="flex flex-wrap gap-x-4 text-[0.8rem] text-mist">
            {lines.map((l) => (
              <span key={l.name} className="flex items-center gap-1.5">
                <span className="h-[3px] w-4 rounded" style={{ background: l.color }} />
                {l.name}
              </span>
            ))}
          </span>
        )}
      </figcaption>
      <div ref={box} className="relative mt-1">
        <svg
          width={w || 300}
          height={height}
          className="block touch-pan-y overflow-visible"
          role="img"
          tabIndex={0}
          aria-labelledby={id}
          onPointerMove={(e) => setHover(at(e.clientX - e.currentTarget.getBoundingClientRect().left))}
          onPointerLeave={() => setHover(null)}
          onBlur={() => setHover(null)}
          onKeyDown={(e) => {
            const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
            if (!d) return
            e.preventDefault()
            setHover((v) => clamp((v ?? 0) + d * Math.max(1, Math.round(main.pts.length / 40)), 0, main.pts.length - 1))
          }}
        >
          <title id={id}>{`${typeof title === 'string' ? title : liveName ?? ''}. ${yLabel} against ${xLabel}.`}</title>
          {yTicks.map((t) => (
            <g key={t}>
              <path d={`M${m.l} ${Y(t)}H${m.l + iw}`} stroke="#BFCAD6" strokeOpacity={t === y[0] ? 0.4 : 0.13} />
              <text x={m.l - 8} y={Y(t) + 4} textAnchor="end" fill="#A6B3C5" fontSize="11.5" fontFamily="JetBrains Mono">
                {fy(t)}
              </text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text key={t} x={X(t)} y={m.t + ih + 17} textAnchor="middle" fill="#A6B3C5" fontSize="11.5" fontFamily="JetBrains Mono">
              {fx(t)}
            </text>
          ))}
          <text x={m.l + iw} y={height - 4} textAnchor="end" fill="#A6B3C5" fontSize="12" fontFamily="Inter">
            {xLabel}
          </text>
          <text x={m.l - 8} y={11} textAnchor="end" fill="#A6B3C5" fontSize="12" fontFamily="Inter">
            {yLabel}
          </text>
          {marks.map((k) => (
            <g key={k.label}>
              <path d={`M${X(k.x)} ${m.t}V${m.t + ih}`} stroke="#A6B3C5" strokeOpacity=".55" strokeWidth="1.5" strokeDasharray="6 4" />
              <text x={X(k.x) + 5} y={m.t + 10} fill="#C9D5E2" fontSize="11.5" fontFamily="Inter">
                {k.label}
              </text>
            </g>
          ))}
          {lines.map((l, i) => (
            <g key={l.name}>
              {l.area && <path d={`${paths[i]}L${X(l.pts[l.pts.length - 1]![0])} ${Y(y[0])}L${X(l.pts[0]![0])} ${Y(y[0])}Z`} fill={l.color} opacity=".1" />}
              <path d={paths[i]} fill="none" stroke={l.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={l.dashed ? '5 5' : undefined} />
            </g>
          ))}
          {live && (
            <>
              <path ref={drop} stroke="#fff" strokeOpacity=".4" />
              <g ref={dot}>
                <circle r="13" fill="#FFE600" opacity=".22">
                  <animate attributeName="r" values="9;16;9" dur="2s" repeatCount="indefinite" />
                </circle>
                <circle r="6" fill="#FFE600" stroke="#081426" strokeWidth="2" />
              </g>
            </>
          )}
          {h && (
            <g pointerEvents="none">
              <path d={`M${X(h[0])} ${m.t}V${m.t + ih}`} stroke="#fff" strokeOpacity=".5" />
              {lines.map((l) => {
                const p = l.pts[hover!]
                return p ? <circle key={l.name} cx={X(p[0])} cy={Y(p[1])} r="4.5" fill={l.color} stroke="#081426" strokeWidth="2" /> : null
              })}
            </g>
          )}
        </svg>
        {h && (
          <div className="pointer-events-none absolute top-0 z-10 rounded-lg border border-[var(--line)] bg-night/95 px-3 py-2 text-[0.82rem] shadow-xl" style={{ left: clamp(X(h[0]) + 12, 0, Math.max(0, w - 150)), transform: X(h[0]) > w - 170 ? 'translateX(calc(-100% + 130px))' : undefined }}>
            <div className="num text-white">
              {fx(h[0])} <span className="text-mist">{xLabel}</span>
            </div>
            {lines.map((l) => {
              const p = l.pts[hover!]
              return p ? (
                <div key={l.name} className="mt-0.5 flex items-center gap-2 whitespace-nowrap text-silver">
                  <span className="h-[3px] w-3 rounded" style={{ background: l.color }} />
                  {l.name} <span className="num ml-auto pl-3 text-white">{fy(p[1])}</span>
                </div>
              ) : null
            })}
          </div>
        )}
      </div>
      {note && <p className="small mt-1">{note}</p>}
      <div className="sr-only">
      <table>
        <caption>{typeof title === 'string' ? title : yLabel}</caption>
        <thead>
          <tr>
            <th>{xLabel}</th>
            {lines.map((l) => (
              <th key={l.name}>{l.name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {main.pts
            .filter((_, i) => i % Math.max(1, Math.round(main.pts.length / 12)) === 0)
            .map((p, i) => (
              <tr key={i}>
                <td>{fx(p[0])}</td>
                {lines.map((l) => (
                  <td key={l.name}>{fy(l.pts.find((q) => q[0] === p[0])?.[1] ?? 0)}</td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
      </div>
    </figure>
  )
}

/** Round axis limits: 1, 2 or 5 times a power of ten. */
export function niceMax(v: number, steps = 4): [number, number[]] {
  const raw = Math.max(v, 1e-9) / steps
  const p = 10 ** Math.floor(Math.log10(raw))
  const s = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw * 0.999)!
  const n = Math.ceil(v / s - 0.001)
  return [n * s, Array.from({ length: n + 1 }, (_, i) => i * s)]
}
