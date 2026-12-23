import { describe, expect, it } from 'vitest'
import { aeroPoint, BETZ, cpCurve, HOMES, homeKW, hydroKW, lineLoss, operate, ratedKW, REF, refConfig, sweptArea, transformer, windPowerKW } from '../src/core/physics'

const cfg = refConfig()

describe('wind', () => {
  it('doubling the wind gives eight times the available power', () => {
    expect(windPowerKW(10, 20, 1.225) / windPowerKW(5, 20, 1.225)).toBeCloseTo(8, 10)
  })
  it('doubling the blade length gives four times the area', () => {
    expect(sweptArea(40) / sweptArea(20)).toBeCloseTo(4, 10)
  })
  it('matches P = 1/2 rho A v^3 worked out by hand', () => {
    expect(windPowerKW(10, 20, 1.225)).toBeCloseTo((0.5 * 1.225 * Math.PI * 400 * 1000) / 1000, 6)
  })
})

describe('turbine', () => {
  it('waits below cut-in, generates, reaches rated power and shuts down in a storm', () => {
    expect(operate(2, cfg).elec).toBe(0)
    expect(operate(8, cfg).state).toBe('generating')
    expect(operate(12.5, cfg).elec).toBeCloseTo(REF.ratedKW, 6)
    expect(operate(26, cfg).elec).toBe(0)
  })
  it('never gives more than it takes in, and accounts for every loss', () => {
    for (let v = 3; v <= 25; v += 0.25) {
      const o = operate(v, cfg)
      expect(o.elec + o.lossGear + o.lossGen).toBeCloseTo(o.mech, 6)
      expect(o.mech).toBeLessThanOrEqual(o.available * BETZ + 1e-9)
    }
  })
  it('stays under the Betz limit at every speed ratio and pitch', () => {
    for (let l = 1; l < 16; l += 0.5) for (let p = -10; p <= 40; p += 2) expect(cpCurve(l, p)).toBeLessThanOrEqual(BETZ)
  })
  it('loses power when it points away from the wind', () => {
    expect(aeroPoint(10, 40, 0, 20, 1.225).mech).toBeLessThan(aeroPoint(10, 0, 0, 20, 1.225).mech)
  })
  it('scales its rating with swept area', () => {
    expect(ratedKW(40)).toBeCloseTo(4 * REF.ratedKW, 6)
  })
})

describe('water, transformers and lines', () => {
  it('one cubic metre per second falling 100 m gives about 880 kW', () => {
    expect(hydroKW(1, 100)).toBeGreaterThan(875)
    expect(hydroKW(1, 100)).toBeLessThan(890)
  })
  it('an ideal transformer follows the ratio of turns', () => {
    expect(transformer(80, 12, 36)).toBeCloseTo(240, 10)
  })
  it('ten times the voltage means a hundredth of the loss', () => {
    const a = lineLoss(10000, 11, 8)
    const b = lineLoss(10000, 110, 8)
    expect(a.amps / b.amps).toBeCloseTo(10, 8)
    expect(a.lossKW / b.lossKW).toBeCloseTo(100, 6)
  })
  it('average household demand comes from the yearly total', () => {
    expect(homeKW('us') * 8760).toBeCloseTo(HOMES.us.kwhYear, 6)
  })
})
