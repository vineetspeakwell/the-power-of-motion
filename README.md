# The Power of Motion

An interactive science experience about how turbines turn motion into electricity. Visitors spin a wind turbine with the mouse, take it apart, look inside the generator, follow the energy to a living room, run an island grid, do seven experiments and finish with a quiz and a certificate.

Everything runs in the browser. There is no server, no API key and no paid service. All 3D models, textures and sounds are made in code, so there are no asset files to lose.

## Run it

You need Node.js 22.12 or newer.

```bash
npm install
npm run dev        # development server, http://localhost:5173
```

## Build it

```bash
npm run build      # type check, then production build in dist/
npm run preview    # serve that build locally
npm test           # unit tests for the physics and the city model
```

## Put it on Vercel

**From a Git repository:** push this folder, choose *Add New Project* in Vercel, pick the repository and press *Deploy*. `vercel.json` already sets the framework, the build command and the output folder. No environment variables are needed.

**From the command line:**

```bash
npx vercel          # preview deployment
npx vercel --prod   # production deployment
```

Asset paths are relative, so `dist/` also works on any other static host and in a sub-folder.

## What is inside

| Section | What the visitor does |
| --- | --- |
| Overview | Turns the rotor by circling the mouse, dragging a blade, making wind, or using buttons and arrow keys |
| Anatomy, exploded view | Picks parts, looks through the housing, takes the machine apart and puts it back |
| How it works | Sets blade angle and wind in a wind tunnel, then follows the force through the gears |
| Generator | Watches induction coil by coil, then makes a voltage by hand on a bench |
| Simulator | Sets wind, blade length, air density and more, and reads the results |
| Turbine types | Runs wind, water, steam and gas turbines, and compares them in a table |
| Power grid | Travels ten stops from generator to appliance, tries a transformer and compares line losses |
| City | Balances supply, demand and storage for 126 buildings, with three challenges |
| Energy lab | Seven hands-on experiments |
| Quiz | Ten questions of six kinds, a score and a downloadable certificate |
| Finale, glossary, sources | A summary of the visit, 28 definitions and 16 references |

## How it is organised

```
src/
  core/       State and physics. No React in here.
    physics.ts        Every formula, with units
    sim.ts            The shared turbine: wind, speed, power, energy
    rotorControl.ts   Mouse, touch and drag turned into rotation
    city.ts           The island grid and its challenges
    engine.ts         One clock for scrolling, physics, canvases and 3D
    store.ts          Settings and progress, saved in localStorage
    audio.ts          Sound, synthesised with Web Audio
  three/      The 3D scenes, one lazy-loaded file per scene
  sections/   One file per part of the page
  lab/        The seven experiments
  ui/         Navigation, cursor, guide, charts, certificate, 2D fallback
  content/    Texts, quiz questions, glossary and sources
tests/        Unit tests
```

One simulation feeds everything. The rotor you turn in the first section is the same rotor that drives the gears, the generator, the gauges and the lights of the town.

Change texts in `src/content`, colours and type in `src/styles/index.css`, and the reference turbine in `REF` at the top of `src/core/physics.ts`.

## Numbers and assumptions

The machines are illustrative models and are labelled that way on the page. The reference turbine has 20 m blades, a 40 m tower and a rating of 500 kW. It starts at 3 m/s, reaches full power at 12 m/s and stops above 25 m/s. While a visitor turns the rotor by hand, output is a demonstration (it grows with the cube of rotor speed and stops at 500 kW), and the page says so.

The demand figures of the city are round numbers, listed on the page and in `src/core/city.ts`. Figures for real homes and grids come from the references at the end of the page.

## Devices, performance and accessibility

- Three quality levels are chosen from the device and can be changed under *How to Interact*. Resolution adapts to the frame rate, and only the scene on screen is drawn.
- Without WebGL the site switches to drawn 2D scenes with the same controls.
- Every drag has an alternative with buttons, sliders or keys. Charts carry a hidden data table. The *reduce motion* setting of the system is respected, and there is a pause button.
- Sound is off until the visitor turns it on.
- Settings, quiz progress and challenges are stored on the device only.

Useful while developing: `?q=high`, `?q=medium` or `?q=low` sets the quality, `?nogl` shows the 2D version, and `?debug` exposes the running model as `window.__tpm`.

## Built with

React, TypeScript, Vite, Three.js, React Three Fiber, Drei, postprocessing, GSAP with ScrollTrigger and SplitText, Lenis, Motion, Zustand and Tailwind CSS. Fonts: Space Grotesk, Inter and JetBrains Mono, bundled from Fontsource.
