import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, Upload, Search, BookOpen, Cpu, Database, Zap } from 'lucide-react'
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

export default function LandingPage() {
  const token = useAuthStore(s => s.token)

  return (
    <div className="min-h-[100dvh] bg-stone-50">
      {/* Navbar */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-stone-50/80 backdrop-blur-lg border-b border-stone-200/60">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <span className="text-lg font-bold tracking-tight text-stone-900">
            Growin<span className="text-accent">AI</span>
          </span>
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
                  className="px-4 py-2 text-sm font-medium text-stone-600 hover:text-stone-900 transition-colors"
                >
                  Войти
                </Link>
                <Link
                  to="/auth"
                  className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all"
                >
                  Начать <ArrowRight size={14} />
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="pt-32 pb-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.32, 0.72, 0, 1] }}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-accent/10 text-accent text-xs font-medium rounded-full mb-6">
              <Zap size={12} />
              RAG-платформа нового поколения
            </div>
            <h1 className="text-4xl md:text-6xl font-extrabold tracking-tighter leading-none text-stone-900">
              Превращайте знания
              <br />
              <span className="text-accent">в обучающие курсы</span>
            </h1>
            <p className="mt-6 text-lg text-stone-500 max-w-xl mx-auto leading-relaxed">
              Загрузите документы, статьи или ссылки — GrowinAI автоматически
              сгенерирует структурированный курс с помощью LLM и семантического поиска
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2, ease: [0.32, 0.72, 0, 1] }}
            className="mt-10 flex items-center justify-center gap-3"
          >
            <Link
              to="/auth"
              className="flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all shadow-lg shadow-accent/20"
            >
              Попробовать бесплатно <ArrowRight size={16} />
            </Link>
            <a
              href="#how-it-works"
              className="px-6 py-3 text-sm font-medium text-stone-600 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 active:scale-[0.98] transition-all"
            >
              Как это работает
            </a>
          </motion.div>
        </div>
      </section>

      {/* Pipeline visualization */}
      <section className="py-16 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div {...fadeUp}>
            <div className="bg-white rounded-3xl border border-stone-200 p-8 md:p-12">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-4">
                {[
                  {
                    step: '01',
                    title: 'Загрузка',
                    desc: 'PDF, DOCX, TXT, PPTX или URL-адреса веб-страниц',
                    icon: Upload,
                  },
                  {
                    step: '02',
                    title: 'Анализ',
                    desc: 'Парсинг, OCR, чанкинг, векторизация и индексация в FAISS',
                    icon: Search,
                  },
                  {
                    step: '03',
                    title: 'Генерация',
                    desc: 'LLM создает структурированный курс на основе релевантных фрагментов',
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
                    <p className="text-xs font-medium text-stone-400 uppercase tracking-wider mb-1">{item.step}</p>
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
      <section id="how-it-works" className="py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div {...fadeUp} className="text-center mb-14">
            <h2 className="text-3xl md:text-4xl font-bold tracking-tighter text-stone-900">
              Архитектура платформы
            </h2>
            <p className="mt-3 text-stone-500 max-w-lg mx-auto">
              Микросервисная система на базе RAG с полным циклом обработки документов
            </p>
          </motion.div>

          <motion.div variants={stagger} initial="initial" whileInView="animate" viewport={{ once: true }} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                icon: Database,
                title: 'Мультиформатный парсинг',
                desc: 'Извлечение текста из PDF, DOCX, PPTX, TXT и веб-страниц. OCR для сканированных документов.',
              },
              {
                icon: Search,
                title: 'Семантический поиск',
                desc: 'Эмбеддинги через sentence-transformers, индексация в FAISS, поиск top-K ближайших чанков.',
              },
              {
                icon: Cpu,
                title: 'Генерация через LLM',
                desc: 'GPT-4o или Ollama для создания структуры курса: модули, разделы, ключевые тезисы.',
              },
              {
                icon: Zap,
                title: 'Асинхронная обработка',
                desc: 'Kafka/Redis очереди для параллельной обработки документов без блокировки.',
              },
              {
                icon: BookOpen,
                title: 'Персонализация',
                desc: 'Выбор направления, стиля изложения и конкретных источников для каждого курса.',
              },
              {
                icon: Upload,
                title: 'JSONB-хранение',
                desc: 'Гибкая структура курсов в PostgreSQL. Экспорт и навигация по разделам.',
              },
            ].map((f, i) => (
              <motion.div
                key={i}
                variants={staggerItem}
                className="bg-white rounded-2xl border border-stone-200 p-6 transition-shadow hover:shadow-md"
              >
                <div className="p-2 w-10 h-10 bg-stone-100 rounded-lg flex items-center justify-center mb-4">
                  <f.icon size={18} className="text-stone-600" strokeWidth={1.8} />
                </div>
                <h3 className="font-semibold text-stone-900 mb-2">{f.title}</h3>
                <p className="text-sm text-stone-500 leading-relaxed">{f.desc}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Tech stack */}
      <section className="py-20 px-6 bg-stone-900">
        <div className="max-w-5xl mx-auto">
          <motion.div {...fadeUp} className="text-center mb-14">
            <h2 className="text-3xl md:text-4xl font-bold tracking-tighter text-white">
              Технологический стек
            </h2>
            <p className="mt-3 text-stone-400 max-w-lg mx-auto">
              Современные технологии для надежной и масштабируемой платформы
            </p>
          </motion.div>

          <motion.div {...fadeUp}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { name: 'FastAPI', role: 'API-шлюз' },
                { name: 'Spring Boot', role: 'Аутентификация' },
                { name: 'React + TS', role: 'Фронтенд' },
                { name: 'PostgreSQL', role: 'Метаданные' },
                { name: 'FAISS', role: 'Векторный поиск' },
                { name: 'Docker', role: 'Контейнеризация' },
                { name: 'Kafka', role: 'Очереди' },
                { name: 'Tesseract', role: 'OCR' },
              ].map((t, i) => (
                <div
                  key={i}
                  className="bg-stone-800/50 border border-stone-700/50 rounded-xl p-4 hover:bg-stone-800 transition-colors"
                >
                  <p className="text-sm font-semibold text-white">{t.name}</p>
                  <p className="text-xs text-stone-500 mt-0.5">{t.role}</p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 px-6">
        <div className="max-w-3xl mx-auto text-center">
          <motion.div {...fadeUp}>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tighter text-stone-900">
              Готовы создать свой первый курс?
            </h2>
            <p className="mt-4 text-stone-500 max-w-md mx-auto">
              Загрузите источники знаний и получите персонализированный обучающий курс за минуты
            </p>
            <div className="mt-8">
              <Link
                to="/auth"
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all shadow-lg shadow-accent/20"
              >
                Начать работу <ArrowRight size={16} />
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-stone-200 py-8 px-6">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <span className="text-sm font-bold tracking-tight text-stone-400">
            Growin<span className="text-accent">AI</span>
          </span>
          <p className="text-xs text-stone-400">
            Дипломный проект &middot; Тимошенко Г. Р. &middot; КТбо4-7
          </p>
        </div>
      </footer>
    </div>
  )
}
