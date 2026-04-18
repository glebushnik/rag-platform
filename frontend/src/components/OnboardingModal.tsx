import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Upload, Sparkles, BookOpen, ArrowRight, X } from 'lucide-react'

const STEPS = [
  {
    icon: Upload,
    title: 'Загрузите материалы',
    desc: 'PDF, Word, текстовые файлы или ссылки на веб-страницы — GrowinAI работает с любыми форматами.',
  },
  {
    icon: Sparkles,
    title: 'Настройте параметры',
    desc: 'Выберите тему, направление и стиль подачи. ИИ адаптирует курс под ваши задачи.',
  },
  {
    icon: BookOpen,
    title: 'Получите готовый курс',
    desc: 'Структурированные модули с ключевыми тезисами, готовые к изучению, экспорту или публикации.',
  },
]

export default function OnboardingModal({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0)

  const next = () => {
    if (step < STEPS.length - 1) setStep(s => s + 1)
    else {
      localStorage.setItem('rag-onboarding-done', '1')
      onClose()
    }
  }

  const skip = () => {
    localStorage.setItem('rag-onboarding-done', '1')
    onClose()
  }

  const current = STEPS[step]

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-sm"
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
        className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[101] w-full max-w-md"
      >
        <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-2xl p-8">
          <div className="flex items-center justify-between mb-8">
            <div className="flex gap-1.5">
              {STEPS.map((_, i) => (
                <div
                  key={i}
                  className={`h-1 rounded-full transition-all duration-300 ${
                    i <= step ? 'w-8 bg-accent' : 'w-4 bg-stone-200 dark:bg-stone-600'
                  }`}
                />
              ))}
            </div>
            <button
              onClick={skip}
              className="p-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-300 rounded-lg"
            >
              <X size={16} />
            </button>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
            >
              <div className="w-14 h-14 bg-accent/10 rounded-2xl flex items-center justify-center mb-6">
                <current.icon size={24} className="text-accent" strokeWidth={1.8} />
              </div>
              <h2 className="text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100 mb-2">
                {current.title}
              </h2>
              <p className="text-sm text-stone-500 dark:text-stone-400 leading-relaxed">
                {current.desc}
              </p>
            </motion.div>
          </AnimatePresence>

          <div className="flex items-center justify-between mt-8">
            <button
              onClick={skip}
              className="text-sm text-stone-400 hover:text-stone-600 dark:hover:text-stone-300 transition-colors"
            >
              Пропустить
            </button>
            <button
              onClick={next}
              className="flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-accent rounded-xl hover:bg-accent-hover active:scale-[0.98] transition-all"
            >
              {step < STEPS.length - 1 ? 'Далее' : 'Начать работу'}
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </motion.div>
    </>
  )
}
