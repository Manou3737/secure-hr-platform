import api from './client'
import type { PaginatedResponse } from './employeeService'

export type TaskStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'BLOCKED'
  | 'COMPLETED'
  | 'CANCELLED'

export type TaskPriority =
  | 'LOW'
  | 'MEDIUM'
  | 'HIGH'
  | 'URGENT'

export interface OnboardingTask {
  id: string
  journey: string
  activity_template: number
  title: string
  description: string
  status: TaskStatus
  priority: TaskPriority
  assigned_to: number | null
  assigned_to_name?: string | null
  due_date: string | null
  started_at: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
}

export interface TaskFilters {
  status?: TaskStatus
  priority?: TaskPriority
  assigned_to?: number
  journey?: string
  ordering?: string
}

export interface TaskListParams extends TaskFilters {
  page?: number
  page_size?: number
}

export interface UpdateTaskDetailsPayload {
  priority?: TaskPriority
  due_date?: string | null
}

export async function updateTaskDetails(
  id: string,
  changes: UpdateTaskDetailsPayload,
): Promise<OnboardingTask> {
  const response = await api.patch<OnboardingTask>(
    `/employees/onboarding/tasks/${id}/update-details/`,
    changes,
  )

  return response.data
}

export interface TaskDependency {
  id: string
  prerequisite_task: string
  dependent_task: string
  prerequisite_title: string
  dependent_title: string
  created_at: string
}

export interface WorkflowExecutionLog {
  id: string
  journey: string | null
  task: string | null
  actor: number | null
  actor_name: string | null
  event_type: string
  outcome: 'SUCCESS' | 'FAILURE' | 'DENIED'
  details: Record<string, unknown>
  correlation_id: string | null
  created_at: string
}

export async function getTasks(
  params: TaskListParams = {},
): Promise<PaginatedResponse<OnboardingTask>> {
  const response = await api.get<PaginatedResponse<OnboardingTask>>(
    '/employees/onboarding/tasks/',
    {
      params: {
        ...params,
        page: params.page ?? 1,
        page_size: params.page_size ?? 20,
      },
    },
  )

  return response.data
}

export async function getTaskById(
  id: string,
): Promise<OnboardingTask> {
  const response = await api.get<OnboardingTask>(
    `/employees/onboarding/tasks/${id}/`,
  )

  return response.data
}

export async function assignTask(
  id: string,
  assignedToId: number,
): Promise<OnboardingTask> {
  const response = await api.post<OnboardingTask>(
    `/employees/onboarding/tasks/${id}/assign/`,
    { assigned_to_id: assignedToId },
  )

  return response.data
}

export async function transitionTask(
  id: string,
  targetStatus: TaskStatus,
): Promise<OnboardingTask> {
  const response = await api.post<OnboardingTask>(
    `/employees/onboarding/tasks/${id}/transition/`,
    { target_status: targetStatus },
  )

  return response.data
}

export async function getTaskHistory(
  taskId: string,
): Promise<PaginatedResponse<WorkflowExecutionLog>> {
  const response = await api.get<
    PaginatedResponse<WorkflowExecutionLog>
  >('/employees/onboarding/history/', {
    params: {
      task: taskId,
      page: 1,
      page_size: 100,
    },
  })

  return response.data
}

export async function getTaskDependencies(
  taskId: string,
): Promise<TaskDependency[]> {
  const [prerequisites, dependents] = await Promise.all([
    api.get<PaginatedResponse<TaskDependency>>(
      '/employees/onboarding/dependencies/',
      {
        params: {
          dependent_task: taskId,
          page_size: 100,
        },
      },
    ),
    api.get<PaginatedResponse<TaskDependency>>(
      '/employees/onboarding/dependencies/',
      {
        params: {
          prerequisite_task: taskId,
          page_size: 100,
        },
      },
    ),
  ])

  const dependencies = [
    ...prerequisites.data.results,
    ...dependents.data.results,
  ]

  return Array.from(
    new Map(
      dependencies.map((dependency) => [
        dependency.id,
        dependency,
      ]),
    ).values(),
  )
}

export async function createTaskDependency(
  prerequisiteTaskId: string,
  dependentTaskId: string,
): Promise<TaskDependency> {
  const response = await api.post<TaskDependency>(
    '/employees/onboarding/dependencies/',
    {
      prerequisite_task: prerequisiteTaskId,
      dependent_task: dependentTaskId,
    },
  )

  return response.data
}

export async function deleteTaskDependency(
  dependencyId: string,
): Promise<void> {
  await api.delete(
    `/employees/onboarding/dependencies/${dependencyId}/`,
  )
}


export type JourneyStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'SUSPENDED'
  | 'COMPLETED'
  | 'CANCELLED'

export interface OnboardingJourney {
  id: string
  employee: number
  employee_name: string
  template: string
  template_name: string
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
  ordering?: string
  page?: number
  page_size?: number
}

export interface CreateJourneyPayload {
  employee_id: number
  template_id: string
  target_completion_date?: string | null
}

export async function getJourneys(
  params: JourneyListParams = {},
): Promise<PaginatedResponse<OnboardingJourney>> {
  const response = await api.get<PaginatedResponse<OnboardingJourney>>(
    '/employees/onboarding/journeys/',
    {
      params: {
        ...params,
        page: params.page ?? 1,
        page_size: params.page_size ?? 20,
      },
    },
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

export async function createJourney(
  payload: CreateJourneyPayload,
): Promise<OnboardingJourney> {
  const response = await api.post<OnboardingJourney>(
    '/employees/onboarding/journeys/',
    payload,
  )

  return response.data
}
