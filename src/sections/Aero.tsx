import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { flowAt, forces, makeFoil, outline, stallOf, wake, type Vel } from '@/core/airfoil'
import { engine } from '@/core/engine'
import { num } from '@/core/format'
import { aeroPoint, BETZ, clamp, ease, lerp, REF, rpmToRad, smooth, sweptArea, TAU } from '@/core/physics'
import { ui, useUI } from '@/core/store'
import { FORM } from '@/content/sections'
import { Draw, Eng, Headline, Readout, Section, Slider, Track, useTick } from '@/ui/kit'

/** Live state of the wind tunnel, shared by its canvases and readouts. */
const W = { v: 9, yaw: 0, pitch: 0, len: 20, rho: 1.225, cut: 0.62, rpm: 0, alpha: 6, angle: 0, torque: 0, mech: 0, cp: 0, veff: 9, cl: 0, cd: 0 }
type Focus = 'wind' | 'pressure' | 'lift' | 'drag' | 'shape' | 'attack' | 'torque' | 'energy'

const IDEAS: { id: Focus; name: string; text: string; eng?: string }[] = [
  { id: 'wind', name: 'Wind movement', text: 'Wind is air with kinetic energy. The turbine works by slowing it down a little and keeping some of that energy.', eng: 'Power in the wind through the rotor: P = ½ρAv³. Doubling the speed brings twice the air, each kilogram carrying four times the energy.' },
  { id: 'pressure', name: 'Air pressure', text: 'Air speeds up over the curved side, and its pressure drops. Under the blade it moves slower and pushes harder. Blue shows low pressure, yellow shows high.', eng: 'Colour shows the pressure coefficient, Cp = 1 − (local speed ÷ free speed)², scaled by dynamic pressure ½ρv².' },
  { id: 'lift', name: 'Aerodynamic lift', text: 'The blade turns the airflow, and the air pushes back. That push, at right angles to the flow, is lift. It drives the rotor.', eng: 'Pressure difference and flow turning are two descriptions of the same force, not rival explanations.' },
  { id: 'drag', name: 'Drag', text: 'Air also resists, pushing the blade backwards along the flow. A good blade makes far more lift than drag.', eng: 'The lift-to-drag ratio matters most near the tip, where the blade is moving fastest.' },
  { id: 'shape', name: 'Blade shape', text: 'Rounded at the front, sharp at the back, curved on top. Slide the cut along the blade: it is thick near the hub for strength and thin near the tip for speed.' },
  { id: 'attack', name: 'Angle of attack', text: 'The angle between the blade and the air meeting it. A little more angle gives more lift. Too much, and the flow breaks away: the blade stalls.', eng: 'In this model separation begins near 14 degrees. Change the pitch to a negative value to provoke it.' },
  { id: 'torque', name: 'Rotational torque', text: 'Lift leans slightly forward. That forward part, acting far from the centre, twists the hub round. Longer blades have more leverage.', eng: 'Torque Q = P ÷ ω. Large rotors turn slowly, so their torque is enormous.' },
  { id: 'energy', name: 'Mechanical energy', text: 'A twisting force that keeps moving does work. The spinning shaft now carries mechanical power, ready for the generator.', eng: 'This section stops at the shaft. Gearbox and generator losses come next.' },
]

/** Physics for this section, settled a little each frame so gusts have a visible effect. */
function solve(dt: number) {
  const a = aeroPoint(W.v, W.yaw, W.pitch, W.len, W.rho)
  W.rpm += (a.rpm - W.rpm) * ease(dt, 1.1)
  W.torque += (a.torque - W.torque) * ease(dt, 0.4)
  W.mech += (a.mech - W.mech) * ease(dt, 0.4)
  W.cp = a.cp
  W.veff = a.veff
  const w = rpmToRad(W.rpm)
  const r = Math.max(0.16, W.cut) * W.len
  // Angle of the air meeting this slice, against the angle the blade is set at
  const phi = Math.atan2(Math.max(0.05, a.veff) * 0.667, Math.max(0.05, w * r))
  const best = Math.atan2(0.667, REF.tsr * Math.max(0.16, W.cut))
  const set = best - (6 * Math.PI) / 180 + (W.pitch * Math.PI) / 180
  const al = clamp(((phi - set) * 180) / Math.PI, -14, 34)
  W.alpha += (al - W.alpha) * ease(dt, 0.14)
  W.angle += w * dt
}

const thickAt = (cut: number) => lerp(0.3, 0.11, smooth(0.12, 0.85, cut))

