import api from './client'
import { Notification } from '../store/notifications'

export const notificationsApi = {
  list: () => api.get<Notification[]>('/notifications').then(r => r.data),
  markRead: (id: string) => api.put(`/notifications/${id}/read`).then(r => r.data),
  markAllRead: () => api.put('/notifications/read-all').then(r => r.data),
}
