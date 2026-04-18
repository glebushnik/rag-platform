import { motion, AnimatePresence } from 'framer-motion'
import { type ReactNode } from 'react'

const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.35, ease: [0.32, 0.72, 0, 1] } },
  exit: { opacity: 0, transition: { duration: 0.2, ease: [0.32, 0.72, 0, 1] } },
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton-shimmer rounded-lg ${className}`} />
}

export function CardSkeleton() {
  return (
    <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-6 w-16 rounded-full" />
      </div>
      <Skeleton className="h-8 w-20" />
      <Skeleton className="h-3 w-32" />
    </div>
  )
}

export function TableRowSkeleton({ cols = 6 }: { cols?: number }) {
  return (
    <tr className="border-b border-stone-100">
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="px-5 py-4">
          <Skeleton className={`h-4 ${i === 0 ? 'w-40' : 'w-20'}`} />
        </td>
      ))}
    </tr>
  )
}

export function ListItemSkeleton() {
  return (
    <div className="flex items-center justify-between py-3">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-5 w-16 rounded-full" />
    </div>
  )
}

/**
 * Crossfade wrapper: smoothly transitions between loading skeleton and content.
 * Pass `isLoading` + `skeleton` (loading state JSX) + `children` (loaded content).
 */
export function PageFade({
  isLoading,
  skeleton,
  children,
}: {
  isLoading: boolean
  skeleton: ReactNode
  children: ReactNode
}) {
  return (
    <AnimatePresence mode="wait">
      {isLoading ? (
        <motion.div key="skeleton" {...fade}>
          {skeleton}
        </motion.div>
      ) : (
        <motion.div key="content" {...fade}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
