import { useRef, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  Upload,
  Sparkles,
  BookOpen,
  Clock,
  Shield,
  Users,
  FileText,
  Globe,
  GraduationCap,
  Building2,
  Lightbulb,
  Check,
} from 'lucide-react'
import { useAuthStore } from '../store/auth'

const fadeUp = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-60px' },
  transition: { duration: 0.5, ease: [0.32, 0.72, 0, 1] },
}

const stagger = {
  animate: { transition: { staggerChildren: 0.08 } },
}

const staggerItem = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.32, 0.72, 0, 1] } },
}

function FadeLoopVideo() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const rafRef = useRef<number>(0)
  const fadeDuration = 2.5

  // Smooth ease-in-out curve for more gradual perception
  const ease = (t: number) => t * t * (3 - 2 * t)

  useEffect(() => {
    const v = videoRef.current
    const overlay = overlayRef.current
    if (!v || !overlay) return

    const tick = () => {
      if (!v.duration || v.paused) {
        rafRef.current = requestAnimationFrame(tick)
        return
      }
      const remaining = v.duration - v.currentTime
      let opacity = 0
      if (remaining <= fadeDuration) {
        // Fade out to white near end
        opacity = ease(1 - remaining / fadeDuration)
      } else if (v.currentTime < fadeDuration) {
        // Fade in from white at start
        opacity = ease(1 - v.currentTime / fadeDuration)
      }
      overlay.style.opacity = String(opacity)
      rafRef.current = requestAnimationFrame(tick)
    }

    const onEnded = () => {
      overlay.style.opacity = '1'
      v.currentTime = 0
      v.play()
    }

    v.addEventListener('ended', onEnded)
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      v.removeEventListener('ended', onEnded)
      cancelAnimationFrame(rafRef.current)
    }
  }, [])

  return (
    <div className="relative w-full h-full">
      <video
        ref={videoRef}
        src="/hero-bg.mp4"
        autoPlay
        muted
        playsInline
        className="w-full h-full object-cover"
      />
      <div
        ref={overlayRef}
        className="absolute inset-0 bg-stone-50 pointer-events-none"
        style={{ opacity: 1 }}
      />
    </div>
  )
}

