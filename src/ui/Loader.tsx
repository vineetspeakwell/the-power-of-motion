import { useEffect, useRef, useState } from 'react'
import { bootProgress, useBoot } from '@/core/boot'
import { engine, gsap } from '@/core/engine'
import { ease } from '@/core/physics'
import { ui, useUI } from '@/core/store'
import { views } from '@/core/views'

const R = 128
const C = 2 * Math.PI * R

/** A rotor that gathers speed as the real work completes. */
export function Loader() {
  const root = useRef<HTMLDivElement>(null)
  const rotor = useRef<SVGGElement>(null)
  const arc = useRef<SVGCircleElement>(null)
  const tip = useRef<SVGCircleElement>(null)
  const pct = useRef<HTMLSpanElement>(null)
  const label = useBoot((s) => s.label)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    let shown = 0
    let angle = 0
    let w = 0
    let ended = false
    const off = engine.add((t, dt) => {
      const p = bootProgress(useBoot.getState())
      shown += (p - shown) * ease(dt, 0.35)
      if (p >= 1 && shown > 0.985) shown = 1
      w += (20 + shown * shown * 560 - w) * ease(dt, 0.6)
      angle += w * dt
      rotor.current?.setAttribute('transform', `rotate(${angle} 160 160)`)
      if (arc.current) arc.current.style.strokeDashoffset = String(C * (1 - shown))
      tip.current?.setAttribute('transform', `rotate(${shown * 360} 160 160)`)
      if (pct.current) pct.current.textContent = String(Math.round(shown * 100))
      if (shown === 1 && !ended && t > 0.8) {
        ended = true
        finish()
      }
    }, 40)
    const finish = () => {
      off()
      ui().set({ ready: true })
      engine.measure()
      const el = root.current
      if (!el) return setGone(true)
      if (ui().reduced) return void gsap.to(el, { opacity: 0, duration: 0.4, onComplete: () => setGone(true) })
      // Open like an iris, centred on the real rotor behind it
      const hub = views.point('hub')
      const x = hub.on ? hub.x : innerWidth / 2
      const y = hub.on ? hub.y : innerHeight / 2
      const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 60
      const o = { r: 0 }
      gsap.to(el.querySelector('[data-core]'), { x: x - innerWidth / 2, y: y - innerHeight / 2, scale: 1.7, opacity: 0, duration: 1.05, ease: 'power3.in' })
      gsap.to(o, {
        r: far,
        duration: 1.5,
        delay: 0.42,
        ease: 'power3.inOut',
        onUpdate: () => {
          const m = `radial-gradient(circle at ${x}px ${y}px, transparent ${o.r}px, #000 ${o.r + 90}px)`
          el.style.maskImage = m
          el.style.setProperty('-webkit-mask-image', m)
        },
        onComplete: () => setGone(true),
      })
    }
    return off
  }, [])

  useEffect(() => {
    if (!gone) return
    document.documentElement.style.overflow = ''
    engine.lenis?.start()
  }, [gone])
  useEffect(() => {
    document.documentElement.style.overflow = 'hidden'
  }, [])

  const reduced = useUI((s) => s.reduced)
  if (gone) return null
  return (
    <div ref={root} className="fixed inset-0 z-[100] grid place-items-center bg-night" role="status" aria-live="polite" aria-label="Loading">
      <div data-core className="flex flex-col items-center">
        <svg viewBox="0 0 320 320" className="w-[min(62vw,320px)]" aria-hidden="true">
          <defs>
            <linearGradient id="ld" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#00E5FF" />
              <stop offset="1" stopColor="#FFE600" />
            </linearGradient>
            <filter id="ldg" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="5" />
            </filter>
          </defs>
          <circle cx="160" cy="160" r={R} fill="none" stroke="#BFCAD6" strokeOpacity="0.14" strokeWidth="1.5" />
          <g transform="rotate(-90 160 160)">
            <circle cx="160" cy="160" r={R} fill="none" stroke="url(#ld)" strokeWidth="7" strokeDasharray={C} strokeDashoffset={C} opacity="0.55" filter="url(#ldg)" />
            <circle ref={arc} cx="160" cy="160" r={R} fill="none" stroke="url(#ld)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C} />
          </g>
          <circle ref={tip} cx="160" cy={160 - R} r="5" fill="#fff" style={{ filter: 'drop-shadow(0 0 8px #FFE600)' }} />
          <path d="M157.5 172h5l5 120h-15z" fill="#BFCAD6" opacity="0.35" />
          <g ref={rotor} fill="#F2F7FC">
            {[0, 120, 240].map((a) => (
              <path key={a} d="M154 160c-3.5-12-3-26 1-40 1.6-20 3-42 4.8-66 3.6 24 6.4 46 6.6 68 .6 14-.4 26-4.4 38z" transform={`rotate(${a} 160 160)`} />
            ))}
            <circle cx="160" cy="160" r="9" />
          </g>
          <circle cx="160" cy="160" r="3.5" fill="#050810" />
        </svg>
        <p className="mt-2 text-center">
          <span className="num text-[2.4rem] leading-none">
            <span ref={pct}>0</span>
          </span>
          <span className="unit">%</span>
        </p>
        <p className="mt-2 text-mist">{label}</p>
        {reduced && <p className="small mt-3">Reduced motion is on. Everything still works, with calmer movement.</p>}
      </div>
    </div>
  )
}
