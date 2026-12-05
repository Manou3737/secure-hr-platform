
import api from './client'
import type { PaginatedResponse } from './employeeService'
import type { OnboardingJourney } from './journeyService'

export type TemplateStatus = 'DRAFT' | 'PUBLISHED' | 'RETIRED'

export type ActivityType =
  | 'TASK'
  | 'DOCUMENT'
  | 'TRAINING'
  | 'ACKNOWLEDGMENT'

export interface OnboardingActivity {
  id: string
  phase: string
  name: string
  description: string
  activity_type: ActivityType
  order: number
  is_required: boolean
  default_due_days: number
}

export interface OnboardingPhase {
  id: string
  template: string
  name: string
  description: string
  order: number
  activities?: OnboardingActivity[]
}

export interface OnboardingTemplate {
  id: string
  name: string
  description: string
  version: number
  status: TemplateStatus
  published_at: string | null
  created_at: string
  updated_at?: string
  phase_count?: number
  phases?: OnboardingPhase[]
}

export interface TemplateInput {
  name: string
  description: string
}

export interface PhaseInput {
  template: string
  name: string
  description: string
  order: number
}

export interface ActivityInput {
  phase: string
  name: string
  description: string
  activity_type: ActivityType
  order: number
  is_required: boolean
  default_due_days: number
}

export interface StartJourneyInput {
  employee_id: number
  template_id: string
  target_completion_date?: string | null
}

interface ListParams {
  page?: number
  page_size?: number
  ordering?: string
}

export async function getTemplates(
  params: ListParams & {
    status?: TemplateStatus
    search?: string
  } = {},
): Promise<PaginatedResponse<OnboardingTemplate>> {
  const response = await api.get<PaginatedResponse<OnboardingTemplate>>(
    '/employees/onboarding/templates/',
    { params: { page: 1, page_size: 20, ...params } },
  )
  return response.data
}

export async function getTemplateById(
  id: string,
): Promise<OnboardingTemplate> {
  const response = await api.get<OnboardingTemplate>(
    `/employees/onboarding/templates/${id}/`,
  )
  return response.data
}

export async function createTemplate(
  data: TemplateInput,
): Promise<OnboardingTemplate> {
  const response = await api.post<OnboardingTemplate>(
    '/employees/onboarding/templates/',
    data,
  )
  return response.data
}

export async function updateTemplate(
  id: string,
  data: Partial<TemplateInput>,
): Promise<OnboardingTemplate> {
  const response = await api.patch<OnboardingTemplate>(
    `/employees/onboarding/templates/${id}/`,
    data,
  )
  return response.data
}

export async function deleteTemplate(id: string): Promise<void> {
  await api.delete(`/employees/onboarding/templates/${id}/`)
}

export async function publishTemplate(
  id: string,
): Promise<OnboardingTemplate> {
  const response = await api.post<OnboardingTemplate>(
    `/employees/onboarding/templates/${id}/publish/`,
  )
  return response.data
}

export async function getPhases(
  params: ListParams & { template?: string } = {},
): Promise<PaginatedResponse<OnboardingPhase>> {
  const response = await api.get<PaginatedResponse<OnboardingPhase>>(
    '/employees/onboarding/phases/',
    { params: { page: 1, page_size: 20, ...params } },
  )
  return response.data
}

export async function createPhase(
  data: PhaseInput,
): Promise<OnboardingPhase> {
  const response = await api.post<OnboardingPhase>(
    '/employees/onboarding/phases/',
    data,
  )
  return response.data
}

export async function updatePhase(
  id: string,
  data: Partial<PhaseInput>,
): Promise<OnboardingPhase> {
  const response = await api.patch<OnboardingPhase>(
    `/employees/onboarding/phases/${id}/`,
    data,
  )
  return response.data
}

export async function deletePhase(id: string): Promise<void> {
  await api.delete(`/employees/onboarding/phases/${id}/`)
}

export async function getActivities(
  params: ListParams & {
    phase?: string
    activity_type?: ActivityType
    is_required?: boolean
  } = {},
): Promise<PaginatedResponse<OnboardingActivity>> {
  const response = await api.get<PaginatedResponse<OnboardingActivity>>(
    '/employees/onboarding/activities/',
    { params: { page: 1, page_size: 20, ...params } },
  )
  return response.data
}

export async function createActivity(
  data: ActivityInput,
): Promise<OnboardingActivity> {
  const response = await api.post<OnboardingActivity>(
    '/employees/onboarding/activities/',
    data,
  )
  return response.data
}

export async function updateActivity(
  id: string,
  data: Partial<ActivityInput>,
): Promise<OnboardingActivity> {
  const response = await api.patch<OnboardingActivity>(
    `/employees/onboarding/activities/${id}/`,
    data,
  )
  return response.data
}

export async function deleteActivity(id: string): Promise<void> {
  await api.delete(`/employees/onboarding/activities/${id}/`)
}

export async function startJourney(
  data: StartJourneyInput,
): Promise<OnboardingJourney> {
  const response = await api.post<OnboardingJourney>(
    '/employees/onboarding/journeys/',
    data,
  )
  return response.data
}

export async function getJourneyById(
  id: string,
): Promise<OnboardingJourney> {
  const response = await api.get<OnboardingJourney>(
    `/employees/onboarding/journeys/${id}/`,
  )
  return response.data
}
