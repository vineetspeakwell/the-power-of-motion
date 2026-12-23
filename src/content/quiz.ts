export type Question =
  | { kind: 'choice'; q: string; options: string[]; answer: number; why: string }
  | { kind: 'find'; q: string; answer: 'generator'; why: string }
  | { kind: 'order'; q: string; items: string[]; why: string }
  | { kind: 'sort'; q: string; bins: [string, string]; items: { t: string; bin: 0 | 1 }[]; why: string }
  | { kind: 'predict'; q: string; answer: number; why: string }
  | { kind: 'steer'; q: string; why: string }

export const QUIZ: Question[] = [
  {
    kind: 'choice',
    q: 'Why do the blades of a wind turbine rotate?',
    options: ['Lift from air flowing past them pulls them round', 'Air pushes them from behind, like a sail', 'A motor in the hub keeps them moving', 'The difference in temperature between day and night'],
    answer: 0,
    why: 'Blades work like wings. Air moving past the curved, tilted surface creates lift, and part of that lift points in the direction of rotation.',
  },
  {
    kind: 'find',
    q: 'Which part converts mechanical energy into electrical energy? Click it.',
    answer: 'generator',
    why: 'The generator. Its magnets spin past copper coils, and the changing magnetic field pushes charge through the wire. The gearbox next to it only changes the speed.',
  },
  {
    kind: 'order',
    q: 'Put the stages in order, from the hillside to the socket.',
    items: ['Moving air', 'Rotor', 'Gearbox', 'Generator', 'Step-up transformer', 'Transmission line', 'Home'],
    why: 'Air turns the rotor, the gearbox speeds it up, the generator makes current, a transformer raises the voltage, and the line carries it to your home.',
  },
  {
    kind: 'choice',
    q: 'What happens when a magnet stops moving relative to a coil?',
    options: ['The voltage stays the same', 'The voltage drops to zero', 'The voltage slowly doubles', 'The coil becomes a battery'],
    answer: 1,
    why: 'Only a changing magnetic field creates voltage. A magnet at rest gives a steady field, so the voltage is zero, however strong the magnet is.',
  },
  {
    kind: 'predict',
    q: 'Wind speed doubles from 5 to 10 m/s. Drag the bar to show how much wind power is available then.',
    answer: 8,
    why: 'Eight times as much. Available power grows with the cube of the speed: 2 × 2 × 2 = 8.',
  },
  {
    kind: 'choice',
    q: 'What does the gearbox do?',
    options: ['It adds energy to the shaft', 'It stores energy for calm days', 'It trades turning force for speed', 'It turns the turbine into the wind'],
    answer: 2,
    why: 'A gearbox cannot add energy. It turns slow rotation with a lot of torque into fast rotation with less torque, and loses a few percent as heat.',
  },
  {
    kind: 'sort',
    q: 'Kilowatt or kilowatt-hour? Drag each one to the right side.',
    bins: ['kW, a rate', 'kWh, an amount'],
    items: [
      { t: 'How fast a kettle uses energy', bin: 0 },
      { t: 'What your electricity bill counts', bin: 1 },
      { t: 'Output of a turbine right now', bin: 0 },
      { t: 'Energy stored in a battery', bin: 1 },
    ],
    why: 'Kilowatts say how fast energy flows at one moment. Kilowatt-hours say how much has flowed in total. A 2 kW kettle running for half an hour uses 1 kWh.',
  },
  {
    kind: 'choice',
    q: 'Why is electricity transmitted at high voltage?',
    options: ['It travels faster that way', 'Less current means less energy lost as heat', 'High voltage is safer to touch', 'Homes need high voltage'],
    answer: 1,
    why: 'For the same power, a higher voltage needs less current. Heat in the wire grows with the square of the current, so losses drop sharply. Speed has nothing to do with it.',
  },
  {
    kind: 'steer',
    q: 'Steer the wind. This turbine should run at full power, and must not shut itself down.',
    why: 'This model reaches full power at 12 m/s and keeps it up to 25 m/s by turning its blades. Above that it brakes to protect itself, and output falls to zero.',
  },
  {
    kind: 'choice',
    q: 'Where does the electrical energy from a wind turbine come from?',
    options: ['The magnets in the generator', 'The copper wire', 'The movement of the air', 'The rotation creates it from nothing'],
    answer: 2,
    why: 'From the moving air, which slows down behind the rotor. Magnets and copper only pass the energy on. Rotation carries energy, it does not create any.',
  },
]
