import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { BookOpen, Database, LayoutDashboard, LogOut, ShieldCheck } from 'lucide-react'
import { useAuthStore } from '../store/auth'

export default function Layout() {
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()
  const isAdmin = user?.role === 'ADMIN'

  const handleLogout = () => { logout(); navigate('/auth') }

  const nav = [
    { to: '/', icon: LayoutDashboard, label: 'Дашборд' },
    { to: '/sources', icon: Database, label: 'Источники' },
    { to: '/courses', icon: BookOpen, label: 'Курсы' },
    ...(isAdmin ? [{ to: '/admin', icon: ShieldCheck, label: 'Админ' }] : []),
  ]

  return (
    <div className="flex min-h-[100dvh]">
      <aside className="w-[240px] shrink-0 bg-white border-r border-stone-200 flex flex-col px-4 py-6">
        <div className="px-3 pb-6 mb-2">
          <span className="text-lg font-bold tracking-tight text-stone-900">
            Growin<span className="text-accent">AI</span>
          </span>
        </div>

        <nav className="flex-1 flex flex-col gap-1">
          {nav.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                  isActive
                    ? 'bg-accent/10 text-accent'
                    : 'text-stone-500 hover:text-stone-900 hover:bg-stone-100'
                }`
              }
            >
              <Icon size={18} strokeWidth={1.8} />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-stone-200 pt-4 mt-2">
          <div className="px-3 mb-1">
            <p className="text-sm font-medium text-stone-700 truncate">
              {user?.name || user?.email}
            </p>
            {isAdmin && (
              <p className="text-[11px] font-semibold text-accent tracking-wider uppercase mt-0.5">
                Администратор
              </p>
            )}
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 w-full px-3 py-2 mt-2 rounded-xl text-sm text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors"
          >
            <LogOut size={16} strokeWidth={1.8} />
            Выйти
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <div className="max-w-6xl mx-auto px-8 py-8">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
