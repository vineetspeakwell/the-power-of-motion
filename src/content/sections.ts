/** Colour follows the form the energy has at that point of the journey. */
export const FORM = {
  air: '#BFCAD6',
  motion: '#00E5FF',
  magnetism: '#008CFF',
  electricity: '#FFE600',
  delivered: '#00FFAB',
} as const

export interface SectionInfo {
  id: string
  title: string
  /** Name in the navigation bar, if it has its own entry there */
  nav?: string
  accent: string
}

export const SECTIONS: SectionInfo[] = [
  { id: 'overview', title: 'From motion to electricity', nav: 'Overview', accent: FORM.air },
  { id: 'anatomy', title: 'What is a turbine?', nav: 'Turbine Anatomy', accent: FORM.motion },
  { id: 'exploded', title: 'Exploded view', accent: FORM.motion },
  { id: 'aero', title: 'How wind becomes motion', nav: 'How It Works', accent: FORM.motion },
  { id: 'drivetrain', title: 'Mechanical energy transfer', accent: FORM.motion },
  { id: 'generator', title: 'Inside the generator', nav: 'Generator', accent: FORM.magnetism },
  { id: 'simulator', title: 'Generate your own electricity', nav: 'Simulator', accent: FORM.electricity },
  { id: 'types', title: 'Types of turbines', nav: 'Turbine Types', accent: FORM.motion },
  { id: 'grid', title: 'From generator to your home', nav: 'Power Grid', accent: FORM.electricity },
  { id: 'city', title: 'Power your own city', accent: FORM.delivered },
  { id: 'lab', title: 'Energy lab', nav: 'Energy Lab', accent: FORM.electricity },
  { id: 'quiz', title: 'Quiz', nav: 'Quiz', accent: FORM.delivered },
  { id: 'finale', title: 'The whole journey', accent: FORM.delivered },
  { id: 'sources', title: 'Glossary and sources', accent: FORM.air },
]
