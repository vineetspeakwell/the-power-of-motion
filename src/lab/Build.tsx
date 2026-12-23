import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { sound } from '@/core/audio'
import { useUI } from '@/core/store'
import { ART, BlueprintDefs, BlueprintStyle, type P } from '@/ui/blueprint'
import { Learned, type LabProps } from './shared'

const PARTS: { id: P; name: string; box: [number, number, number, number]; ok: string; hint: string }[] = [
  { id: 'rotor', name: 'Rotor', box: [168, 4, 62, 308], ok: 'The rotor faces the wind. Its blades turn moving air into a turning force.', hint: 'The rotor belongs at the very front, facing the wind.' },
  { id: 'shaft', name: 'Shaft', box: [230, 132, 66, 52], ok: 'The shaft carries the slow, strong rotation from the rotor into the machinery.', hint: 'The shaft connects the rotor to the gearbox.' },
  { id: 'gearbox', name: 'Gearbox', box: [296, 118, 84, 80], ok: 'The gearbox trades force for speed, so the generator can spin fast.', hint: 'The gearbox sits between the slow shaft and the fast generator.' },
  { id: 'generator', name: 'Generator', box: [382, 112, 108, 92], ok: 'The generator spins magnets past copper. Motion becomes electricity here.', hint: 'The generator comes after the gearbox, at the back.' },
  { id: 'tower', name: 'Tower', box: [318, 212, 108, 272], ok: 'The tower lifts the rotor into faster, steadier wind.', hint: 'The tower carries everything from below.' },
  { id: 'cable', name: 'Electrical connection', box: [430, 330, 84, 160], ok: 'Cables run down inside the tower and out to the grid.', hint: 'The electrical connection starts at the generator and leaves at the foot of the tower.' },
]
const VIEW: Record<P, string> = { rotor: '130 0 150 316', shaft: '214 118 100 78', gearbox: '286 108 100 100', generator: '378 106 116 104', tower: '296 196 156 296', cable: '360 190 156 306' }

