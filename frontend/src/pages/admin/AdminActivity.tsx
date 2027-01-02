import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Activity, ChevronLeft, ChevronRight, ShieldCheck } from 'lucide-react'
import { api, errorMessage } from '../../lib/api'
import type { AdminActivityOut } from '../../lib/types'
import { actionLabel, formatDateTime } from '../../lib/admin'
import { EmptyState, ErrorBanner, PageHeader, PageSkeleton, cx } from '../../components/ui'

const ACTIONS = [
  { value: 'all', label: 'All actions' },
  { value: 'user.suspended', label: 'Suspended student' },
  { value: 'user.reactivated', label: 'Reactivated student' },
]

export default function AdminActivity() {
  const [params, setParams] = useSearchParams()
  const action = params.get('action') ?? 'all'
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1)

  const [data, setData] = useState<AdminActivityOut | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const update = useCallback(
    (changes: Record<string, string>) => {
      const next = new URLSearchParams(params)
      for (const [key, value] of Object.entries(changes)) {
        if (!value || value === 'all') next.delete(key)
        else next.set(key, value)
      }
      if (!('page' in changes)) next.delete('page')
      setParams(next, { replace: true })
    },
    [params, setParams],
  )

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const query = new URLSearchParams({ page: String(page), per_page: '15' })
    if (action !== 'all') query.set('action', action)
    try {
      setData(await api.get<AdminActivityOut>(`/api/admin/activity?${query.toString()}`))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [action, page])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div>
      <PageHeader
        title="Activity log"
        description="An append-only audit trail of administrative actions. No sensitive profile data is stored in entries."
        actions={
          <div>
            <label htmlFor="admin-action-filter" className="sr-only">
              Filter by action
            </label>
            <select
              id="admin-action-filter"
              value={action}
              onChange={(event) => update({ action: event.target.value })}
              className="select"
            >
              {ACTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {error && (
        <div className="mb-5">
          <ErrorBanner message={error} onRetry={() => void load()} />
        </div>
      )}

      {loading && !data ? (
        <PageSkeleton />
      ) : !data || data.items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Activity}
            title="No activity recorded"
            description="Suspending or reactivating a student from their detail page will add an entry here."
          />
        </div>
      ) : (
        <section className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className={cx('w-full min-w-[720px] text-left text-sm', loading && 'opacity-60')}>
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[11.5px] font-bold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th scope="col" className="px-5 py-3">
                    Action
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Admin
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Target student
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Reason
                  </th>
                  <th scope="col" className="px-5 py-3">
                    When
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((log) => {
                  const reason = typeof log.metadata?.reason === 'string' ? log.metadata.reason : ''
                  return (
                    <tr key={log.id} className="align-top">
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center gap-2 font-semibold text-slate-900">
                          <ShieldCheck
                            size={15}
                            className={log.action === 'user.suspended' ? 'text-danger-500' : 'text-brand-600'}
                          />
                          {actionLabel(log.action)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        {log.admin ? (
                          <>
                            <p className="font-medium text-slate-800">{log.admin.full_name}</p>
                            <p className="text-xs text-slate-500">{log.admin.email}</p>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400">Deleted admin</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {log.target_user ? (
                          <Link
                            to={`/admin/users/${log.target_user.id}`}
                            className="font-medium text-brand-700 hover:underline"
                          >
                            {log.target_user.full_name}
                          </Link>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="max-w-[240px] px-4 py-3.5 text-xs leading-relaxed text-slate-600">
                        {reason || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-5 py-3.5 text-xs whitespace-nowrap text-slate-500">
                        {formatDateTime(log.created_at)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5">
            <p className="text-xs text-slate-500">
              Showing {(data.page - 1) * data.per_page + 1}–{Math.min(data.page * data.per_page, data.total)} of{' '}
              {data.total} entr{data.total === 1 ? 'y' : 'ies'}
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => update({ page: String(page - 1) })}
                disabled={page <= 1}
                className="btn-secondary btn-sm"
              >
                <ChevronLeft size={14} /> Previous
              </button>
              <span className="px-2 text-xs font-semibold text-slate-600">
                Page {data.page} of {data.pages}
              </span>
              <button
                type="button"
                onClick={() => update({ page: String(page + 1) })}
                disabled={page >= data.pages}
                className="btn-secondary btn-sm"
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
