import { clamp01, TAU } from '@/core/physics'

/** Small drawing vocabulary shared by the experiments. */
export type G = CanvasRenderingContext2D
export const INK = {
  night: '#050810',
  navy: '#0b1a2f',
  line: 'rgba(191,202,214,.22)',
  silver: '#BFCAD6',
  mist: '#A6B3C5',
  cyan: '#00E5FF',
  blue: '#008CFF',
  yellow: '#FFE600',
  green: '#00FFAB',
  copper: '#e08a45',
  hot: '#ff8a2a',
}
export const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`
}
export function glow(g: G, x: number, y: number, r: number, color: string, a: number) {
  if (a <= 0.003 || r <= 0) return
  const q = g.createRadialGradient(x, y, 0, x, y, r)
  q.addColorStop(0, rgba(color, a))
  q.addColorStop(0.4, rgba(color, a * 0.32))
  q.addColorStop(1, rgba(color, 0))
  g.fillStyle = q
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fill()
}
export function disc(g: G, x: number, y: number, r: number, fill: string | CanvasGradient, stroke?: string, lw = 1.5) {
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fillStyle = fill
  g.fill()
  if (stroke) {
    g.strokeStyle = stroke
    g.lineWidth = lw
    g.stroke()
  }
}
/** Brushed metal, light from the upper left. */
export function metal(g: G, x0: number, y0: number, x1: number, y1: number, tone: 'steel' | 'dark' | 'copper' = 'steel') {
  const q = g.createLinearGradient(x0, y0, x1, y1)
  const s = tone === 'steel' ? ['#eef3f8', '#9fb0c1', '#dbe4ed', '#6f8296'] : tone === 'dark' ? ['#5e7187', '#2a394b', '#46586c', '#1a2634'] : ['#ffc48f', '#b8632a', '#f0a35c', '#74390f']
  s.forEach((c, i) => q.addColorStop([0, 0.42, 0.6, 1][i]!, c))
  return q
}
export function text(g: G, s: string, x: number, y: number, o: { size?: number; color?: string; align?: CanvasTextAlign; mono?: boolean; weight?: number } = {}) {
  g.font = `${o.weight ?? 500} ${o.size ?? 14}px ${o.mono ? '"JetBrains Mono"' : 'Inter'}, sans-serif`
  g.fillStyle = o.color ?? INK.silver
  g.textAlign = o.align ?? 'center'
  g.textBaseline = 'middle'
  g.fillText(s, x, y)
}
export function wire(g: G, p: [number, number][], on: number, phase: number, color = INK.yellow, lw = 4) {
  const path = () => {
    g.beginPath()
    g.moveTo(...p[0]!)
    if (p.length === 4) g.bezierCurveTo(...p[1]!, ...p[2]!, ...p[3]!)
    else p.slice(1).forEach((q) => g.lineTo(...q))
  }
  g.lineCap = g.lineJoin = 'round'
  path()
  g.strokeStyle = '#03060c'
  g.lineWidth = lw + 3
  g.stroke()
  g.strokeStyle = '#50657d'
  g.lineWidth = lw
  g.stroke()
  if (on > 0.01) {
    g.strokeStyle = rgba(color, 0.25 * on)
    g.lineWidth = lw * 3
    g.stroke()
    g.strokeStyle = rgba(color, 0.35 + 0.65 * on)
    g.lineWidth = lw * 0.7
    g.setLineDash([9, 13])
    g.lineDashOffset = -phase
    g.stroke()
    g.setLineDash([])
  }
}
/** A light bulb standing on its base. r is the radius of the glass. */
export function bulb(g: G, x: number, y: number, r: number, on: number, kind: 'led' | 'filament' = 'led', color = '#ffd77a') {
  const k = clamp01(on)
  glow(g, x, y, r * (2 + 3.4 * k), color, 0.62 * k)
  g.save()
  g.translate(x, y)
  // Base
  g.fillStyle = metal(g, -r * 0.45, 0, r * 0.45, 0, 'steel')
  g.beginPath()
  g.roundRect(-r * 0.42, r * 1.05, r * 0.84, r * 0.72, r * 0.1)
  g.fill()
  g.strokeStyle = 'rgba(5,8,16,.55)'
  g.lineWidth = Math.max(1, r * 0.05)
  for (let i = 1; i < 4; i++) {
    g.beginPath()
    g.moveTo(-r * 0.42, r * (1.05 + i * 0.18))
    g.lineTo(r * 0.42, r * (1.01 + i * 0.18))
    g.stroke()
  }
  // Glass
  g.beginPath()
  g.arc(0, 0, r, Math.PI * 0.8, Math.PI * 0.2)
  g.bezierCurveTo(r * 0.62, r * 0.8, r * 0.44, r * 0.85, r * 0.42, r * 1.08)
  g.lineTo(-r * 0.42, r * 1.08)
  g.bezierCurveTo(-r * 0.44, r * 0.85, -r * 0.62, r * 0.8, -r * 0.81, r * 0.59)
  g.closePath()
  const q = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.05, 0, 0, r * 1.25)
  if (kind === 'led') {
    q.addColorStop(0, `rgba(255,255,255,${0.5 + 0.5 * k})`)
    q.addColorStop(0.7, `rgba(${Math.round(150 + 105 * k)},${Math.round(170 + 60 * k)},${Math.round(190 - 40 * k)},${0.5 + 0.5 * k})`)
    q.addColorStop(1, `rgba(${Math.round(90 + 165 * k)},${Math.round(110 + 100 * k)},${Math.round(130 - 10 * k)},${0.55 + 0.4 * k})`)
  } else {
    q.addColorStop(0, `rgba(255,255,255,${0.22 + 0.5 * k})`)
    q.addColorStop(0.7, `rgba(255,${Math.round(190 + 30 * k)},${Math.round(150 - 20 * k)},${0.08 + 0.55 * k})`)
    q.addColorStop(1, `rgba(190,215,235,${0.2 + 0.3 * k})`)
  }
  g.fillStyle = q
  g.fill()
  g.strokeStyle = 'rgba(214,226,238,.55)'
  g.lineWidth = Math.max(1, r * 0.045)
  g.stroke()
  if (kind === 'filament') {
    g.strokeStyle = '#8c9db0'
    g.lineWidth = Math.max(1, r * 0.05)
    g.beginPath()
    g.moveTo(-r * 0.14, r)
    g.lineTo(-r * 0.36, -r * 0.05)
    g.moveTo(r * 0.14, r)
    g.lineTo(r * 0.36, -r * 0.05)
    g.stroke()
    g.strokeStyle = k > 0.03 ? `rgb(255,${Math.round(110 + 130 * k)},${Math.round(30 + 150 * k)})` : '#5b6b7c'
    g.lineWidth = Math.max(1.2, r * 0.08)
    if (k > 0.03) {
      g.shadowColor = '#ffb347'
      g.shadowBlur = 16 * k
    }
    g.beginPath()
    for (let i = 0; i <= 24; i++) {
      const t = i / 24
      const px = -r * 0.36 + t * r * 0.72
      const py = -r * 0.05 + Math.sin(t * Math.PI * 9) * r * 0.1 - Math.sin(t * Math.PI) * r * 0.1
      i ? g.lineTo(px, py) : g.moveTo(px, py)
    }
    g.stroke()
    g.shadowBlur = 0
  }
  g.restore()
}
/** Pointer position inside an element. */
export const local = (e: { clientX: number; clientY: number; currentTarget: Element }): [number, number] => {
  const r = e.currentTarget.getBoundingClientRect()
  return [e.clientX - r.left, e.clientY - r.top]
}
