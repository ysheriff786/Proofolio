import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ArrowRight,
  Award,
  BriefcaseBusiness,
  CheckCircle2,
  FolderLock,
  Globe2,
  GraduationCap,
  Sparkles,
  UploadCloud,
} from 'lucide-react'
import { api, errorMessage } from '../lib/api'
import type { DashboardData } from '../lib/types'
import { useAuth } from '../context/AuthContext'
import { categoryStyle } from '../lib/format'
import CertificateCard from '../components/CertificateCard'
import { EmptyState, ErrorBanner, PageHeader, PageSkeleton, ProgressBar } from '../components/ui'

const TOOLTIP_STYLE = {
  borderRadius: 12,
  border: '1px solid #e2e8f0',
  boxShadow: '0 10px 30px -12px rgba(15,23,42,0.25)',
  fontSize: 12,
}

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  label: string
  value: number
  hint: string
  icon: typeof Award
  tone: string
}) {
  return (
    <div className="card card-pad animate-rise">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-slate-500">{label}</p>
          <p className="font-display mt-1.5 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
        </div>
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}>
          <Icon size={19} />
        </span>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-slate-500">{hint}</p>
    </div>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setData(await api.get<DashboardData>('/api/dashboard'))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  if (loading && !data) return <PageSkeleton />
  if (error && !data) return <ErrorBanner message={error} onRetry={() => void load()} />
  if (!data) return null

  const { stats, career_preview: career, portfolio } = data
  const firstName = (user?.full_name || 'there').split(' ')[0]
  const maxCategory = Math.max(1, ...data.category_distribution.map((item) => item.count))

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description="Your credentials, skills and career readiness at a glance — calculated only from the certificates in your workspace."
        actions={
          <>
            <Link to="/app/portfolio" className="btn-secondary">
              <Globe2 size={16} /> Portfolio
            </Link>
            <Link to="/app/upload" className="btn-primary">
              <UploadCloud size={16} /> Upload certificate
            </Link>
          </>
        }
      />

      {user?.is_demo && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-accent-200 bg-accent-50 px-4 py-3 text-[13px] leading-relaxed text-accent-700">
          <Sparkles size={16} className="mt-0.5 shrink-0 text-accent-600" />
          <p>
            <strong className="font-semibold">Demo workspace.</strong> Everything here is sample data seeded to show how
            Proofolio works — it does not represent a real student&apos;s achievements.
          </p>
        </div>
      )}

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={() => void load()} />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total certificates"
          value={stats.total_certificates}
          hint={`${stats.confirmed_count} confirmed · ${stats.needs_review_count} need review`}
          icon={Award}
          tone="bg-brand-50 text-brand-600"
        />
        <StatCard
          label="Workshops attended"
          value={stats.workshops}
          hint="Certificates filed under the Workshop category"
          icon={GraduationCap}
          tone="bg-accent-50 text-accent-600"
        />
        <StatCard
          label="Internships completed"
          value={stats.internships}
          hint="Certificates filed under the Internship category"
          icon={BriefcaseBusiness}
          tone="bg-brand-50 text-brand-600"
        />
        <StatCard
          label="Identified skills"
          value={stats.skills_count}
          hint={`Across ${stats.categories_count} certificate categories`}
          icon={Sparkles}
          tone="bg-navy-900/5 text-navy-800"
        />
      </div>

      {stats.total_certificates === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={FolderLock}
            title="Your locker is empty — let's add your first certificate"
            description="Upload a PDF, JPG or PNG certificate. Proofolio will try to extract the details for you to review and confirm. You can always type them in manually."
            action={
              <Link to="/app/upload" className="btn-primary">
                <UploadCloud size={16} /> Upload your first certificate
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-5 lg:grid-cols-3">
            <section className="card card-pad lg:col-span-2">
              <div className="mb-5 flex items-start justify-between gap-3">
                <div>
                  <h2 className="section-title">Credential timeline</h2>
                  <p className="muted mt-0.5">Certificates by issue date over the last 8 months</p>
                </div>
                <span className="chip bg-brand-50 text-brand-700 ring-1 ring-brand-200">Last 8 months</span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.timeline} margin={{ top: 6, right: 8, left: -22, bottom: 0 }}>
                    <defs>
                      <linearGradient id="timelineFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0F9D8A" stopOpacity={0.3} />
                        <stop offset="100%" stopColor="#0F9D8A" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ stroke: '#b3e7de' }} />
                    <Area
                      type="monotone"
                      dataKey="certificates"
                      name="Certificates"
                      stroke="#0F9D8A"
                      strokeWidth={2.5}
                      fill="url(#timelineFill)"
                      dot={{ r: 3, fill: '#0F9D8A', strokeWidth: 0 }}
                      activeDot={{ r: 5 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="card card-pad">
              <h2 className="section-title">Skill analytics</h2>
              <p className="muted mt-0.5">Distinct evidenced skills by category</p>
              {data.skill_analytics.length > 0 ? (
                <div className="mt-4 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.skill_analytics}
                      layout="vertical"
                      margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
                      barSize={16}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis
                        type="category"
                        dataKey="category"
                        width={96}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 11.5, fill: '#475569' }}
                      />
                      <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(15,157,138,0.06)' }} />
                      <Bar dataKey="skills" name="Skills" fill="#0F9D8A" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="muted mt-6">No skills linked to your certificates yet.</p>
              )}
            </section>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <section className="card card-pad">
              <h2 className="section-title">Category distribution</h2>
              <p className="muted mt-0.5">How your {stats.total_certificates} certificates are spread</p>
              <ul className="mt-5 space-y-3.5">
                {data.category_distribution.map((item) => (
                  <li key={item.category}>
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-[13px]">
                      <span className={`chip ${categoryStyle(item.category)}`}>{item.category}</span>
                      <span className="font-semibold text-slate-700">{item.count}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-brand-500"
                        style={{ width: `${(item.count / maxCategory) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="card card-pad">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="section-title">Career insight</h2>
                  <p className="muted mt-0.5">
                    {career?.is_target_role ? 'Your target role' : 'Closest match in the framework'}
                  </p>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <BriefcaseBusiness size={19} />
                </span>
              </div>
              {career ? (
                <>
                  <p className="font-display mt-4 text-lg font-semibold text-slate-900">{career.role_name}</p>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="font-display text-3xl font-bold text-brand-700">{career.coverage}%</span>
                    <span className="text-xs text-slate-500">
                      {career.evidenced_count} of {career.required_count} skills evidenced
                    </span>
                  </div>
                  <div className="mt-2.5">
                    <ProgressBar value={career.coverage} />
                  </div>
                  {career.missing_preview.length > 0 && (
                    <>
                      <p className="mt-4 text-[11.5px] font-semibold tracking-wide text-slate-500 uppercase">Next gaps</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {career.missing_preview.map((item) => (
                          <span key={item.skill_id} className="rounded-md bg-accent-50 px-2 py-0.5 text-[11.5px] font-medium text-accent-700 ring-1 ring-accent-200">
                            {item.name}
                          </span>
                        ))}
                      </div>
                    </>
                  )}
                  <Link
                    to={`/app/career?role=${career.role_slug}`}
                    className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-800"
                  >
                    Open gap analyzer <ArrowRight size={15} />
                  </Link>
                </>
              ) : (
                <p className="muted mt-4">Career roles are not seeded yet.</p>
              )}
            </section>

            <section className="card card-pad">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="section-title">Public portfolio</h2>
                  <p className="muted mt-0.5">Your shareable proof-of-work page</p>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <Globe2 size={19} />
                </span>
              </div>
              {portfolio.is_public ? (
                <div className="mt-4">
                  <span className="chip bg-brand-50 text-brand-800 ring-1 ring-brand-200">
                    <CheckCircle2 size={13} /> Published
                  </span>
                  <p className="mt-3 truncate font-mono text-[13px] text-slate-600">/p/{portfolio.slug}</p>
                  <p className="muted mt-2">
                    {portfolio.selected_count} certificate{portfolio.selected_count === 1 ? '' : 's'} selected ·{' '}
                    {stats.public_certificates} marked public
                  </p>
                </div>
              ) : (
                <div className="mt-4">
                  <span className="chip bg-slate-100 text-slate-600 ring-1 ring-slate-200">Private</span>
                  <p className="muted mt-3">
                    Your portfolio is not public yet. Publish it when you are ready to share selected certificates.
                  </p>
                </div>
              )}
              <Link
                to="/app/portfolio"
                className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-800"
              >
                Manage portfolio <ArrowRight size={15} />
              </Link>
            </section>
          </div>

          <section className="mt-8">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">Recent certificates</h2>
                <p className="muted mt-0.5">Your five most recently added credentials</p>
              </div>
              <Link to="/app/certificates" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800">
                View all <ArrowRight size={15} />
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {data.recent_certificates.map((cert) => (
                <CertificateCard key={cert.id} cert={cert} />
              ))}
            </div>
          </section>
        </>
      )}

      <p className="prose-note mt-8">{data.disclaimer}</p>
    </div>
  )
}
