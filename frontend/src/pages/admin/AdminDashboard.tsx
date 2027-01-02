import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Award, FileText, Globe2, RefreshCw, ShieldCheck, UserMinus, Users } from 'lucide-react'
import { api, errorMessage } from '../../lib/api'
import type { AdminMetrics } from '../../lib/types'
import { actionLabel, BRAND, formatDateTime } from '../../lib/admin'
import { formatDate } from '../../lib/format'
import { EmptyState, ErrorBanner, PageHeader, PageSkeleton, cx } from '../../components/ui'

const TOOLTIP_STYLE = {
  borderRadius: 12,
  border: '1px solid #e2e8f0',
  fontSize: 12,
  boxShadow: '0 10px 30px -12px rgba(15,23,42,0.25)',
}

export default function AdminDashboard() {
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setMetrics(await api.get<AdminMetrics>('/api/admin/metrics'))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  if (loading && !metrics) return <PageSkeleton />
  if (error && !metrics) return <ErrorBanner message={error} onRetry={() => void load()} />
  if (!metrics) return null

  const stats = [
    { label: 'Total students', value: metrics.total_students, icon: Users, tone: 'bg-navy-900/5 text-navy-900' },
    { label: 'Active students', value: metrics.active_students, icon: ShieldCheck, tone: 'bg-brand-50 text-brand-700' },
    { label: 'Suspended', value: metrics.suspended_students, icon: UserMinus, tone: 'bg-danger-50 text-danger-700' },
    { label: 'Certificates', value: metrics.total_certificates, icon: FileText, tone: 'bg-slate-100 text-slate-700' },
    { label: 'Confirmed certs', value: metrics.confirmed_certificates, icon: Award, tone: 'bg-accent-50 text-accent-700' },
    { label: 'Published portfolios', value: metrics.published_portfolios, icon: Globe2, tone: 'bg-brand-50 text-brand-700' },
  ]

  const trend = metrics.registrations_trend.map((point) => ({ ...point, label: point.date.slice(5) }))
  const maxBreakdown = Math.max(1, ...metrics.verification_breakdown.map((item) => item.count))
  const breakdownColors: Record<string, string> = {
    unverified: BRAND.amber,
    student_confirmed: BRAND.teal,
    issuer_verified: BRAND.navy,
  }

  return (
    <div>
      <PageHeader
        title="Platform overview"
        description="Live figures from the Proofolio database across students, certificates and portfolios."
        actions={
          <button type="button" onClick={() => void load()} disabled={loading} className="btn-secondary">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        }
      />

      {error && (
        <div className="mb-5">
          <ErrorBanner message={error} />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {stats.map((stat) => (
          <div key={stat.label} className="card flex items-center gap-4 p-5">
            <span className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', stat.tone)}>
              <stat.icon size={20} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{stat.label}</p>
              <p className="font-display mt-1 text-2xl leading-none font-bold text-slate-900">{stat.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section className="card card-pad">
          <div className="mb-4">
            <h2 className="section-title">Student registrations</h2>
            <p className="muted mt-0.5">New student accounts per day over the last 14 days</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="adminRegistrationsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={BRAND.teal} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={BRAND.teal} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={(label) => `Date ${label}`} />
                <Area
                  type="monotone"
                  dataKey="count"
                  name="Registrations"
                  stroke={BRAND.teal}
                  strokeWidth={2.5}
                  fill="url(#adminRegistrationsFill)"
                  dot={{ r: 2.5, fill: BRAND.teal, strokeWidth: 0 }}
                  activeDot={{ r: 4 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card card-pad">
          <div className="mb-4">
            <h2 className="section-title">Verification breakdown</h2>
            <p className="muted mt-0.5">All certificates by current verification status</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={metrics.verification_breakdown}
                layout="vertical"
                margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
                barSize={18}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={104}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11.5, fill: '#475569' }}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(20,33,61,0.05)' }} />
                <Bar dataKey="count" name="Certificates" radius={[0, 6, 6, 0]} background={{ fill: '#f1f5f9' }}>
                  {metrics.verification_breakdown.map((item) => (
                    <Cell key={item.status} fill={breakdownColors[item.status] ?? BRAND.navy} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-3 space-y-1.5 text-xs text-slate-500">
            {metrics.verification_breakdown.map((item) => (
              <li key={item.status} className="flex items-center justify-between gap-3">
                <span>{item.label}</span>
                <span className="font-semibold text-slate-700">
                  {item.count} / {maxBreakdown}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="card card-pad">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="section-title">Recent registrations</h2>
              <p className="muted mt-0.5">Newest student accounts</p>
            </div>
            <Link to="/admin/users" className="text-[13px] font-semibold text-brand-700 hover:underline">
              View all students
            </Link>
          </div>
          {metrics.recent_registrations.length === 0 ? (
            <EmptyState icon={Users} title="No students yet" description="New registrations will appear here." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {metrics.recent_registrations.map((student) => (
                <li key={student.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <Link
                      to={`/admin/users/${student.id}`}
                      className="block truncate text-sm font-semibold text-slate-900 hover:text-brand-700 hover:underline"
                    >
                      {student.full_name}
                    </Link>
                    <p className="truncate text-xs text-slate-500">{student.email}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={cx(
                        'chip',
                        student.is_active ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-200' : 'status-danger',
                      )}
                    >
                      {student.is_active ? 'Active' : 'Suspended'}
                    </span>
                    <p className="mt-1 text-[11px] text-slate-400">{formatDate(student.created_at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card card-pad">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="section-title">Recent admin activity</h2>
              <p className="muted mt-0.5">Audited actions from the admin portal</p>
            </div>
            <Link to="/admin/activity" className="text-[13px] font-semibold text-brand-700 hover:underline">
              Full activity log
            </Link>
          </div>
          {metrics.recent_activities.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="No admin actions yet" description="Suspend or reactivate a student to create the first audit record." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {metrics.recent_activities.map((log) => (
                <li key={log.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{actionLabel(log.action)}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                        {log.admin?.full_name ?? 'Unknown admin'}
                        {log.target_user && (
                          <>
                            {' → '}
                            <Link
                              to={`/admin/users/${log.target_user.id}`}
                              className="font-medium text-brand-700 hover:underline"
                            >
                              {log.target_user.full_name}
                            </Link>
                          </>
                        )}
                      </p>
                    </div>
                    <p className="shrink-0 text-[11px] text-slate-400">{formatDateTime(log.created_at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
