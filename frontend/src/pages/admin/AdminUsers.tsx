import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Award, ChevronLeft, ChevronRight, ExternalLink, Globe2, Search, Users } from 'lucide-react'
import { api, errorMessage } from '../../lib/api'
import type { AdminUsersOut } from '../../lib/types'
import { formatDate } from '../../lib/format'
import { EmptyState, ErrorBanner, PageHeader, PageSkeleton, Spinner, cx } from '../../components/ui'

const SORT_OPTIONS = [
  { value: 'created_at_desc', label: 'Newest first' },
  { value: 'created_at_asc', label: 'Oldest first' },
  { value: 'name_asc', label: 'Name A–Z' },
  { value: 'name_desc', label: 'Name Z–A' },
]

export default function AdminUsers() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const status = params.get('status') ?? 'all'
  const sort = params.get('sort') ?? 'created_at_desc'
  const dateFrom = params.get('date_from') ?? ''
  const dateTo = params.get('date_to') ?? ''
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1)

  const [queryInput, setQueryInput] = useState(q)
  const [data, setData] = useState<AdminUsersOut | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const update = useCallback(
    (changes: Record<string, string>) => {
      const next = new URLSearchParams(params)
      for (const [key, value] of Object.entries(changes)) {
        if (!value || value === 'all' || value === 'created_at_desc') next.delete(key)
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
    const query = new URLSearchParams({ page: String(page), per_page: '10', status, sort })
    if (q) query.set('q', q)
    if (dateFrom) query.set('date_from', dateFrom)
    if (dateTo) query.set('date_to', dateTo)
    try {
      setData(await api.get<AdminUsersOut>(`/api/admin/users?${query.toString()}`))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [page, status, sort, q, dateFrom, dateTo])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    setQueryInput(q)
  }, [q])

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault()
    update({ q: queryInput.trim() })
  }

  return (
    <div>
      <PageHeader
        title="Students"
        description="Search, filter and review student accounts. Suspending blocks access without deleting any data."
      />

      <form onSubmit={submitSearch} className="card mb-5 p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div className="relative xl:col-span-2">
            <label htmlFor="admin-user-search" className="sr-only">
              Search students
            </label>
            <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
            <input
              id="admin-user-search"
              type="search"
              value={queryInput}
              onChange={(event) => setQueryInput(event.target.value)}
              placeholder="Search by name or email…"
              className="input pl-9"
            />
          </div>

          <div>
            <label htmlFor="admin-status-filter" className="sr-only">
              Account status
            </label>
            <select
              id="admin-status-filter"
              value={status}
              onChange={(event) => update({ status: event.target.value })}
              className="select"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          <div>
            <label htmlFor="admin-sort" className="sr-only">
              Sort order
            </label>
            <select id="admin-sort" value={sort} onChange={(event) => update({ sort: event.target.value })} className="select">
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <label htmlFor="admin-date-from" className="sr-only">
                Registered from
              </label>
              <input
                id="admin-date-from"
                type="date"
                value={dateFrom}
                onChange={(event) => update({ date_from: event.target.value })}
                className="input px-2.5"
                title="Registered from"
              />
            </div>
            <div className="min-w-0 flex-1">
              <label htmlFor="admin-date-to" className="sr-only">
                Registered to
              </label>
              <input
                id="admin-date-to"
                type="date"
                value={dateTo}
                onChange={(event) => update({ date_to: event.target.value })}
                className="input px-2.5"
                title="Registered to"
              />
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500">Filter by registration date range (inclusive).</p>
          <div className="flex items-center gap-2">
            {(q || status !== 'all' || sort !== 'created_at_desc' || dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => setParams(new URLSearchParams(), { replace: true })}
                className="btn-secondary btn-sm"
              >
                Clear filters
              </button>
            )}
            <button type="submit" className="btn-primary btn-sm">
              <Search size={14} /> Search
            </button>
          </div>
        </div>
      </form>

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
            icon={Users}
            title="No students match"
            description="Try a different search term or clear the filters to see all accounts."
          />
        </div>
      ) : (
        <section className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[11.5px] font-bold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th scope="col" className="px-5 py-3">
                    Student
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Certificates
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Portfolio
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Registered
                  </th>
                  <th scope="col" className="px-5 py-3 text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className={cx('divide-y divide-slate-100', loading && 'opacity-60')}>
                {data.items.map((student) => (
                  <tr key={student.id} className="transition hover:bg-slate-50/60">
                    <td className="px-5 py-3.5">
                      <Link
                        to={`/admin/users/${student.id}`}
                        className="font-semibold text-slate-900 hover:text-brand-700 hover:underline"
                      >
                        {student.full_name}
                      </Link>
                      <p className="mt-0.5 truncate text-xs text-slate-500">{student.email}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={cx(
                          'chip',
                          student.is_active
                            ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-200'
                            : 'bg-danger-50 text-danger-700 ring-1 ring-danger-200',
                        )}
                      >
                        {student.is_active ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1.5 text-slate-700">
                        <Award size={14} className="text-slate-400" /> {student.certificate_count}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      {student.portfolio_slug ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                          <Globe2 size={13} className={student.portfolio_public ? 'text-brand-600' : 'text-slate-400'} />
                          {student.portfolio_public ? 'Published' : 'Private'}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs whitespace-nowrap text-slate-600">
                      {formatDate(student.created_at)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        to={`/admin/users/${student.id}`}
                        className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand-700 hover:underline"
                      >
                        View <ExternalLink size={13} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5">
            <p className="text-xs text-slate-500">
              Showing {(data.page - 1) * data.per_page + 1}–{Math.min(data.page * data.per_page, data.total)} of{' '}
              {data.total} student{data.total === 1 ? '' : 's'}
              {loading && <Spinner size={12} className="ml-2 inline text-slate-400" />}
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => update({ page: String(page - 1) })}
                disabled={page <= 1}
                className="btn-secondary btn-sm"
                aria-label="Previous page"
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
                aria-label="Next page"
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
