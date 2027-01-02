import { useCallback, useEffect, useState } from 'react'
import type { ComponentType } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  BriefcaseBusiness,
  CheckCircle2,
  CircleDashed,
  Layers,
  LayoutTemplate,
  Lightbulb,
  Server,
  ShieldCheck,
  Target,
  UploadCloud,
} from 'lucide-react'
import { api, errorMessage } from '../lib/api'
import type { CareerAnalysis, CareerRole, Profile } from '../lib/types'
import { categoryStyle, formatDate } from '../lib/format'
import { EmptyState, ErrorBanner, PageHeader, PageSkeleton, ProgressBar, SkeletonBlock, Spinner } from '../components/ui'
import { useToast } from '../components/Toast'

const ROLE_ICONS: Record<string, ComponentType<{ size?: number; className?: string }>> = {
  'full-stack-developer': Layers,
  'frontend-developer': LayoutTemplate,
  'backend-developer': Server,
  'data-analyst': BarChart3,
  'ai-ml-engineer': BrainCircuit,
  'cybersecurity-analyst': ShieldCheck,
}

function roleIcon(slug: string) {
  return ROLE_ICONS[slug] ?? BriefcaseBusiness
}

function coverageTone(coverage: number): 'teal' | 'brand' | 'amber' {
  if (coverage >= 70) return 'teal'
  if (coverage >= 35) return 'brand'
  return 'amber'
}

