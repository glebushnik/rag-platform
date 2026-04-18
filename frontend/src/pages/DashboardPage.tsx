import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Database, BookOpen, CheckCircle, Loader, ArrowUpRight } from 'lucide-react'
import { sourcesApi, Source } from '../api/sources'
import { coursesApi, Course } from '../api/courses'
import { useAuthStore } from '../store/auth'
import { motion } from 'framer-motion'
import { CardSkeleton, ListItemSkeleton, PageFade } from '../components/Skeleton'

const stagger = {
  animate: { transition: { staggerChildren: 0.06 } },
}

const fadeUp = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.32, 0.72, 0, 1] } },
}

export default function DashboardPage() {
  const user = useAuthStore(s => s.user)
  const [sources, setSources] = useState<Source[] | null>(null)
  const [courses, setCourses] = useState<Course[] | null>(null)

  useEffect(() => {
    sourcesApi.list().then(setSources).catch(() => setSources([]))
    coursesApi.list().then(setCourses).catch(() => setCourses([]))
  }, [])

  const isLoading = sources === null || courses === null

  const readySources = sources?.filter(s => s.status === 'ready').length ?? 0
  const generatingCourses = courses?.filter(c => c.status === 'generating').length ?? 0

  const stats = [
    { label: 'Источников', value: sources?.length ?? 0, sub: `${readySources} обработано`, icon: Database },
    { label: 'Курсов', value: courses?.length ?? 0, sub: `${courses?.filter(c => c.status === 'ready').length ?? 0} готово`, icon: BookOpen },
    { label: 'Обработано', value: readySources, sub: 'источников', icon: CheckCircle },
    { label: 'В генерации', value: generatingCourses, sub: 'курсов', icon: Loader },
  ]

  return (
    <motion.div variants={stagger} initial="initial" animate="animate">
      <motion.div variants={fadeUp} className="mb-10">
        <h1 className="text-3xl font-bold tracking-tight text-stone-900">
          Добро пожаловать, {user?.name || user?.email}
        </h1>
        <p className="mt-1 text-stone-500">Обзор платформы</p>
      </motion.div>

      <motion.div variants={fadeUp} className="mb-8">
        <PageFade
          isLoading={isLoading}
          skeleton={
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}
            </div>
          }
        >
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.map(({ label, value, sub, icon: Icon }) => (
              <div
                key={label}
                className="bg-white rounded-2xl border border-stone-200 p-5 transition-shadow hover:shadow-md"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-medium text-stone-400 uppercase tracking-wider">{label}</span>
                  <Icon size={16} className="text-stone-300" strokeWidth={1.8} />
                </div>
                <p className="text-3xl font-bold tracking-tight text-stone-900">{value}</p>
                <p className="text-xs text-stone-400 mt-1">{sub}</p>
              </div>
            ))}
          </div>
        </PageFade>
      </motion.div>

      <motion.div variants={fadeUp} className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-3 bg-white rounded-2xl border border-stone-200 p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-semibold text-stone-900">Последние источники</h2>
            <Link
              to="/sources"
              className="flex items-center gap-1 text-xs font-medium text-accent hover:underline underline-offset-2"
            >
              Все <ArrowUpRight size={12} />
            </Link>
          </div>
          <PageFade
            isLoading={isLoading}
            skeleton={
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => <ListItemSkeleton key={i} />)}
              </div>
            }
          >
            {sources!?.length === 0 ? (
              <p className="text-sm text-stone-400 py-8 text-center">Нет источников</p>
            ) : (
              <div className="divide-y divide-stone-100">
                {sources?.slice(0, 5).map(s => (
                  <div key={s.id} className="flex items-center justify-between py-3">
                    <span className="text-sm text-stone-700 truncate mr-4">{s.name}</span>
                    <span className={`badge badge-${s.status}`}>{s.status}</span>
                  </div>
                ))}
              </div>
            )}
          </PageFade>
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200 p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-semibold text-stone-900">Последние курсы</h2>
            <Link
              to="/courses"
              className="flex items-center gap-1 text-xs font-medium text-accent hover:underline underline-offset-2"
            >
              Все <ArrowUpRight size={12} />
            </Link>
          </div>
          <PageFade
            isLoading={isLoading}
            skeleton={
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => <ListItemSkeleton key={i} />)}
              </div>
            }
          >
            {courses!?.length === 0 ? (
              <p className="text-sm text-stone-400 py-8 text-center">Нет курсов</p>
            ) : (
              <div className="divide-y divide-stone-100">
                {courses?.slice(0, 5).map(c => (
                  <div key={c.id} className="flex items-center justify-between py-3">
                    <Link
                      to={`/courses/${c.id}`}
                      className="text-sm text-stone-700 hover:text-stone-900 truncate mr-4 transition-colors"
                    >
                      {c.title}
                    </Link>
                    <span className={`badge badge-${c.status}`}>{c.status}</span>
                  </div>
                ))}
              </div>
            )}
          </PageFade>
        </div>
      </motion.div>
    </motion.div>
  )
}