function useTunnel(focus: React.RefObject<Focus>) {
  const S = useRef({
    field: null as HTMLCanvasElement | null,
    trail: null as HTMLCanvasElement | null,
    key: '',
    px: new Float32Array(0),
    foil: makeFoil(0.15, 0.04),
  })
  return (g: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number) => {
    const s = S.current
    const n = ui().tier === 'high' ? 1100 : ui().tier === 'medium' ? 700 : 380
    if (s.px.length !== n * 4) {
      s.px = new Float32Array(n * 4)
      for (let i = 0; i < n; i++) s.px.set([Math.random(), Math.random(), 0.3 + Math.random() * 0.7, Math.random()], i * 4)
    }
    const narrow = w < 700
    const sc = narrow ? w / 6.2 : Math.min(w / 8.4, h / 3.6)
    const cx = narrow ? w * 0.47 : w * 0.45
    const cy = h * 0.5
    const th = thickAt(W.cut)
    const f = (s.foil = makeFoil(th, 0.042))
    const al = (W.alpha * Math.PI) / 180
    const st = stallOf(W.alpha)
    const q = clamp((W.v / 12) ** 2 * (W.rho / 1.225), 0, 2.2)
    const vel: Vel = { u: 0, v: 0, solid: false }

    /* Pressure field: recomputed only when something changes */
    s.field ??= document.createElement('canvas')
    const key = `${W.alpha.toFixed(1)}|${th.toFixed(3)}|${q.toFixed(2)}|${w}|${h}`
    if (key !== s.key) {
      s.key = key
      const fw = Math.min(300, Math.round(w / 5))
      const fh = Math.max(24, Math.round((fw * h) / w))
      if (s.field.width !== fw || s.field.height !== fh) {
        s.field.width = fw
        s.field.height = fh
      }
      const c = s.field.getContext('2d')!
      const im = c.createImageData(fw, fh)
      const d = im.data
      const gain = 0.35 + 0.65 * Math.min(1.25, q)
      for (let j = 0; j < fh; j++)
        for (let i = 0; i < fw; i++) {
          const X = ((i + 0.5) * (w / fw) - cx) / sc
          const Y = (cy - (j + 0.5) * (h / fh)) / sc
          flowAt(f, al, st, X, Y, vel, true)
          let cpv = 1 - (vel.u * vel.u + vel.v * vel.v)
          if (st > 0) cpv = lerp(cpv, -0.42, st * wake(al, X, Y))
          const o = (j * fw + i) * 4
          const lo = clamp(-cpv * 0.62 * gain, 0, 1)
          const hi = clamp(cpv * 1.15 * gain, 0, 1)
          d[o] = 7 + hi * 236 - lo * 5
          d[o + 1] = 17 + hi * 190 + lo * 150
          d[o + 2] = 33 + lo * 222 - hi * 22
          d[o + 3] = 255
        }
      c.putImageData(im, 0, 0)
    }
    g.globalAlpha = 1
    g.imageSmoothingQuality = 'high'
    const pf = focus.current === 'pressure'
    g.fillStyle = '#07111f'
    g.fillRect(0, 0, w, h)
    g.globalAlpha = pf ? 1 : 0.72
    g.drawImage(s.field, 0, 0, w, h)
    g.globalAlpha = 1

    /* Air, as particles that leave short trails */
    s.trail ??= document.createElement('canvas')
    const T = s.trail
    const d = Math.min(devicePixelRatio, 1.5)
    if (T.width !== Math.round(w * d) || T.height !== Math.round(h * d)) {
      T.width = Math.round(w * d)
      T.height = Math.round(h * d)
    }
    const c = T.getContext('2d')!
    c.setTransform(d, 0, 0, d, 0, 0)
    c.globalCompositeOperation = 'destination-out'
    c.fillStyle = `rgba(0,0,0,${1 - Math.exp(-dt * 5.5)})`
    c.fillRect(0, 0, w, h)
    c.globalCompositeOperation = 'source-over'
    c.lineWidth = focus.current === 'wind' ? 1.7 : 1.15
    c.lineCap = 'round'
    const k = (0.16 + W.v * 0.105) * dt * (ui().reduced ? 0.4 : 1)
    const x0 = -cx / sc
    const span = w / sc
    const hh = h / sc
    for (let b = 0; b < 3; b++) {
      c.strokeStyle = ['rgba(150,190,225,.55)', 'rgba(205,232,250,.75)', 'rgba(255,255,255,.95)'][b]!
      c.beginPath()
      for (let i = b; i < n; i += 3) {
        const o = i * 4
        const X = x0 + s.px[o]! * span
        const Y = (0.5 - s.px[o + 1]!) * hh
        flowAt(f, al, st, X, Y, vel)
        let { u, v } = vel
        if (st > 0) {
          const m = st * wake(al, X, Y)
          if (m > 0) {
            const e = i * 1.7
            u = u * (1 - 0.9 * m) + m * 0.75 * Math.sin(Y * 7 + t * 5 + e)
            v = v * (1 - 0.9 * m) + m * 0.75 * Math.cos(X * 6 - t * 4.4 + e)
          }
        }
        const nx = X + u * k * 2.6
        const ny = Y + v * k * 2.6
        s.px[o + 2]! -= dt * 0.06
        if (vel.solid || nx > x0 + span || s.px[o + 2]! < 0 || Math.abs(ny) > hh * 0.52) {
          s.px[o] = vel.solid || s.px[o + 2]! < 0 ? Math.random() * 0.98 : -0.01
          s.px[o + 1] = Math.random()
          s.px[o + 2] = 0.4 + Math.random() * 0.6
          continue
        }
        c.moveTo(cx + X * sc, cy - Y * sc)
        c.lineTo(cx + nx * sc, cy - ny * sc)
        s.px[o] = (nx - x0) / span
        s.px[o + 1] = 0.5 - ny / hh
      }
      c.stroke()
    }
    g.globalAlpha = clamp(W.v / 5, 0.15, 1)
    g.drawImage(T, 0, 0, w, h)
    g.globalAlpha = 1

    /* The blade section */
    const pts = outline(f)
    const ca = Math.cos(al)
    const sa = Math.sin(al)
    const P = (x: number, y: number): [number, number] => [cx + (x * ca + y * sa) * sc, cy - (-x * sa + y * ca) * sc]
    g.beginPath()
    pts.forEach(([x, y], i) => {
      const [a, b] = P(x, y)
      if (i) g.lineTo(a, b)
      else g.moveTo(a, b)
    })
    g.closePath()
    const gr = g.createLinearGradient(cx, cy - sc * 0.6, cx, cy + sc * 0.5)
    gr.addColorStop(0, '#ffffff')
    gr.addColorStop(0.5, '#c9d6e3')
    gr.addColorStop(1, '#6d8096')
    g.fillStyle = gr
    g.fill()
    g.strokeStyle = 'rgba(5,8,16,.8)'
    g.lineWidth = 1.2
    g.stroke()
    // Shear webs inside, as in a real blade
    g.save()
    g.clip()
    g.strokeStyle = 'rgba(20,40,66,.5)'
    g.lineWidth = Math.max(2, sc * 0.035)
    for (const x of [-0.95, -0.1]) {
      const [a, b] = P(x, 1)
      const [c2, d2] = P(x, -1)
      g.beginPath()
      g.moveTo(a, b)
      g.lineTo(c2, d2)
      g.stroke()
    }
    g.restore()

    /* Forces */
    const { cl, cd } = forces(f, W.alpha, th)
    W.cl = cl
    W.cd = cd
    const [ox, oy] = P(-1, 0.06)
    const arrow = (dx: number, dy: number, col: string, name: string, strong: boolean, side = 1) => {
      const L = Math.hypot(dx, dy)
      if (L < 9) return
      const ux = dx / L
      const uy = dy / L
      g.globalAlpha = strong ? 1 : 0.8
      g.strokeStyle = g.fillStyle = col
      g.lineWidth = strong ? 5 : 3
      g.beginPath()
      g.moveTo(ox, oy)
      g.lineTo(ox + dx - ux * 12, oy + dy - uy * 12)
      g.stroke()
      g.beginPath()
      g.moveTo(ox + dx, oy + dy)
      g.lineTo(ox + dx - ux * 17 - uy * 8, oy + dy - uy * 17 + ux * 8)
      g.lineTo(ox + dx - ux * 17 + uy * 8, oy + dy - uy * 17 - ux * 8)
      g.fill()
      g.font = `600 ${narrow ? 13 : 16}px "Space Grotesk"`
      g.textAlign = side > 0 ? 'left' : 'right'
      g.fillStyle = '#fff'
      if (L > 30) g.fillText(name, ox + dx + side * 12, oy + dy + 5)
      g.globalAlpha = 1
    }
    const F = Math.min(h * 0.4, sc * 1.5)
    arrow(0, -clamp(cl * q * 1.15, -1.1, 1.2) * F, '#00E5FF', 'Lift', focus.current === 'lift' || focus.current === 'torque', -1)
    arrow(clamp(cd * q * 5, 0, 1.2) * F, 0, '#FFE600', 'Drag', focus.current === 'drag')

    /* Angle of attack */
    if (focus.current === 'attack' || Math.abs(W.alpha) > 13) {
      const [lx, ly] = P(-2, 0)
      g.strokeStyle = 'rgba(255,255,255,.8)'
      g.setLineDash([5, 5])
      g.lineWidth = 1.2
      g.beginPath()
      g.moveTo(lx - sc * 1.1, ly)
      g.lineTo(lx + sc * 1.6, ly)
      g.moveTo(lx, ly)
      g.lineTo(lx + Math.cos(al) * sc * 1.6, ly + Math.sin(al) * sc * 1.6)
      g.stroke()
      g.setLineDash([])
      g.beginPath()
      g.arc(lx, ly, sc * 1.05, 0, al, al < 0)
      g.strokeStyle = '#fff'
      g.lineWidth = 2
      g.stroke()
      g.font = '500 15px "JetBrains Mono"'
      g.textAlign = 'left'
      g.fillStyle = '#fff'
      g.fillText(`${W.alpha.toFixed(1)}°`, lx + sc * 1.16, ly + Math.sin(al * 0.5) * sc * 1.16 + 5)
    }
    /* Region names sit on the regions */
    if (q > 0.12) {
      g.font = `500 ${narrow ? 12 : 14}px Inter`
      g.textAlign = 'center'
      g.fillStyle = 'rgba(255,255,255,.92)'
      const [ax, ay] = P(-0.05, 0.72 + th)
      const [bx, by] = P(0.3, -0.62 - th * 0.4)
      g.fillText(st > 0.4 ? 'Separated flow: stall' : 'Low pressure', ax, ay - 4)
      g.fillText('Higher pressure', bx, by + 8)
    }
  }
}

