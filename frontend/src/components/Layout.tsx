import { useState, useEffect } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import {
  BookOpen, Database, LayoutDashboard, LogOut, ShieldCheck, Users,
  Search, Moon, Sun, User, BarChart3,
} from 'lucide-react'
import { useAuthStore } from '../store/auth'
import { useThemeStore } from '../store/theme'
import SearchModal from './SearchModal'
import NotificationDropdown from './NotificationDropdown'
import OnboardingModal from './OnboardingModal'
import { AnimatePresence } from 'framer-motion'

export default function Layout() {
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()
  const isAdmin = user?.role === 'ADMIN'
  const { dark, toggle } = useThemeStore()
  const [searchOpen, setSearchOpen] = useState(false)
  const [showOnboarding, setShowOnboarding] = useState(false)

  useEffect(() => {
    if (!localStorage.getItem('rag-onboarding-done')) {
      setShowOnboarding(true)
    }
  }, [])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setSearchOpen(v => !v)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const handleLogout = () => { logout(); navigate('/auth') }

  const nav = [
    { to: '/', icon: LayoutDashboard, label: 'Дашборд' },
    { to: '/sources', icon: Database, label: 'Источники' },
    { to: '/courses', icon: BookOpen, label: 'Курсы' },
    { to: '/community', icon: Users, label: 'Сообщество' },
    { to: '/analytics', icon: BarChart3, label: 'Аналитика' },
    ...(isAdmin ? [{ to: '/admin', icon: ShieldCheck, label: 'Админ' }] : []),
  ]

  return (
    <div className="flex min-h-[100dvh]">
      <aside className="w-[240px] shrink-0 bg-white dark:bg-stone-800 border-r border-stone-200 dark:border-stone-700 flex flex-col px-4 py-6">
        <div className="px-3 pb-6 mb-2">
          <span className="text-lg font-bold tracking-tight text-stone-900 dark:text-stone-100">
            Growin<span className="text-accent">AI</span>
          </span>
        </div>

        {/* Search trigger */}
        <button
          onClick={() => setSearchOpen(true)}
          className="flex items-center gap-3 px-3 py-2.5 mb-4 rounded-xl text-sm text-stone-400 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 hover:border-stone-300 dark:hover:border-stone-600 transition-colors"
        >
          <Search size={14} />
          <span className="flex-1 text-left">Поиск...</span>
          <kbd className="hidden sm:inline px-1.5 py-0.5 text-[10px] font-mono bg-stone-100 dark:bg-stone-700 text-stone-400 rounded">
            ⌘K
          </kbd>
        </button>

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
                    : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-700'
                }`
              }
            >
              <Icon size={18} strokeWidth={1.8} />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-stone-200 dark:border-stone-700 pt-4 mt-2 space-y-1">
          {/* Notifications + Dark mode row */}
          <div className="flex items-center gap-1 px-1 mb-2">
            <NotificationDropdown />
            <button
              onClick={toggle}
              className="p-2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-300 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
              title={dark ? 'Светлая тема' : 'Тёмная тема'}
            >
              {dark ? <Sun size={18} strokeWidth={1.8} /> : <Moon size={18} strokeWidth={1.8} />}
            </button>
          </div>

          {/* Profile link */}
          <NavLink
            to="/profile"
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
                isActive
                  ? 'bg-accent/10 text-accent'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700'
              }`
            }
          >
            <div className="w-7 h-7 rounded-lg bg-accent/10 flex items-center justify-center shrink-0">
              <User size={14} className="text-accent" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">
                {user?.name || user?.email}
              </p>
              {isAdmin && (
                <p className="text-[10px] font-semibold text-accent tracking-wider uppercase">
                  Администратор
                </p>
              )}
            </div>
          </NavLink>

          <button
            onClick={handleLogout}
            className="flex items-center gap-2 w-full px-3 py-2 mt-1 rounded-xl text-sm text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
          >
            <LogOut size={16} strokeWidth={1.8} />
            Выйти
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto bg-stone-50 dark:bg-stone-900">
        <div className="max-w-6xl mx-auto px-8 py-8">
          <Outlet />
        </div>
      </main>

      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />

      <AnimatePresence>
        {showOnboarding && (
          <OnboardingModal onClose={() => setShowOnboarding(false)} />
        )}
      </AnimatePresence>
    </div>
  )
}
