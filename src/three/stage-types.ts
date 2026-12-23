import type * as THREE from 'three'
import type { Tier } from '@/core/store'

export interface Frame {
  t: number
  dt: number
  camera: THREE.PerspectiveCamera
  w: number
  h: number
  aspect: number
  portrait: boolean
  tier: Tier
}

/** What every 3D stage provides to the renderer. */
export interface Stage3D {
  scene: THREE.Scene
  update(f: Frame): void
  /** Bloom strength and exposure can differ per stage */
  look(): { bloom: number; exposure: number; vignette: number }
  dispose(): void
}

export type StageFactory = (gl: THREE.WebGLRenderer, tier: Tier, step: (label: string) => Promise<void>) => Promise<Stage3D>

export interface Pose {
  p: THREE.Vector3
  t: THREE.Vector3
  fov: number
  /** Where the target sits on screen, as a fraction of width and height */
  sx: number
  sy: number
}