/** Front view of the rotor: blade length, swept circle, speed, and the wind's heading. */
function paintRotor(g: CanvasRenderingContext2D, w: number, h: number) {
  g.clearRect(0, 0, w, h)
  const R = (Math.min(w, h) * 0.46 * W.len) / 40
  const cx = w / 2
  const cy = h / 2
  const full = Math.min(w, h) * 0.46
  g.strokeStyle = 'rgba(191,202,214,.25)'
  g.setLineDash([3, 5])
  g.beginPath()
  g.arc(cx, cy, full, 0, TAU)
  g.stroke()
  g.setLineDash([])
  g.fillStyle = 'rgba(0,229,255,.1)'
  g.strokeStyle = 'rgba(0,229,255,.8)'
  g.lineWidth = 1.5
  g.beginPath()
  g.arc(cx, cy, R, 0, TAU)
  g.fill()
  g.stroke()
  g.save()
  g.translate(cx, cy)
  // Turned away from the wind, the rotor presents a narrower face
  g.scale(Math.cos((W.yaw * Math.PI) / 180), 1)
  g.rotate(W.angle)
  g.fillStyle = '#eef4fa'
  for (let i = 0; i < 3; i++) {
    g.rotate(TAU / 3)
    g.beginPath()
    g.moveTo(-R * 0.02, 0)
    g.quadraticCurveTo(-R * 0.045, -R * 0.2, -R * 0.02, -R * 0.55)
    g.lineTo(R * 0.004, -R)
    g.quadraticCurveTo(R * 0.075, -R * 0.42, R * 0.07, -R * 0.24)
    g.quadraticCurveTo(R * 0.05, -R * 0.08, R * 0.02, 0)
    g.fill()
    // where the section is cut
    g.strokeStyle = '#FFE600'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(-R * 0.06, -R * W.cut)
    g.lineTo(R * 0.085, -R * W.cut)
    if (i === 0) g.stroke()
  }
  g.beginPath()
  g.arc(0, 0, Math.max(3, R * 0.06), 0, TAU)
  g.fill()
  g.restore()
}

