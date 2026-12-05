import { beforeEach, describe, expect, it, vi } from 'vitest'

import api from './client'
import {
  assignTask,
  createTaskDependency,
  deleteTaskDependency,
  getTaskById,
  getTaskDependencies,
  getTaskHistory,
  getTasks,
  transitionTask,
  createJourney,
  getJourneyById,
  getJourneys,
  updateTaskDetails,
} from './taskService'

vi.mock('./client', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}))

const task = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  journey: '650e8400-e29b-41d4-a716-446655440000',
  activity_template: 3,
  title: 'Complete employee orientation',
  description: 'Review onboarding materials',
  status: 'PENDING',
  priority: 'HIGH',
  assigned_to: 12,
  due_date: '2026-12-01',
  started_at: null,
  completed_at: null,
  created_at: '2026-11-20T10:00:00Z',
  updated_at: '2026-11-20T10:00:00Z',
}

describe('taskService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('fetches tasks with default pagination', async () => {
    const responseData = {
      count: 1,
      next: null,
      previous: null,
      results: [task],
    }

    vi.mocked(api.get).mockResolvedValue({
      data: responseData,
    } as never)

    const result = await getTasks()

    expect(api.get).toHaveBeenCalledWith(
      '/employees/onboarding/tasks/',
      {
        params: {
          page: 1,
          page_size: 20,
        },
      },
    )

    expect(result).toEqual(responseData)
  })

  it('fetches a task by UUID', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: task,
    } as never)

    const result = await getTaskById(task.id)

    expect(api.get).toHaveBeenCalledWith(
      `/employees/onboarding/tasks/${task.id}/`,
    )

    expect(result).toEqual(task)
  })

  it('sends custom pagination and filters', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        count: 0,
        next: null,
        previous: null,
        results: [],
      },
    } as never)

    await getTasks({
      page: 2,
      page_size: 10,
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      assigned_to: 12,
    })

    expect(api.get).toHaveBeenCalledWith(
      '/employees/onboarding/tasks/',
      {
        params: {
          page: 2,
          page_size: 10,
          status: 'IN_PROGRESS',
          priority: 'HIGH',
          assigned_to: 12,
        },
      },
    )
  })

  it('assigns a task to a user', async () => {
    vi.mocked(api.post).mockResolvedValue({
      data: task,
    } as never)

    const result = await assignTask(task.id, 15)

    expect(api.post).toHaveBeenCalledWith(
      `/employees/onboarding/tasks/${task.id}/assign/`,
      {
        assigned_to_id: 15,
      },
    )

    expect(result).toEqual(task)
  })

  it('transitions a task to a new status', async () => {
    const updatedTask = {
      ...task,
      status: 'IN_PROGRESS',
    }

    vi.mocked(api.post).mockResolvedValue({
      data: updatedTask,
    } as never)

    const result = await transitionTask(
      task.id,
      'IN_PROGRESS',
    )

    expect(api.post).toHaveBeenCalledWith(
      `/employees/onboarding/tasks/${task.id}/transition/`,
      {
        target_status: 'IN_PROGRESS',
      },
    )

    expect(result).toEqual(updatedTask)
  })

  it('fetches task history', async () => {
    const history = {
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          id: 'history-1',
          journey: task.journey,
          task: task.id,
          actor: 12,
          actor_name: 'John Doe',
          event_type: 'TASK_ASSIGNED',
          outcome: 'SUCCESS',
          details: {},
          correlation_id: null,
          created_at: '2026-11-20T10:00:00Z',
        },
      ],
    }

    vi.mocked(api.get).mockResolvedValue({
      data: history,
    } as never)

    const result = await getTaskHistory(task.id)

    expect(api.get).toHaveBeenCalledWith(
      '/employees/onboarding/history/',
      {
        params: {
          task: task.id,
          page: 1,
          page_size: 100,
        },
      },
    )

    expect(result).toEqual(history)
  })

  it('fetches and deduplicates task dependencies', async () => {
    const dependency = {
      id: 'dependency-1',
      prerequisite_task: 'prerequisite-id',
      dependent_task: task.id,
      prerequisite_title: 'Read employee handbook',
      dependent_title: task.title,
      created_at: '2026-11-20T10:00:00Z',
    }

    vi.mocked(api.get)
      .mockResolvedValueOnce({
        data: {
          count: 1,
          next: null,
          previous: null,
          results: [dependency],
        },
      } as never)
      .mockResolvedValueOnce({
        data: {
          count: 1,
          next: null,
          previous: null,
          results: [dependency],
        },
      } as never)

    const result = await getTaskDependencies(task.id)

    expect(api.get).toHaveBeenNthCalledWith(
      1,
      '/employees/onboarding/dependencies/',
      {
        params: {
          dependent_task: task.id,
          page_size: 100,
        },
      },
    )

    expect(api.get).toHaveBeenNthCalledWith(
      2,
      '/employees/onboarding/dependencies/',
      {
        params: {
          prerequisite_task: task.id,
          page_size: 100,
        },
      },
    )

    expect(result).toEqual([dependency])
  })

  it('creates a task dependency', async () => {
    const dependency = {
      id: 'dependency-2',
      prerequisite_task: 'prerequisite-id',
      dependent_task: task.id,
      prerequisite_title: 'Read employee handbook',
      dependent_title: task.title,
      created_at: '2026-11-20T10:00:00Z',
    }

    vi.mocked(api.post).mockResolvedValue({
      data: dependency,
    } as never)

    const result = await createTaskDependency(
      'prerequisite-id',
      task.id,
    )

    expect(api.post).toHaveBeenCalledWith(
      '/employees/onboarding/dependencies/',
      {
        prerequisite_task: 'prerequisite-id',
        dependent_task: task.id,
      },
    )

    expect(result).toEqual(dependency)
  })

  it('deletes a task dependency', async () => {
    vi.mocked(api.delete).mockResolvedValue({
      data: null,
    } as never)

    await deleteTaskDependency('dependency-1')

    expect(api.delete).toHaveBeenCalledWith(
      '/employees/onboarding/dependencies/dependency-1/',
    )
  })


  const journey = {
    id: '750e8400-e29b-41d4-a716-446655440000',
    employee: 12,
    employee_name: 'Alex Brown',
    template: '850e8400-e29b-41d4-a716-446655440000',
    template_name: 'New Employee Onboarding',
    template_version: 1,
    status: 'IN_PROGRESS',
    started_at: '2026-11-20T10:00:00Z',
    target_completion_date: '2026-12-20',
    completed_at: null,
    created_by: 1,
    created_at: '2026-11-20T10:00:00Z',
    updated_at: '2026-11-20T10:00:00Z',
  }

  it('fetches journeys with default pagination', async () => {
    const responseData = {
      count: 1,
      next: null,
      previous: null,
      results: [journey],
    }

    vi.mocked(api.get).mockResolvedValue({
      data: responseData,
    } as never)

    const result = await getJourneys()

    expect(api.get).toHaveBeenCalledWith(
      '/employees/onboarding/journeys/',
      {
        params: {
          page: 1,
          page_size: 20,
        },
      },
    )

    expect(result).toEqual(responseData)
  })

  it('fetches journeys with employee filter and ordering', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        count: 1,
        next: null,
        previous: null,
        results: [journey],
      },
    } as never)

    await getJourneys({
      employee: 12,
      ordering: 'target_completion_date',
      page: 2,
      page_size: 10,
    })

    expect(api.get).toHaveBeenCalledWith(
      '/employees/onboarding/journeys/',
      {
        params: {
          employee: 12,
          ordering: 'target_completion_date',
          page: 2,
          page_size: 10,
        },
      },
    )
  })

  it('fetches a journey by UUID', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: journey,
    } as never)

    const result = await getJourneyById(journey.id)

    expect(api.get).toHaveBeenCalledWith(
      `/employees/onboarding/journeys/${journey.id}/`,
    )

    expect(result).toEqual(journey)
  })

  it('creates an onboarding journey', async () => {
    const payload = {
      employee_id: 12,
      template_id: journey.template,
      target_completion_date: '2026-12-20',
    }

    vi.mocked(api.post).mockResolvedValue({
      data: journey,
    } as never)

    const result = await createJourney(payload)

    expect(api.post).toHaveBeenCalledWith(
      '/employees/onboarding/journeys/',
      payload,
    )

    expect(result).toEqual(journey)
  })

  it('updates task priority', async () => {
    const updatedTask = { ...task, priority: 'URGENT' }

    vi.mocked(api.patch).mockResolvedValue({
      data: updatedTask,
    })

    const result = await updateTaskDetails(task.id, {
      priority: 'URGENT',
    })

    expect(api.patch).toHaveBeenCalledWith(
      `/employees/onboarding/tasks/${task.id}/update-details/`,
      { priority: 'URGENT' },
    )
    expect(result).toEqual(updatedTask)
  })

  it('updates task due date', async () => {
    const updatedTask = { ...task, due_date: '2026-12-15' }

    vi.mocked(api.patch).mockResolvedValue({
      data: updatedTask,
    })

    const result = await updateTaskDetails(task.id, {
      due_date: '2026-12-15',
    })

    expect(api.patch).toHaveBeenCalledWith(
      `/employees/onboarding/tasks/${task.id}/update-details/`,
      { due_date: '2026-12-15' },
    )
    expect(result).toEqual(updatedTask)
  })

  it('allows clearing task due date', async () => {
    const updatedTask = { ...task, due_date: null }

    vi.mocked(api.patch).mockResolvedValue({
      data: updatedTask,
    })

    const result = await updateTaskDetails(task.id, {
      due_date: null,
    })

    expect(api.patch).toHaveBeenCalledWith(
      `/employees/onboarding/tasks/${task.id}/update-details/`,
      { due_date: null },
    )
    expect(result.due_date).toBeNull()
  })
})
