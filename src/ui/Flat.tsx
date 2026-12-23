import { useEffect, useState } from 'react'
import { stepBench } from '@/core/bench'
import { city, loads } from '@/core/city'
import { driveNow } from '@/core/drive'
import { engine } from '@/core/engine'
import { clamp, clamp01, ease, lerp, REF, smooth, TAU } from '@/core/physics'
import { plant, stepPlants } from '@/core/plants'
import { rotor } from '@/core/rotorControl'
import { explodeGoal, journeyAt, stepTypes } from '@/core/scroll'
import { sim } from '@/core/sim'
import { ui } from '@/core/store'
import { views } from '@/core/views'
import { bulb, disc, glow, INK, metal, rgba, wire, type G } from '@/lab/draw'
import { Draw } from './kit'

/**
 * Drawn version of every 3D scene, for browsers without WebGL. It runs on the
 * same simulation and takes the same input, so nothing on the page is lost.
 */
const rnd = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}
const mark = (key: string, x: number, y: number, on = true) => Object.assign(views.point(key), { x, y, on })
const mix = (a: string, b: string, k: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const [x, y] = [p(a), p(b)]
  return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i]!, clamp01(k)))).join(',')})`
}

function bladesAt(g: G, x: number, y: number, R: number, a: number, col = '#eef4fa') {
  for (let i = 0; i < 3; i++) {
    g.save()
    g.translate(x, y)
    g.rotate(a + (i * TAU) / 3)
    g.fillStyle = col
    g.beginPath()
    g.moveTo(-R * 0.032, 0)
    g.quadraticCurveTo(-R * 0.085, -R * 0.2, -R * 0.045, -R * 0.5)
    g.lineTo(-R * 0.008, -R)
    g.lineTo(R * 0.008, -R)
    g.quadraticCurveTo(R * 0.05, -R * 0.4, R * 0.035, 0)
    g.fill()
    g.restore()
  }
}
function turbine(g: G, x: number, y: number, R: number, ground: number, a: number) {
  g.fillStyle = metal(g, x - R * 0.07, 0, x + R * 0.07, 0)
  g.beginPath()
  g.moveTo(x - R * 0.035, y)
  g.lineTo(x - R * 0.075, ground)
  g.lineTo(x + R * 0.075, ground)
  g.lineTo(x + R * 0.035, y)
  g.fill()
  bladesAt(g, x, y, R, a)
  disc(g, x, y, R * 0.075, metal(g, x - R * 0.07, y - R * 0.07, x + R * 0.07, y + R * 0.07))
}

function landscape(g: G, w: number, h: number, t: number, night: number, lit: number) {
  const s = g.createLinearGradient(0, 0, 0, h * 0.8)
  s.addColorStop(0, mix('#0d458f', '#03050c', night))
  s.addColorStop(0.6, mix('#74b8e6', '#0a2342', night))
  s.addColorStop(1, mix('#ffcf8a', '#1b4a74', night))
  g.fillStyle = s
  g.fillRect(0, 0, w, h)
  if (night > 0.2) for (let i = 0; i < 120; i++) {
    g.fillStyle = `rgba(255,255,255,${night * (0.2 + 0.5 * rnd(i))})`
    g.fillRect(rnd(i + 200) * w, rnd(i + 500) * h * 0.55, 1.5, 1.5)
  }
  g.fillStyle = `rgba(255,255,255,${0.16 * (1 - night)})`
  for (let i = 0; i < 6; i++) {
    const x = ((rnd(i) * 1.4 * w + t * (4 + sim.wind)) % (w * 1.4)) - w * 0.2
    g.beginPath()
    g.ellipse(x, h * (0.1 + 0.07 * i), w * 0.13, h * 0.022, 0, 0, TAU)
    g.fill()
  }
  const ridge = (y: number, a: number, f: number, o: number, c: string) => {
    g.beginPath()
    g.moveTo(0, h)
    for (let x = 0; x <= w; x += 12) g.lineTo(x, y - a * Math.abs(Math.sin(x * f + o)) - a * 0.4 * Math.sin(x * f * 2.3 + o))
    g.lineTo(w, h)
    g.fillStyle = c
    g.fill()
  }
  ridge(h * 0.66, h * 0.17, 0.0058, 0.6, mix('#3e6fa3', '#0a1a30', night))
  ridge(h * 0.74, h * 0.09, 0.0041, 2.2, mix('#3b7a6e', '#091a26', night))
  // The town: every second window waits for power
  for (let i = 0; i < 44; i++) {
    const bw = w * 0.011 + rnd(i) * w * 0.012
    const bh = h * (0.02 + 0.06 * rnd(i + 70))
    const x = w * (0.02 + 0.96 * (i / 44))
    const y = h * 0.8 - bh + h * 0.02 * Math.sin(i)
    g.fillStyle = mix('#5c7690', '#0c1a2c', night)
    g.fillRect(x, y, bw, bh + h * 0.05)
    if (rnd(i + 9) < lit)
      for (let a = 3; a < bw - 3; a += 6)
        for (let b = 4; b < bh - 2; b += 7) {
          g.fillStyle = 'rgba(255,212,120,.95)'
          g.fillRect(x + a, y + b, 3, 4)
        }
  }
  ridge(h * 0.86, h * 0.05, 0.0032, 1.1, mix('#5d9a5d', '#07141a', night))
}

const S = { focus: 0, spin: 0, slow: 0, ph: 0, night: 0, cut: 0 }

/** Side view of the machinery. Every part knows where it goes when taken apart. */
function cutaway(g: G, w: number, h: number, e: number, picked: string | null, wide: boolean) {
  const k = Math.min(w / (wide ? 1150 : 760), h / 760) * (1 - 0.22 * e)
  const cx = w * (wide && e < 0.02 && engine.track('exploded').enter < 0.5 ? 0.36 : 0.5)
  const cy = h * (wide ? 0.46 : 0.3)
  const X = (x: number) => cx + x * k
  const Y = (y: number) => cy + y * k
  const box = (id: string, x: number, y: number, bw: number, bh: number, dx: number, dy: number, fill: string | CanvasGradient, r = 6) => {
    const px = X(x + dx * e)
    const py = Y(y + dy * e)
    g.globalAlpha = picked && picked !== id ? 0.25 : 1
    g.fillStyle = fill
    g.beginPath()
    g.roundRect(px - (bw * k) / 2, py - (bh * k) / 2, bw * k, bh * k, r * k)
    g.fill()
    if (picked === id) {
      g.strokeStyle = INK.cyan
      g.lineWidth = 2
      g.stroke()
    }
    g.globalAlpha = 1
    return [px, py] as const
  }
  const steel = metal(g, 0, Y(-40), 0, Y(40))
  const dark = metal(g, 0, Y(-90), 0, Y(90), 'dark')
  const copper = metal(g, 0, Y(-90), 0, Y(90), 'copper')
  // Tower and base
  if (e < 0.6) {
    g.globalAlpha = 1 - e / 0.6
    g.fillStyle = metal(g, X(-60), 0, X(60), 0)
    g.beginPath()
    g.moveTo(X(-44), Y(96))
    g.lineTo(X(-70), h)
    g.lineTo(X(70), h)
    g.lineTo(X(44), Y(96))
    g.fill()
    g.strokeStyle = INK.yellow
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(X(120), Y(60))
    g.quadraticCurveTo(X(20), Y(90), X(10), h)
    g.stroke()
    g.globalAlpha = 1
  }
  mark('part:tower', X(-52), Y(190), e < 0.3)
  mark('part:cables', X(12), Y(230), e < 0.3)
  mark('part:foundation', X(66), Math.min(h - 120, Y(320)), e < 0.3)
  mark('part:yaw', X(40), Y(92), e < 0.3)
  // Shell
  g.globalAlpha = picked && picked !== 'nacelle' ? 0.12 : 0.3
  g.strokeStyle = '#8fcdf5'
  g.fillStyle = 'rgba(0,140,255,.10)'
  g.lineWidth = 2
  g.beginPath()
  g.roundRect(X(-215), Y(-95 - 190 * e), 560 * k, 190 * k, 34 * k)
  g.fill()
  g.stroke()
  g.globalAlpha = 1
  mark('part:nacelle', X(60), Y(-95 - 190 * e))
  // Rotor seen from the side: blades change apparent length as they turn
  const a = sim.angle
  g.globalAlpha = picked && !['blades', 'hub', 'pitch'].includes(picked) ? 0.25 : 1
  for (let i = 0; i < 3; i++) {
    const c = Math.cos(a + (i * TAU) / 3)
    g.fillStyle = '#e9f0f7'
    g.beginPath()
    const bx = X(-275 - 190 * e)
    g.moveTo(bx - 9 * k, cy)
    g.lineTo(bx - 4 * k, cy - c * 330 * k)
    g.lineTo(bx + 4 * k, cy - c * 330 * k)
    g.lineTo(bx + 11 * k, cy)
    g.fill()
  }
  g.globalAlpha = 1
  mark('part:blades', X(-275 - 190 * e), Y(-190))
  const hub = box('hub', -270, 0, 78, 84, -130, 0, metal(g, 0, Y(-45), 0, Y(45)), 34)
  mark('part:hub', ...hub)
  mark('part:pitch', hub[0], hub[1] - 34 * k, e < 0.3)
  mark('part:mainshaft', ...box('mainshaft', -150, 0, 170, 34, -95, 0, steel))
  const b1 = box('bearings', -190, 0, 28, 76, -60, 60, dark)
  box('bearings', -96, 0, 28, 76, -60, 60, dark)
  mark('part:bearings', ...b1)
  mark('part:gearbox', ...box('gearbox', -8, 0, 104, 128, -22, 0, dark, 14))
  mark('part:highshaft', ...box('highshaft', 84, -16, 90, 16, 26, 0, steel))
  mark('part:brake', ...box('brake', 70, -16, 14, 74, 20, 90, steel, 3))
  const st = box('stator', 200, 0, 142, 134, 130, 0, copper, 16)
  mark('part:stator', st[0], st[1] - 40 * k)
  mark('part:generator', st[0], st[1])
  const gr = box('genrotor', 200, 0, 118, 66, 70 + 90 * e, 0, metal(g, 0, Y(-34), 0, Y(34)))
  mark('part:genrotor', ...gr)
  mark('part:cooling', ...box('cooling', 318, -10, 26, 110, 170, 0, dark, 4))
  mark('part:electrical', ...box('electrical', 60, 72, 330, 12, 40, 120, 'rgba(255,230,0,.85)', 5))
  views.exploded.pick = null
}

function gearWheel(g: G, x: number, y: number, r: number, teeth: number, a: number, col: string) {
  g.save()
  g.translate(x, y)
  g.rotate(a)
  g.fillStyle = col
  g.beginPath()
  for (let i = 0; i < teeth; i++) {
    const s = TAU / teeth
    for (const [d, q] of [[0.93, -0.38], [1.04, -0.18], [1.04, 0.18], [0.93, 0.38]] as const) {
      const b = i * s + q * s
      const m = [Math.cos(b) * r * d, Math.sin(b) * r * d] as const
      i || q > -0.3 ? g.lineTo(...m) : g.moveTo(...m)
    }
  }
  g.closePath()
  g.fill()
  g.globalCompositeOperation = 'destination-out'
  g.beginPath()
  g.arc(0, 0, r * 0.2, 0, TAU)
  g.fill()
  for (let i = 0; i < 5; i++) {
    g.beginPath()
    g.arc(Math.cos((i * TAU) / 5) * r * 0.56, Math.sin((i * TAU) / 5) * r * 0.56, r * 0.18, 0, TAU)
    g.fill()
  }
  g.restore()
}

function paint(g: G, w: number, h: number, t: number, dt: number) {
  g.clearRect(0, 0, w, h)
  const T = engine.stage
  if (!T) return
  const paused = ui().paused
  const run = paused ? 0 : dt
  const wide = w >= 1024
  const tall = h / w > 1.2
  rotor.enabled = false
  if (T.stage === 'world') {
    const id = T.id
    S.focus += ((ui().focus ? 1 : 0) - S.focus) * ease(dt, 0.4)
    views.hero.focus = S.focus
    const fin = engine.track('finale')
    const night = id === 'finale' ? 1 : id === 'hero' ? 0.12 + 0.3 * S.focus : 0
    S.night += (night - S.night) * ease(dt, 0.5)
    const iso = id === 'anatomy' || id === 'exploded'
    if (iso) {
      g.fillStyle = '#050b16'
      g.fillRect(0, 0, w, h)
      const e = id === 'exploded' ? 1 : 0
      const X = views.exploded
      X.value += ((e ? explodeGoal() : 0) - X.value) * ease(dt, 0.28)
      if (id === 'anatomy') views.exploded.value = 0
      cutaway(g, w, h, X.value, id === 'exploded' ? X.part : views.anatomy.part, wide)
      rotor.probe = null
      return
    }
    const share = id === 'finale' ? smooth(0, 0.4, fin.p + 0.05) : id === 'simulator' ? clamp01((sim.elec * sim.count) / 4000 + sim.level * 0.4) : sim.level
    landscape(g, w, h, t, S.night, share)
    const f = S.focus
    const sm = id === 'simulator'
    const x = id === 'finale' ? w * 0.82 : sm ? w * (wide ? 0.72 : 0.66) : lerp(w * (tall ? 0.5 : 0.68), w * (tall ? 0.5 : 0.56), f)
    const y = id === 'finale' ? h * 0.42 : sm ? h * 0.4 : h * (tall ? 0.29 : 0.42)
    const R = id === 'finale' ? h * 0.2 : sm ? Math.min(h * 0.3, w * 0.24) * (sim.cfg.radius / REF.radius) ** 0.5 : Math.min(h * (tall ? 0.2 : 0.34), w * 0.4)
    if (sm) for (let i = 1; i < Math.min(sim.count, 9); i++) turbine(g, w * (0.36 + 0.075 * i), h * (0.6 + 0.012 * (i % 3)), h * 0.055, h * 0.8, sim.angle + i)
    turbine(g, x, y, R, h * (tall ? 0.8 : 0.96), sim.angle)
    mark('hub', x, y)
    mark('tip', x, y - R)
    if (!sm && id !== 'finale') {
      rotor.enabled = engine.track('hero').p < 0.25
      rotor.probe = (px, py) => ({ a: Math.atan2(px - x, -(py - y)), r: Math.hypot(px - x, py - y) / R })
      g.strokeStyle = rgba(INK.cyan, 0.75)
      g.lineWidth = 3
      g.beginPath()
      g.arc(x, y, R * 1.1, -Math.PI / 2, -Math.PI / 2 + TAU * clamp01(Math.abs(sim.rpm) / 40))
      g.stroke()
      g.strokeStyle = 'rgba(255,255,255,.28)'
      g.lineWidth = 1.5
      g.beginPath()
      g.arc(x, y, R * 1.1, 0, TAU)
      g.stroke()
    }
    return
  }
  g.fillStyle = '#050b16'
  g.fillRect(0, 0, w, h)
  const back = g.createRadialGradient(w * 0.6, h * 0.4, 0, w * 0.6, h * 0.4, w * 0.7)
  back.addColorStop(0, 'rgba(12,45,95,.55)')
  back.addColorStop(1, 'rgba(12,45,95,0)')
  g.fillStyle = back
  g.fillRect(0, 0, w, h)
  const cx = w * (wide ? 0.66 : 0.5)
  const cy = h * (tall ? 0.28 : 0.45)

  if (T.stage === 'drive') {
    const D = driveNow()
    const s = Math.sqrt(D.ratio)
    const R = Math.min(w * 0.065, h * 0.088)
    const y = h * (tall ? 0.24 : 0.3)
    const slow = views.drive.slow ? 0.16 : 1
    S.spin += run * sim.omega * slow
    const r1 = (R * 2 * s) / (1 + s)
    const r2 = R * 2 - r1
    const xs = [w * 0.42, w * 0.42, w * 0.6]
    const shaft = (x0: number, x1: number, yy: number, a: number, th: number) => {
      g.fillStyle = metal(g, 0, yy - th, 0, yy + th)
      g.fillRect(x0, yy - th, x1 - x0, th * 2)
      g.fillStyle = INK.yellow
      const v = Math.sin(a)
      if (Math.cos(a) > 0) g.fillRect(x0, yy + v * th * 0.8 - 1.5, x1 - x0, 3)
    }
    shaft(w * 0.1, xs[0]!, y, S.spin, 14)
    gearWheel(g, xs[0]!, y, r1, Math.round(18 * s), S.spin, '#A6B3C5')
    gearWheel(g, xs[0]!, y + r1 + r2, r2, 18, -S.spin * s, INK.cyan)
    shaft(xs[1]!, xs[2]!, y + r1 + r2, -S.spin * s, 8)
    gearWheel(g, xs[2]!, y + r1 + r2, r1, Math.round(18 * s), -S.spin * s, '#A6B3C5')
    gearWheel(g, xs[2]!, y, r2, 18, S.spin * D.ratio, INK.cyan)
    shaft(xs[2]!, w * 0.76, y, S.spin * D.ratio, 7)
    g.fillStyle = metal(g, 0, y - R, 0, y + R, 'dark')
    g.beginPath()
    g.roundRect(w * 0.74, y - R * 0.8, w * 0.14, R * 1.6, 14)
    g.fill()
    for (let i = 0; i < 6; i++) {
      g.fillStyle = metal(g, 0, y - R, 0, y + R, 'copper')
      g.fillRect(w * 0.75 + i * w * 0.02, y - R * 0.72, w * 0.012, R * 0.3)
      g.fillRect(w * 0.75 + i * w * 0.02, y + R * 0.42, w * 0.012, R * 0.3)
    }
    glow(g, w * 0.81, y, R * 1.4, INK.yellow, clamp01(D.pOut / 500) * 0.6)
    bladesAt(g, w * 0.1, y, R * 1.1, sim.angle)
    mark('drive:base', 0, Math.min(h * 0.62, y + r1 * 2 + r2 + 24))
    mark('drive:in', w * 0.25, y)
    mark('drive:gear', w * 0.46, y)
    mark('drive:out', w * 0.68, y)
    mark('drive:gen', w * 0.81, y)
    return
  }
  if (T.stage === 'generator') {
    const V = views.gen
    if (T.id === 'bench') {
      if (!paused) stepBench(dt)
      const bx = w * (wide ? 0.3 : 0.42)
      const r = Math.min(w * 0.12, h * 0.13)
      const gap = r * (1.35 + 1.2 * (1 - V.distance))
      g.save()
      g.translate(bx - gap, cy)
      g.rotate(-V.angle)
      g.fillStyle = '#eef3f8'
      g.fillRect(0, -r * 0.25, r, r * 0.5)
      g.fillStyle = INK.blue
      g.fillRect(-r, -r * 0.25, r, r * 0.5)
      g.restore()
      const n = Math.round(V.turns / 18)
      for (let i = 0; i < n; i++) {
        g.strokeStyle = metal(g, 0, cy - r, 0, cy + r, 'copper')
        g.lineWidth = 5
        g.beginPath()
        g.ellipse(bx + r * 0.4 + i * 7, cy, r * 0.25, r, 0, 0, TAU)
        g.stroke()
      }
      const on = clamp01(V.watts / 3)
      S.ph += run * V.amps * 200
      wire(g, [[bx + r * 0.4 + n * 7, cy + r], [bx + r * 1.4 + n * 7, cy + r * 1.2], [bx + r * 2 + n * 7, cy + r], [bx + r * 2.3 + n * 7, cy + r * 0.4]], on, S.ph)
      bulb(g, bx + r * 2.3 + n * 7, cy - r * 0.3, r * 0.38, on, 'filament')
      V.hitTest = (x, y) => (Math.hypot(x - bx + gap, y - cy) < r * 1.2 ? 'magnet' : null)
      return
    }
    const R = Math.min(h * (tall ? 0.19 : 0.33), w * 0.36)
    S.spin += run * (0.42 + Math.min(3, Math.abs(sim.omega)) * 0.16)
    disc(g, cx, cy, R, '#26364a', '#54708f', 3)
    disc(g, cx, cy, R * 0.68, '#050b16')
    const pole = 4
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU - Math.PI / 2
      const p = pole * (a + Math.PI / 2 - S.spin)
      const emf = -Math.sin(p)
      const k = V.step > 3.4 ? Math.abs(emf) : 0
      g.save()
      g.translate(cx, cy)
      g.rotate(a)
      g.fillStyle = '#3d5672'
      g.fillRect(R * 0.66, -R * 0.05, R * 0.2, R * 0.1)
      g.fillStyle = metal(g, R * 0.7, -R * 0.1, R * 0.7, R * 0.1, 'copper')
      g.fillRect(R * 0.7, -R * 0.105, R * 0.14, R * 0.21)
      if (k > 0.04) {
        g.fillStyle = rgba(emf > 0 ? INK.yellow : INK.cyan, k * 0.85)
        g.fillRect(R * 0.7, -R * 0.105, R * 0.14, R * 0.21)
      }
      g.restore()
      if (i === 0) {
        V.show.flux = Math.cos(p)
        V.show.emf = emf
        V.show.w = 0.9
        mark('gen:coil', cx, cy - R * 0.77)
      }
    }
    for (let i = 0; i < 8; i++) {
      g.save()
      g.translate(cx, cy)
      g.rotate(S.spin + (i / 8) * TAU - Math.PI / 2)
      g.fillStyle = i % 2 ? INK.blue : '#eef3f8'
      g.beginPath()
      g.arc(0, 0, R * 0.62, -0.33, 0.33)
      g.arc(0, 0, R * 0.42, 0.33, -0.33, true)
      g.fill()
      g.restore()
    }
    disc(g, cx, cy, R * 0.4, metal(g, cx - R * 0.3, cy - R * 0.3, cx + R * 0.3, cy + R * 0.3, 'dark'))
    if (V.step > 4.4) bulb(g, cx + R * 1.3, cy + R * 0.5, R * 0.14, Math.abs(V.show.emf), 'filament')
    return
  }
  if (T.stage === 'types') {
    stepTypes(dt)
    if (!paused) stepPlants(dt)
    const V = views.types
    const i = clamp(Math.round(V.x), 0, 3)
    const R = Math.min(h * (tall ? 0.15 : 0.24), w * 0.2)
    const rpm = [plant.wind.rpm, plant.hydro.rpm, plant.steam.rpm, plant.gas.rpm][i]!
    S.spin += run * ((clamp(rpm, 0, 90) * TAU) / 60)
    const col = ['#BFE9FF', '#4cc3f5', '#ffffff', '#ffb52e'][i]!
    const load = clamp01(V.out[i]! / [500, 40000, 110000, 200000][i]!)
    // Whatever flows, flows from the left into the wheel
    for (let k = 0; k < 90; k++) {
      const u = (rnd(k) + t * (0.1 + 0.5 * load) * (0.6 + 0.6 * rnd(k + 3))) % 1
      const yy = cy + (rnd(k + 40) - 0.5) * R * (i ? 0.7 : 2) + Math.sin(u * 8 + k) * 5
      g.fillStyle = rgba(col === '#ffffff' ? '#ffffff' : col, 0.75 * Math.sin(u * Math.PI))
      g.beginPath()
      g.arc(lerp(w * (wide ? 0.38 : 0.02), w * 1.02, u), yy, 2.6, 0, TAU)
      g.fill()
    }
    if (i === 0) turbine(g, cx, cy, R, cy + R * 2.2, S.spin)
    else {
      const n = [3, 9, 24, 18][i]!
      disc(g, cx, cy, R * 1.06, 'rgba(84,112,143,.25)', '#7d92aa', 3)
      for (let k = 0; k < n; k++) {
        g.save()
        g.translate(cx, cy)
        g.rotate(S.spin + (k / n) * TAU)
        g.fillStyle = '#dfe8f1'
        g.beginPath()
        g.moveTo(-R * 0.03, -R * 0.24)
        g.quadraticCurveTo(R * 0.16, -R * 0.6, R * 0.02, -R)
        g.lineTo(-R * 0.05, -R)
        g.quadraticCurveTo(R * 0.03, -R * 0.6, -R * 0.09, -R * 0.24)
        g.fill()
        g.restore()
      }
      disc(g, cx, cy, R * 0.26, metal(g, cx - R * 0.2, cy - R * 0.2, cx + R * 0.2, cy + R * 0.2))
    }
    glow(g, cx, cy, R * 1.7, INK.yellow, load * 0.3)
    return
  }
  if (T.stage === 'journey') {
    const { k, end } = journeyAt()
    landscape(g, w, h, t, 1, smooth(5, 9, k) * 0.7 + end * 0.3)
    g.fillStyle = 'rgba(3,6,14,.45)'
    g.fillRect(0, 0, w, h)
    const x0 = w * (wide ? 0.4 : 0.06)
    const x1 = w * 0.95
    const y0 = h * (tall ? 0.3 : 0.5)
    S.ph += run * 60
    const P = (i: number): [number, number] => [lerp(x0, x1, i / 9), y0 + Math.sin(i * 0.9) * h * 0.07]
    for (let i = 0; i < 9; i++) wire(g, [P(i), [P(i)[0] + 12, P(i)[1] + 22], [P(i + 1)[0] - 12, P(i + 1)[1] + 22], P(i + 1)], clamp01(k - i), S.ph, INK.yellow, 5)
    for (let i = 0; i < 10; i++) {
      const [x, y] = P(i)
      const on = k > i - 0.4
      disc(g, x, y, Math.abs(k - i) < 0.5 ? 17 : 10, on ? INK.yellow : '#22384f', '#dfe8f1', 2)
      mark(`stop:${i}`, x, y - 14)
    }
    ;['lamp', 'laptop', 'tv', 'fridge', 'washer', 'kettle'].forEach((id, i) => mark(`use:${id}`, lerp(x0, x1, 0.12 + (i % 3) * 0.36), y0 + h * (0.13 + 0.075 * Math.floor(i / 3))))
    const [hx, hy] = P(Math.min(9, k))
    glow(g, hx, hy, 60, INK.yellow, 0.7)
    return
  }
  // City: one block for every building in the model, lit by the grid
  {
    const h24 = city.clock
    const night = 1 - smooth(5.5, 7.5, h24) * (1 - smooth(17, 19.5, h24))
    const sky = g.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, mix('#0f4c9e', '#02040c', night))
    sky.addColorStop(1, mix('#c5e4f5', '#143a63', night))
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    const base = h * (tall ? 0.42 : 0.6)
    g.fillStyle = mix('#2a6d9c', '#04101e', night)
    g.fillRect(0, base, w, h)
    S.spin += run * (0.3 + city.v * 0.13) * (city.v > 25 ? 0 : 1)
    for (let i = 0; i < city.turbines; i++) turbine(g, w * (0.06 + (0.88 * (i + 0.5)) / 12), base - h * 0.2, h * 0.055, base, S.spin + i)
    const list = loads.filter((l) => l.w > 0)
    const sorted = [...list].sort((a, b) => a.z - b.z)
    const s = Math.min(w / 82, h / 60)
    const spots: [number, number, number, number, number][] = []
    for (const l of sorted) {
      const x = w / 2 + l.x * s * 1.02
      const y = base + (l.z + 17) * s * 0.36 + (tall ? 0 : 6)
      const bw = Math.max(5, l.w * s * 0.95)
      const bh = l.h * s * 1.5
      g.fillStyle = l.on ? mix('#8fa3b5', '#16273b', night) : mix('#5c6a78', '#0c1622', night)
      g.fillRect(x - bw / 2, y - bh, bw, bh)
      g.fillStyle = rgba('#ffd27a', l.fed)
      for (let a = 2; a < bw - 2; a += 5) for (let b = 3; b < bh - 3; b += 6) if (rnd(l.id * 31 + a * 7 + b) < 0.75) g.fillRect(x - bw / 2 + a, y - bh + b, 2.6, 3.2)
      if (l.on && !l.got) {
        g.fillStyle = '#ff9a3c'
        g.fillRect(x - bw / 2, y, bw, 2)
      }
      spots.push([l.id, x, y, bw, bh])
      if (l.id === views.city.hover) {
        g.strokeStyle = '#fff'
        g.strokeRect(x - bw / 2 - 2, y - bh - 2, bw + 4, bh + 4)
        mark('city:hover', x, y - bh - 8)
      }
    }
    views.city.pick = (px, py) => {
      for (let i = spots.length - 1; i >= 0; i--) {
        const [id, x, y, bw, bh] = spots[i]!
        if (Math.abs(px - x) < bw / 2 + 3 && py < y + 3 && py > y - bh - 3) return id
      }
      return -1
    }
    const won = t - city.wonAt
    if (won > 0 && won < 3) glow(g, w / 2, base, w * 0.7 * won, INK.green, 0.5 * (1 - won / 3))
  }
}

export function Flat() {
  const [note, setNote] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setNote(false), 14000)
    return () => clearTimeout(t)
  }, [])
  return (
    <div className="fixed inset-0 z-0">
      <Draw paint={paint} label="Drawing of the current scene" order={60} max={1.5} />
      <p className={`absolute left-1/2 top-[78px] w-max max-w-[90vw] -translate-x-1/2 rounded-lg bg-night/85 px-4 py-2 text-center text-[0.86rem] leading-snug text-silver transition-opacity duration-700 ${note ? '' : 'opacity-0'}`} role="status">
        This browser cannot show 3D graphics, so you see the drawn version. Every control works the same way.
      </p>
    </div>
  )
}
