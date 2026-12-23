import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { sound } from '@/core/audio'
import { join, power } from '@/core/format'
import { TAU } from '@/core/physics'
import { ui, useUI } from '@/core/store'
import { Button } from './kit'
import { Icon } from './icons'

const W = 1600
const H = 1132

const rnd = (n: number) => {
  const s = Math.sin(n * 127.1 + 3.7) * 43758.5453
  return s - Math.floor(s)
}

/** The certificate is drawn on a canvas, so the preview is exactly the file. */
export function drawCertificate(g: CanvasRenderingContext2D, name: string) {
  const s = ui()
  const score = s.quizScore ?? 0
  g.save()
  const sky = g.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#03050c')
  sky.addColorStop(0.5, '#081a35')
  sky.addColorStop(0.72, '#134a7c')
  sky.addColorStop(0.8, '#3f9bd0')
  g.fillStyle = sky
  g.fillRect(0, 0, W, H)
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(255,255,255,${0.15 + rnd(i) * 0.6})`
    g.fillRect(rnd(i + 900) * W, rnd(i + 400) * H * 0.62, 1 + rnd(i + 50) * 1.8, 1 + rnd(i + 50) * 1.8)
  }
  const dawn = g.createRadialGradient(1080, 912, 0, 1080, 912, 620)
  dawn.addColorStop(0, 'rgba(255,226,150,.85)')
  dawn.addColorStop(0.3, 'rgba(255,190,110,.34)')
  dawn.addColorStop(1, 'rgba(255,190,110,0)')
  g.fillStyle = dawn
  g.fillRect(0, 300, W, 700)
  // Hills
  const hill = (y: number, a: number, f: number, o: number, c: string) => {
    g.beginPath()
    g.moveTo(0, H)
    for (let x = 0; x <= W; x += 10) g.lineTo(x, y - a * (0.5 + 0.5 * Math.sin(x * f + o)) - a * 0.35 * Math.sin(x * f * 2.7 + o * 2))
    g.lineTo(W, H)
    g.fillStyle = c
    g.fill()
  }
  hill(912, 74, 0.0042, 1.2, '#14406a')
  // Town: one lit building for every point and every completed task
  const lit = score + s.experiments.length + s.challenges.length
  for (let i = 0; i < 20; i++) {
    const w = 26 + rnd(i + 11) * 26
    const h = 40 + rnd(i + 21) * 118 * (1 - Math.abs(i - 9.5) / 13)
    const x = 700 + i * 40
    const y = 948 - h
    g.fillStyle = '#071527'
    g.fillRect(x, y, w, h + 60)
    for (let a = 5; a < w - 7; a += 9)
      for (let b = 7; b < h; b += 12) {
        g.fillStyle = i < lit && rnd(i * 97 + a * 3 + b) < 0.72 ? '#ffd77a' : 'rgba(120,150,180,.16)'
        g.fillRect(x + a, y + b, 5, 7)
      }
  }
  hill(1000, 58, 0.0031, 3.9, '#0a2136')
  hill(1090, 70, 0.0024, 0.4, '#050d18')
  // Turbine
  const tx = 1262
  const ty = 470
  const tw = g.createLinearGradient(tx - 14, 0, tx + 14, 0)
  tw.addColorStop(0, '#8fa3b5')
  tw.addColorStop(0.4, '#ffffff')
  tw.addColorStop(1, '#6f8296')
  g.fillStyle = tw
  g.beginPath()
  g.moveTo(tx - 7, ty)
  g.lineTo(tx - 17, 1070)
  g.lineTo(tx + 17, 1070)
  g.lineTo(tx + 7, ty)
  g.fill()
  for (let i = 0; i < 3; i++) {
    g.save()
    g.translate(tx, ty)
    g.rotate((i * TAU) / 3 - 0.28)
    const b = g.createLinearGradient(-14, 0, 16, 0)
    b.addColorStop(0, '#ffffff')
    b.addColorStop(1, '#8ea2b5')
    g.fillStyle = b
    g.beginPath()
    g.moveTo(-7, 0)
    g.quadraticCurveTo(-24, -70, -10, -150)
    g.lineTo(-2, -296)
    g.lineTo(2, -296)
    g.quadraticCurveTo(16, -110, 8, 0)
    g.fill()
    g.restore()
  }
  g.fillStyle = '#e6eef6'
  g.beginPath()
  g.arc(tx, ty, 17, 0, TAU)
  g.fill()
  // Line of light from the turbine into the town
  g.strokeStyle = 'rgba(0,255,171,.3)'
  g.lineWidth = 12
  g.beginPath()
  g.moveTo(tx - 12, 1040)
  g.bezierCurveTo(1180, 1062, 1090, 985, 900, 972)
  g.stroke()
  g.strokeStyle = '#00FFAB'
  g.lineWidth = 3
  g.stroke()
  const shade = g.createLinearGradient(0, 0, 1100, 0)
  shade.addColorStop(0, 'rgba(3,5,12,.72)')
  shade.addColorStop(1, 'rgba(3,5,12,0)')
  g.fillStyle = shade
  g.fillRect(0, 0, W, H)

  // Words
  g.textBaseline = 'alphabetic'
  g.textAlign = 'left'
  const t = (str: string, x: number, y: number, font: string, color: string, track = '0px') => {
    g.font = font
    g.fillStyle = color
    ;(g as unknown as { letterSpacing: string }).letterSpacing = track
    g.fillText(str, x, y)
  }
  t('The Power of Motion', 90, 126, '600 34px "Space Grotesk", sans-serif', '#ffffff', '-0.8px')
  t('Certificate of discovery', 90, 168, '400 25px Inter, sans-serif', '#A6B3C5')
  const who = name.trim() || 'Your name'
  let size = 128
  do {
    g.font = `500 ${size}px "Space Grotesk", sans-serif`
    ;(g as unknown as { letterSpacing: string }).letterSpacing = `${-size * 0.045}px`
    size -= 4
  } while (g.measureText(who).width > 1010 && size > 44)
  t(who, 84, 372, `500 ${size + 4}px "Space Grotesk", sans-serif`, name.trim() ? '#ffffff' : '#5f7893', `${-size * 0.045}px`)
  t('followed energy from the wind to a living room,', 90, 450, '400 32px Inter, sans-serif', '#dce6f0')
  t('and knows how motion becomes electricity.', 90, 494, '400 32px Inter, sans-serif', '#dce6f0')
  const cols: [string, string][] = [
    [`${score} of 10`, 'Knowledge score'],
    [`${s.experiments.length} of 7`, 'Experiments'],
    [`${s.challenges.length} of 3`, 'City challenges'],
    [join(power(s.peakKW)), 'Highest power'],
  ]
  let x = 90
  cols.forEach(([a, b]) => {
    t(a, x, 620, '500 42px "JetBrains Mono", monospace', '#FFE600', '-1.6px')
    const wa = g.measureText(a).width
    t(b, x, 656, '400 22px Inter, sans-serif', '#A6B3C5')
    x += Math.max(wa, g.measureText(b).width) + 56
  })
  t(new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), 90, 1070, '400 24px Inter, sans-serif', '#c9d6e4')
  g.restore()
}

interface Downloads {
  save: (o: { filename: string; data: Blob }) => Promise<unknown>
}
/** The claude.ai viewer blocks plain downloads and offers its own way. Asked for early, because the answer can take a while. */
let host: Promise<Downloads | null> | null = null
const viewerDownloads = () => {
  const c = (window as { claude?: { use?: (n: string) => Promise<Downloads | null> } }).claude
  return (host ??= c?.use ? c.use('downloads').catch(() => null) : Promise.resolve(null))
}

async function save(blob: Blob, filename: string): Promise<string> {
  const d = await Promise.race([viewerDownloads(), new Promise<null>((r) => setTimeout(() => r(null), 1500))])
  if (d) {
    try {
      await d.save({ filename, data: blob })
      return 'Saved as a PNG image.'
    } catch {
      return 'The download was cancelled. You can also press and hold, or right-click, the picture to save it.'
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  return 'Saved as a PNG image.'
}

export function CertificateCard() {
  const name = useUI((s) => s.name)
  const set = useUI((s) => s.set)
  const deps = useUI((s) => `${s.quizScore}|${s.experiments.length}|${s.challenges.length}|${Math.round(s.peakKW)}`)
  const ref = useRef<HTMLCanvasElement>(null)
  const [msg, setMsg] = useState('')
  useEffect(() => void viewerDownloads(), [])
  useEffect(() => {
    let dead = false
    void document.fonts.ready.then(() => {
      const g = ref.current?.getContext('2d')
      if (g && !dead) drawCertificate(g, name)
    })
    return () => {
      dead = true
    }
  }, [name, deps])
  const download = () => {
    if (!name.trim()) {
      setMsg('Type your name first, so the certificate is yours.')
      document.getElementById('cert-name')?.focus()
      return
    }
    const g = ref.current!.getContext('2d')!
    drawCertificate(g, name)
    ref.current!.toBlob((b) => {
      if (!b) return setMsg('The picture could not be created. Please try again.')
      const slug = name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
      void save(b, `power-of-motion-${slug || 'certificate'}.png`).then((m) => {
        sound.success()
        setMsg(m)
      })
    }, 'image/png')
  }
  return (
    <div className="grid items-center gap-x-10 gap-y-6 lg:grid-cols-[1.35fr_1fr]">
      <canvas ref={ref} width={W} height={H} className="block h-auto w-full rounded-xl shadow-[0_40px_90px_-30px_rgb(0_140_255/0.5)]" role="img" aria-label={`Certificate for ${name || 'your name'}`} />
      <div>
        <h3 className="display d3">Your certificate</h3>
        <label htmlFor="cert-name" className="mt-5 block text-[0.92rem] font-medium text-silver">
          Name on the certificate
        </label>
        <input
          id="cert-name"
          type="text"
          value={name}
          maxLength={40}
          autoComplete="name"
          placeholder="Your name"
          onChange={(e) => {
            set({ name: e.target.value })
            setMsg('')
          }}
          onKeyDown={(e) => e.key === 'Enter' && download()}
          className="mt-1.5 h-[52px] w-full rounded-xl border border-silver/35 bg-night/60 px-4 text-[1.1rem] outline-none transition-colors placeholder:text-mist/70 focus:border-cyan"
        />
        <div className="mt-4">
          <Button kind="go" cursor="power" onClick={download}>
            <Icon.download /> Download certificate
          </Button>
        </div>
        <p className="small mt-3 min-h-[1.5em]" role="status">
          {msg || 'The name stays on this device.'}
        </p>
      </div>
    </div>
  )
}

export function CertificateDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const last = document.activeElement as HTMLElement | null
    box.current?.focus()
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', key)
    return () => {
      removeEventListener('keydown', key)
      last?.focus?.()
    }
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-night/85 p-4 backdrop-blur-lg" data-lenis-prevent onClick={(e) => e.target === e.currentTarget && onClose()}>
          <motion.div ref={box} role="dialog" aria-modal="true" aria-label="Your certificate" tabIndex={-1} initial={{ y: 40, scale: 0.96 }} animate={{ y: 0, scale: 1 }} exit={{ y: 20, opacity: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 24 }} className="glass relative w-full max-w-[1080px] p-5 outline-none sm:p-8">
            <button type="button" className="iconbtn absolute right-3 top-3 z-10" aria-label="Close" onClick={onClose}>
              <Icon.close />
            </button>
            <CertificateCard />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
export const scoreLine = (n: number) => (n === 10 ? 'Full power. Every answer right.' : n >= 8 ? 'Strong wind. You know how this works.' : n >= 5 ? 'Steady breeze. The main ideas are in place.' : n > 0 ? 'A light breeze. A second round will bring more.' : 'Calm so far. Have another go.')
