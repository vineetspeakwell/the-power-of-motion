import { clamp, REF, rpmToRad } from './physics'
import { sim } from './sim'
import { views } from './views'

/** Teeth on the wheel and pinion always add up to this, so the shafts stay put. */
export const TEETH = 68
/** Pinion sizes the slider steps through, from 1:1 to over 100:1. */
export const PINIONS = [34, 28, 24, 20, 17, 15, 13, 12, 11, 10, 9, 8, 7, 6]
export const stageRatio = (pinion: number) => (TEETH - pinion) / pinion
export const gearRatio = (pinion: number) => stageRatio(pinion) ** 2

export interface Drive {
  ratio: number
  nIn: number
  nOut: number
  /** kN m */
  tIn: number
  tOut: number
  eff: number
  pIn: number
  heat: number
  pOut: number
  note: string
}

/** Two equal gear stages feeding a generator designed for about 1,500 rpm. */
export function driveNow(): Drive {
  const ratio = gearRatio(views.drive.pinion)
  const nIn = Math.abs(sim.rpm)
  const nOut = nIn * ratio
  const pIn = sim.mech
  // Each step up in ratio needs more meshing teeth, so a little more is lost.
  const eff = 1 - (1 - REF.etaDrive) * (Math.log(ratio) / Math.log(REF.gear))
  const w = rpmToRad(nIn)
  const tIn = nIn > 0.5 ? pIn / w : 0
  const tOut = nIn > 0.5 ? (pIn * eff) / rpmToRad(nOut) : 0
  const cap = REF.ratedKW * clamp(nOut / 1500, 0, 1.05)
  const want = pIn * eff * REF.etaGen
  const over = nOut > 1950
  const pOut = over ? 0 : Math.min(want, cap)
  const note =
    pIn < 0.5
      ? 'Turn the rotor to send power through the machine.'
      : over
        ? 'Too fast: a real generator would trip to protect itself.'
        : want > cap * 1.04
          ? 'The generator turns too slowly to take all the power on offer.'
          : 'Generator within its working range.'
  return { ratio, nIn, nOut, tIn, tOut, eff, pIn, heat: pIn * (1 - eff), pOut, note }
}
