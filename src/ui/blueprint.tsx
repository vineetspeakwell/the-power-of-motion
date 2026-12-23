import type { ReactNode } from 'react'

export type P = 'tower' | 'rotor' | 'shaft' | 'gearbox' | 'generator' | 'cable'

/** Every part is drawn at its final place in a 640 x 520 blueprint. */
export const ART: Record<P, (run: boolean) => ReactNode> = {
  tower: () => (
    <g>
      <path d="M352 206h44l14 258h-72Z" fill="url(#bt-w)" />
      <path d="M322 464h104l14 18H308Z" fill="#54708f" />
    </g>
  ),
  rotor: (run) => (
    <g>
      <g className={run ? 'bt-rot' : ''} style={{ transformOrigin: '206px 158px' }}>
        <path d="M200 150C192 104 192 60 199 8c4-4 9-4 11 0 5 52 7 96 2 142Z" fill="url(#bt-w)" />
        <path d="M200 166c-8 46-8 90-1 142 4 4 9 4 11 0 5-52 7-96 2-142Z" fill="url(#bt-w)" />
      </g>
      <path d="M176 158c0-22 16-34 42-36v72c-26-2-42-14-42-36Z" fill="#dfe8f1" />
      <path d="M212 122h16v72h-16Z" fill="#8fa3b5" />
    </g>
  ),
  shaft: (run) => (
    <g>
      <rect x="226" y="147" width="76" height="22" rx="4" fill="url(#bt-s)" />
      {run && <rect x="226" y="147" width="76" height="22" rx="4" fill="url(#bt-stripe)" />}
      <rect x="238" y="138" width="14" height="40" rx="4" fill="#54708f" />
      <rect x="274" y="138" width="14" height="40" rx="4" fill="#54708f" />
    </g>
  ),
  gearbox: (run) => (
    <g>
      <path d="M302 122h66l10 12v48l-10 12h-66l-8-10v-52Z" fill="#3d5672" stroke="#7d92aa" strokeWidth="2" />
      <g className={run ? 'bt-g1' : ''} style={{ transformOrigin: '325px 158px' }}>
        <circle cx="325" cy="158" r="22" fill="#A6B3C5" strokeDasharray="6 5.5" stroke="#A6B3C5" strokeWidth="7" />
        <path d="M325 140v36M307 158h36" stroke="#3d5672" strokeWidth="4" />
      </g>
      <g className={run ? 'bt-g2' : ''} style={{ transformOrigin: '360px 158px' }}>
        <circle cx="360" cy="158" r="8" fill="#00E5FF" stroke="#00E5FF" strokeWidth="5" strokeDasharray="3.6 3.6" />
      </g>
    </g>
  ),
  generator: (run) => (
    <g>
      <rect x="378" y="152" width="18" height="12" fill="#dfe8f1" />
      <rect x="394" y="116" width="92" height="84" rx="12" fill="#2b4058" stroke="#7d92aa" strokeWidth="2" />
      {Array.from({ length: 6 }, (_, i) => (
        <g key={i}>
          <rect x={403 + i * 13} y="122" width="8" height="16" rx="3" fill="#e08a45" className={run ? 'bt-coil' : ''} style={{ animationDelay: `${i * -0.12}s` }} />
          <rect x={403 + i * 13} y="178" width="8" height="16" rx="3" fill="#e08a45" className={run ? 'bt-coil' : ''} style={{ animationDelay: `${i * -0.12 - 0.3}s` }} />
        </g>
      ))}
      <rect x="404" y="143" width="72" height="15" fill="#e8eef4" className={run ? 'bt-ns' : ''} />
      <rect x="404" y="158" width="72" height="15" fill="#008CFF" className={run ? 'bt-sn' : ''} />
    </g>
  ),
  cable: (run) => (
    <g>
      <path d="M440 200v14c0 10-66 4-66 18v216c0 20 14 26 34 26h54" fill="none" stroke="#1a2736" strokeWidth="9" strokeLinecap="round" />
      <path d="M440 200v14c0 10-66 4-66 18v216c0 20 14 26 34 26h54" fill="none" stroke="#FFE600" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={run ? '7 12' : undefined} className={run ? 'bt-flow' : ''} />
      <rect x="462" y="446" width="44" height="42" rx="6" fill="#54708f" stroke="#A6B3C5" strokeWidth="1.5" />
      <path d="M487 453l-10 15h7l-4 13 12-17h-7Z" fill="#FFE600" />
    </g>
  ),
}
export const BlueprintStyle = () => (
  <style>{`
        @keyframes bt-r{0%,100%{transform:scaleY(1)}50%{transform:scaleY(-1)}}
        @keyframes bt-spin{to{transform:rotate(360deg)}}
        @keyframes bt-dash{to{stroke-dashoffset:-19}}
        @keyframes bt-c{0%,100%{fill:#7a4319}50%{fill:#FFE600}}
        @keyframes bt-n{0%,100%{fill:#e8eef4}50%{fill:#008CFF}}
        @keyframes bt-s{0%,100%{fill:#008CFF}50%{fill:#e8eef4}}
        .bt-rot{animation:bt-r 2.2s ease-in-out infinite}.bt-g1{animation:bt-spin 5s linear infinite}.bt-g2{animation:bt-spin .9s linear infinite reverse}
        .bt-flow{animation:bt-dash .5s linear infinite}.bt-coil{animation:bt-c .6s linear infinite}.bt-ns{animation:bt-n .6s linear infinite}.bt-sn{animation:bt-s .6s linear infinite}
      `}</style>
)

export const BlueprintDefs = () => (
  <defs>
            <linearGradient id="bt-w" x1="0" x2="1">
              <stop offset="0" stopColor="#8fa3b5" />
              <stop offset=".35" stopColor="#ffffff" />
              <stop offset="1" stopColor="#8496a8" />
            </linearGradient>
            <linearGradient id="bt-s" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#6d839b" />
              <stop offset=".35" stopColor="#f1f5f9" />
              <stop offset="1" stopColor="#54708f" />
            </linearGradient>
            <pattern id="bt-stripe" width="10" height="22" patternUnits="userSpaceOnUse">
              <path d="M0 0h10" stroke="#0b1626" strokeOpacity=".4" strokeWidth="5" />
              <animateTransform attributeName="patternTransform" type="translate" from="0 0" to="0 22" dur=".7s" repeatCount="indefinite" />
            </pattern>
          </defs>
)
