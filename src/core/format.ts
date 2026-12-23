const nf = (d: number) => new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
const cache = new Map<number, Intl.NumberFormat>()
export const num = (x: number, d = 0) => {
  let f = cache.get(d)
  if (!f) cache.set(d, (f = nf(d)))
  const v = Math.abs(x) < 0.5 * 10 ** -d ? 0 : x
  return f.format(v)
}
/** kW below 1,000, MW above. */
export const power = (kw: number): [string, string] =>
  Math.abs(kw) >= 1000 ? [num(kw / 1000, Math.abs(kw) >= 1e5 ? 0 : Math.abs(kw) >= 1e4 ? 1 : 2), 'MW'] : [num(kw, kw < 10 && kw > 0 ? 1 : 0), 'kW']
export const energy = (kwh: number): [string, string] =>
  Math.abs(kwh) >= 10000 ? [num(kwh / 1000, 1), 'MWh'] : [num(kwh, kwh < 100 ? 2 : 0), 'kWh']
export const join = ([a, b]: [string, string]) => `${a} ${b}`
