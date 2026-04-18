import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Search,
  Heart,
  Eye,
  BookOpen,
  TrendingUp,
  Clock,
  Flame,
  User,
} from 'lucide-react'
import { communityApi, PublicCourse } from '../api/community'
import { motion } from 'framer-motion'
import { CardSkeleton, PageFade } from '../components/Skeleton'

const SORT_OPTIONS = [
  { id: 'popular', label: 'Популярные', icon: Flame },
  { id: 'recent', label: 'Новые', icon: Clock },
  { id: 'trending', label: 'В тренде', icon: TrendingUp },
]

const TAGS = [
  'Программирование', 'Data Science', 'Менеджмент', 'Дизайн',
  'Маркетинг', 'Финансы', 'Языки', 'Наука',
]

export default function CommunityPage() {
  const [courses, setCourses] = useState<PublicCourse[] | null>(null)
  const [search, setSearch] = useState('')
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [sort, setSort] = useState('popular')

  const load = () => {
    communityApi
      .list({
        search: search || undefined,
        tag: activeTag || undefined,
        sort,
      })
      .then(setCourses)
      .catch(() => setCourses([]))
  }

  useEffect(() => { load() }, [sort, activeTag])

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    load()
  }

  const handleLike = async (courseId: string, isLiked: boolean) => {
    if (!courses) return
    setCourses(prev =>
      prev!.map(c =>
        c.id === courseId
          ? { ...c, is_liked: !isLiked, likes: c.likes + (isLiked ? -1 : 1) }
          : c,
      ),
    )
    try {
      if (isLiked) await communityApi.unlike(courseId)
      else await communityApi.like(courseId)
    } catch {
      setCourses(prev =>
        prev!.map(c =>
          c.id === courseId
            ? { ...c, is_liked: isLiked, likes: c.likes + (isLiked ? 1 : -1) }
            : c,
        ),
      )
    }
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">Сообщество</h1>
        <p className="mt-1 text-sm text-stone-500">
          Курсы, которыми делятся другие пользователи
        </p>
      </div>

      {/* Search + Sort */}
      <div className="flex flex-col md:flex-row gap-4 mb-6">
        <form onSubmit={handleSearch} className="flex-1 relative">
          <Search
            size={16}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none"
          />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Поиск по курсам..."
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-stone-200 rounded-xl text-sm outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/10"
          />
        </form>

        <div className="flex bg-stone-100 rounded-xl p-1 shrink-0">
          {SORT_OPTIONS.map(opt => {
            const Icon = opt.icon
            const active = sort === opt.id
            return (
              <button
                key={opt.id}
                onClick={() => setSort(opt.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-all ${
                  active
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-500 hover:text-stone-700'
                }`}
              >
                <Icon size={13} />
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Tags */}
      <div className="flex flex-wrap gap-2 mb-8">
        {TAGS.map(tag => (
          <button
            key={tag}
            onClick={() => setActiveTag(activeTag === tag ? null : tag)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              activeTag === tag
                ? 'bg-accent text-white'
                : 'bg-white border border-stone-200 text-stone-600 hover:border-stone-300'
            }`}
          >
            {tag}
          </button>
        ))}
      </div>

      {/* Grid */}
      <PageFade
        isLoading={courses === null}
        skeleton={
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 9 }).map((_, i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        }
      >
        {courses !== null && courses.length === 0 ? (
          <div className="py-20 text-center">
            <BookOpen
              size={40}
              className="mx-auto text-stone-200 mb-4"
              strokeWidth={1.5}
            />
            <p className="text-sm text-stone-500">Курсов пока нет</p>
            <p className="text-xs text-stone-400 mt-1">
              {search || activeTag
                ? 'Попробуйте изменить фильтры'
                : 'Будьте первым — опубликуйте свой курс!'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses?.map((c, i) => (
              <motion.div
                key={c.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  delay: i * 0.03,
                  duration: 0.3,
                  ease: [0.32, 0.72, 0, 1],
                }}
                className="bg-white rounded-2xl border border-stone-200 p-5 flex flex-col transition-shadow hover:shadow-md"
              >
                {/* Top */}
                <div className="flex items-start justify-between mb-3">
                  <div className="p-2 bg-accent/10 rounded-lg">
                    <BookOpen size={16} className="text-accent" strokeWidth={1.8} />
                  </div>
                  <div className="flex items-center gap-3 text-xs text-stone-400">
                    <span className="flex items-center gap-1">
                      <Eye size={12} /> {c.views}
                    </span>
                    <button
                      onClick={() => handleLike(c.id, c.is_liked)}
                      className={`flex items-center gap-1 transition-colors ${
                        c.is_liked
                          ? 'text-red-500'
                          : 'text-stone-400 hover:text-red-400'
                      }`}
                    >
                      <Heart
                        size={12}
                        fill={c.is_liked ? 'currentColor' : 'none'}
                      />
                      {c.likes}
                    </button>
                  </div>
                </div>

                {/* Title & topic */}
                <h3 className="font-semibold text-stone-900 text-sm leading-snug mb-1">
                  {c.title}
                </h3>
                <p className="text-xs text-stone-400 mb-3 line-clamp-2">{c.topic}</p>

                {/* Tags */}
                {c.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {c.tags.slice(0, 3).map(tag => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 text-[10px] font-medium bg-stone-100 text-stone-500 rounded-md"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Author & meta */}
                <div className="mt-auto pt-3 border-t border-stone-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-accent/10 flex items-center justify-center">
                      <User size={12} className="text-accent" />
                    </div>
                    <span className="text-xs text-stone-500">{c.author_name}</span>
                  </div>
                  <span className="text-[10px] text-stone-400">
                    {c.modules_count} модул{c.modules_count === 1 ? 'ь' : c.modules_count < 5 ? 'я' : 'ей'}
                  </span>
                </div>

                {/* Action */}
                <Link
                  to={`/courses/${c.course_id}`}
                  className="mt-3 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-accent bg-accent/10 rounded-lg hover:bg-accent/20 transition-colors"
                >
                  Открыть курс
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </PageFade>
    </div>
  )
}
