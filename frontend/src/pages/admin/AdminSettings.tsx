import { useCallback, useEffect, useState } from 'react'
import { Bot, Clock, Database, Globe2, HardDrive, ShieldCheck } from 'lucide-react'
import { api, errorMessage } from '../../lib/api'
import type { AdminSettings as AdminSettingsData } from '../../lib/types'
import { ErrorBanner, PageHeader, PageSkeleton, cx } from '../../components/ui'

export default function AdminSettings() {
  const [settings, setSettings] = useState<AdminSettingsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setSettings(await api.get<AdminSettingsData>('/api/admin/settings'))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  if (loading && !settings) return <PageSkeleton />
  if (error && !settings) return <ErrorBanner message={error} onRetry={() => void load()} />
  if (!settings) return null

  const rows = [
    { label: 'Application name', value: settings.app_name, icon: ShieldCheck },
    { label: 'Environment', value: settings.environment, icon: Globe2 },
    { label: 'Demo mode', value: settings.demo_mode ? 'Enabled' : 'Disabled', icon: Bot },
    { label: 'Storage backend', value: settings.storage_backend, icon: HardDrive },
    { label: 'AI extraction configured', value: settings.ai_configured ? 'Yes' : 'No', icon: Bot },
    { label: 'Session lifetime', value: `${settings.session_ttl_minutes} minutes`, icon: Clock },
    { label: 'Signed file URL lifetime', value: `${settings.signed_url_ttl_seconds} seconds`, icon: Clock },
    { label: 'Database engine', value: settings.database_engine, icon: Database },
  ]

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Read-only runtime configuration reported by the backend. Secrets and credentials are never returned."
      />

      <section className="card overflow-hidden">
        <dl className="divide-y divide-slate-100">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-4 px-5 py-4">
              <dt className="flex items-center gap-3 text-sm text-slate-600">
                <span className={cx('flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500')}>
                  <row.icon size={15} />
                </span>
                {row.label}
              </dt>
              <dd className="text-right font-mono text-[13px] font-semibold text-slate-900">{row.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="mt-4 rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-xs leading-relaxed text-slate-500">
        These values come from environment variables on the server. Administrators are provisioned with the CLI
        <code className="mx-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">scripts/create_admin.py</code>
        — there is no in-app account creation.
      </p>
    </div>
  )
}
