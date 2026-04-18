import api from './client'

export interface Profile {
  id: string
  email: string
  name: string | null
  role: string
  emailVerified?: boolean
  created_at: string
}

export const profileApi = {
  get: () => api.get<Profile>('/auth/profile').then(r => r.data),
  update: (data: { name?: string }) =>
    api.put<Profile>('/auth/profile', data).then(r => r.data),
  changePassword: (data: { current_password: string; new_password: string }) =>
    api.post('/auth/change-password', {
      currentPassword: data.current_password,
      newPassword: data.new_password,
    }).then(r => r.data),
  resendVerification: (email: string) =>
    api.post('/email/resend-verification', { email }).then(r => r.data),
}
