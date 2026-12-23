/** Every number here follows from the reference turbine in core/physics.ts. */
export interface PartInfo {
  id: string
  name: string
  /** Which camera framing shows it */
  view: 'whole' | 'inside'
  simple: string
  adds: string
  eng: string
  specs: [string, string][]
  /** Label offset from the point, px */
  at: [number, number]
}

export const PARTS: PartInfo[] = [
  {
    id: 'blades', name: 'Rotor blades', view: 'whole', at: [-150, -34],
    simple: 'Three long, twisted wings. Wind flowing past them creates lift, and that lift pulls them round in a circle.',
    adds: 'Everything starts here. The blades take energy out of moving air and put it into a turning shaft.',
    eng: 'Each section works at its own angle of attack, so the root is thick and strongly twisted while the tip is thin and nearly flat to the plane of rotation. The tip travels at about 73 m/s at rated speed.',
    specs: [['Blade length', '20 m'], ['Swept area', '1,257 m²'], ['Tip speed at 35 rpm', '73 m/s'], ['Material', 'Glass-fibre composite']],
  },
  {
    id: 'hub', name: 'Hub', view: 'inside', at: [-40, 92],
    simple: 'The heavy casting at the centre. It holds all three blades and passes their pull into the main shaft.',
    adds: 'It combines three separate pulls into one turning force.',
    eng: 'Hubs are usually ductile cast iron, because the bending load from each blade rises and falls once every turn and the part must survive hundreds of millions of cycles.',
    specs: [['Blade connections', '3'], ['Typical material', 'Ductile cast iron'], ['Speed', 'Same as the rotor']],
  },
  {
    id: 'mainshaft', name: 'Main shaft', view: 'inside', at: [-34, 118],
    simple: 'A thick steel shaft that turns at the same slow speed as the blades.',
    adds: 'It carries the turning force from the rotor into the machinery.',
    eng: 'Power is torque times angular speed. Because the speed is low, the torque has to be very high, which is why this shaft is so thick.',
    specs: [['Rated speed', '35 rpm'], ['Rated torque', '151 kN·m'], ['Shaft power', '554 kW']],
  },
  {
    id: 'bearings', name: 'Bearings', view: 'inside', at: [34, -152],
    simple: 'Rings of steel rollers that let the heavy shaft turn with very little friction.',
    adds: 'Less friction means more of the wind’s energy reaches the generator.',
    eng: 'Spherical roller bearings are common in this position. They carry the weight of the rotor and the thrust of the wind, and tolerate slight bending of the shaft.',
    specs: [['Position', 'Front and rear of the shaft'], ['Loads', 'Weight, thrust, bending'], ['Motion', 'Rollers orbit at about half shaft speed']],
  },
  {
    id: 'gearbox', name: 'Gearbox', view: 'inside', at: [24, -206],
    simple: 'Gears that trade force for speed. One slow turn going in becomes 43 quick turns coming out.',
    adds: 'Many generators work best when they spin fast. The gearbox bridges the difference.',
    eng: 'A planetary stage of 5:1 feeds a parallel stage of 8.6:1, giving 43:1 overall. Torque falls by nearly the same factor, and about 4% of the power turns into heat.',
    specs: [['Ratio', '43 : 1'], ['Input', '35 rpm'], ['Output', '1,505 rpm'], ['Efficiency', '96%']],
  },
  {
    id: 'generator', name: 'Generator', view: 'inside', at: [40, -128],
    simple: 'Magnets spin past coils of copper wire. The changing magnetism pushes electric charge through the wire.',
    adds: 'This is the step where motion becomes electricity.',
    eng: 'Modelled as a four-pole machine: with two pole pairs, 1,500 rpm gives 50 Hz, because f = p·n ÷ 60. Power electronics then match the output to the grid.',
    specs: [['Rated output', '500 kW'], ['Poles', '4'], ['Typical voltage', '690 V'], ['Efficiency', '94%']],
  },
  {
    id: 'brake', name: 'Brake system', view: 'inside', at: [40, 214],
    simple: 'A steel disc and a clamp, like a very large bicycle brake. It holds the rotor still while people work on it.',
    adds: 'It keeps maintenance safe. In a normal stop, the blades do the braking by turning edge-on to the wind.',
    eng: 'The mechanical brake is mainly a parking brake. Pitching the blades removes the driving torque itself, which is gentler than clamping a spinning shaft.',
    specs: [['Position', 'High-speed shaft'], ['Main job', 'Hold, not slow'], ['Normal stop', 'Blade pitch']],
  },
  {
    id: 'nacelle', name: 'Nacelle', view: 'inside', at: [60, -176],
    simple: 'The weatherproof housing on top of the tower. It shelters the machinery from rain, dust and ice.',
    adds: 'It keeps the machinery aligned, cool and dry so it can run for decades.',
    eng: 'An anemometer and a wind vane sit on the roof. The controller reads them to decide when to start, when to stop and which way to turn.',
    specs: [['Sensors', 'Wind speed and direction'], ['Cooling', 'Air and liquid circuits'], ['Shell', 'Glass-fibre panels']],
  },
  {
    id: 'yaw', name: 'Yaw mechanism', view: 'inside', at: [-60, 120],
    simple: 'Motors that turn the whole top of the turbine to face the wind, the way a sunflower follows the sun.',
    adds: 'A rotor that faces the wind squarely catches the most energy.',
    eng: 'Output falls roughly with the cube of the cosine of the misalignment. Being 20 degrees off costs about 17% of the power.',
    specs: [['Drive', 'Four geared motors'], ['Loss at 20° off', 'About 17%'], ['Input', 'Wind vane']],
  },
  {
    id: 'pitch', name: 'Pitch control system', view: 'inside', at: [-22, -128],
    simple: 'Motors that twist each blade along its length, to catch more wind or let it slip past.',
    adds: 'It holds power steady in strong wind and stops the rotor in a storm.',
    eng: 'Above 12 m/s the controller pitches the blades to spill the surplus. In a storm they feather to about 90 degrees, so the wind no longer drives them.',
    specs: [['Range', '0° to 90°'], ['Starts working', 'Above 12 m/s'], ['Storm position', 'Feathered']],
  },
  {
    id: 'tower', name: 'Tower', view: 'whole', at: [96, -20],
    simple: 'A tapered steel tube that lifts the rotor to where the wind is stronger and smoother.',
    adds: 'More height means more wind, and a little more wind means a lot more power.',
    eng: 'With a wind-shear exponent of 0.14, wind at 40 m is about 21% faster than at 10 m. Power goes with the cube of speed, so that is roughly 79% more power.',
    specs: [['Hub height', '40 m'], ['Construction', 'Tubular steel sections'], ['Wind gain, 10 m to 40 m', '+21%']],
  },
  {
    id: 'cables', name: 'Electrical cables', view: 'whole', at: [-168, -6],
    simple: 'Heavy cables that run down the inside of the tower.',
    adds: 'They carry the electricity from the generator to a transformer, and from there to the grid.',
    eng: 'At 690 V, 500 kW needs about 418 A in each of three phases. A few turns of slack let the nacelle follow the wind, and the controller unwinds them when needed.',
    specs: [['Current at rated power', '418 A per phase'], ['Voltage', '690 V'], ['Phases', '3']],
  },
  {
    id: 'foundation', name: 'Foundation', view: 'whole', at: [104, 18],
    simple: 'A wide block of reinforced concrete, almost all of it hidden underground.',
    adds: 'It stops the tower from toppling when the wind leans on the rotor.',
    eng: 'At rated wind the rotor feels about 89 kN of thrust, using a thrust coefficient of 0.8. Acting 40 m up, that is an overturning moment of about 3.5 MN·m.',
    specs: [['Rotor thrust', '89 kN'], ['Overturning moment', '3.5 MN·m'], ['Material', 'Reinforced concrete']],
  },
]

