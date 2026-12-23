import type { ReactNode } from 'react'

const S = '#BFCAD6'
const C = '#00E5FF'
const Y = '#FFE600'
const D = '#54708f'
const spin = (cx: number, cy: number, dur: string, rev = false) => (
  <animateTransform attributeName="transform" type="rotate" from={`${rev ? 360 : 0} ${cx} ${cy}`} to={`${rev ? 0 : 360} ${cx} ${cy}`} dur={dur} repeatCount="indefinite" />
)
const wheel = (cx: number, cy: number, r: number, n: number, fill: string) => {
  const p: string[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const w = Math.PI / n
    for (const [d, q] of [[r * 0.88, -0.75], [r, -0.42], [r, 0.42], [r * 0.88, 0.75]] as const) p.push(`${(cx + Math.cos(a + w * q) * d).toFixed(1)} ${(cy + Math.sin(a + w * q) * d).toFixed(1)}`)
  }
  return (
    <g>
      <path d={`M${p.join('L')}Z`} fill={fill} />
      <circle cx={cx} cy={cy} r={r * 0.24} fill="#081426" />
    </g>
  )
}
const blade = 'M-3 0c-2-8-1-18 1-28 1-9 2-17 3-24 2 8 3 17 4 26 0 10 0 18-2 26z'

