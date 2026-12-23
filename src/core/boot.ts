import { create } from 'zustand'

/** Real loading progress: each task reports when it has actually finished. */
interface Boot {
  parts: Record<string, { w: number; done: number }>
  label: string
  set: (id: string, done: number, label?: string) => void
}
const plan: Record<string, number> = { fonts: 8, engine: 18, world: 12, build: 40, compile: 22 }

export const useBoot = create<Boot>((set) => ({
  parts: Object.fromEntries(Object.entries(plan).map(([k, w]) => [k, { w, done: 0 }])),
  label: 'Loading typefaces',
  set: (id, done, label) =>
    set((s) => ({ parts: { ...s.parts, [id]: { ...s.parts[id]!, done } }, label: label ?? s.label })),
}))
export const bootProgress = (s: Boot) => {
  let a = 0
  let b = 0
  for (const p of Object.values(s.parts)) {
    a += p.w * p.done
    b += p.w
  }
  return a / b
}
/** Used when a piece is not needed, such as 3D on a device without WebGL. */
export const skipBoot = (ids: string[]) => ids.forEach((i) => useBoot.getState().set(i, 1))
