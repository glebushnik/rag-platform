import api from './client'

export interface PublicCourse {
  id: string
  course_id: string
  title: string
  topic: string
  author_name: string
  author_id: string
  likes: number
  views: number
  modules_count: number
  tags: string[]
  published_at: string
  is_liked: boolean
}

export const communityApi = {
  list: (params?: { search?: string; tag?: string; sort?: string }) =>
    api.get<PublicCourse[]>('/community/courses', { params }).then(r => r.data),

  publish: (courseId: string, tags?: string[]) =>
    api.post('/community/courses', { course_id: courseId, tags }).then(r => r.data),

  unpublish: (courseId: string) =>
    api.delete(`/community/courses/${courseId}`),

  like: (courseId: string) =>
    api.post(`/community/courses/${courseId}/like`).then(r => r.data),

  unlike: (courseId: string) =>
    api.delete(`/community/courses/${courseId}/like`),
}