/** Drag along a real blade outline to choose where to slice it. */
function BladeCut({ cut, onChange }: { cut: number; onChange: (c: number) => void }) {
  const ref = useRef<SVGSVGElement>(null)
  const set = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    onChange(clamp((e.clientX - r.left) / r.width, 0.12, 0.97))
  }
  const y = (f: number) => (f < 0.18 ? lerp(8, 23, smooth(0.04, 0.18, f)) : lerp(23, 4.5, ((f - 0.18) / 0.82) ** 0.85))
  const top = Array.from({ length: 41 }, (_, i) => `${(i / 40) * 600} ${36 - y(i / 40) * 0.55}`)
  const bot = Array.from({ length: 41 }, (_, i) => `${((40 - i) / 40) * 600} ${36 + y((40 - i) / 40) * 0.95}`)
  return (
    <div>
      <div className="flex items-baseline justify-between text-[0.9rem]">
        <span className="font-medium text-silver">Slice the blade</span>
        <span className="num">
          {num(cut * 100)}
          <span className="unit">% of the way to the tip</span>
        </span>
      </div>
      <svg
        ref={ref}
        viewBox="0 0 600 72"
        className="mt-1 block w-full cursor-ew-resize touch-pan-y"
        data-cursor="drag"
        role="slider"
        tabIndex={0}
        aria-label="Position of the cut along the blade"
        aria-valuemin={12}
        aria-valuemax={97}
        aria-valuenow={Math.round(cut * 100)}
        onKeyDown={(e) => {
          const d = e.key === 'ArrowRight' ? 0.03 : e.key === 'ArrowLeft' ? -0.03 : 0
          if (d) {
            e.preventDefault()
            onChange(clamp(cut + d, 0.12, 0.97))
          }
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          set(e)
        }}
        onPointerMove={(e) => e.buttons && set(e)}
      >
        <defs>
          <linearGradient id="bl" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor="#7f92a8" />
          </linearGradient>
        </defs>
        <path d={`M${top.join('L')}L${bot.join('L')}Z`} fill="url(#bl)" />
        <path d={`M${cut * 600} 4V68`} stroke="#FFE600" strokeWidth="3" />
        <circle cx={cut * 600} cy="36" r="9" fill="#FFE600" stroke="#050810" strokeWidth="3" />
        <text x="4" y="70" fill="#A6B3C5" fontSize="13" fontFamily="Inter">
          Hub
        </text>
        <text x="596" y="70" fill="#A6B3C5" fontSize="13" textAnchor="end" fontFamily="Inter">
          Tip
        </text>
      </svg>
    </div>
  )
}

