
import api from './client'
import type { PaginatedResponse } from './employeeService'

export type JourneyStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'SUSPENDED'
  | 'COMPLETED'
  | 'CANCELLED'

export interface OnboardingJourney {
  id: string
  employee: number
  template: number
  template_version: number
  status: JourneyStatus
  started_at: string | null
  target_completion_date: string | null
  completed_at: string | null
  created_by: number
  created_at: string
  updated_at: string
}

export interface JourneyListParams {
  employee?: number
  page?: number
  page_size?: number
  ordering?: string
}

export async function getJourneys(
  params: JourneyListParams = {},
): Promise<PaginatedResponse<OnboardingJourney>> {
  const response = await api.get<
    PaginatedResponse<OnboardingJourney>
  >('/employees/onboarding/journeys/', {
    params: {
      ...params,
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
    },
  })

  return response.data
}
