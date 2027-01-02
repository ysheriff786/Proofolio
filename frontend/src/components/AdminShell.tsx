import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { initials } from '../lib/format'
import { cx } from './ui'

const NAV_ITEMS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Students', icon: Users },
  { to: '/admin/activity', label: 'Activity log', icon: Activity },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
]

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-400 text-navy-950 shadow-lg shadow-navy-950/40">
        <ShieldCheck size={19} strokeWidth={2.4} />
      </span>
      <div className="leading-tight">
        <span className="font-display block text-[16px] font-bold tracking-tight text-white">
          Proof<span className="text-brand-300">olio</span>
        </span>
        <span className="text-[10.5px] font-semibold tracking-[0.14em] text-accent-300 uppercase">Admin console</span>
      </div>
    </div>
  )
}

export default function AdminShell() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  const handleLogout = async () => {
    await logout()
    navigate('/admin/login', { replace: true })
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-navy-950 text-white">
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

      <nav aria-label="Admin navigation" className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        <p className="px-3 pt-1 pb-2 text-[10.5px] font-bold tracking-[0.14em] text-slate-500 uppercase">Manage</p>
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => cx('nav-link', isActive && 'nav-link-active')}
          >
            {({ isActive }) => (
              <>
                <item.icon size={18} className={isActive ? 'text-accent-300' : 'text-slate-400'} />
                <span>{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="mx-3 mb-3 rounded-2xl border border-white/[0.07] bg-white/[0.04] p-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-400 text-xs font-bold text-navy-950">
            {initials(user?.full_name ?? '')}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user?.full_name}</p>
            <p className="truncate text-xs text-slate-400">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            aria-label="Log out of admin portal"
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
    <div className="min-h-screen bg-slate-100">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="animate-fade absolute inset-0 bg-slate-950/60" onClick={() => setOpen(false)} />
          <aside className="animate-rise absolute inset-y-0 left-0 w-[min(84vw,280px)] shadow-2xl">{sidebar}</aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200 bg-slate-100/90 px-4 py-3 backdrop-blur-md sm:px-6 lg:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open admin navigation"
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-700 shadow-sm"
          >
            <Menu size={20} />
          </button>
          <Brand />
        </header>

        <main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