export interface ExplodedInfo {
  id: string
  name: string
  text: string
  eng: string
  at: [number, number]
}
export const EXPLODED: ExplodedInfo[] = [
  { id: 'blades', name: 'Blades', at: [-20, 64], text: 'Wind flows faster over the curved side of each blade. The pressure difference pulls the blade forward, all three pull together, and the hub begins to turn.', eng: 'At rated wind the rotor converts 42% of the power in the airstream. The theoretical ceiling for any open rotor is 59.3%, the Betz limit.' },
  { id: 'hub', name: 'Rotor hub', at: [-20, -96], text: 'The hub gathers the pull of three blades into a single shaft. Inside it, pitch motors twist the blades to control how much wind they catch.', eng: 'Blade weight reverses direction relative to the hub twice per turn, so fatigue, not peak load, sets its size.' },
  { id: 'mainshaft', name: 'Low-speed shaft', at: [6, 92], text: 'It turns only as fast as the blades: up to 35 times a minute. Almost all of the machine’s turning force passes through here.', eng: '554 kW at 35 rpm is 151 kN·m, about the same as hanging 15 tonnes on the end of a one-metre spanner.' },
  { id: 'bearings', name: 'Bearings', at: [-6, -118], text: 'Polished rollers sit between the turning shaft and the still housing. They roll instead of rubbing, so little energy is lost.', eng: 'The front bearing carries most of the rotor’s weight. The rear one reacts to the bending that the weight causes.' },
  { id: 'gearbox', name: 'Gearbox', at: [10, -128], text: 'Large gears drive small gears. Three planet gears share the load, spin a small sun gear five times faster, and a final pair multiplies that by 8.6.', eng: 'Sharing torque between three planets lets the gears be smaller. Oil cools the teeth and carries away about 22 kW of heat at full load.' },
  { id: 'highshaft', name: 'High-speed shaft', at: [6, 96], text: 'It turns about 1,500 times a minute. It is thin because the same power at higher speed needs far less torque.', eng: '532 kW at 1,505 rpm is only 3.4 kN·m, about one forty-fifth of the torque in the main shaft once gearbox losses are counted.' },
  { id: 'genrotor', name: 'Generator rotor', at: [16, 92], text: 'A spinning set of magnetic poles. As north and south poles sweep past the copper, the magnetism in each coil keeps changing.', eng: 'In a simple demonstration machine these are permanent magnets. Many commercial generators use electromagnets fed with a small current.' },
  { id: 'stator', name: 'Generator stator', at: [0, -112], text: 'Copper coils set in a ring of thin steel sheets. They never move. The changing magnetism from the rotor drives a voltage in them.', eng: 'The steel is sliced into insulated sheets to block eddy currents, which would otherwise waste power as heat.' },
  { id: 'cooling', name: 'Cooling system', at: [40, -84], text: 'Fans push air through a radiator to carry heat away from the gearbox and generator.', eng: 'Losses at full power come to about 54 kW in this model, the output of roughly 27 two-kilowatt room heaters.' },
  { id: 'electrical', name: 'Electrical connections', at: [30, 78], text: 'Cables take the electricity to a cabinet of power electronics, then down the tower to a transformer.', eng: 'The converter turns variable-frequency output into a clean 50 or 60 Hz supply that matches the grid.' },
  { id: 'nacelle', name: 'Protective housing', at: [40, -60], text: 'The shell keeps out weather and carries the wind sensors. Use the slider to fade it and see inside.', eng: 'It also ducts cooling air, damps noise, and gives technicians a safe place to work.' },
]
