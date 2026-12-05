import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor  } from '@testing-library/react'
import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import {
  MemoryRouter,
  Routes,
  Route,
} from 'react-router-dom'

import TaskDetailPage from './TaskDetailPage'

import { useAuth } from '../auth/useAuth'
import { getEmployees } from '../api/employeeService'

import {
  getTaskById,
  getTaskHistory,
  getTaskDependencies,
  getTasks,
  assignTask,
  transitionTask,
  createTaskDependency,
  deleteTaskDependency,
  updateTaskDetails,
} from '../api/taskService'

vi.mock('../auth/useAuth', () => ({
  useAuth: vi.fn(),
}))

vi.mock('../api/employeeService', () => ({
  getEmployees: vi.fn(),
}))

vi.mock('../api/taskService', () => ({
  getTaskById: vi.fn(),
  getTaskHistory: vi.fn(),
  getTaskDependencies: vi.fn(),
  getTasks: vi.fn(),
  assignTask: vi.fn(),
  createTaskDependency: vi.fn(),
  deleteTaskDependency: vi.fn(),
  transitionTask: vi.fn(),
  updateTaskDetails: vi.fn(),
}))

const taskId = '550e8400-e29b-41d4-a716-446655440000'

const mockTask = {
  id: taskId,
  journey: '650e8400-e29b-41d4-a716-446655440000',
  activity_template: 3,
  title: 'Complete employee orientation',
  description: 'Review onboarding materials',
  status: 'PENDING' as const,
  priority: 'HIGH' as const,
  assigned_to: 12,
  assigned_to_name: 'Jane Smith',
  due_date: '2026-12-01',
  started_at: null,
  completed_at: null,
  created_at: '2026-11-20T10:00:00Z',
  updated_at: '2026-11-20T10:00:00Z',
}

const mockHistory = {
  count: 1,
  next: null,
  previous: null,
  results: [
    {
      id: 'history-1',
      journey: mockTask.journey,
      task: taskId,
      actor: 12,
      actor_name: 'Jane Smith',
      event_type: 'STATUS_CHANGED',
      outcome: 'SUCCESS' as const,
      details: { from: 'PENDING', to: 'IN_PROGRESS' },
      correlation_id: 'test-correlation-id',
      created_at: '2026-11-21T10:00:00Z',
    },
  ],
}

const mockDependencies = [
  {
    id: 'dependency-1',
    prerequisite_task: '750e8400-e29b-41d4-a716-446655440000',
    dependent_task: taskId,
    prerequisite_title: 'Sign employment contract',
    dependent_title: 'Complete employee orientation',
    created_at: '2026-11-20T10:00:00Z',
  },
  {
    id: 'dependency-2',
    prerequisite_task: taskId,
    dependent_task: '850e8400-e29b-41d4-a716-446655440000',
    prerequisite_title: 'Complete employee orientation',
    dependent_title: 'Complete security training',
    created_at: '2026-11-20T10:00:00Z',
  },
]

