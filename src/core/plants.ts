import { aeroPoint, clamp, ease, hydroKW, REF } from './physics'
import { views } from './views'

/**
 * Simple steady-state models of the four turbine types. Each is a short energy
 * balance with round, typical numbers: good for comparing, not for designing.
 */
export const plant = {
  wind: { kw: 0, rpm: 0, torque: 0 },
  hydro: { mw: 0, flow: 0, rpm: 0 },
  steam: { mw: 0, made: 0, used: 0, rpm: 0, bar: 0, note: '' },
  gas: { mw: 0, comp: 0, turb: 0, t3: 0, pr: 1, rpm: 0, note: '' },
}

export function stepPlants(dt: number) {
  const v = views.types
  const k = ease(dt, 0.45)
  const to = (a: number, b: number) => a + (b - a) * k

  /* Wind: the same rotor model as the wind tunnel, held at its rating */
  const a = aeroPoint(v.wind + v.gust, 0, v.pitch, REF.radius, REF.density)
  const wk = a.veff < REF.cutIn || a.veff > REF.cutOut ? 0 : Math.min(REF.ratedKW, a.mech * REF.etaDrive * REF.etaGen)
  plant.wind.kw = to(plant.wind.kw, wk)
  plant.wind.rpm = to(plant.wind.rpm, a.veff > REF.cutOut ? 0 : Math.min(REF.ratedRPM, a.rpm))

  /* Water: P = rho g Q H eta */
  const q = 60 * v.gate * Math.sqrt(v.head / 100)
  plant.hydro.flow = to(plant.hydro.flow, q)
  plant.hydro.mw = to(plant.hydro.mw, hydroKW(q, v.head) / 1000)
  plant.hydro.rpm = to(plant.hydro.rpm, q > 0.5 ? 60 + 90 * (q / 65) : 0)

  /* Steam: heat makes steam, the valve lets it through, about 37% becomes electricity */
  const heat = v.heat * 300 // MW of heat
  const made = heat / 2.9 // kg/s, from about 2.9 MJ to raise each kilogram
  const cap = v.steam * 110
  const used = Math.min(made, cap)
  const s = plant.steam
  s.made = to(s.made, made)
  s.used = to(s.used, used)
  s.mw = to(s.mw, used * 2.9 * 0.37)
  s.rpm = to(s.rpm, used > 4 ? 3000 : used * 700)
  s.bar = to(s.bar, clamp(40 + 120 * v.heat + Math.max(0, made - cap) * 1.1, 1, 210))
  s.note = made > cap + 4 ? 'More steam is being made than the valve lets through. Pressure climbs, and the surplus must be vented.' : made < 6 ? 'Too little heat to raise steam.' : cap > made + 25 ? 'The valve is open wider than the boiler can supply.' : 'Boiler and valve are well matched.'

  /* Gas: compress, burn, expand. Part of the turbine's work runs the compressor. */
  const air = 40 + v.air * 400 // kg/s
  const g = plant.gas
  const pr = 1 + 15 * (air / 400) ** 1.2
  const t2 = 288 * (1 + (pr ** 0.2857 - 1) / 0.87)
  const wc = 1005 * (t2 - 288)
  const lim = (air * 1150 * (1720 - t2)) / (50e6 * 0.99)
  const fuel = Math.min(v.fuel * 10, lim)
  const t3 = t2 + (fuel * 50e6 * 0.99) / (air * 1150)
  const wt = 1150 * t3 * (1 - pr ** -0.248) * 0.89
  const net = ((air + fuel) * wt - air * wc) / 1e6
  g.pr = to(g.pr, pr)
  g.t3 = to(g.t3, t3 - 273)
  g.comp = to(g.comp, (air * wc) / 1e6)
  g.turb = to(g.turb, ((air + fuel) * wt) / 1e6)
  g.mw = to(g.mw, Math.max(0, net * 0.985))
  g.rpm = to(g.rpm, net > 0 ? 3000 : 900)
  g.note = v.fuel * 10 > lim + 0.05 ? 'Fuel is being held back: hotter gas would damage the first turbine blades.' : net <= 0 ? 'The turbine cannot even drive its own compressor. A starter motor would have to help.' : `${Math.round((g.comp / Math.max(1, g.turb)) * 100)}% of the turbine’s work goes straight back into the compressor.`

  v.out[0] = plant.wind.kw
  v.out[1] = plant.hydro.mw * 1000
  v.out[2] = s.mw * 1000
  v.out[3] = g.mw * 1000
}