/** Small working animation for each part. */
export function PartArt({ id }: { id: string }) {
  const art: Record<string, ReactNode> = {
    blades: (
      <>
        {[22, 42, 62, 82].map((y) => (
          <path key={y} d={`M6 ${y}H70`} stroke={S} className="flow" strokeWidth="1.5" />
        ))}
        <g transform="translate(118 54)">
          <g>
            {spin(0, 0, '3.4s')}
            {[0, 120, 240].map((a) => (
              <path key={a} d={blade} transform={`rotate(${a}) scale(.9)`} fill="#E9F1F8" />
            ))}
          </g>
          <circle r="4" fill={C} />
        </g>
      </>
    ),
    hub: (
      <g transform="translate(100 54)">
        {[0, 120, 240].map((a) => (
          <g key={a} transform={`rotate(${a})`}>
            <path d="M-7-20h14l3-34h-20z" fill="#E9F1F8" opacity=".85" />
            <path d="M0-50v26" stroke={C} strokeWidth="2.5" className="flow" />
          </g>
        ))}
        <circle r="20" fill={D} />
        <circle r="9" fill="#081426" stroke={C} strokeWidth="2">
          <animate attributeName="r" values="8;11;8" dur="1.2s" repeatCount="indefinite" />
        </circle>
      </g>
    ),
    mainshaft: (
      <>
        <rect x="24" y="36" width="152" height="36" rx="5" fill={S} />
        {Array.from({ length: 9 }, (_, i) => (
          <rect key={i} x="24" y={36 + i * 8 - 36} width="152" height="3" fill="#7d8b9c" clipPath="url(#ms)">
            <animate attributeName="y" from={36 + i * 8 - 36} to={36 + i * 8 - 28} dur="0.9s" repeatCount="indefinite" />
          </rect>
        ))}
        <clipPath id="ms">
          <rect x="24" y="36" width="152" height="36" rx="5" />
        </clipPath>
        <path d="M100 16a30 38 0 0 1 24 24" stroke={C} strokeWidth="2.5" fill="none" />
        <path d="m128 32-3 12-10-6z" fill={C} />
      </>
    ),
    bearings: (
      <g transform="translate(100 54)">
        <circle r="46" fill="none" stroke={D} strokeWidth="9" />
        <circle r="22" fill={S} />
        <path d="M0-22v14" stroke="#081426" strokeWidth="3">
          {spin(0, 0, '3s')}
        </path>
        <g>
          {spin(0, 0, '6.4s')}
          {Array.from({ length: 10 }, (_, i) => (
            <circle key={i} cx={Math.cos((i / 10) * 6.283) * 32} cy={Math.sin((i / 10) * 6.283) * 32} r="8.4" fill="#E9F1F8" stroke="#081426" />
          ))}
        </g>
      </g>
    ),
    gearbox: (
      <>
        <g>
          {spin(72, 54, '8s')}
          {wheel(72, 54, 46, 32, D)}
        </g>
        <g>
          {spin(130.5, 54, '2s', true)}
          {wheel(130.5, 54, 12.6, 8, C)}
        </g>
        <text x="156" y="50" fill="#fff" fontSize="12" fontFamily="JetBrains Mono">
          ×4
        </text>
        <text x="156" y="66" fill={S} fontSize="10" fontFamily="Inter">
          speed
        </text>
      </>
    ),
    generator: (
      <g transform="translate(100 54)">
        {Array.from({ length: 8 }, (_, i) => (
          <circle key={i} cx={Math.cos((i / 8) * 6.283) * 42} cy={Math.sin((i / 8) * 6.283) * 42} r="7" fill="#e08a4a">
            <animate attributeName="fill" values="#7a4a2a;#FFE600;#7a4a2a" dur="0.8s" begin={`${-(i % 4) * 0.2}s`} repeatCount="indefinite" />
          </circle>
        ))}
        <g>
          {spin(0, 0, '1.6s')}
          <path d="M-26 0a26 26 0 0 1 52 0z" fill="#E9F1F8" />
          <path d="M-26 0a26 26 0 0 0 52 0z" fill="#008CFF" />
          <text y="-9" fill="#081426" fontSize="11" textAnchor="middle" fontWeight="700">
            N
          </text>
          <text y="17" fill="#fff" fontSize="11" textAnchor="middle" fontWeight="700">
            S
          </text>
        </g>
      </g>
    ),
    brake: (
      <g transform="translate(92 58)">
        <g>
          <animateTransform attributeName="transform" type="rotate" values="0;300;360;360" keyTimes="0;.45;.6;1" dur="4s" repeatCount="indefinite" />
          <circle r="42" fill={S} />
          {Array.from({ length: 10 }, (_, i) => (
            <circle key={i} cx={Math.cos((i / 10) * 6.283) * 30} cy={Math.sin((i / 10) * 6.283) * 30} r="3" fill="#081426" />
          ))}
          <circle r="10" fill="#081426" />
        </g>
        <g fill={Y}>
          <rect x="26" y="-46" width="28" height="13" rx="3">
            <animate attributeName="y" values="-50;-50;-43;-43;-50" keyTimes="0;.4;.55;.9;1" dur="4s" repeatCount="indefinite" />
          </rect>
          <rect x="48" y="-50" width="8" height="40" rx="3" />
        </g>
      </g>
    ),
    nacelle: (
      <>
        <rect x="46" y="34" width="112" height="44" rx="14" fill="#E9F1F8" />
        <path d="M98 78h18l4 30H94z" fill={S} />
        <path d="M46 40c-14 2-22 8-22 16s8 14 22 16z" fill="#E9F1F8" />
        {Array.from({ length: 9 }, (_, i) => (
          <path key={i} d={`M${20 + i * 20} ${2 + (i % 3) * 5}l-5 12`} stroke={C} strokeWidth="1.6">
            <animate attributeName="opacity" values="0;1;0" dur="0.9s" begin={`${-i * 0.13}s`} repeatCount="indefinite" />
          </path>
        ))}
        <path d="M140 34V22m-7 0h14" stroke={S} strokeWidth="2" />
      </>
    ),
    yaw: (
      <g transform="translate(100 54)">
        <path d="M-90-34h34M-90-14h34M-90 6h34M-90 26h34" stroke={S} strokeWidth="1.5" className="flow" />
        <circle r="13" fill="none" stroke={D} strokeWidth="5" />
        <g>
          <animateTransform attributeName="transform" type="rotate" values="-52;0;0;-52" keyTimes="0;.4;.85;1" dur="5s" repeatCount="indefinite" calcMode="spline" keySplines=".4 0 .2 1;0 0 1 1;.4 0 .2 1" />
          <rect x="-16" y="-10" width="58" height="20" rx="7" fill="#E9F1F8" />
          <rect x="-24" y="-44" width="5" height="88" rx="2.5" fill={C} />
        </g>
      </g>
    ),
    pitch: (
      <g transform="translate(108 54)">
        <path d="M-100-26h50M-100-6h50M-100 14h50M-100 34h50" stroke={S} strokeWidth="1.5" className="flow" />
        <g>
          <animateTransform attributeName="transform" type="rotate" values="-78;-8;-78" dur="5s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.5;1" keySplines=".4 0 .2 1;.4 0 .2 1" />
          <path d="M-34 0c4-13 26-17 48-11 16 4 26 9 34 13-12 3-34 6-54 6-16 0-28-2-28-8z" fill="#E9F1F8" />
        </g>
        <circle r="5" fill={C} />
      </g>
    ),
    tower: (
      <>
        <path d="M92 108h16l-4-84h-8z" fill={S} />
        {[
          [26, 1.0],
          [48, 1.5],
          [70, 2.1],
          [92, 3],
        ].map(([y, d]) => (
          <path key={y} d={`M8 ${y}h${150 - (d as number) * 34}`} stroke={C} strokeWidth="1.8" className="flow" style={{ ['--d' as string]: `${(d as number) * 0.6}s` }} />
        ))}
        <g transform="translate(100 24) scale(.42)">
          <g>
            {spin(0, 0, '2.6s')}
            {[0, 120, 240].map((a) => (
              <path key={a} d={blade} transform={`rotate(${a})`} fill="#E9F1F8" />
            ))}
          </g>
        </g>
      </>
    ),
    cables: (
      <>
        <path d="M84 6h32l6 100H78z" fill="none" stroke={S} strokeOpacity=".5" />
        {[92, 100, 108].map((x, i) => (
          <g key={x}>
            <path d={`M${x} 4c${i - 1} 40 0 60 0 102`} stroke="#33475f" strokeWidth="4" fill="none" />
            <path d={`M${x} 4c${i - 1} 40 0 60 0 102`} stroke={Y} strokeWidth="2.2" fill="none" className="flow" style={{ ['--d' as string]: `${0.7 + i * 0.1}s` }} />
          </g>
        ))}
      </>
    ),
    foundation: (
      <>
        <path d="M0 50h200" stroke={S} strokeOpacity=".5" />
        <path d="M84 50h32l4 14 38 18v16H42V82l38-18z" fill="#7e8a96" />
        <g>
          <animateTransform attributeName="transform" type="rotate" values="0 100 50;2.4 100 50;0 100 50" dur="2.6s" repeatCount="indefinite" />
          <path d="M94 50h12l-2-46h-8z" fill={S} />
        </g>
        <path d="M20 14h50" stroke={C} strokeWidth="2.4" className="flow" />
        <path d="M54 90v-10M146 96v-14" stroke={Y} strokeWidth="2.4" />
        <path d="m49 88 5 9 5-9zM141 84l5-9 5 9z" fill={Y} />
      </>
    ),
  }
  return (
    <svg viewBox="0 0 200 110" className="block w-full" aria-hidden="true">
      {art[id]}
    </svg>
  )
}
