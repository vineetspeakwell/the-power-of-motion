import { beforeEach, describe, expect, it } from 'vitest'
import { BUILDINGS, city, loads, MAX_BATTERY, setGroup, startChallenge, stepCity, stopChallenge, type ChallengeId } from '../src/core/city'

let t = 0
const run = (seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds * 60; i++) {
    t += 1 / 60
    stepCity(t, 1 / 60)
    each?.()
  }
}
const play = (id: ChallengeId, set: Partial<typeof city>, each?: () => void) => {
  startChallenge(id)
  Object.assign(city, set)
  if (set.battery !== undefined) city.charge = set.battery / 2
  for (let i = 0; i < 130 && city.run?.state === 'run'; i++) run(1, each)
  return city.run!
}

beforeEach(() => {
  stopChallenge()
  for (const l of loads) l.on = true
  Object.assign(city, { turbines: 3, wind: 9, clock: 12, speed: 1, battery: 0, charge: 0 })
})

describe('island grid', () => {
  it('has 100 houses and 126 buildings', () => {
    expect(loads.filter((l) => l.kind === 'home')).toHaveLength(100)
    expect(BUILDINGS).toBe(126)
  })
  it('is dark without generation and fully lit with enough of it', () => {
    city.turbines = 0
    run(4)
    expect(city.powered).toBe(0)
    Object.assign(city, { turbines: 12, wind: 12.5 })
    run(8)
    expect(city.powered).toBe(126)
    expect(city.deficit).toBe(0)
  })
  it('never serves more than turbines and battery can supply', () => {
    Object.assign(city, { turbines: 6, battery: 6, charge: 3 })
    run(60, () => {
      expect(city.served).toBeLessThanOrEqual(city.gen + (city.battery / 4) * 1000 + 1e-6)
      expect(city.charge).toBeGreaterThanOrEqual(0)
      expect(city.charge).toBeLessThanOrEqual(city.battery + 1e-9)
    })
  })
  it('sheds the least urgent loads first', () => {
    Object.assign(city, { turbines: 6, wind: 9 })
    run(8)
    expect(loads.find((l) => l.kind === 'hospital')!.got).toBe(true)
    expect(loads.filter((l) => l.kind === 'factory').some((l) => l.got)).toBe(false)
  })
})

describe('challenges can be won, and can be lost', () => {
  it('power 100 homes', () => {
    expect(play('homes', { turbines: 3 }).state).toBe('won')
    // One turbine in this wind is not enough for the evening peak
    startChallenge('homes')
    city.turbines = 1
    run(8)
    expect(city.run!.state).toBe('run')
    expect(city.homes).toBeLessThan(100)
  })
  it('hospital and school need storage when the wind drops', () => {
    expect(play('hospital', { turbines: 12, battery: 0 }).state).toBe('lost')
    expect(play('hospital', { turbines: 4, battery: 4 }).state).toBe('won')
  })
  it('24 hours: with a large battery, or by switching loads off', () => {
    expect(play('day', { turbines: 12, battery: 4 }).state).toBe('lost')
    expect(play('day', { turbines: 10, battery: MAX_BATTERY }).state).toBe('won')
    expect(play('day', { turbines: 10, battery: 12 }, () => setGroup('factory', !(city.clock > 9.5 && city.clock < 18))).state).toBe('won')
  })
})