/* ---------- From wing to blade ---------- */

const WING = [
  { t: 'Start with an aircraft wing', x: 'Air meets the wing and is turned downwards. The wing is pushed the other way. That force, at right angles to the air, is lift.' },
  { t: 'Send it round in a circle', x: 'A turbine blade is a wing that travels around a hub. Its own movement makes a headwind, and the real wind arrives from the side. Together they form the air the blade actually feels.' },
  { t: 'Lift leans forward', x: 'Lift is always at right angles to the air the blade feels, so it tilts slightly in the direction of travel. That small forward part turns the rotor. The larger part pushes against the tower.' },
  { t: 'Twist it to match', x: 'The tip moves several times faster than the root, so it feels air from a flatter angle. Twisting the blade keeps every slice at a good angle of attack.' },
]

function WingStory() {
  const step = useRef(0)
  const [shown, setShown] = useState(0)
  const live = useRef(0)
  const foil = useMemo(() => outline(makeFoil(0.13, 0.05), 90), [])
  const host = useTick((_t, dt) => {
    const p = engine.track('wing').p
    step.current = clamp(p * 4.2 - 0.1, 0, 3.999)
    live.current += (step.current - live.current) * ease(dt, 0.16)
    const s = Math.floor(step.current)
    if (s !== shown) setShown(s)
  })
  const paint = (g: CanvasRenderingContext2D, w: number, h: number, t: number) => {
    const s = live.current
    const k1 = smooth(0.75, 1.25, s)
    const k2 = smooth(1.75, 2.25, s)
    const k3 = smooth(2.75, 3.25, s)
    const wide = w > 1000
    const u = wide ? Math.min(w / 13.5, h / 7.2) : Math.min(w / 6.6, h / 13)
    const cx = wide ? w * 0.67 : w * 0.53
    const cy = wide ? h * 0.53 : h * 0.7
    // Radius along the blade: only the last step moves it
    const rad = lerp(0.7, 0.62 + 0.36 * Math.sin(t * 0.8), k3)
    const head = 4.9 * rad
    const phi = Math.atan2(1.15 * k1, lerp(3.4, head, k1))
    const set = lerp(0.1, phi - 0.1, k1)
    const dx = Math.cos(phi)
    const dy = -Math.sin(phi)

    const bg = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.62)
    bg.addColorStop(0, '#0d2c52')
    bg.addColorStop(0.45, '#07162c')
    bg.addColorStop(1, '#050810')
    g.fillStyle = bg
    g.fillRect(0, 0, w, h)

    const text = (x: number, y: number, m: string, al: CanvasTextAlign = 'center', a = 1, col = '#fff') => {
      if (a < 0.02) return
      g.globalAlpha = a
      g.fillStyle = col
      g.font = `600 ${clamp(u * 0.24, 13, 21)}px "Space Grotesk"`
      g.textAlign = al
      g.fillText(m, x, y)
      g.globalAlpha = 1
    }
    const arrow = (x: number, y: number, ax: number, ay: number, col: string, lw: number, a = 1) => {
      const L = Math.hypot(ax, ay)
      if (L < 6 || a < 0.01) return
      const ux = ax / L
      const uy = ay / L
      const hd = 8 + lw * 1.7
      g.globalAlpha = a
      g.strokeStyle = g.fillStyle = col
      g.lineWidth = lw
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + ax - ux * hd * 0.8, y + ay - uy * hd * 0.8)
      g.stroke()
      g.beginPath()
      g.moveTo(x + ax, y + ay)
      g.lineTo(x + ax - ux * hd - uy * hd * 0.5, y + ay - uy * hd + ux * hd * 0.5)
      g.lineTo(x + ax - ux * hd + uy * hd * 0.5, y + ay - uy * hd - ux * hd * 0.5)
      g.fill()
      g.globalAlpha = 1
    }

    // Pressure on either side, as light
    const glow = (ox: number, oy: number, r: number, c0: string) => {
      const q = g.createRadialGradient(ox, oy, 0, ox, oy, r)
      q.addColorStop(0, c0)
      q.addColorStop(1, 'transparent')
      g.fillStyle = q
      g.fillRect(ox - r, oy - r, r * 2, r * 2)
    }
    glow(cx - u * 0.7 + dy * u * 0.7, cy - u * 0.7, u * 2.6, 'rgba(0,160,255,.34)')
    glow(cx - u * 1.6, cy + u * 0.55, u * 1.7, 'rgba(255,230,0,.16)')

    // Air the blade feels. It rises over the section and leaves pointing down.
    g.lineCap = 'round'
    for (let i = -8; i <= 8; i++) {
      const off = i * u * 0.5 + u * 0.12
      const near = Math.exp(-((off / (u * 1.6)) ** 2))
      g.strokeStyle = `rgba(190,220,245,${0.62 - Math.abs(i) * 0.058})`
      g.lineWidth = 1.5
      g.setLineDash([u * 0.55, u * 0.3])
      g.lineDashOffset = -t * u * (1.5 + near * 0.5)
      g.beginPath()
      for (let j = 0; j <= 70; j++) {
        const a = (j / 70 - 0.5) * u * 13
        const rise = smooth(-u * 3.6, -u * 0.6, a) * 0.46 - smooth(-u * 0.6, u * 5, a) * 1.35
        const o = off - rise * near * u
        const px = cx + a * dx - o * dy
        const py = cy + a * dy + o * dx
        if (j) g.lineTo(px, py)
        else g.moveTo(px, py)
      }
      g.stroke()
    }
    g.setLineDash([])
    // Quiet the lines behind the text
    const sc = wide ? g.createLinearGradient(0, 0, w * 0.42, 0) : g.createLinearGradient(0, 0, 0, h * 0.52)
    sc.addColorStop(0, 'rgba(5,8,16,.95)')
    sc.addColorStop(0.72, 'rgba(5,8,16,.8)')
    sc.addColorStop(1, 'rgba(5,8,16,0)')
    g.fillStyle = sc
    g.fillRect(0, 0, wide ? w * 0.42 : w, wide ? h : h * 0.52)

    // The section itself
    g.save()
    g.translate(cx, cy)
    g.rotate(-set)
    g.shadowColor = 'rgba(0,0,0,.6)'
    g.shadowBlur = u * 0.4
    g.shadowOffsetY = u * 0.14
    g.beginPath()
    foil.forEach(([x, y], i) => (i ? g.lineTo(x * u * 1.12, -y * u * 1.12) : g.moveTo(x * u * 1.12, -y * u * 1.12)))
    g.closePath()
    const gr = g.createLinearGradient(0, -u * 0.6, 0, u * 0.45)
    gr.addColorStop(0, '#ffffff')
    gr.addColorStop(0.55, '#c3d0dd')
    gr.addColorStop(1, '#5e7289')
    g.fillStyle = gr
    g.fill()
    g.restore()

    // Forces act near the front quarter of the section
    const ox = cx - Math.cos(set) * u * 1.05
    const oy = cy + Math.sin(set) * u * 1.05
    const L = u * 2.75
    const lx = dy * L
    const ly = -dx * L
    if (k2 > 0.01) {
      g.globalAlpha = k2 * 0.5
      g.strokeStyle = '#BFCAD6'
      g.setLineDash([4, 6])
      g.lineWidth = 1.2
      g.strokeRect(ox + lx, oy + ly, -lx, -ly)
      g.setLineDash([])
      g.globalAlpha = 1
      arrow(ox, oy, 0, ly, '#BFCAD6', 3, k2)
      text(ox + 14, oy + ly * 0.8, 'Pushes on the tower', 'left', k2 * (1 - k3), '#BFCAD6')
      arrow(ox, oy, lx, 0, '#00FFAB', 6, k2)
      text(ox + lx - 14, oy + 6, 'Turns the rotor', 'right', k2)
    }
    arrow(ox, oy, lx, ly, '#00E5FF', 6)
    text(ox + lx - 14, oy + ly + 4, 'Lift', 'right')

    // How the wind the blade feels is made up
    if (k1 > 0.01) {
      const q = u * 0.5
      const bx = wide ? cx - u * 1.3 : w * 0.1
      const by = cy + u * (wide ? 2.55 : 2.3)
      const hx = head * q
      const wy = 1.15 * q * 1.0
      arrow(bx, by, hx, 0, '#BFCAD6', 3, k1)
      arrow(bx + hx, by, 0, -wy, '#ffffff', 3, k1)
      arrow(bx, by, hx, -wy, '#FFE600', 4, k1)
      text(bx + hx / 2, by + u * 0.36, 'Headwind from its own movement', 'center', k1, '#BFCAD6')
      text(bx + hx + 12, by - wy * 0.35, 'Wind', 'left', k1)
      text(bx + hx * 0.36, by - wy * 0.5 - 14, 'Air it feels', 'center', k1, '#FFE600')
      const tx = cx + u * (wide ? 2.9 : 1.9)
      const ty = cy + u * 0.95
      arrow(tx, ty, -u * 1.5, 0, '#00E5FF', 2.5, k1 * (1 - k2 * 0.5))
      text(tx - u * 0.75, ty + u * 0.36, wide ? 'Direction of travel' : '', 'center', k1 * (1 - k2 * 0.5))
    } else {
      arrow(cx - u * 4.6, cy, u * 1.1, 0, '#BFCAD6', 3)
      text(cx - u * 4.05, cy - 14, 'Air', 'center')
    }

    // Where on the blade we are looking
    if (k3 > 0.01) {
      const bl = u * 4.4
      const x0 = cx - u * 0.6
      const y0 = cy - u * (wide ? 2.85 : 3)
      g.globalAlpha = k3
      g.fillStyle = '#dbe6f0'
      g.beginPath()
      g.moveTo(x0, y0 - u * 0.09)
      g.quadraticCurveTo(x0 + bl * 0.16, y0 - u * 0.12, x0 + bl * 0.23, y0 - u * 0.23)
      g.lineTo(x0 + bl, y0 - u * 0.04)
      g.lineTo(x0 + bl, y0 + u * 0.04)
      g.lineTo(x0 + bl * 0.22, y0 + u * 0.2)
      g.quadraticCurveTo(x0 + bl * 0.12, y0 + u * 0.1, x0, y0 + u * 0.09)
      g.fill()
      g.fillStyle = '#FFE600'
      g.fillRect(x0 + bl * rad - 2, y0 - u * 0.42, 4, u * 0.84)
      g.globalAlpha = 1
      text(x0 - 10, y0 + 6, 'Hub', 'right', k3)
      text(x0 + bl + 10, y0 + 6, 'Tip', 'left', k3)
    }
  }
  const st = WING[shown]!
  return (
    <Track id="wing" vh={330} className="solid">
      <div ref={host} className="absolute inset-0">
        <Draw paint={paint} label="Diagram of the forces on a blade section, changing with each step" />
      </div>
      <div className="wrap pointer-events-none relative flex h-full items-center max-lg:items-start max-lg:pt-[88px]">
        <div className="pointer-events-auto max-w-[28rem]">
          <p className="d4 text-mist">Why blades are shaped like aircraft wings</p>
          <AnimatePresence mode="wait">
            <motion.div key={shown} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -18 }} transition={{ duration: 0.28 }} className="min-h-[17rem] max-lg:min-h-[14rem]" aria-live="polite">
              <h3 className="display d2 mt-3 !text-[clamp(2.1rem,4.4vw,4.4rem)]">{st.t}</h3>
              <p className="lead mt-4">{st.x}</p>
            </motion.div>
          </AnimatePresence>
          <div className="mt-2 flex gap-2" role="group" aria-label="Steps">
            {WING.map((x, i) => (
              <button
                key={x.t}
                type="button"
                aria-label={x.t}
                aria-current={i === shown}
                onClick={() => {
                  const t = engine.track('wing')
                  engine.scrollTo(t.top + (t.height - engine.vh) * ((i + 0.55) / 4.2))
                }}
                className="group py-3"
              >
                <span className={`block h-1 rounded-full transition-all duration-500 ${i === shown ? 'w-14 bg-cyan' : 'w-7 bg-silver/30 group-hover:bg-silver/60'}`} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </Track>
  )
}

export function Aero() {
  const [focus, setFocus] = useState<Focus>('lift')
  const fr = useRef<Focus>('lift')
  fr.current = focus
  const [v, setV] = useState({ v: W.v, yaw: W.yaw, pitch: W.pitch, len: W.len, rho: W.rho, cut: W.cut })
  const eng = useUI((s) => s.level) === 'engineering'
  const put = (p: Partial<typeof v>) => {
    Object.assign(W, p)
    setV((s) => ({ ...s, ...p }))
  }
  const paint = useTunnel(fr)
  const host = useTick((_t, dt) => !ui().paused && solve(dt), 1)
  const idea = IDEAS.find((i) => i.id === focus)!
  useEffect(() => {
    for (let i = 0; i < 200; i++) solve(0.05)
  }, [])

  return (
    <Section id="aero" label="How wind becomes motion" accent={FORM.motion}>
      <div ref={host} className="solid pt-[clamp(96px,13vh,150px)]">
        <div className="wrap grid items-end gap-x-14 gap-y-6 lg:grid-cols-[1.25fr_1fr]">
          <Headline className="display d1 !text-[clamp(2.7rem,7.2vw,7.2rem)]">
            Invisible Wind.
            <br />
            Visible Power.
          </Headline>
          <div className="min-h-[8.5rem]" aria-live="polite">
            <AnimatePresence mode="wait">
              <motion.div key={focus} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
                <h3 className="d4">{idea.name}</h3>
                <p className="lead mt-1.5 !text-[1.08rem]">{idea.text}</p>
                {eng && idea.eng && <p className="small mt-2">{idea.eng}</p>}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <div className="wrap mt-6">
          <ul className="nobar flex gap-2 overflow-x-auto pb-1" aria-label="Ideas to highlight in the wind tunnel">
            {IDEAS.map((i) => (
              <li key={i.id} className="shrink-0">
                <button type="button" className="chip" aria-pressed={focus === i.id} onClick={() => setFocus(i.id)}>
                  {i.name}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative mt-4 h-[clamp(320px,56vh,620px)] w-full border-y border-[var(--line)]" data-cursor="inspect">
          <Draw paint={paint} label="Wind tunnel view of a blade section with moving air, pressure colours and force arrows" max={1.5} />
          <div className="pointer-events-none absolute right-[var(--gutter)] top-1/2 aspect-square h-[74%] -translate-y-1/2 max-md:right-2 max-md:h-[38%] max-md:translate-y-[24%]">
            <Draw paint={paintRotor} label="Front view of the rotor with its swept area" />
          </div>
          <p className="small pointer-events-none absolute bottom-3 left-[var(--gutter)] max-w-[34em] max-md:hidden">Simplified, friction-free flow around one slice of blade, with stall added as a visual model. The slice is drawn as if you were riding along with it.</p>
        </div>

        <div className="wrap grid gap-x-14 gap-y-8 pb-[clamp(64px,9vh,120px)] pt-8 lg:grid-cols-[1.7fr_1fr]">
          <div className="grid gap-x-10 gap-y-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <BladeCut cut={v.cut} onChange={(cut) => put({ cut })} />
            </div>
            <Slider label="Wind speed" unit="m/s" min={0} max={25} step={0.5} value={v.v} show={num(v.v, 1)} onChange={(x) => put({ v: x })} />
            <Slider label="Blade pitch" unit="°" min={-10} max={30} step={0.5} value={v.pitch} show={num(v.pitch, 1)} onChange={(x) => put({ pitch: x })} note={v.pitch < -6 ? 'Too steep: the flow separates.' : v.pitch > 14 ? 'Nearly edge-on: most of the wind slips past.' : undefined} />
            <Slider label="Wind direction" unit="° off centre" min={-60} max={60} step={1} value={v.yaw} show={num(v.yaw)} onChange={(x) => put({ yaw: x })} />
            <Slider label="Blade length" unit="m" min={8} max={40} step={1} value={v.len} show={num(v.len)} onChange={(x) => put({ len: x })} />
            <Slider label="Air density" unit="kg/m³" min={0.9} max={1.35} step={0.005} value={v.rho} show={num(v.rho, 3)} onChange={(x) => put({ rho: x })} note={v.rho < 1.02 ? 'Thin mountain air.' : v.rho > 1.29 ? 'Cold, dense air carries more energy.' : undefined} />
            <div>
              <p className="text-[0.9rem] font-medium text-silver">Try this</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="chip" onClick={() => { put({ pitch: -10, v: Math.max(9, v.v) }); setFocus('attack') }}>
                  Stall the blade
                </button>
                <button type="button" className="chip" onClick={() => { put({ pitch: 30 }); setFocus('attack') }}>
                  Feather it
                </button>
                <button type="button" className="chip" onClick={() => { put({ v: 9, pitch: 0, yaw: 0, len: 20, rho: 1.225, cut: 0.62 }); setFocus('lift') }}>
                  Reset
                </button>
              </div>
            </div>
          </div>
          <div className="self-start lg:border-l lg:border-[var(--line)] lg:pl-10">
            <div className="grid grid-cols-2 gap-x-6 gap-y-6">
              <Readout big label="Power at the shaft" get={() => num(W.mech)} unit="kW" className="[&_.num]:text-cyan" />
              <Readout big label="Rotor speed" get={() => num(W.rpm, 1)} unit="rpm" />
              <Readout label="Torque on the shaft" get={() => num(W.torque, W.torque < 10 ? 1 : 0)} unit="kN·m" />
              <Readout label="Angle of attack" get={() => num(W.alpha, 1)} unit="°" />
              <Readout label="Swept area" get={() => num(sweptArea(W.len))} unit="m²" />
              <Readout label="Share of the wind captured" get={() => num(W.cp * Math.cos((W.yaw * Math.PI) / 180) ** 3 * 100)} unit="%" />
            </div>
            <Eng>
              <p className="small rule mt-6 pt-4">
                The rotor settles where blade torque balances a generator torque proportional to speed squared. Power coefficient follows Heier’s empirical curve, scaled to a peak of {num(REF.cp * 100)}%; the Betz limit is {num(BETZ * 100, 1)}%. Turning away from the wind by θ scales power by roughly cos³θ. No rated-power limit is applied here.
              </p>
            </Eng>
          </div>
        </div>
      </div>
      <WingStory />
    </Section>
  )
}
