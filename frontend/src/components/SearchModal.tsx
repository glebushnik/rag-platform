import { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, BookOpen, Database, ArrowRight, X } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { coursesApi, Course } from '../api/courses'
import { sourcesApi, Source } from '../api/sources'

export default function SearchModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [courses, setCourses] = useState<Course[]>([])
  const [sources, setSources] = useState<Source[]>([])
  const [loaded, setLoaded] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (open) {
      setQuery('')
      inputRef.current?.focus()
      if (!loaded) {
        Promise.all([
          coursesApi.list().catch(() => []),
          sourcesApi.list().catch(() => []),
        ]).then(([c, s]) => {
          setCourses(c)
          setSources(s)
          setLoaded(true)
        })
      }
    }
  }, [open])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        onClose()
      }
      if (e.key === 'Escape') onClose()
    }
    if (open) window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, onClose])

  const q = query.toLowerCase()
  const filteredCourses = courses.filter(c =>
    c.title.toLowerCase().includes(q) || c.topic?.toLowerCase().includes(q)
  ).slice(0, 5)
  const filteredSources = sources.filter(s =>
    s.name.toLowerCase().includes(q)
  ).slice(0, 5)

  const go = (path: string) => { navigate(path); onClose() }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -10 }}
            transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
            className="fixed top-[20%] left-[calc(50%+120px)] -translate-x-1/2 z-[101] w-full max-w-lg px-4"
          >
            <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-2xl overflow-hidden">
              <div className="flex items-center gap-3 px-4 py-3 border-b border-stone-100 dark:border-stone-700">
                <Search size={16} className="text-stone-400 shrink-0" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Поиск курсов и источников..."
                  className="flex-1 bg-transparent text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 outline-none"
                />
                <button
                  onClick={onClose}
                  className="p-1 text-stone-400 hover:text-stone-600 rounded-md"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="max-h-[360px] overflow-y-auto">
                {!query && !loaded && (
                  <div className="px-4 py-8 text-center text-sm text-stone-400">
                    Загрузка...
                  </div>
                )}

                {query && filteredCourses.length === 0 && filteredSources.length === 0 && (
                  <div className="px-4 py-8 text-center text-sm text-stone-400">
                    Ничего не найдено
                  </div>
                )}

                {filteredCourses.length > 0 && (
                  <div className="p-2">
                    <p className="px-2 py-1.5 text-[10px] font-semibold text-stone-400 uppercase tracking-wider">
                      Курсы
                    </p>
                    {filteredCourses.map(c => (
                      <button
                        key={c.id}
                        onClick={() => go(`/courses/${c.id}`)}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-stone-50 dark:hover:bg-stone-700 transition-colors"
                      >
                        <div className="p-1.5 bg-accent/10 rounded-lg shrink-0">
                          <BookOpen size={14} className="text-accent" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-stone-700 dark:text-stone-200 truncate">{c.title}</p>
                          <p className="text-xs text-stone-400 truncate">{c.topic}</p>
                        </div>
                        <ArrowRight size={12} className="text-stone-300 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}

                {filteredSources.length > 0 && (
                  <div className="p-2">
                    <p className="px-2 py-1.5 text-[10px] font-semibold text-stone-400 uppercase tracking-wider">
                      Источники
                    </p>
                    {filteredSources.map(s => (
                      <button
                        key={s.id}
                        onClick={() => go('/sources')}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-stone-50 dark:hover:bg-stone-700 transition-colors"
                      >
                        <div className="p-1.5 bg-accent/10 rounded-lg shrink-0">
                          <Database size={14} className="text-accent" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-stone-700 dark:text-stone-200 truncate">{s.name}</p>
                          <p className="text-xs text-stone-400">{s.type}</p>
                        </div>
                        <ArrowRight size={12} className="text-stone-300 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}

                {!query && loaded && (
                  <div className="p-2">
                    <p className="px-2 py-1.5 text-[10px] font-semibold text-stone-400 uppercase tracking-wider">
                      Быстрые действия
                    </p>
                    {[
                      { label: 'Создать курс', path: '/courses', icon: BookOpen },
                      { label: 'Загрузить источник', path: '/sources', icon: Database },
                    ].map(a => (
                      <button
                        key={a.path}
                        onClick={() => go(a.path)}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-stone-50 dark:hover:bg-stone-700 transition-colors"
                      >
                        <div className="p-1.5 bg-accent/10 rounded-lg shrink-0">
                          <a.icon size={14} className="text-accent" />
                        </div>
                        <span className="text-sm text-stone-600 dark:text-stone-300">{a.label}</span>
                        <ArrowRight size={12} className="text-stone-300 shrink-0 ml-auto" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="px-4 py-2.5 border-t border-stone-100 dark:border-stone-700 flex items-center justify-between">
                <div className="flex items-center gap-3 text-[10px] text-stone-400">
                  <span className="flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 bg-stone-100 dark:bg-stone-700 rounded text-[10px] font-mono">Enter</kbd>
                    открыть
                  </span>
                  <span className="flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 bg-stone-100 dark:bg-stone-700 rounded text-[10px] font-mono">Esc</kbd>
                    закрыть
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
