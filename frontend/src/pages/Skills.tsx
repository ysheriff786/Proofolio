import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ComponentType } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  BrainCircuit,
  BriefcaseBusiness,
  Cloud,
  Code2,
  LayoutTemplate,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { api, errorMessage } from '../lib/api'
import type { SkillItem, SkillList } from '../lib/types'
import { formatDate } from '../lib/format'
import { EmptyState, ErrorBanner, PageHeader, PageSkeleton } from '../components/ui'

const CATEGORY_META: Record<string, { icon: ComponentType<{ size?: number; className?: string }>; chip: string; iconBg: string }> = {
  Programming: { icon: Code2, chip: 'bg-navy-900/5 text-navy-800 ring-1 ring-navy-900/10', iconBg: 'bg-navy-900/5 text-navy-800' },
  Frontend: { icon: LayoutTemplate, chip: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200', iconBg: 'bg-slate-100 text-slate-600' },
  Backend: { icon: Server, chip: 'bg-brand-50 text-brand-800 ring-1 ring-brand-200', iconBg: 'bg-brand-50 text-brand-600' },
  'Data & AI': { icon: BrainCircuit, chip: 'bg-navy-900/5 text-navy-800 ring-1 ring-navy-900/10', iconBg: 'bg-navy-900/5 text-navy-800' },
  Cybersecurity: { icon: ShieldCheck, chip: 'bg-danger-50 text-danger-700 ring-1 ring-danger-200', iconBg: 'bg-danger-50 text-danger-700' },
  'Cloud & DevOps': { icon: Cloud, chip: 'bg-cyan-50 text-cyan-700 ring-1 ring-cyan-200', iconBg: 'bg-cyan-50 text-cyan-600' },
  Professional: { icon: BriefcaseBusiness, chip: 'bg-accent-50 text-accent-700 ring-1 ring-accent-200', iconBg: 'bg-accent-50 text-accent-600' },
  General: { icon: Sparkles, chip: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200', iconBg: 'bg-slate-100 text-slate-600' },
}

function meta(category: string) {
  return CATEGORY_META[category] ?? CATEGORY_META.General
}

function SkillCard({ skill }: { skill: SkillItem }) {
  const m = meta(skill.category)
  const Icon = m.icon
  return (
    <article className="card flex flex-col p-5">
      <div className="flex items-start gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${m.iconBg}`}>
          <Icon size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-[15px] font-semibold text-slate-900">{skill.name}</h3>
            <span className={`chip ${m.chip}`}>{skill.category}</span>
          </div>
          {skill.description && <p className="mt-1 text-[13px] leading-relaxed text-slate-500">{skill.description}</p>}
        </div>
      </div>

      <div className="mt-4 border-t border-slate-100 pt-3.5">
        <p className="mb-2 text-[11px] font-bold tracking-[0.1em] text-slate-400 uppercase">
          Supported by {skill.certificates.length} certificate{skill.certificates.length === 1 ? '' : 's'}
        </p>
        <ul className="space-y-1.5">
          {skill.certificates.map((cert) => (
            <li key={cert.id}>
              <Link
                to={`/app/certificates/${cert.id}`}
                className="group flex items-start justify-between gap-2 rounded-lg px-2 py-1.5 -mx-2 transition hover:bg-slate-50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium text-slate-700 group-hover:text-brand-700">
                    {cert.title}
                  </span>
                  <span className="block truncate text-xs text-slate-400">
                    {[cert.organization, cert.issue_date ? formatDate(cert.issue_date) : ''].filter(Boolean).join(' · ') || 'No date'}
                  </span>
                </span>
                <ArrowUpRight size={14} className="mt-1 shrink-0 text-slate-300 transition group-hover:text-brand-600" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </article>
  )
}

export default function Skills() {
  const [data, setData] = useState<SkillList | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [query])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const qs = debounced ? `?q=${encodeURIComponent(debounced)}` : ''
      setData(await api.get<SkillList>(`/api/skills${qs}`))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [debounced])

  useEffect(() => {
    void load()
  }, [load])

  const grouped = useMemo(() => {
    if (!data) return []
    const order: string[] = []
    const map = new Map<string, SkillItem[]>()
    for (const item of data.items) {
      if (!map.has(item.category)) {
        map.set(item.category, [])
        order.push(item.category)
      }
      map.get(item.category)!.push(item)
    }
    return order.map((category) => ({ category, items: map.get(category)! }))
  }, [data])

  if (loading && !data) return <PageSkeleton />

  const searching = Boolean(debounced)

  return (
    <div>
      <PageHeader
        title="AI Skill Intelligence"
        description="Every skill Proofolio has identified from your certificates — each one linked to the credentials that support it."
      />

      {data && data.disclaimer && (
        <div className="mb-6 rounded-xl border border-brand-200/70 bg-brand-50/60 px-4 py-3 text-[13px] leading-relaxed text-brand-900">
          <strong className="font-semibold">What these skills mean:</strong> {data.disclaimer}
        </div>
      )}

      <div className="card mb-6 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="relative w-full sm:max-w-md">
          <label htmlFor="skill-search" className="sr-only">
            Search skills or certificates
          </label>
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
          <input
            id="skill-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search a skill, certificate or organization…"
            className="input pl-10"
          />
        </div>
        <p className="text-[13px] text-slate-500" aria-live="polite">
          {data
            ? `${data.total} skill${data.total === 1 ? '' : 's'}${searching ? ` matching “${debounced}”` : ' identified'}`
            : 'Loading…'}
        </p>
      </div>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={() => void load()} />
        </div>
      )}

      {!data || data.items.length === 0 ? (
        error ? null : (
          <EmptyState
            icon={Sparkles}
            title={searching ? 'No skills match that search' : 'No skills identified yet'}
            description={
              searching
                ? 'Try a shorter or different search term, or clear the search to see all identified skills.'
                : 'Upload a certificate and confirm its details and skills in the review form. Skills you confirm will appear here with their supporting evidence.'
            }
            action={
              searching ? (
                <button type="button" onClick={() => setQuery('')} className="btn-secondary">
                  Clear search
                </button>
              ) : (
                <Link to="/app/upload" className="btn-primary">
                  Upload a certificate
                </Link>
              )
            }
          />
        )
      ) : (
        <div className={`space-y-8 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {grouped.map((group) => {
            const gm = meta(group.category)
            const Icon = gm.icon
            return (
              <section key={group.category} aria-label={`${group.category} skills`}>
                <div className="mb-3 flex items-center gap-2.5">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${gm.iconBg}`}>
                    <Icon size={16} />
                  </span>
                  <h2 className="font-display text-base font-semibold text-slate-900">{group.category}</h2>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500">
                    {group.items.length}
                  </span>
                </div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {group.items.map((skill) => (
                    <SkillCard key={skill.id} skill={skill} />
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
