import type { ReactNode } from 'react'
import { Award, BadgeCheck, FolderLock, Globe2, Sparkles, Target } from 'lucide-react'

const HIGHLIGHTS = [
  { icon: FolderLock, title: 'A secure certificate locker', text: 'PDF, JPG and PNG credentials with duplicate detection and private storage.' },
  { icon: Sparkles, title: 'Skill intelligence, grounded', text: 'Every skill traces back to the certificates that support it — nothing invented.' },
  { icon: Target, title: 'Transparent career gaps', text: 'See exactly which skills a role needs, with the formula shown, not a black-box score.' },
  { icon: Globe2, title: 'A portfolio you control', text: 'Share a public page with only the certificates you choose to make visible.' },
]

export default function AuthLayout({
  children,
  title,
  subtitle,
}: {
  children: ReactNode
  title: string
  subtitle: string
}) {
  return (
    <div className="flex min-h-screen bg-canvas">
      <section className="relative hidden w-[46%] flex-col justify-between overflow-hidden bg-navy-900 p-10 text-white lg:flex xl:p-14">
        <div
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            background:
              'radial-gradient(600px 400px at 15% 10%, rgba(15,157,138,0.32), transparent 60%), radial-gradient(500px 380px at 90% 90%, rgba(244,185,66,0.20), transparent 60%)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.6) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
          }}
        />

        <div className="relative flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 shadow-lg shadow-brand-900/40">
            <Award size={21} strokeWidth={2.4} />
          </span>
          <span className="font-display text-xl font-bold tracking-tight">
            Proof<span className="text-brand-300">olio</span>
          </span>
        </div>

        <div className="relative max-w-lg">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-xs font-medium text-brand-200">
            <BadgeCheck size={14} /> AI-powered credential intelligence
          </p>
          <h2 className="font-display text-[34px] leading-[1.15] font-bold tracking-tight text-white xl:text-[42px]">
            Your achievements, organized and{' '}
            <span className="bg-gradient-to-r from-brand-300 to-accent-300 bg-clip-text text-transparent">proven.</span>
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-slate-300">
            Turn scattered certificates into a structured locker, evidence-backed skills, a clear career roadmap and a
            portfolio you are proud to share.
          </p>

          <div className="mt-9 grid gap-4">
            {HIGHLIGHTS.map((item) => (
              <div key={item.title} className="flex gap-3.5">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-brand-300">
                  <item.icon size={17} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">{item.title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-slate-400">{item.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-xs leading-relaxed text-slate-500">
          Proofolio does not independently authenticate certificates. Student-confirmed means you reviewed the details.
        </p>
      </section>

      <section className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-[420px]">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-lg shadow-brand-600/25">
              <Award size={20} strokeWidth={2.4} />
            </span>
            <span className="font-display text-xl font-bold tracking-tight text-slate-900">
              Proof<span className="text-brand-600">olio</span>
            </span>
          </div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-slate-900 sm:text-[30px]">{title}</h1>
          <p className="mt-2 mb-7 text-sm leading-relaxed text-slate-500">{subtitle}</p>
          {children}
        </div>
      </section>
    </div>
  )
}
