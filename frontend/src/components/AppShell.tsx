import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Award,
  BriefcaseBusiness,
  FileText,
  FolderLock,
  Globe2,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Sparkles,
  UploadCloud,
  UserRound,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { initials } from '../lib/format'
import { cx } from './ui'

const NAV_ITEMS = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/app/certificates', label: 'Certificate Locker', icon: FolderLock },
  { to: '/app/upload', label: 'Upload Certificate', icon: UploadCloud },
  { to: '/app/skills', label: 'Skill Intelligence', icon: Sparkles },
  { to: '/app/career', label: 'Career Gap Analyzer', icon: BriefcaseBusiness },
  { to: '/app/portfolio', label: 'Digital Portfolio', icon: Globe2 },
  { to: '/app/resume', label: 'Resume Builder', icon: FileText },
  { to: '/app/profile', label: 'Profile', icon: UserRound },
  { to: '/app/settings', label: 'Settings', icon: Settings },
]

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-lg shadow-brand-900/40">
        <Award size={19} strokeWidth={2.4} />
      </span>
      <span className="font-display text-[17px] font-bold tracking-tight text-white">
        Proof<span className="text-brand-300">olio</span>
      </span>
    </div>
  )
}

export default function AppShell() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-navy-900 text-white">
      <div className="flex items-center justify-between px-5 pt-5 pb-4">
        <Brand />
        <button
          type="button"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
          onClick={() => setOpen(false)}
          aria-label="Close navigation"
        >
          <X size={20} />
        </button>
      </div>

      <div className="mx-5 mb-4 h-px bg-white/[0.07]" />

      <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        <p className="px-3 pt-1 pb-2 text-[10.5px] font-bold tracking-[0.14em] text-slate-500 uppercase">Workspace</p>
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => cx('nav-link', isActive && 'nav-link-active')}
          >
            {({ isActive }) => (
              <>
                <item.icon size={18} className={isActive ? 'text-brand-300' : 'text-slate-400'} />
                <span>{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="mx-3 mb-3 rounded-2xl border border-white/[0.07] bg-white/[0.04] p-3">
        {user?.is_demo && (
          <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-full bg-accent-400/15 px-2.5 py-1 text-[11px] font-semibold text-accent-300 ring-1 ring-accent-400/20">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-400" /> Demo workspace · sample data
          </div>
        )}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-500 text-xs font-bold text-white">
            {initials(user?.full_name ?? '')}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user?.full_name}</p>
            <p className="truncate text-xs text-slate-400">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Log out"
            title="Log out"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="animate-fade absolute inset-0 bg-slate-950/60" onClick={() => setOpen(false)} />
          <aside className="animate-rise absolute inset-y-0 left-0 w-[min(84vw,280px)] shadow-2xl">{sidebar}</aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200/80 bg-canvas/85 px-4 py-3 backdrop-blur-md sm:px-6 lg:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-700 shadow-sm"
          >
            <Menu size={20} />
          </button>
          <Brand />
          {user?.is_demo && (
            <span className="ml-auto rounded-full bg-accent-100 px-2.5 py-1 text-[11px] font-semibold text-accent-700">
              Demo
            </span>
          )}
        </header>

        <main className="mx-auto w-full max-w-[1240px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-9">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
