/** Plain-language definitions, in alphabetical order. */
export const GLOSSARY: [string, string][] = [
  ['Alternating current', 'Current that flows back and forth many times a second. The grid runs at 50 or 60 cycles per second.'],
  ['Betz limit', 'The most any open rotor can take from the wind: 59.3%. Air has to keep moving to make room for more.'],
  ['Blade pitch', 'The angle of a blade around its own long axis. Turning it changes how much lift it makes.'],
  ['Current', 'How much electric charge flows past a point each second. Measured in amperes (A).'],
  ['Cut-in and cut-out speed', 'The wind speeds at which a turbine starts to generate, and at which it stops to protect itself.'],
  ['Efficiency', 'The share of the energy going in that comes out in the form you want.'],
  ['Electromagnetic induction', 'A changing magnetic field creates a voltage in a nearby conductor. Every generator here works this way.'],
  ['Energy', 'The ability to make something move, heat up or light up. Measured in joules or kilowatt-hours.'],
  ['Frequency', 'How many full cycles an alternating current makes each second. Measured in hertz (Hz).'],
  ['Gearbox', 'Gears that trade turning force for speed, or the other way round.'],
  ['Generator', 'A machine that converts rotation into electrical energy. It does not create energy.'],
  ['Head', 'In hydropower, the height the water falls before it reaches the turbine.'],
  ['Inverter', 'Electronics that turn direct current into alternating current with a chosen voltage and frequency.'],
  ['Kilowatt (kW)', 'A thousand watts. It tells you how fast energy is being used or produced right now.'],
  ['Kilowatt-hour (kWh)', 'The energy that flows when one kilowatt runs for one hour. Electricity bills count these.'],
  ['Load', 'Anything that uses electricity.'],
  ['Load shedding', 'Switching off some users on purpose, so that the rest of the grid keeps running.'],
  ['Magnetic flux', 'The amount of magnetic field passing through a coil. Voltage appears when it changes.'],
  ['Nacelle', 'The housing on top of a wind turbine tower that holds the shaft, gearbox and generator.'],
  ['Power', 'Energy per second. One watt is one joule per second.'],
  ['Rated power', 'The highest output a machine is designed to deliver continuously.'],
  ['Resistance', 'How strongly a material opposes current. It turns some electrical energy into heat. Measured in ohms (Ω).'],
  ['Rotor and stator', 'The part of a machine that turns, and the part that stays still around it.'],
  ['Swept area', 'The circle the blades pass through. Its size sets how much wind a turbine can reach.'],
  ['Torque', 'Turning force. Measured in newton metres (N·m).'],
  ['Transformer', 'Two coils on one iron core that raise or lower alternating voltage.'],
  ['Voltage', 'The electrical push that drives current round a circuit. Measured in volts (V).'],
  ['Yaw', 'Turning the whole nacelle on its tower so that the rotor faces the wind.'],
]

export interface Source {
  who: string
  title: string
  url: string
  used: string
}
/** Real pages, each opened while this site was being made. */
export const SOURCES: Source[] = [
  { who: 'U.S. Department of Energy', title: 'Explore a wind turbine', url: 'https://www.energy.gov/cmei/systems/explore-wind-turbine-text-version', used: 'Parts of a turbine, starting and stopping wind speeds, direct-drive machines' },
  { who: 'Penn State, AERSP 583', title: 'Wind turbine aerodynamics', url: 'https://www.e-education.psu.edu/aersp583', used: 'Power curve, and why twice the wind carries eight times the power' },
  { who: 'NASA Glenn Research Center', title: 'Bernoulli and Newton', url: 'https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/bernoulli-and-newton', used: 'How a wing makes lift' },
  { who: 'Roland Stull, Practical Meteorology', title: 'Wind power and the Betz limit', url: 'https://geo.libretexts.org/Bookshelves/Meteorology_and_Climate_Science/Practical_Meteorology_(Stull)/17%3A_Regional_Winds/17.01%3A_Section_2-', used: 'The 59.3% limit' },
  { who: 'Queen Mary University of London', title: 'Power in the wind', url: 'https://ph.qmul.ac.uk/sites/default/files/u75/Power%20in%20the%20wind.pdf', used: 'The power equation, with air density and swept area' },
  { who: 'OpenStax, University Physics, volume 2', title: 'Electric generators and back EMF', url: 'https://openstax.org/books/university-physics-volume-2/pages/13-6-electric-generators-and-back-emf', used: 'Induction in a rotating coil' },
  { who: 'U.S. Energy Information Administration', title: 'How electricity is generated', url: 'https://www.eia.gov/energyexplained/electricity/how-electricity-is-generated.php', used: 'Faraday in 1831, and generators driven by turbines' },
  { who: 'U.S. Energy Information Administration', title: 'Electricity in the United States', url: 'https://www.eia.gov/energyexplained/electricity/electricity-in-the-us.php', used: 'The role of steam, gas, water and wind turbines' },
  { who: 'U.S. Energy Information Administration', title: 'Hydropower explained', url: 'https://www.eia.gov/energyexplained/hydropower/', used: 'Flow and height of water' },
  { who: 'U.S. Geological Survey', title: 'Hydroelectric power: how it works', url: 'https://www.usgs.gov/special-topics/water-science-school/science/hydroelectric-power-how-it-works', used: 'Dam, penstock, turbine and generator' },
  { who: 'U.S. Department of Energy', title: 'How gas turbine power plants work', url: 'https://www.energy.gov/hgeo/how-gas-turbine-power-plants-work', used: 'Compressor, combustion, turbine, and combined-cycle plants' },
  { who: 'U.S. Energy Information Administration', title: 'Delivery to consumers', url: 'https://www.eia.gov/energyexplained/electricity/delivery-to-consumers.php', used: 'Transformers, transmission and distribution' },
  { who: 'U.S. Energy Information Administration', title: 'How much electricity is lost in transmission and distribution?', url: 'https://www.eia.gov/tools/faqs/faq.php?id=105&t=3', used: 'About 5% lost between power plant and meter' },
  { who: 'U.S. Energy Information Administration', title: 'Electricity use in homes', url: 'https://www.eia.gov/energyexplained/use-of-energy/electricity-use-in-homes.php', used: 'About 10,500 kWh a year for a home in the United States' },
  { who: 'Ofgem', title: 'Average gas and electricity use explained', url: 'https://www.ofgem.gov.uk/information-consumers/energy-advice-households/average-gas-and-electricity-use-explained', used: '2,700 kWh a year for a typical home in Great Britain' },
  { who: 'Prayas (Energy Group)', title: 'Trends in India’s residential electricity consumption', url: 'https://www.prayaspune.org/peg/trends-in-india-s-residential-electricity-consumption', used: 'About 90 kWh a month for an electrified Indian home in 2014' },
]