function renderTaskDetail(path = `/tasks/${taskId}`) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/tasks/:id" element={<TaskDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('TaskDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    vi.mocked(getTaskHistory).mockResolvedValue(mockHistory)
    vi.mocked(getTaskDependencies).mockResolvedValue(mockDependencies)

    vi.mocked(useAuth).mockReturnValue({
      user: { role: 'EMPLOYEE' },
    } as ReturnType<typeof useAuth>)

    vi.mocked(getEmployees).mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    })

    vi.mocked(getTasks).mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    })
  })

  it('displays task details returned by the API', async () => {
    vi.mocked(getTaskById).mockResolvedValue(mockTask)

    renderTaskDetail()

    expect(
      await screen.findByRole('heading', { name: 'Task details' }),
    ).toBeInTheDocument()

    expect(screen.getByText('Complete employee orientation')).toBeInTheDocument()
    expect(screen.getByText('Review onboarding materials')).toBeInTheDocument()
    expect(screen.getByText('Pending')).toBeInTheDocument()
    expect(screen.getByText('High')).toBeInTheDocument()
    expect(screen.getByText('Jane Smith')).toBeInTheDocument()
    expect(screen.getByText('2026-12-01')).toBeInTheDocument()

    expect(getTaskById).toHaveBeenCalledWith(taskId)

    expect(
      await screen.findByText('Sign employment contract'),
    ).toBeInTheDocument()

    expect(
      await screen.findByText('Complete employee orientation'),
    ).toBeInTheDocument()

    expect(
      await screen.findByText('Status Changed'),
    ).toBeInTheDocument()

    expect(
      await screen.findByText(/Outcome:\s*Success/),
    ).toBeInTheDocument()

    expect(
      await screen.findByText('Actor: Jane Smith'),
    ).toBeInTheDocument()

    expect(getTaskHistory).toHaveBeenCalledWith(taskId)
    expect(getTaskDependencies).toHaveBeenCalledWith(taskId)
  })

  it('does not call the API when the task ID is invalid', () => {
    renderTaskDetail('/tasks/not-a-valid-uuid')

    expect(screen.getByText('Invalid task ID.')).toBeInTheDocument()
    expect(getTaskById).not.toHaveBeenCalled()
  })

  it('displays a loading state while the API request is pending', () => {
    vi.mocked(getTaskById).mockImplementation(
      () => new Promise(() => {}),
    )

    renderTaskDetail()

    expect(screen.getByText('Loading task details...')).toBeInTheDocument()
  })

  it('displays a safe error when the API request fails', async () => {
    vi.mocked(getTaskById).mockRejectedValue(
      new Error('Sensitive backend error details'),
    )

    renderTaskDetail()

    expect(
      await screen.findByText(
        'Unable to load this task. It may not exist or you may not have permission to view it.',
      ),
    ).toBeInTheDocument()

    expect(
      screen.queryByText('Sensitive backend error details'),
    ).not.toBeInTheDocument()

    expect(
      screen.getByRole('button', { name: 'Retry' }),
    ).toBeInTheDocument()
  })

  it('provides a link back to the tasks list', async () => {
    vi.mocked(getTaskById).mockResolvedValue(mockTask)

    renderTaskDetail()

    expect(
      await screen.findByRole('link', { name: /back to tasks/i }),
    ).toHaveAttribute('href', '/tasks')
  })

  it('displays an empty state when no dependencies exist', async () => {
    vi.mocked(getTaskById).mockResolvedValue(mockTask)
    vi.mocked(getTaskDependencies).mockResolvedValue([])

    renderTaskDetail()

    expect(
      await screen.findByText('No prerequisite tasks.'),
    ).toBeInTheDocument()

    expect(screen.getByText('No dependent tasks.')).toBeInTheDocument()
  })

  it('displays an empty state when no workflow history exists', async () => {
    vi.mocked(getTaskById).mockResolvedValue(mockTask)
    vi.mocked(getTaskHistory).mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    })

    renderTaskDetail()

    expect(
      await screen.findByText('No workflow history available.'),
    ).toBeInTheDocument()
  })

  it('displays safe errors when history and dependencies fail', async () => {
    vi.mocked(getTaskById).mockResolvedValue(mockTask)
    vi.mocked(getTaskHistory).mockRejectedValue(
      new Error('Sensitive history error'),
    )
    vi.mocked(getTaskDependencies).mockRejectedValue(
      new Error('Sensitive dependency error'),
    )

    renderTaskDetail()

    expect(
      await screen.findByText('Unable to load workflow history.'),
    ).toBeInTheDocument()

    expect(
      screen.getByText('Unable to load task dependencies.'),
    ).toBeInTheDocument()

    expect(
      screen.queryByText('Sensitive history error'),
    ).not.toBeInTheDocument()
  })

  it('allows HR admins to assign a task to an employee', async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: { role: 'HR_ADMIN' },
    } as ReturnType<typeof useAuth>)

    vi.mocked(getTaskById).mockResolvedValue(mockTask)

    vi.mocked(getEmployees).mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          id: 15,
          user: 15,
          user_name: 'Alex Brown',
          user_email: 'alex@example.com',
        },
      ],
    } as Awaited<ReturnType<typeof getEmployees>>)

    vi.mocked(assignTask).mockResolvedValue(mockTask)

    renderTaskDetail()

    await screen.findByRole('option', { name: 'Alex Brown' })

    fireEvent.change(
      screen.getByLabelText('Assign task'),
      { target: { value: '15' } },
    )

    fireEvent.click(screen.getByRole('button', { name: 'Assign' }))

    await waitFor(() => {
      expect(assignTask).toHaveBeenCalledWith(taskId, 15)
    })
  })


  it('allows HR admins to add a prerequisite dependency', async () => {
    const candidateTask = {
      ...mockTask,
      id: '990e8400-e29b-41d4-a716-446655440000',
      title: 'Complete security training',
    }

    vi.mocked(useAuth).mockReturnValue({
      user: { role: 'HR_ADMIN' },
    } as ReturnType<typeof useAuth>)

    vi.mocked(getTaskById).mockResolvedValue(mockTask)

    vi.mocked(getTasks).mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [candidateTask],
    })

    vi.mocked(createTaskDependency).mockResolvedValue(
      mockDependencies[0],
    )

    renderTaskDetail()

    await screen.findByRole('option', {
      name: 'Complete security training',
    })

    fireEvent.change(
      screen.getByLabelText('Prerequisite task'),
      { target: { value: candidateTask.id } },
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Add dependency' }),
    )

    await waitFor(() => {
      expect(createTaskDependency).toHaveBeenCalledWith(
        candidateTask.id,
        taskId,
      )
    })
  })


  it('allows HR admins to remove a dependency', async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: { role: 'HR_ADMIN' },
    } as ReturnType<typeof useAuth>)

    vi.mocked(getTaskById).mockResolvedValue(mockTask)
    vi.mocked(deleteTaskDependency).mockResolvedValue(undefined)

    renderTaskDetail()

    const removeButtons = await screen.findAllByRole('button', {
      name: 'Remove',
    })

    fireEvent.click(removeButtons[0])

    await waitFor(() => {
      expect(deleteTaskDependency).toHaveBeenCalledWith('dependency-1')
    })
  })

  it('allows HR admins to start a pending task', async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: { role: 'HR_ADMIN' },
    } as ReturnType<typeof useAuth>)

    vi.mocked(getTaskById).mockResolvedValue(mockTask)
    vi.mocked(transitionTask).mockResolvedValue({
      ...mockTask,
      status: 'IN_PROGRESS',
    })

    renderTaskDetail()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Start task' }),
    )

    await waitFor(() => {
      expect(transitionTask).toHaveBeenCalledWith(
        taskId,
        'IN_PROGRESS',
      )
    })
  })

  it('allows HR admins to complete an in-progress task', async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: { role: 'HR_ADMIN' },
    } as ReturnType<typeof useAuth>)

    vi.mocked(getTaskById).mockResolvedValue({
      ...mockTask,
      status: 'IN_PROGRESS',
    })

    vi.mocked(transitionTask).mockResolvedValue({
      ...mockTask,
      status: 'COMPLETED',
    })

    renderTaskDetail()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Complete task' }),
    )

    await waitFor(() => {
      expect(transitionTask).toHaveBeenCalledWith(
        taskId,
        'COMPLETED',
      )
    })
  })

  it('does not display status transition controls to employees', async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: { role: 'EMPLOYEE' },
    } as ReturnType<typeof useAuth>)

    vi.mocked(getTaskById).mockResolvedValue(mockTask)

    renderTaskDetail()

    await screen.findByRole('heading', { name: 'Task details' })

    expect(
      screen.queryByRole('button', { name: 'Start task' }),
    ).not.toBeInTheDocument()

    expect(
      screen.queryByRole('button', { name: 'Cancel task' }),
    ).not.toBeInTheDocument()
  })

  it('allows HR admins to cancel a pending task', async () => {
  vi.mocked(useAuth).mockReturnValue({
    user: { role: 'HR_ADMIN' },
  } as ReturnType<typeof useAuth>)

  vi.mocked(getTaskById).mockResolvedValue(mockTask)
  vi.mocked(transitionTask).mockResolvedValue({
    ...mockTask,
    status: 'CANCELLED',
  })

  renderTaskDetail()

  fireEvent.click(
    await screen.findByRole('button', { name: 'Cancel task' }),
  )

  await waitFor(() => {
    expect(transitionTask).toHaveBeenCalledWith(taskId, 'CANCELLED')
  })
})

  it('allows HR admins to reopen a blocked task', async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: { role: 'HR_ADMIN' },
    } as ReturnType<typeof useAuth>)

    vi.mocked(getTaskById).mockResolvedValue({
      ...mockTask,
      status: 'BLOCKED',
    })

    vi.mocked(transitionTask).mockResolvedValue({
      ...mockTask,
      status: 'PENDING',
    })

    renderTaskDetail()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Reopen task' }),
    )

    await waitFor(() => {
      expect(transitionTask).toHaveBeenCalledWith(taskId, 'PENDING')
    })
  })

  it('displays an error when a status transition fails', async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: { role: 'HR_ADMIN' },
    } as ReturnType<typeof useAuth>)

    vi.mocked(getTaskById).mockResolvedValue(mockTask)
    vi.mocked(transitionTask).mockRejectedValue(
      new Error('Prerequisites are not completed'),
    )

    renderTaskDetail()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Start task' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to change task status',
    )
  })

  it('does not allow employees to manage task assignments or dependencies', async () => {
    vi.mocked(getTaskById).mockResolvedValue(mockTask)

    vi.mocked(useAuth).mockReturnValue({
      user: { role: 'EMPLOYEE' },
    } as ReturnType<typeof useAuth>)

    renderTaskDetail()

    await screen.findByRole('heading', { name: 'Task details' })

    expect(screen.queryByLabelText('Assign task')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Prerequisite task')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument()
  })

  it('allows HR admins to update task priority and due date', async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: { role: 'HR_ADMIN' },
    } as ReturnType<typeof useAuth>)

    vi.mocked(getTaskById).mockResolvedValue(mockTask)
    vi.mocked(updateTaskDetails).mockResolvedValue({
      ...mockTask,
      priority: 'URGENT',
      due_date: '2026-12-15',
    })

    renderTaskDetail()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit task' }),
    )

    fireEvent.change(screen.getByLabelText('Priority'), {
      target: { value: 'URGENT' },
    })

    fireEvent.change(screen.getByLabelText('Due date'), {
      target: { value: '2026-12-15' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(updateTaskDetails).toHaveBeenCalledWith(taskId, {
        priority: 'URGENT',
        due_date: '2026-12-15',
      })
    })
  })

  it('allows HR managers to edit task details', async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: { role: 'HR_MANAGER' },
    } as ReturnType<typeof useAuth>)

    vi.mocked(getTaskById).mockResolvedValue(mockTask)

    renderTaskDetail()

    expect(
      await screen.findByRole('button', { name: 'Edit task' }),
    ).toBeInTheDocument()
  })

  it('does not allow employees to edit task details', async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: { role: 'EMPLOYEE' },
    } as ReturnType<typeof useAuth>)

    vi.mocked(getTaskById).mockResolvedValue(mockTask)

    renderTaskDetail()

    await screen.findByRole('heading', { name: 'Task details' })

    expect(
      screen.queryByRole('button', { name: 'Edit task' }),
    ).not.toBeInTheDocument()
  })

  it.each(['COMPLETED', 'CANCELLED'] as const)(
    'does not allow editing a %s task',
    async (status) => {
      vi.mocked(useAuth).mockReturnValue({
        user: { role: 'HR_ADMIN' },
      } as ReturnType<typeof useAuth>)

      vi.mocked(getTaskById).mockResolvedValue({
        ...mockTask,
        status,
      })

      renderTaskDetail()

      await screen.findByRole('heading', { name: 'Task details' })

      expect(
        screen.queryByRole('button', { name: 'Edit task' }),
      ).not.toBeInTheDocument()
    },
  )
})
