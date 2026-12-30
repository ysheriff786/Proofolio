import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FolderLock, Search, SlidersHorizontal, UploadCloud, X } from 'lucide-react'
import { api, errorMessage } from '../lib/api'
import type { CertificateList } from '../lib/types'
import { CATEGORIES } from '../lib/format'
import CertificateCard from '../components/CertificateCard'
import { EmptyState, ErrorBanner, PageHeader, SkeletonBlock } from '../components/ui'

export default function Certificates() {
  const [data, setData] = useState<CertificateList | null>(null)
  const [years, setYears] = useState<number[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [category, setCategory] = useState('')
  const [year, setYear] = useState('')
  const [sort, setSort] = useState('newest')
  const requestId = useRef(0)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    let active = true
    api
      .get<CertificateList>('/api/certificates')
      .then((all) => {
        if (!active) return
        const unique = Array.from(
          new Set(all.items.map((c) => (c.issue_date ? Number(c.issue_date.slice(0, 4)) : 0)).filter((y) => y > 0)),
        ).sort((a, b) => b - a)
        setYears(unique)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  const load = useCallback(async () => {
    const id = ++requestId.current
    setLoading(true)
    setError('')
    const params = new URLSearchParams()
    if (debouncedQuery) params.set('q', debouncedQuery)
    if (category) params.set('category', category)
    if (year) params.set('year', year)
    if (sort !== 'newest') params.set('sort', sort)
    const qs = params.toString()
    try {
      const result = await api.get<CertificateList>(`/api/certificates${qs ? `?${qs}` : ''}`)
      if (id === requestId.current) setData(result)
    } catch (err) {
      if (id === requestId.current) setError(errorMessage(err))
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [debouncedQuery, category, year, sort])

  useEffect(() => {
    void load()
  }, [load])

  const filtersActive = Boolean(query || category || year || sort !== 'newest')
  const clearFilters = () => {
    setQuery('')
    setCategory('')
    setYear('')
    setSort('newest')
  }

  const summary = useMemo(() => {
    if (!data) return ''
    return `${data.total} certificate${data.total === 1 ? '' : 's'}${filtersActive ? ' match your filters' : ' in your locker'}`
  }, [data, filtersActive])

  return (
    <div>
      <PageHeader
        title="Certificate Locker"
        description="Every credential you have uploaded, with its extraction and review status. Files are private to your account."
        actions={
          <Link to="/app/upload" className="btn-primary">
            <UploadCloud size={16} /> Upload certificate
          </Link>
        }
      />

      <div className="card mb-6 p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-[1.6fr_1fr_0.8fr_1fr]">
          <div className="relative">
            <label htmlFor="cert-search" className="sr-only">
              Search certificates
            </label>
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
            <input
              id="cert-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, organization or skill…"
              className="input pl-10"
            />
          </div>
          <div>
            <label htmlFor="cert-category" className="sr-only">
              Filter by category
            </label>
            <select id="cert-category" value={category} onChange={(e) => setCategory(e.target.value)} className="select">
              <option value="">All categories</option>
              {CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cert-year" className="sr-only">
              Filter by year
            </label>
            <select id="cert-year" value={year} onChange={(e) => setYear(e.target.value)} className="select">
              <option value="">All years</option>
              {years.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cert-sort" className="sr-only">
              Sort certificates
            </label>
            <select id="cert-sort" value={sort} onChange={(e) => setSort(e.target.value)} className="select">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="title">Title A–Z</option>
            </select>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 text-[13px] text-slate-500">
            <SlidersHorizontal size={14} /> {summary || 'Loading…'}
          </p>
          {filtersActive && (
            <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-700 hover:text-brand-800">
              <X size={14} /> Clear filters
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={() => void load()} />
        </div>
      )}

      {loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <SkeletonBlock key={i} className="h-52" />
          ))}
        </div>
      ) : data && data.items.length > 0 ? (
        <div className={`grid gap-4 transition-opacity sm:grid-cols-2 xl:grid-cols-3 ${loading ? 'opacity-60' : ''}`}>
          {data.items.map((cert) => (
            <CertificateCard key={cert.id} cert={cert} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={FolderLock}
          title={filtersActive ? 'No certificates match those filters' : 'Your certificate locker is empty'}
          description={
            filtersActive
              ? 'Try a different search term, category or year — or clear the filters to see everything.'
              : 'Upload a PDF, JPG or PNG certificate to get started. Proofolio will try to extract the details for you to review.'
          }
          action={
            filtersActive ? (
              <button type="button" onClick={clearFilters} className="btn-secondary">
                Clear filters
              </button>
            ) : (
              <Link to="/app/upload" className="btn-primary">
                <UploadCloud size={16} /> Upload certificate
              </Link>
            )
          }
        />
      )}

      <p className="prose-note mt-8">
        Duplicate files are detected per account using a SHA-256 hash of the file content. Deleting a certificate also
        removes its stored document; public portfolio links stop working immediately.
      </p>
    </div>
  )
}
