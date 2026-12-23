export type TurbineId = 'wind' | 'hydro' | 'steam' | 'gas'

export interface TurbineInfo {
  id: TurbineId
  name: string
  word: string
  hint: string
  color: string
  text: string
  eng: string
  chain: string[]
  tags: [string, string][]
}

export const TURBINES: TurbineInfo[] = [
  {
    id: 'wind', name: 'Wind turbine', word: 'Wind', hint: 'Moving air', color: '#BFE9FF',
    text: 'Moving air flows past the blades, and lift turns them. There is no fuel to buy or burn, but output rises and falls with the weather. Move your mouse across the scene to add some wind.',
    eng: 'Power grows with the cube of wind speed. Pitching the blades out of the wind lowers the power coefficient and sheds the surplus.',
    chain: ['Moving air', 'Rotation', 'Electricity'],
    tags: [['blades', 'Blades'], ['nacelle', 'Generator inside'], ['tower', 'Tower']],
  },
  {
    id: 'hydro', name: 'Hydroelectric turbine', word: 'Water', hint: 'Falling water', color: '#4cc3f5',
    text: 'Water held high behind a dam falls through a pipe to the turbine. The height it falls, called the head, sets how hard it pushes. The gate sets how much flows. Power depends on both, multiplied together.',
    eng: 'P = ρ·g·Q·H·η. Each cubic metre per second falling 100 m delivers about 880 kW at 90% efficiency.',
    chain: ['Height of water', 'Moving water', 'Rotation', 'Electricity'],
    tags: [['reservoir', 'Reservoir'], ['dam', 'Dam'], ['gate', 'Water gate'], ['penstock', 'Penstock'], ['hturbine', 'Turbine'], ['hgenerator', 'Generator']],
  },
  {
    id: 'steam', name: 'Steam turbine', word: 'Steam', hint: 'Boiled water', color: '#FFFFFF',
    text: 'Heat boils water into high-pressure steam. The steam expands through rows of blades, which get longer as its pressure falls. A condenser cools it back into water, and a pump returns that same water to the boiler.',
    eng: 'Condensing the exhaust creates a near vacuum, which increases the pressure drop across the turbine. This model turns 37% of the heat into electricity.',
    chain: ['Heat', 'Steam pressure', 'Rotation', 'Electricity'],
    tags: [['heat', 'Heat source'], ['boiler', 'Boiler'], ['steampipe', 'Steam pipe'], ['sturbine', 'Turbine stages'], ['condenser', 'Condenser'], ['pump', 'Pump'], ['sgenerator', 'Generator']],
  },
  {
    id: 'gas', name: 'Gas turbine', word: 'Gas', hint: 'Burning fuel', color: '#FFC45A',
    text: 'Air is squeezed by a compressor, mixed with fuel and burned. The hot gas expands and rushes through the turbine stages, spinning them. Roughly half of that work goes straight back to drive the compressor.',
    eng: 'Hotter gas means better efficiency, so the limit is what the first blades can survive. Many are hollow and cooled by air from the compressor.',
    chain: ['Fuel', 'Hot, expanding gas', 'Rotation', 'Electricity'],
    tags: [['intake', 'Air intake'], ['compressor', 'Compressor'], ['combustion', 'Combustion chamber'], ['gturbine', 'Turbine stages'], ['exhaust', 'Exhaust'], ['ggenerator', 'Generator']],
  },
]

export const COMPARE: { k: string; v: Record<TurbineId, string> }[] = [
  { k: 'Energy source', v: { wind: 'Kinetic energy of moving air', hydro: 'Gravity acting on stored or flowing water', steam: 'Heat from coal, gas, nuclear, biomass, geothermal or concentrated sunlight', gas: 'Chemical energy in natural gas or other fuels' } },
  { k: 'Working fluid', v: { wind: 'Air', hydro: 'Water', steam: 'Steam, in a closed loop', gas: 'Hot combustion gas' } },
  { k: 'Operating principle', v: { wind: 'Lift on a few long blades turns a slow rotor', hydro: 'Pressure and flow turn a compact runner', steam: 'High-pressure steam expands through many stages', gas: 'Compress air, burn fuel, expand the hot gas' } },
  { k: 'Advantages', v: { wind: 'No fuel and no emissions while running. Land between turbines stays in use.', hydro: 'About 90% efficient. Responds within minutes, and reservoirs store energy.', steam: 'Very large, steady output from many different heat sources.', gas: 'Compact and quick to start. Its exhaust heat can raise steam for a second turbine.' } },
  { k: 'Limitations', v: { wind: 'Output follows the weather, so it needs storage or partners.', hydro: 'Needs the right river and height. Drought cuts output.', steam: 'Most plants lose more than half the heat. Slow to start, and needs cooling.', gas: 'Needs a steady supply of fuel. On its own it wastes most of the heat.' } },
  { k: 'Environmental considerations', v: { wind: 'Visual change, some noise close by, risk to birds and bats, blades that are hard to recycle.', hydro: 'Alters rivers and habitats, blocks fish, can displace people.', steam: 'Depends on the heat source: carbon dioxide and air pollution from fossil fuels, radioactive waste from nuclear.', gas: 'Emits carbon dioxide and nitrogen oxides. Leaks of natural gas add to warming.' } },
  { k: 'Typical applications', v: { wind: 'Wind farms on land and at sea, single turbines for farms and communities', hydro: 'Everyday supply, peak demand, pumped storage', steam: 'Large power stations and the second half of combined-cycle plants', gas: 'Peak demand, combined-cycle plants, offshore platforms' } },
]