export default function Build({ done, onDone }: LabProps) {
  const reduced = useUI((s) => s.reduced)
  const [put, setPut] = useState<P[]>([])
  const [held, setHeld] = useState<P | null>(null)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const [say, setSay] = useState('Drag each part to its place on the drawing. You can also select a part, then a place.')
  const [bad, setBad] = useState<P | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: P; moved: number; x: number; y: number } | null>(null)
  const all = put.length === PARTS.length

  const place = (id: P, slot: P) => {
    if (id === slot) {
      const next = [...put, id]
      setPut(next)
      setSay(PARTS.find((p) => p.id === id)!.ok)
      if (next.length === PARTS.length) {
        onDone()
        setSay('It runs. Wind turns the rotor, the generator makes current, and the house has light.')
      } else sound.spark()
    } else {
      sound.wrong()
      setBad(slot)
      setTimeout(() => setBad(null), 450)
      setSay(PARTS.find((p) => p.id === id)!.hint)
    }
    setHeld(null)
  }
  const slotAt = (x: number, y: number): P | null => {
    const p = new DOMPoint(x, y).matrixTransform(svg.current!.getScreenCTM()!.inverse())
    const open = PARTS.filter((s) => !put.includes(s.id))
    // Small slots win where areas overlap, and near misses count
    const inside = open.filter(({ box: [a, b, w, h] }) => p.x > a - 14 && p.x < a + w + 14 && p.y > b - 14 && p.y < b + h + 14).sort((m, n) => m.box[2] * m.box[3] - n.box[2] * n.box[3])
    return inside[0]?.id ?? null
  }
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current
      if (!d) return
      d.moved += Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y)
      d.x = e.clientX
      d.y = e.clientY
      setPos({ x: e.clientX, y: e.clientY })
    }
    const up = (e: PointerEvent) => {
      const d = drag.current
      if (!d) return
      drag.current = null
      if (d.moved > 10) {
        const s = slotAt(e.clientX, e.clientY)
        if (s) place(d.id, s)
        else setHeld(null)
      }
    }
    const cancel = () => {
      drag.current = null
      setHeld(null)
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', cancel)
    return () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', cancel)
    }
  })

  const run = all && !reduced
  return (
    <div className="grid h-full lg:grid-cols-[1fr_20.5rem]">
      <BlueprintStyle />
      <div className="relative min-h-[min(56svh,430px)] lg:min-h-[560px]">
        <svg ref={svg} viewBox="60 -6 560 506" className="absolute inset-0 h-full w-full" role="group" aria-label="Blueprint of a wind turbine with empty places for six parts">
          <BlueprintDefs />
          {/* Nacelle shell as a drawing */}
          <path d="M226 112c40-12 200-14 262-6 16 2 22 12 22 30v48c0 16-8 24-22 25-84 6-210 5-262-5Z" fill="rgb(0 140 255 / .06)" stroke="#6fb6ec" strokeWidth="1.5" strokeDasharray="7 6" />
          <path d="M70 490h540" stroke="#6fb6ec" strokeOpacity=".5" strokeWidth="1.5" />
          {/* House that gets the power */}
          <g transform="translate(534 424)">
            <path d="M0 64V24L32-4 64 24v40Z" fill={all ? '#1d3a4c' : '#0e2033'} stroke="#6fb6ec" strokeWidth="1.5" />
            <rect x="10" y="32" width="16" height="16" fill={all ? '#ffd77a' : '#14283d'} style={all ? { filter: 'drop-shadow(0 0 10px #ffb93f)' } : undefined} />
            <rect x="38" y="32" width="16" height="16" fill={all ? '#ffd77a' : '#14283d'} style={all ? { filter: 'drop-shadow(0 0 10px #ffb93f)' } : undefined} />
            <path d="M-28 42H0" stroke={all ? '#00FFAB' : '#26405c'} strokeWidth="4" strokeDasharray={all ? '7 12' : undefined} className={run ? 'bt-flow' : ''} />
          </g>
          {/* Empty places */}
          {PARTS.map((p) => {
            if (put.includes(p.id)) return null
            const [x, y, w, h] = p.box
            return (
              <g key={p.id}>
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx="8"
                  fill={bad === p.id ? 'rgb(255 122 26 / .3)' : held ? 'rgb(0 229 255 / .10)' : 'rgb(191 202 214 / .04)'}
                  stroke={bad === p.id ? '#ff7a1a' : held ? '#00E5FF' : '#5d7fa3'}
                  strokeWidth="1.5"
                  strokeDasharray="5 5"
                  role="button"
                  tabIndex={0}
                  className="cursor-pointer transition-colors"
                  aria-label={held ? `Place the ${held} here` : 'Empty place'}
                  data-cursor="connect"
                  onClick={() => held && !drag.current && place(held, p.id)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && held && (e.preventDefault(), place(held, p.id))}
                />
              </g>
            )
          })}
          {(['tower', 'cable', 'shaft', 'generator', 'gearbox', 'rotor'] as P[])
            .filter((p) => put.includes(p))
            .map((p) => (
              <motion.g key={p} initial={{ opacity: 0, scale: 1.12 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 17 }}>
                {ART[p](run)}
              </motion.g>
            ))}
          {all && [0, 1, 2, 3].map((i) => <path key={i} d={`M66 ${60 + i * 62}H156`} stroke="#BFCAD6" strokeWidth="2" strokeLinecap="round" strokeDasharray="14 20" className={run ? 'bt-flow' : ''} />)}
        </svg>
      </div>
      <div className="flex flex-col gap-4 border-t border-[var(--line)] p-5 lg:border-l lg:border-t-0 lg:p-6">
        <p className="min-h-[5.2em] text-[1.02rem] leading-relaxed" role="status">
          {say}
        </p>
        <div className="grid grid-cols-3 gap-2 lg:grid-cols-2" role="group" aria-label="Parts">
          {PARTS.map((p) => {
            const used = put.includes(p.id)
            return (
              <button
                key={p.id}
                type="button"
                disabled={used}
                aria-pressed={held === p.id}
                data-cursor="drag"
                className={`touch-none select-none rounded-xl border p-2 text-center text-[0.82rem] leading-tight transition-all ${used ? 'border-green/50 text-mist' : held === p.id ? 'border-cyan bg-cyan/15' : 'cursor-grab border-[var(--line)] bg-silver/[0.05] hover:border-silver/60'}`}
                onPointerDown={(e) => {
                  if (used) return
                  e.currentTarget.releasePointerCapture?.(e.pointerId)
                  drag.current = { id: p.id, moved: 0, x: e.clientX, y: e.clientY }
                  setPos({ x: e.clientX, y: e.clientY })
                  setHeld(p.id)
                  sound.click(640)
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return
                  e.preventDefault()
                  setHeld(held === p.id ? null : p.id)
                }}
              >
                <svg viewBox={VIEW[p.id]} className={`mx-auto h-16 w-full ${used ? 'opacity-25' : ''}`} aria-hidden="true">
                  {ART[p.id](false)}
                </svg>
                <span className="mt-1 block">{p.name}</span>
              </button>
            )
          })}
        </div>
        {put.length > 0 && (
          <button
            type="button"
            className="chip self-start"
            onClick={() => {
              setPut([])
              setHeld(null)
              setSay('Drag each part to its place on the drawing.')
              sound.click(400)
            }}
          >
            Take it apart
          </button>
        )}
        <Learned show={all || done}>Order matters: wind, rotor, shaft, gearbox, generator, cable. Each part hands energy to the next, and the tower holds them where the wind is.</Learned>
      </div>
      <AnimatePresence>
        {held && drag.current && drag.current.moved > 6 && (
          <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} className="pointer-events-none fixed left-0 top-0 z-[120]" style={{ translate: `${pos.x - 60}px ${pos.y - 60}px` }}>
            <svg viewBox={VIEW[held]} className="h-[120px] w-[120px] drop-shadow-[0_12px_30px_rgb(0_229_255/0.5)]" aria-hidden="true">
              {ART[held](false)}
            </svg>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
