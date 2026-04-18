import { create } from 'zustand'

export interface Notification {
  id: string
  title: string
  message: string
  type: 'info' | 'success' | 'warning' | 'error'
  read: boolean
  created_at: string
}

interface NotificationsState {
  items: Notification[]
  setItems: (items: Notification[]) => void
  markRead: (id: string) => void
  markAllRead: () => void
}

export const useNotificationsStore = create<NotificationsState>()((set) => ({
  items: [],
  setItems: (items) => set({ items }),
  markRead: (id) => set(s => ({
    items: s.items.map(n => n.id === id ? { ...n, read: true } : n),
  })),
  markAllRead: () => set(s => ({
    items: s.items.map(n => ({ ...n, read: true })),
  })),
}))