export default function LandingPage() {
  const token = useAuthStore(s => s.token)

  return (
    <div className="min-h-[100dvh] bg-stone-50">
      {/* Navbar */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-stone-950/40 backdrop-blur-xl border-b border-white/5" style={{ textShadow: '0 1px 8px rgba(0,0,0,0.5)' }}>
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <span className="text-lg font-bold tracking-tight text-white">
            Growin<span className="text-accent">AI</span>
          </span>
          <div className="flex items-center gap-6">
            <a href="#how-it-works" className="hidden md:block text-sm text-stone-300 hover:text-white transition-colors">
              Как это работает
            </a>
            <a href="#features" className="hidden md:block text-sm text-stone-300 hover:text-white transition-colors">
              Возможности
            </a>
            <a href="#use-cases" className="hidden md:block text-sm text-stone-300 hover:text-white transition-colors">
              Кому подходит
            </a>
            <a href="#pricing" className="hidden md:block text-sm text-stone-300 hover:text-white transition-colors">
              Тарифы
            </a>
            <div className="flex items-center gap-3">
              {token ? (
                <Link
                  to="/"
                  className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all"
                >
                  Дашборд <ArrowRight size={14} />
                </Link>
              ) : (
                <>
                  <Link
                    to="/auth"
                    className="px-4 py-2 text-sm font-medium text-stone-300 hover:text-white transition-colors"
                  >
                    Войти
                  </Link>
                  <Link
                    to="/auth"
                    className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all"
                  >
                    Попробовать бесплатно
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative min-h-[100dvh] flex items-center overflow-hidden">
        {/* Fullscreen video background */}
        <div className="absolute inset-0 z-0">
          <FadeLoopVideo />
          {/* Dark overlay for text readability */}
          <div className="absolute inset-0 bg-gradient-to-r from-stone-950/90 via-stone-950/60 to-stone-950/20" />
          <div className="absolute inset-0 bg-gradient-to-t from-stone-50 via-transparent to-transparent" />
        </div>

        <div className="relative z-10 max-w-6xl mx-auto px-6 pt-28 pb-20 w-full">
          <div className="max-w-xl">
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.32, 0.72, 0, 1] }}
            >
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 backdrop-blur-sm text-white text-xs font-medium rounded-full mb-6 border border-white/10">
                <Sparkles size={12} />
                Обучение, которое подстраивается под вас
              </div>
              <h1 className="text-4xl md:text-[3.5rem] font-extrabold tracking-tighter leading-[1.05] text-white">
                Создавайте курсы
                <br />
                из ваших материалов
                <br />
                <span className="text-accent">за минуты, не недели</span>
              </h1>
              <p className="mt-6 text-lg text-stone-300 max-w-lg leading-relaxed">
                Загрузите документы, статьи или ссылки — GrowinAI проанализирует
                содержание и создаст структурированный обучающий курс, адаптированный
                под ваши цели.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                <Link
                  to="/auth"
                  className="flex items-center gap-2 px-6 py-3.5 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all shadow-lg shadow-accent/20"
                >
                  Начать бесплатно <ArrowRight size={16} />
                </Link>
                <a
                  href="#how-it-works"
                  className="px-6 py-3.5 text-sm font-medium text-white bg-white/10 backdrop-blur-sm border border-white/15 rounded-xl hover:bg-white/20 active:scale-[0.98] transition-all"
                >
                  Посмотреть демо
                </a>
              </div>

              <div className="mt-8 flex items-center gap-6 text-sm text-white" style={{ textShadow: '0 1px 8px rgba(0,0,0,0.5)' }}>
                <span className="flex items-center gap-1.5">
                  <Check size={14} className="text-accent" /> Без карты
                </span>
                <span className="flex items-center gap-1.5">
                  <Check size={14} className="text-accent" /> Первые 3 курса бесплатно
                </span>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Social proof — numbers */}
      <section className="py-12 px-6 border-y border-stone-200/60">
        <div className="max-w-5xl mx-auto">
          <motion.div {...fadeUp} className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
            {[
              { value: '10K+', label: 'Созданных курсов' },
              { value: '50+', label: 'Форматов файлов' },
              { value: '< 2 мин', label: 'Среднее время генерации' },
              { value: '4.8', label: 'Оценка пользователей' },
            ].map((stat, i) => (
              <div key={i}>
                <p className="text-2xl md:text-3xl font-bold tracking-tight text-stone-900">{stat.value}</p>
                <p className="text-sm text-stone-500 mt-1">{stat.label}</p>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div {...fadeUp} className="text-center mb-14">
            <h2 className="text-3xl md:text-4xl font-bold tracking-tighter text-stone-900">
              Три шага к готовому курсу
            </h2>
            <p className="mt-3 text-stone-500 max-w-lg mx-auto">
              Никакой ручной работы — просто загрузите материалы и получите результат
            </p>
          </motion.div>

          <motion.div {...fadeUp}>
            <div className="bg-white rounded-3xl border border-stone-200 p-8 md:p-12">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-4">
                {[
                  {
                    step: '01',
                    title: 'Загрузите материалы',
                    desc: 'PDF, Word, презентации, текстовые файлы или ссылки на веб-страницы — подойдет что угодно',
                    icon: Upload,
                  },
                  {
                    step: '02',
                    title: 'Выберите параметры',
                    desc: 'Укажите тему, направление и стиль подачи — GrowinAI адаптирует курс под ваши задачи',
                    icon: Sparkles,
                  },
                  {
                    step: '03',
                    title: 'Получите курс',
                    desc: 'Структурированные модули с ключевыми тезисами, готовые к изучению или публикации',
                    icon: BookOpen,
                  },
                ].map((item, i) => (
                  <div key={i} className="relative">
                    {i < 2 && (
                      <div className="hidden md:block absolute top-8 right-0 translate-x-1/2 w-8 text-center text-stone-300">
                        <ArrowRight size={16} />
                      </div>
                    )}
                    <div className="p-2 w-10 h-10 bg-accent/10 rounded-lg flex items-center justify-center mb-4">
                      <item.icon size={18} className="text-accent" strokeWidth={1.8} />
                    </div>
                    <p className="text-xs font-medium text-stone-400 uppercase tracking-wider mb-1">Шаг {item.step}</p>
                    <h3 className="text-lg font-bold tracking-tight text-stone-900 mb-2">{item.title}</h3>
                    <p className="text-sm text-stone-500 leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div {...fadeUp} className="text-center mb-14">
            <h2 className="text-3xl md:text-4xl font-bold tracking-tighter text-stone-900">
              Все, что нужно для создания курсов
            </h2>
            <p className="mt-3 text-stone-500 max-w-lg mx-auto">
              Мощные инструменты, простой интерфейс, впечатляющий результат
            </p>
          </motion.div>

          <motion.div variants={stagger} initial="initial" whileInView="animate" viewport={{ once: true }} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                icon: FileText,
                title: 'Любые форматы',
                desc: 'PDF, Word, PowerPoint, текстовые файлы, ссылки на сайты — загружайте материалы в любом удобном формате.',
              },
              {
                icon: Sparkles,
                title: 'Умная генерация',
                desc: 'ИИ анализирует содержание, выделяет ключевые идеи и строит логичную структуру курса.',
              },
              {
                icon: Users,
                title: 'Персонализация',
                desc: 'Выбирайте стиль подачи, направление и уровень сложности под вашу аудиторию.',
              },
              {
                icon: Clock,
                title: 'Результат за минуты',
                desc: 'Вместо дней ручной работы — готовый структурированный курс за пару минут.',
              },
              {
                icon: Globe,
                title: 'Работа с веб-контентом',
                desc: 'Укажите URL — платформа сама извлечет контент и включит его в обучающий материал.',
              },
              {
                icon: Shield,
                title: 'Приватность данных',
                desc: 'Ваши документы обрабатываются в защищенной среде и не передаются третьим лицам.',
              },
            ].map((f, i) => (
              <motion.div
                key={i}
                variants={staggerItem}
                className="bg-white rounded-2xl border border-stone-200 p-6 transition-shadow hover:shadow-md"
              >
                <div className="p-2 w-10 h-10 bg-accent/10 rounded-lg flex items-center justify-center mb-4">
                  <f.icon size={18} className="text-accent" strokeWidth={1.8} />
                </div>
                <h3 className="font-semibold text-stone-900 mb-2">{f.title}</h3>
                <p className="text-sm text-stone-500 leading-relaxed">{f.desc}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Use cases */}
      <section id="use-cases" className="py-20 px-6 bg-white">
        <div className="max-w-5xl mx-auto">
          <motion.div {...fadeUp} className="text-center mb-14">
            <h2 className="text-3xl md:text-4xl font-bold tracking-tighter text-stone-900">
              Кому подходит GrowinAI
            </h2>
            <p className="mt-3 text-stone-500 max-w-lg mx-auto">
              Решение для всех, кто создает обучающий контент
            </p>
          </motion.div>

          <motion.div variants={stagger} initial="initial" whileInView="animate" viewport={{ once: true }} className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                icon: Building2,
                title: 'Корпоративное обучение',
                desc: 'Создавайте курсы адаптации для новых сотрудников из внутренних регламентов и базы знаний компании.',
                tags: ['HR', 'L&D', 'Onboarding'],
              },
              {
                icon: GraduationCap,
                title: 'Образование',
                desc: 'Преподаватели и методисты могут быстро структурировать лекции и учебные материалы.',
                tags: ['EdTech', 'Курсы', 'Методология'],
              },
              {
                icon: Lightbulb,
                title: 'Личное развитие',
                desc: 'Собирайте статьи, книги и заметки в один курс, чтобы системно изучить новую тему.',
                tags: ['Self-study', 'Заметки', 'Исследования'],
              },
            ].map((uc, i) => (
              <motion.div
                key={i}
                variants={staggerItem}
                className="bg-stone-50 rounded-2xl border border-stone-200 p-8 transition-shadow hover:shadow-md"
              >
                <div className="p-2 w-10 h-10 bg-accent/10 rounded-lg flex items-center justify-center mb-5">
                  <uc.icon size={18} className="text-accent" strokeWidth={1.8} />
                </div>
                <h3 className="text-lg font-bold tracking-tight text-stone-900 mb-2">{uc.title}</h3>
                <p className="text-sm text-stone-500 leading-relaxed mb-4">{uc.desc}</p>
                <div className="flex flex-wrap gap-2">
                  {uc.tags.map(tag => (
                    <span key={tag} className="px-2.5 py-0.5 text-xs font-medium bg-accent/8 text-accent rounded-full">
                      {tag}
                    </span>
                  ))}
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div {...fadeUp} className="text-center mb-14">
            <h2 className="text-3xl md:text-4xl font-bold tracking-tighter text-stone-900">
              Простые и прозрачные тарифы
            </h2>
            <p className="mt-3 text-stone-500 max-w-lg mx-auto">
              Начните бесплатно, масштабируйтесь по мере роста
            </p>
          </motion.div>

          <motion.div variants={stagger} initial="initial" whileInView="animate" viewport={{ once: true }} className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                name: 'Старт',
                price: 'Бесплатно',
                desc: 'Для знакомства с платформой',
                features: ['3 курса', '5 источников', 'Базовые форматы', 'Email-поддержка'],
                accent: false,
              },
              {
                name: 'Про',
                price: '990 \u20BD/мес',
                desc: 'Для регулярного создания курсов',
                features: ['Безлимит курсов', '50 источников', 'Все форматы + OCR', 'Приоритетная генерация', 'Экспорт в PDF'],
                accent: true,
              },
              {
                name: 'Команда',
                price: '4 990 \u20BD/мес',
                desc: 'Для компаний и команд',
                features: ['Все из Про', 'До 20 участников', 'Общая база знаний', 'Аналитика', 'API-доступ', 'Персональный менеджер'],
                accent: false,
              },
            ].map((plan, i) => (
              <motion.div
                key={i}
                variants={staggerItem}
                className={`rounded-2xl border p-8 flex flex-col ${plan.accent
                  ? 'bg-stone-900 border-stone-800 shadow-xl shadow-stone-900/10'
                  : 'bg-white border-stone-200'
                  }`}
              >
                <p className={`text-sm font-medium ${plan.accent ? 'text-accent' : 'text-stone-500'}`}>{plan.name}</p>
                <p className={`text-3xl font-bold tracking-tight mt-2 ${plan.accent ? 'text-white' : 'text-stone-900'}`}>
                  {plan.price}
                </p>
                <p className={`text-sm mt-1 ${plan.accent ? 'text-stone-400' : 'text-stone-500'}`}>{plan.desc}</p>

                <ul className="mt-6 space-y-3 flex-1">
                  {plan.features.map(feat => (
                    <li key={feat} className={`flex items-center gap-2 text-sm ${plan.accent ? 'text-stone-300' : 'text-stone-600'}`}>
                      <Check size={14} className="text-accent flex-shrink-0" />
                      {feat}
                    </li>
                  ))}
                </ul>

                <Link
                  to="/auth"
                  className={`mt-8 flex items-center justify-center gap-2 px-6 py-3 text-sm font-medium rounded-xl active:scale-[0.98] transition-all ${plan.accent
                    ? 'text-white bg-accent hover:bg-accent-hover shadow-lg shadow-accent/20'
                    : 'text-stone-700 bg-stone-100 hover:bg-stone-200'
                    }`}
                >
                  {plan.accent ? 'Начать бесплатно' : 'Выбрать'}
                  <ArrowRight size={14} />
                </Link>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 px-6">
        <div className="max-w-3xl mx-auto text-center">
          <motion.div {...fadeUp}>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tighter text-stone-900">
              Перестаньте тратить недели на создание курсов
            </h2>
            <p className="mt-4 text-stone-500 max-w-md mx-auto">
              Загрузите ваши материалы прямо сейчас и получите готовый курс через несколько минут
            </p>
            <div className="mt-8 flex items-center justify-center gap-3">
              <Link
                to="/auth"
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all shadow-lg shadow-accent/20"
              >
                Попробовать бесплатно <ArrowRight size={16} />
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-stone-200 py-10 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-10">
            <div>
              <span className="text-lg font-bold tracking-tight text-stone-900">
                Growin<span className="text-accent">AI</span>
              </span>
              <p className="text-sm text-stone-400 mt-2 leading-relaxed">
                Превращаем ваши знания в структурированные курсы с помощью ИИ.
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-stone-900 mb-3">Продукт</p>
              <ul className="space-y-2">
                <li><a href="#how-it-works" className="text-sm text-stone-500 hover:text-stone-900 transition-colors">Как это работает</a></li>
                <li><a href="#features" className="text-sm text-stone-500 hover:text-stone-900 transition-colors">Возможности</a></li>
                <li><a href="#pricing" className="text-sm text-stone-500 hover:text-stone-900 transition-colors">Тарифы</a></li>
              </ul>
            </div>
            <div>
              <p className="text-sm font-semibold text-stone-900 mb-3">Решения</p>
              <ul className="space-y-2">
                <li><a href="#use-cases" className="text-sm text-stone-500 hover:text-stone-900 transition-colors">Корпоративное обучение</a></li>
                <li><a href="#use-cases" className="text-sm text-stone-500 hover:text-stone-900 transition-colors">Образование</a></li>
                <li><a href="#use-cases" className="text-sm text-stone-500 hover:text-stone-900 transition-colors">Личное развитие</a></li>
              </ul>
            </div>
            <div>
              <p className="text-sm font-semibold text-stone-900 mb-3">Компания</p>
              <ul className="space-y-2">
                <li><a href="#" className="text-sm text-stone-500 hover:text-stone-900 transition-colors">О нас</a></li>
                <li><a href="#" className="text-sm text-stone-500 hover:text-stone-900 transition-colors">Блог</a></li>
                <li><a href="#" className="text-sm text-stone-500 hover:text-stone-900 transition-colors">Контакты</a></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-stone-200 pt-6 flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-xs text-stone-400">
              &copy; {new Date().getFullYear()} GrowinAI. Все права защищены.
            </p>
            <div className="flex items-center gap-4">
              <a href="#" className="text-xs text-stone-400 hover:text-stone-600 transition-colors">Политика конфиденциальности</a>
              <a href="#" className="text-xs text-stone-400 hover:text-stone-600 transition-colors">Условия использования</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
