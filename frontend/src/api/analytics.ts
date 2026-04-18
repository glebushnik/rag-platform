import api from './client'

export interface AnalyticsData {
  total_courses: number
  total_sources: number
  courses_by_status: Record<string, number>
  sources_by_type: Record<string, number>
  courses_per_month: Array<{ month: string; count: number }>
  avg_modules_per_course: number
  community_likes: number
  community_views: number
}

export const analyticsApi = {
  get: () => api.get<AnalyticsData>('/analytics').then(r => r.data),
}
