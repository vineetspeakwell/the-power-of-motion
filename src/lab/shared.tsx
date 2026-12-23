import type { ReactNode } from 'react'
import { Icon } from '@/ui/icons'

export interface LabProps {
  done: boolean
  onDone: () => void
}

/** Drawing on one side, instructions and controls on the other. */
export function Bench({ stage, children }: { stage: ReactNode; children: ReactNode }) {
  return (
    <div className="grid h-full lg:grid-cols-[1fr_20.5rem]">
      <div className="relative min-h-[min(60svh,430px)] lg:min-h-[560px]">{stage}</div>
      <div className="flex flex-col gap-4 border-t border-[var(--line)] p-5 lg:border-l lg:border-t-0 lg:p-6">{children}</div>
    </div>
  )
}

export function Goals({ items }: { items: { text: ReactNode; ok: boolean }[] }) {
  return (
    <ul className="space-y-2">
      {items.map((g, i) => (
        <li key={i} className={`flex items-start gap-2.5 text-[0.95rem] leading-snug transition-colors ${g.ok ? 'text-white' : 'text-silver'}`}>
          <span className={`mt-px grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full transition-colors [&_svg]:h-3.5 [&_svg]:w-3.5 ${g.ok ? 'bg-green text-night' : 'border border-silver/40'}`}>{g.ok && <Icon.check />}</span>
          {g.text}
        </li>
      ))}
    </ul>
  )
}

/** What the experiment showed. Appears once it has been completed. */
export function Learned({ show, children }: { show: boolean; children: ReactNode }) {
  return (
    <div className="mt-auto" role="status">
      {show && (
        <div className="border-l-2 border-green pl-4 text-[0.95rem] leading-relaxed text-white/90 [animation:lab-in_.6s_cubic-bezier(.16,1,.3,1)_both]">
          {children}
        </div>
      )}
    </div>
  )
}
