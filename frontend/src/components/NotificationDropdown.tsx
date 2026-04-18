import { useEffect, useState } from 'react'
import { Bell, Check, CheckCheck, Info, AlertCircle, CheckCircle, AlertTriangle } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNotificationsStore, Notification } from '../store/notifications'
import { notificationsApi } from '../api/notifications'

const TYPE_ICON: Record<string, typeof Info> = {
  info: Info,
  success: CheckCircle,
  warning: AlertTriangle,
  error: AlertCircle,
}
const TYPE_COLOR: Record<string, string> = {
  info: 'text-blue-500',
  success: 'text-emerald-500',
  warning: 'text-amber-500',
  error: 'text-red-500',
}

export default function NotificationDropdown() {
  const { items, setItems, markRead, markAllRead } = useNotificationsStore()
  const [open, setOpen] = useState(false)
  const unreadCount = items.filter(n => !n.read).length

  useEffect(() => {
    notificationsApi.list().then(setItems).catch(() => {})
    const interval = setInterval(() => {
      notificationsApi.list().then(setItems).catch(() => {})
    }, 30000)
    return () => clearInterval(interval)
  }, [])

  const handleMarkRead = async (n: Notification) => {
    if (n.read) return
    markRead(n.id)
    notificationsApi.markRead(n.id).catch(() => {})
  }

  const handleMarkAllRead = async () => {
    markAllRead()
    notificationsApi.markAllRead().catch(() => {})
  }

  const timeAgo = (date: string) => {
    const diff = Date.now() - new Date(date).getTime()
    const mins = Math.floor(diff / 60000)
    if (mins < 1) return 'только что'
    if (mins < 60) return `${mins} мин`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours} ч`
    return `${Math.floor(hours / 24)} д`
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(v => !v)}
        className="relative p-2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-300 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
      >
        <Bell size={18} strokeWidth={1.8} />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 w-2 h-2 bg-accent rounded-full" />
        )}
      </button>

      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -4, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              className="absolute left-0 bottom-full mb-2 z-50 w-80 bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xl overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-stone-100 dark:border-stone-700">
                <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Уведомления</h3>
                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    className="flex items-center gap-1 text-xs text-accent hover:underline underline-offset-2"
                  >
                    <CheckCheck size={12} />
                    Прочитать все
                  </button>
                )}
              </div>

              <div className="max-h-[320px] overflow-y-auto">
                {items.length === 0 ? (
                  <div className="py-10 text-center">
                    <Bell size={24} className="mx-auto text-stone-200 dark:text-stone-600 mb-2" />
                    <p className="text-xs text-stone-400">Нет уведомлений</p>
                  </div>
                ) : (
                  items.map(n => {
                    const Icon = TYPE_ICON[n.type] || Info
                    return (
                      <button
                        key={n.id}
                        onClick={() => handleMarkRead(n)}
                        className={`w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-stone-50 dark:hover:bg-stone-700/50 transition-colors ${
                          !n.read ? 'bg-accent/5' : ''
                        }`}
                      >
                        <div className={`mt-0.5 shrink-0 ${TYPE_COLOR[n.type]}`}>
                          <Icon size={16} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-stone-700 dark:text-stone-200">{n.title}</p>
                          <p className="text-xs text-stone-400 mt-0.5 line-clamp-2">{n.message}</p>
                          <p className="text-[10px] text-stone-300 dark:text-stone-500 mt-1">{timeAgo(n.created_at)}</p>
                        </div>
                        {!n.read && (
                          <div className="w-2 h-2 bg-accent rounded-full mt-1.5 shrink-0" />
                        )}
                      </button>
                    )
                  })
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
