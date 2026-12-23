import { useEffect, useMemo, useRef, useState } from 'react'
import { advance, Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import * as THREE from 'three'
import { BloomEffect, EffectComposer, EffectPass, NoiseEffect, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect, BlendFunction } from 'postprocessing'
import { create } from 'zustand'
import { engine, type StageId } from '@/core/engine'
import { useBoot } from '@/core/boot'
import { ui, useUI, type Tier } from '@/core/store'
import { rotor } from '@/core/rotorControl'
import { shared } from './materials'
import type { Frame, Stage3D, StageFactory } from './stage-types'

/** Each stage is its own chunk and is fetched only when the visitor gets close. */
const loaders: Record<StageId, () => Promise<{ default: StageFactory }>> = {
  world: () => import('./world/World'),
  drive: () => import('./DriveStage'),
  generator: () => import('./GeneratorStage'),
  types: () => import('./TypesStage'),
  journey: () => import('./GridStage'),
  city: () => import('./CityStage'),
}

export const useStages = create<{ ready: Partial<Record<StageId, boolean>> }>(() => ({ ready: {} }))

const DPR: Record<Tier, [number, number]> = { high: [1, 2], medium: [0.8, 1.5], low: [0.65, 1.15] }
const locked = new URLSearchParams(location.search).get('dpr')

function Director({ tier }: { tier: Tier }) {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const stages = useRef(new Map<StageId, Stage3D>())
  const busy = useRef(new Set<StageId>())
  const [dpr, setDpr] = useState(() => (locked ? +locked : Math.min(devicePixelRatio, DPR[tier][1])))

  useEffect(() => {
    const dbg = (window as { __tpm?: object }).__tpm
    if (dbg) Object.assign(dbg, { gl, camera, stages: stages.current })
  }, [gl, camera])

  const post = useMemo(() => {
    if (tier === 'low') {
      gl.toneMapping = THREE.ACESFilmicToneMapping
      return null
    }
    gl.toneMapping = THREE.NoToneMapping
    const composer = new EffectComposer(gl, { frameBufferType: THREE.HalfFloatType, multisampling: tier === 'high' ? 4 : 2 })
    const render = new RenderPass(new THREE.Scene(), camera)
    const bloom = new BloomEffect({ mipmapBlur: true, intensity: 0.6, luminanceThreshold: 0.86, luminanceSmoothing: 0.18, radius: 0.74 })
    const vignette = new VignetteEffect({ darkness: 0.45, offset: 0.3 })
    const grain = new NoiseEffect({ premultiply: true, blendFunction: BlendFunction.ADD })
    grain.blendMode.opacity.value = 0.028
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })
    composer.addPass(render)
    composer.addPass(new EffectPass(camera, bloom, vignette, tone, grain))
    return { composer, render, bloom, vignette }
  }, [gl, camera, tier])

  useEffect(() => {
    gl.setPixelRatio(dpr)
    gl.setSize(size.width, size.height, false)
    post?.composer.setSize(size.width, size.height)
  }, [gl, post, size, dpr])

  useEffect(() => () => post?.composer.dispose(), [post])

  const load = async (id: StageId, first = false) => {
    if (busy.current.has(id) || stages.current.has(id)) return
    busy.current.add(id)
    const boot = useBoot.getState().set
    try {
      const mod = await loaders[id]()
      if (first) boot('world', 1, 'Building the turbine')
      let n = 0
      const inst = await mod.default(gl, tier, async (label) => {
        if (first) boot('build', Math.min(0.95, ++n / 5), label)
        // Yield so the page stays responsive between heavy steps
        await new Promise((r) => setTimeout(r, first ? 16 : 30))
      })
      if (first) boot('build', 1, 'Warming up the lights')
      await gl.compileAsync(inst.scene, camera).catch(() => undefined)
      stages.current.set(id, inst)
      useStages.setState((s) => ({ ready: { ...s.ready, [id]: true } }))
      if (first) boot('compile', 1, 'Ready')
    } catch (e) {
      console.error('3D stage failed to load:', id, e)
      if (first) {
        // Fall back to the 2D version rather than leaving an empty screen.
        for (const k of ['world', 'build', 'compile']) boot(k, 1)
        ui().set({ webgl: false })
      }
    } finally {
      busy.current.delete(id)
    }
  }

  useEffect(() => {
    void load('world', true)
    const all = stages.current
    // Fetch the next stage a little before it is needed, one at a time.
    const iv = setInterval(() => {
      if (!ui().ready || busy.current.size) return
      for (const t of engine.tracks.values()) {
        if (!t.stage) continue
        const away = Math.max(t.top - engine.scrollY - engine.vh, engine.scrollY - t.top - t.height) / engine.vh
        if (away < 2.6 && !all.has(t.stage)) {
          void load(t.stage)
          break
        }
        if (tier === 'low' && t.stage !== 'world' && away > 9 && all.has(t.stage)) {
          all.get(t.stage)!.dispose()
          all.delete(t.stage)
          useStages.setState((s) => ({ ready: { ...s.ready, [t.stage!]: false } }))
        }
      }
    }, 260)
    return () => {
      clearInterval(iv)
      all.forEach((s) => s.dispose())
      all.clear()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tier])

  const frame = useRef<Frame>({ t: 0, dt: 0, camera, w: 1, h: 1, aspect: 1, portrait: false, tier })

  useFrame(() => {
    const id = engine.stage?.stage ?? 'world'
    const inst = stages.current.get(id)
    if (!inst) {
      gl.setRenderTarget(null)
      gl.setClearColor('#050810')
      gl.clear()
      return
    }
    shared.uTime.value = engine.time
    const f = frame.current
    f.t = engine.time
    f.dt = engine.dt
    f.camera = camera
    f.w = size.width
    f.h = size.height
    f.aspect = size.width / size.height
    f.portrait = f.aspect < 0.82
    inst.update(f)
    if (post) {
      const l = inst.look()
      post.bloom.intensity = l.bloom
      post.vignette.darkness = l.vignette
      post.render.mainScene = inst.scene
      post.composer.render(engine.dt)
    } else gl.render(inst.scene, camera)
  }, 1)

  if (locked) return null
  return (
    <PerformanceMonitor
      ms={300}
      iterations={6}
      bounds={() => [46, 57]}
      flipflops={4}
      factor={1}
      step={0.2}
      onChange={({ factor }) => {
        const [lo, hi] = DPR[tier]
        setDpr(Math.min(devicePixelRatio, lo + (hi - lo) * factor))
      }}
      onFallback={() => setDpr(Math.min(devicePixelRatio, DPR[tier][0]))}
    />
  )
}

/** Drives the renderer from the shared clock, and rests it when no 3D is on screen. */
function Clock() {
  useEffect(
    () =>
      engine.add((t) => {
        const s = engine.stage
        if ((s && s.cover > 0.002) || !ui().ready) advance(t)
        if (s?.stage !== 'world' && s?.stage !== 'drive') rotor.enabled = false
      }, 60),
    [],
  )
  return null
}

export default function Stage() {
  const tier = useUI((s) => s.tier)
  useEffect(() => useBoot.getState().set('engine', 1, 'Fetching the landscape'), [])
  return (
    <div className="fixed inset-0 z-0" aria-hidden="true" data-stage>
      <Canvas
        key={tier}
        frameloop="never"
        shadows={{ type: THREE.PCFShadowMap }}
        gl={{ antialias: tier === 'low', powerPreference: 'high-performance', stencil: false, alpha: false }}
        camera={{ fov: 36, near: 0.5, far: 9000, position: [0, 12, 100] }}
        style={{ pointerEvents: 'none' }}
        onCreated={({ gl }) => {
          gl.setClearColor('#050810')
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault()
            ui().set({ webgl: false })
          })
        }}
      >
        <Director tier={tier} />
        <Clock />
      </Canvas>
    </div>
  )
}
