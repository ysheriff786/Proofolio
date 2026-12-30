import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export default function NotFound() {
  const { user } = useAuth()
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="card card-pad w-full max-w-md text-center">
        <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
          <Compass size={22} />
        </span>
        <p className="text-xs font-bold tracking-[0.16em] text-brand-600 uppercase">404</p>
        <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          The page you are looking for does not exist or has moved.
        </p>
        <Link to={user ? '/app' : '/login'} className="btn-primary mt-6">
          {user ? 'Back to dashboard' : 'Go to sign in'}
        </Link>
      </div>
    </div>
  )
}
