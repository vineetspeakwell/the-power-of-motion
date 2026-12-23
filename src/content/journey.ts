export interface Stop {
  name: string
  volts: string
  note: string
  text: string
  eng: string
}

/** The ten stops between the turbine and the living room. */
export const STOPS: Stop[] = [
  { name: 'Generator', volts: '690 V', note: 'uneven, as the wind is', text: 'The spinning magnet pushes charge back and forth in the copper around it. Energy leaves the turbine as alternating current.', eng: 'On a variable-speed turbine the frequency follows the rotor, so this current does not match the grid yet.' },
  { name: 'Power electronics', volts: '690 V', note: 'steady 50 or 60 Hz', text: 'Wind keeps changing, so the wave starts out uneven. A converter rebuilds it into a smooth one that matches the grid exactly.', eng: 'A rectifier makes direct current, then an inverter makes new alternating current with the right voltage, frequency and phase. Turbines that spin at a constant speed, as most steam and hydro units do, connect without one.' },
  { name: 'Step-up transformer', volts: '132,000 V', note: 'smaller current', text: 'Two coils share one iron core. The second coil has more turns, so voltage goes up and current goes down, ready for a long trip.', eng: 'Wind farms usually do this in two steps: 690 V to about 33 kV at the turbine, then to 132 kV or more at the farm’s own substation.' },
  { name: 'Transmission towers', volts: '132,000 V', note: 'across the country', text: 'Tall towers keep the wires away from the ground and from each other, because the air itself is the insulation. Strings of discs stop current leaking down the steel.', eng: 'Three wires make one circuit, one for each phase. This tower carries two circuits, with an earth wire along the top that catches lightning.' },
  { name: 'Substation', volts: '11,000 V', note: 'for local use', text: 'Large transformers bring the voltage down again. Circuit breakers can cut off a faulty line in a fraction of a second, so one problem does not darken the whole region.', eng: 'The drop is often taken in stages, for example 132 kV to 33 kV to 11 kV. Levels differ from country to country.' },
  { name: 'Distribution transformer', volts: '230 V', note: 'or 120 and 240 V', text: 'A small transformer on a pole, or in a cabinet on the ground, lowers the voltage to a level that homes can use.', eng: 'Homes in Europe, India and much of the world get about 230 V. Homes in North America get 120 and 240 V from the same transformer.' },
  { name: 'Local network', volts: '230 V', note: 'short distances', text: 'Short wires, overhead or underground, branch out to every house, shop and street lamp.', eng: 'Low voltage means large current, so these wires are kept short. Across a whole grid, distribution usually loses more energy than transmission does.' },
  { name: 'Electricity meter', volts: '230 V', note: 'counted in kWh', text: 'The meter adds up how much energy goes in. One kilowatt running for one hour is one kilowatt-hour, and that is what a bill counts.', eng: 'Power is a rate, in kilowatts. Energy is an amount, in kilowatt-hours. One kilowatt-hour is 3.6 million joules.' },
  { name: 'Home', volts: '230 V', note: 'split into circuits', text: 'A panel inside splits the supply into separate circuits. Each has a breaker that switches off if too much current flows.', eng: 'Circuits run in parallel, so every socket gets the full voltage and each appliance draws only the current it needs.' },
  { name: 'Appliances', volts: '', note: '', text: 'Electricity turns back into something useful: light, heat, sound, and motion again. A washing machine motor is close to a generator running backwards. Switch a few things on.', eng: 'Current equals power divided by voltage. At 230 V, a 2,000 W kettle draws 8.7 A.' },
]

/** Typical power while running, in watts. Rounded, illustrative values. */
export const APPLIANCES = [
  { id: 'lamp', name: 'LED lamp', watts: 10 },
  { id: 'laptop', name: 'Laptop', watts: 50 },
  { id: 'tv', name: 'Television', watts: 100 },
  { id: 'fridge', name: 'Fridge', watts: 120 },
  { id: 'washer', name: 'Washing machine', watts: 500 },
  { id: 'kettle', name: 'Kettle', watts: 2000 },
] as const
export type ApplianceId = (typeof APPLIANCES)[number]['id']
