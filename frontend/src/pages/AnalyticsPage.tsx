import { useEffect, useState } from 'react'
import {
  BookOpen, Database, Heart, Eye, TrendingUp, BarChart3, PieChart,
} from 'lucide-react'
import { analyticsApi, AnalyticsData } from '../api/analytics'
import { coursesApi, Course } from '../api/courses'
import { sourcesApi, Source } from '../api/sources'
import { motion } from 'framer-motion'
import { Skeleton, PageFade } from '../components/Skeleton'

const fadeUp = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.32, 0.72, 0, 1] } },
}
const stagger = { animate: { transition: { staggerChildren: 0.06 } } }

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [courses, setCourses] = useState<Course[] | null>(null)
  const [sources, setSources] = useState<Source[] | null>(null)

  useEffect(() => {
    analyticsApi.get()
      .then(setData)
      .catch(() => {
        // Fallback: compute from local data
        Promise.all([
          coursesApi.list().catch(() => []),
          sourcesApi.list().catch(() => []),
        ]).then(([c, s]) => {
          setCourses(c)
          setSources(s)
          const byStatus: Record<string, number> = {}
          c.forEach((course: Course) => { byStatus[course.status] = (byStatus[course.status] || 0) + 1 })
          const byType: Record<string, number> = {}
          s.forEach((src: Source) => { byType[src.type] = (byType[src.type] || 0) + 1 })

          const perMonth: Record<string, number> = {}
          c.forEach((course: Course) => {
            const d = new Date(course.created_at)
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
            perMonth[key] = (perMonth[key] || 0) + 1
          })
          const coursesPerMonth = Object.entries(perMonth)
            .sort(([a], [b]) => a.localeCompare(b))
            .slice(-6)
            .map(([month, count]) => ({ month, count }))

          setData({
            total_courses: c.length,
            total_sources: s.length,
            courses_by_status: byStatus,
            sources_by_type: byType,
            courses_per_month: coursesPerMonth,
            avg_modules_per_course: 0,
            community_likes: 0,
            community_views: 0,
          })
        })
      })
  }, [])

  const isLoading = data === null

  const statusLabels: Record<string, string> = {
    ready: 'Готово', generating: 'Генерация', pending: 'Ожидание', error: 'Ошибка',
  }
  const statusColors: Record<string, string> = {
    ready: 'bg-emerald-500', generating: 'bg-violet-500', pending: 'bg-amber-500', error: 'bg-red-500',
  }

  const maxMonthly = data ? Math.max(...data.courses_per_month.map(m => m.count), 1) : 1

  return (
    <motion.div variants={stagger} initial="initial" animate="animate">
      <motion.div variants={fadeUp} className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-100">Аналитика</h1>
        <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">Статистика вашей активности</p>
      </motion.div>

      <motion.div variants={fadeUp}>
        <PageFade
          isLoading={isLoading}
          skeleton={
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-28 rounded-2xl" />
                ))}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Skeleton className="h-64 rounded-2xl" />
                <Skeleton className="h-64 rounded-2xl" />
              </div>
            </div>
          }
        >
          {data && (
            <div className="space-y-4">
              {/* Stats cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Всего курсов', value: data.total_courses, icon: BookOpen, color: 'text-accent' },
                  { label: 'Всего источников', value: data.total_sources, icon: Database, color: 'text-blue-500' },
                  { label: 'Лайков сообщества', value: data.community_likes, icon: Heart, color: 'text-red-500' },
                  { label: 'Просмотров', value: data.community_views, icon: Eye, color: 'text-amber-500' },
                ].map(stat => (
                  <div
                    key={stat.label}
                    className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-5 transition-shadow hover:shadow-md"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-medium text-stone-400 uppercase tracking-wider">{stat.label}</span>
                      <stat.icon size={16} className={stat.color} strokeWidth={1.8} />
                    </div>
                    <p className="text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100">{stat.value}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Courses per month */}
                <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-6">
                  <div className="flex items-center gap-2 mb-5">
                    <TrendingUp size={16} className="text-stone-400" strokeWidth={1.8} />
                    <h2 className="font-semibold text-stone-900 dark:text-stone-100">Курсы по месяцам</h2>
                  </div>
                  {data.courses_per_month.length === 0 ? (
                    <div className="py-12 text-center">
                      <BarChart3 size={32} className="mx-auto text-stone-200 dark:text-stone-600 mb-2" />
                      <p className="text-xs text-stone-400">Нет данных</p>
                    </div>
                  ) : (
                    <div className="flex items-end gap-2 h-40">
                      {data.courses_per_month.map(m => (
                        <div key={m.month} className="flex-1 flex flex-col items-center gap-1.5">
                          <span className="text-xs font-medium text-stone-700 dark:text-stone-300">{m.count}</span>
                          <div
                            className="w-full bg-accent/80 rounded-t-lg transition-all"
                            style={{ height: `${(m.count / maxMonthly) * 100}%`, minHeight: 4 }}
                          />
                          <span className="text-[10px] text-stone-400 truncate w-full text-center">
                            {m.month.slice(5)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Status distribution */}
                <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-6">
                  <div className="flex items-center gap-2 mb-5">
                    <PieChart size={16} className="text-stone-400" strokeWidth={1.8} />
                    <h2 className="font-semibold text-stone-900 dark:text-stone-100">Статусы курсов</h2>
                  </div>
                  {Object.keys(data.courses_by_status).length === 0 ? (
                    <div className="py-12 text-center">
                      <PieChart size={32} className="mx-auto text-stone-200 dark:text-stone-600 mb-2" />
                      <p className="text-xs text-stone-400">Нет данных</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {Object.entries(data.courses_by_status).map(([status, count]) => {
                        const pct = data.total_courses > 0 ? (count / data.total_courses) * 100 : 0
                        return (
                          <div key={status}>
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-sm text-stone-600 dark:text-stone-300">{statusLabels[status] || status}</span>
                              <span className="text-sm font-medium text-stone-900 dark:text-stone-100">{count}</span>
                            </div>
                            <div className="h-2 bg-stone-100 dark:bg-stone-700 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${statusColors[status] || 'bg-stone-400'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Source types */}
              <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-6">
                <div className="flex items-center gap-2 mb-5">
                  <Database size={16} className="text-stone-400" strokeWidth={1.8} />
                  <h2 className="font-semibold text-stone-900 dark:text-stone-100">Типы источников</h2>
                </div>
                {Object.keys(data.sources_by_type).length === 0 ? (
                  <p className="py-8 text-center text-xs text-stone-400">Нет данных</p>
                ) : (
                  <div className="flex flex-wrap gap-3">
                    {Object.entries(data.sources_by_type).map(([type, count]) => (
                      <div
                        key={type}
                        className="flex items-center gap-2 px-4 py-3 bg-stone-50 dark:bg-stone-900 rounded-xl"
                      >
                        <span className="px-2 py-0.5 text-xs font-medium text-accent bg-accent/10 rounded-md uppercase">
                          {type}
                        </span>
                        <span className="text-sm font-medium text-stone-700 dark:text-stone-300">{count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </PageFade>
      </motion.div>
    </motion.div>
  )
}