export default function Career() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { push } = useToast()

  const [roles, setRoles] = useState<CareerRole[] | null>(null)
  const [rolesError, setRolesError] = useState('')
  const [selectedSlug, setSelectedSlug] = useState('')
  const [analysis, setAnalysis] = useState<CareerAnalysis | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisError, setAnalysisError] = useState('')

  const analyze = useCallback(
    async (slug: string, announce = false) => {
      setSelectedSlug(slug)
      setAnalyzing(true)
      setAnalysisError('')
      try {
        const result = await api.post<CareerAnalysis>('/api/career/analyze', { role_slug: slug })
        setAnalysis(result)
        if (announce) push(`${result.role.name} is now your target role.`, 'success')
      } catch (err) {
        setAnalysis(null)
        setAnalysisError(errorMessage(err))
      } finally {
        setAnalyzing(false)
      }
    },
    [push],
  )

  const loadRoles = useCallback(async () => {
    setRolesError('')
    try {
      const [roleList, profile] = await Promise.all([
        api.get<CareerRole[]>('/api/career/roles'),
        api.get<Profile>('/api/profile').catch(() => null),
      ])
      setRoles(roleList)
      const requested = searchParams.get('role') || ''
      const initial = roleList.find((r) => r.slug === requested)?.slug || profile?.target_role_slug || ''
      if (initial) void analyze(initial)
    } catch (err) {
      setRolesError(errorMessage(err))
    }
  }, [analyze, searchParams])

  useEffect(() => {
    void loadRoles()
    // Only load once on mount; selecting roles updates the query string locally.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selectRole = (slug: string) => {
    if (slug === selectedSlug && analysis) return
    setSearchParams({ role: slug }, { replace: true })
    void analyze(slug)
  }

  if (!roles && !rolesError) return <PageSkeleton />
  if (rolesError) return <ErrorBanner message={rolesError} onRetry={() => { setRoles(null); void loadRoles() }} />
  if (!roles) return null

  return (
    <div>
      <PageHeader
        title="Career Gap Analyzer"
        description="Compare the skills evidenced by your certificates against a transparent framework for six early-career roles. Every percentage shows its formula — no black-box scores."
      />

      <section aria-label="Choose a career role">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="section-title">1. Choose a role to analyze</h2>
            <p className="muted mt-0.5">The role you analyze becomes your saved target role for resume and dashboard insights.</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {roles.map((role) => {
            const Icon = roleIcon(role.slug)
            const active = role.slug === selectedSlug
            return (
              <button
                key={role.id}
                type="button"
                aria-pressed={active}
                onClick={() => selectRole(role.slug)}
                className={`group flex h-full flex-col rounded-2xl border p-4 text-left transition ${
                  active
                    ? 'border-brand-500 bg-white shadow-[0_0_0_4px_rgba(15,157,138,0.12)]'
                    : 'border-slate-200/80 bg-white hover:border-brand-300 hover:shadow-[0_12px_30px_-20px_rgba(15,157,138,0.45)]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
                      active ? 'bg-brand-600 text-white' : 'bg-brand-50 text-brand-600 group-hover:bg-brand-100'
                    }`}
                  >
                    <Icon size={19} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-[15px] leading-snug font-semibold text-slate-900">{role.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{role.required_skills.length} required skills</p>
                  </div>
                  {active && <CheckCircle2 size={18} className="shrink-0 text-brand-600" />}
                </div>
                <p className="mt-3 line-clamp-2 text-[13px] leading-relaxed text-slate-500">{role.description}</p>
              </button>
            )
          })}
        </div>
      </section>

      <section aria-label="Career gap analysis" className="mt-8">
        {!selectedSlug && !analyzing && (
          <EmptyState
            icon={Target}
            title="Pick a role to see your gap analysis"
            description="You will see which required skills your certificates already evidence, which are missing, and practical next steps for each gap."
          />
        )}

        {analyzing && (
          <div className="space-y-4" role="status" aria-label="Analyzing role fit">
            <SkeletonBlock className="h-44" />
            <div className="grid gap-4 lg:grid-cols-2">
              <SkeletonBlock className="h-64" />
              <SkeletonBlock className="h-64" />
            </div>
          </div>
        )}

        {!analyzing && analysisError && (
          <ErrorBanner
            message={analysisError}
            onRetry={() => {
              if (selectedSlug) void analyze(selectedSlug)
            }}
          />
        )}

        {!analyzing && !analysisError && analysis && (
          <div className="animate-rise space-y-5">
            <div className="card relative overflow-hidden p-6 sm:p-7">
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-1.5"
                style={{ background: 'linear-gradient(90deg,#14213D,#0F9D8A,#F4B942)' }}
              />
              <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-brand-700 uppercase">
                    <Target size={14} /> Your target role
                  </p>
                  <h2 className="font-display mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-[28px]">
                    {analysis.role.name}
                  </h2>
                  <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-slate-500">{analysis.role.description}</p>
                  <p className="mt-4 rounded-xl bg-slate-50 px-3.5 py-2.5 font-mono text-[12.5px] leading-relaxed text-slate-600 ring-1 ring-slate-200">
                    {analysis.formula}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-5">
                  <div
                    className="relative flex h-32 w-32 items-center justify-center rounded-full"
                    style={{
                      background: `conic-gradient(#0F9D8A ${Math.max(0, Math.min(100, analysis.coverage)) * 3.6}deg, #e2e8f0 0deg)`,
                    }}
                    role="img"
                    aria-label={`${analysis.coverage}% of required skills evidenced`}
                  >
                    <div className="flex h-[104px] w-[104px] flex-col items-center justify-center rounded-full bg-white">
                      <span className="font-display text-[26px] leading-none font-bold text-slate-900">{analysis.coverage}%</span>
                      <span className="mt-1 text-[11px] font-medium text-slate-500">coverage</span>
                    </div>
                  </div>
                  <div className="space-y-2 text-sm">
                    <p className="flex items-center gap-2 font-medium text-brand-700">
                      <CheckCircle2 size={16} /> {analysis.evidenced_count} evidenced
                    </p>
                    <p className="flex items-center gap-2 font-medium text-accent-700">
                      <CircleDashed size={16} /> {analysis.missing.length} missing
                    </p>
                    <p className="text-xs text-slate-500">of {analysis.required_count} required</p>
                  </div>
                </div>
              </div>
              <div className="mt-5">
                <ProgressBar value={analysis.coverage} tone={coverageTone(analysis.coverage)} />
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <section className="card card-pad">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="section-title">Evidenced skills</h3>
                    <p className="muted mt-0.5">Required skills with at least one supporting certificate</p>
                  </div>
                  <span className="chip bg-brand-50 text-brand-800 ring-1 ring-brand-200">{analysis.evidenced.length}</span>
                </div>
                {analysis.evidenced.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-[13px] text-slate-500">
                    No required skills for this role are evidenced yet. Add certificates and confirm their skills to start
                    closing the gap.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {analysis.evidenced.map((skill) => (
                      <li key={skill.skill_id} className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900">{skill.name}</p>
                          <span className={`chip ${categoryStyle('Other')}`}>{skill.category}</span>
                        </div>
                        <ul className="mt-2 space-y-1">
                          {skill.certificates.map((cert) => (
                            <li key={cert.id}>
                              <Link
                                to={`/app/certificates/${cert.id}`}
                                className="inline-flex items-start gap-1.5 text-[13px] font-medium text-brand-700 hover:text-brand-900 hover:underline"
                              >
                                <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-brand-600" />
                                <span>
                                  {cert.title}
                                  {cert.organization ? <span className="font-normal text-slate-500"> · {cert.organization}</span> : null}
                                  {cert.issue_date ? <span className="font-normal text-slate-400"> · {formatDate(cert.issue_date)}</span> : null}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="card card-pad">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="section-title">Missing skills &amp; learning areas</h3>
                    <p className="muted mt-0.5">Grouped by skill category so you can plan what to learn next</p>
                  </div>
                  <span className="chip bg-accent-50 text-accent-700 ring-1 ring-accent-200">{analysis.missing.length}</span>
                </div>
                {analysis.missing.length === 0 ? (
                  <div className="rounded-xl border border-brand-200 bg-brand-50/70 px-4 py-5 text-center">
                    <p className="text-sm font-semibold text-brand-800">Every required skill is evidenced.</p>
                    <p className="mt-1 text-[13px] leading-relaxed text-brand-700">
                      Your certificates cover all {analysis.required_count} skills in this framework role. Keep adding
                      evidence as you grow.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {analysis.learning_areas.map((area) => (
                      <div key={area.category}>
                        <p className="mb-2 text-[11px] font-bold tracking-[0.1em] text-slate-400 uppercase">{area.category}</p>
                        <ul className="space-y-2">
                          {analysis.missing
                            .filter((item) => item.category === area.category)
                            .map((item) => (
                              <li key={item.skill_id} className="rounded-xl border border-accent-200/70 bg-accent-50/40 p-3.5">
                                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                                  <CircleDashed size={15} className="shrink-0 text-accent-600" /> {item.name}
                                </p>
                                <p className="mt-1.5 pl-[23px] text-[13px] leading-relaxed text-slate-600">{item.recommendation}</p>
                              </li>
                            ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {analysis.recommendations.length > 0 && (
              <section className="card card-pad">
                <div className="mb-4 flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
                    <Lightbulb size={19} />
                  </span>
                  <div>
                    <h3 className="section-title">Your next steps</h3>
                    <p className="muted mt-0.5">One practical action per missing skill, ordered by priority</p>
                  </div>
                </div>
                <ol className="grid gap-3 md:grid-cols-2">
                  {analysis.recommendations.map((rec) => (
                    <li key={rec.id} className="flex gap-3 rounded-xl border border-slate-200/80 bg-white p-4">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
                        {rec.priority}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">{rec.title}</p>
                        <p className="mt-1 text-[13px] leading-relaxed text-slate-600">{rec.body}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <p className="text-[13px] text-slate-500">Earned something new? Add it and re-run the analysis to see your coverage move.</p>
                  <Link to="/app/upload" className="btn-primary btn-sm">
                    <UploadCloud size={15} /> Upload a certificate
                  </Link>
                </div>
              </section>
            )}

            {analysis.supporting_certificates.length > 0 && (
              <section className="card card-pad">
                <div className="mb-4">
                  <h3 className="section-title">Supporting certificates</h3>
                  <p className="muted mt-0.5">The {analysis.supporting_certificates.length} certificate{analysis.supporting_certificates.length === 1 ? '' : 's'} contributing to this analysis</p>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {analysis.supporting_certificates.map((cert) => (
                    <Link
                      key={cert.id}
                      to={`/app/certificates/${cert.id}`}
                      className="group rounded-xl border border-slate-200/80 p-4 transition hover:border-brand-300 hover:bg-brand-50/30"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 group-hover:text-brand-700">{cert.title}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {[cert.organization, cert.issue_date ? formatDate(cert.issue_date) : ''].filter(Boolean).join(' · ') || 'No date'}
                          </p>
                        </div>
                        <span className={`chip ${categoryStyle(cert.category)}`}>{cert.category}</span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {cert.skills.map((skill) => (
                          <span key={skill} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11.5px] font-medium text-slate-600">
                            {skill}
                          </span>
                        ))}
                      </div>
                      <span className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-brand-700">
                        Open certificate <ArrowRight size={14} className="transition group-hover:translate-x-0.5" />
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            <p className="prose-note">
              Coverage is a simple ratio: evidenced skills ÷ required skills × 100, using only skills linked to
              certificates in your locker. It measures documented learning exposure against a predefined framework — it
              is not a hiring assessment or a guarantee of job readiness. Analyzing a role from {formatDate(analysis.generated_at)} saved it as your target role.
            </p>
          </div>
        )}

        {analyzing && (
          <p className="mt-3 flex items-center justify-center gap-2 text-[13px] text-slate-500" role="status">
            <Spinner size={14} /> Comparing your certificates with this role…
          </p>
        )}
      </section>
    </div>
  )
}
