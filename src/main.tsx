import { createRoot } from 'react-dom/client'
import '@/styles/index.css'
import { engine } from '@/core/engine'
import { sim } from '@/core/sim'
import { useUI } from '@/core/store'
import { views } from '@/core/views'
import { rotor } from '@/core/rotorControl'
import { city, loads, startChallenge } from '@/core/city'
import { App } from './App'

// `?debug` exposes the running model in the console and to the smoke tests.
if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { __tpm: { engine, sim, useUI, views, rotor, city, loads, startChallenge } })

if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
createRoot(document.getElementById('root')!).render(<App />)
