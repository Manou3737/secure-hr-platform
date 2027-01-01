
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import {
  assignTask,
  getTasks,
  transitionTask,
} from '../api/taskService'
import { getEmployees } from '../api/employeeService'

import type { OnboardingTask } from '../api/taskService'
import type { AuthUser } from '../auth/authService'
import TasksPage from './TasksPage'

vi.mock('../auth/useAuth', () => ({
  useAuth: vi.fn(),
}))

vi.mock('../api/taskService', () => ({
  getTasks: vi.fn(),
  transitionTask: vi.fn(),
  assignTask: vi.fn(),
}))
vi.mock('../api/employeeService', () => ({
  getEmployees: vi.fn(),
}))

const task: OnboardingTask = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  journey: '650e8400-e29b-41d4-a716-446655440000',
  activity_template: 3,
  title: 'Complete employee orientation',
  description: 'Review onboarding materials',
  status: 'PENDING',
  priority: 'HIGH',
  assigned_to: 12,
  assigned_to_name: 'Jane Smith',
  due_date: '2026-12-01',
  started_at: null,
  completed_at: null,
  created_at: '2026-11-20T10:00:00Z',
  updated_at: '2026-11-20T10:00:00Z',
}

const employee = {
  id: 12,
  user: 12,
  user_name: 'Jane Smith',
  user_email: 'jane@example.com',
  employee_id: 'EMP-001',
  department: 1,
  department_name: 'Engineering',
  position: 1,
  position_title: 'Developer',
  site: null,
  phone: '',
  hire_date: '2026-01-01',
  date_of_birth: null,
  address: '',
  created_at: '2026-01-01T10:00:00Z',
  updated_at: '2026-01-01T10:00:00Z',
}

function createUser(role: AuthUser['role']): AuthUser {
  return {
    id: 1,
    email: 'test@example.com',
    name: 'Test User',
    role,
    email_verified: true,
    is_active: true,
  }
}

function renderTasksPage(role: AuthUser['role']) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
      mutations: {
        retry: false,
      },
    },
  })

  vi.mocked(useAuth).mockReturnValue({
    user: createUser(role),
    isAuthenticated: true,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <TasksPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('TasksPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    vi.mocked(getTasks).mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [task],
    })

    vi.mocked(getEmployees).mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [
        employee,
        {
          ...employee,
          id: 15,
          user: 15,
          user_name: 'Alex Brown',
          user_email: 'alex@example.com',
          employee_id: 'EMP-002',
        },
      ],
    })

    vi.mocked(assignTask).mockResolvedValue(task)

    vi.mocked(transitionTask).mockResolvedValue({
      ...task,
      status: 'IN_PROGRESS',
    })
  })

  it('displays tasks returned by the API', async () => {
    renderTasksPage('EMPLOYEE')

    expect(
      await screen.findByText('Complete employee orientation'),
    ).toBeInTheDocument()

    expect(screen.getByText('Review onboarding materials')).toBeInTheDocument()
    expect(
      screen.getByRole('cell', { name: 'High' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Jane Smith')).toBeInTheDocument()
    expect(screen.getByText('12/1/2026')).toBeInTheDocument()

    expect(getTasks).toHaveBeenCalledWith({
      page: 1,
      page_size: 20,
    })
  })

  it('links each task title to its detail page', async () => {
    renderTasksPage('EMPLOYEE')

    const taskLink = await screen.findByRole('link', {
      name: 'Complete employee orientation',
    })

    expect(taskLink).toHaveAttribute(
      'href',
      `/onboarding/tasks/${task.id}`,
    )
  })

  it('displays a loading state', () => {
    vi.mocked(getTasks).mockReturnValue(new Promise(() => {}))

    renderTasksPage('EMPLOYEE')

    expect(
      screen.getByText('Loading onboarding tasks...'),
    ).toBeInTheDocument()
  })

  it('displays a safe error message when loading tasks fails', async () => {
    vi.mocked(getTasks).mockRejectedValue(
      new Error('Internal database details'),
    )

    renderTasksPage('EMPLOYEE')

    expect(
      await screen.findByText('Unable to load onboarding tasks.'),
    ).toBeInTheDocument()

    expect(
      screen.queryByText('Internal database details'),
    ).not.toBeInTheDocument()

    expect(
      screen.getByRole('button', { name: 'Try again' }),
    ).toBeInTheDocument()
  })

  it('does not allow employees to change task status', async () => {
    renderTasksPage('EMPLOYEE')

    await screen.findByText('Complete employee orientation')

    expect(
      screen.queryByRole('button', { name: 'In Progress' }),
    ).not.toBeInTheDocument()

    expect(
      screen.queryByRole('button', { name: 'Cancelled' }),
    ).not.toBeInTheDocument()
  })

  it.each(['HR_MANAGER', 'HR_ADMIN', 'SUPER_ADMIN'] as const)(
    '%s can request an allowed task transition',
    async (role) => {
      renderTasksPage(role)

      await screen.findByText('Complete employee orientation')

      fireEvent.click(
        screen.getByRole('button', { name: 'In Progress' }),
      )

      expect(
        screen.getByRole('alertdialog'),
      ).toBeInTheDocument()

      fireEvent.click(
        screen.getByRole('button', { name: 'Confirm' }),
      )

      await waitFor(() => {
        expect(transitionTask).toHaveBeenCalledWith(
          task.id,
          'IN_PROGRESS',
        )
      })
    },
  )

  it('does not call the transition API before confirmation', async () => {
    renderTasksPage('HR_ADMIN')

    await screen.findByText('Complete employee orientation')

    fireEvent.click(
      screen.getByRole('button', { name: 'In Progress' }),
    )

    expect(transitionTask).not.toHaveBeenCalled()

    fireEvent.click(
      screen.getByRole('button', { name: 'Cancel' }),
    )

    expect(transitionTask).not.toHaveBeenCalled()
  })

  it('does not expose invalid transitions for a pending task', async () => {
    renderTasksPage('HR_ADMIN')

    await screen.findByText('Complete employee orientation')

    expect(
      screen.queryByRole('button', { name: 'Completed' }),
    ).not.toBeInTheDocument()

    expect(
      screen.getByRole('button', { name: 'In Progress' }),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('button', { name: 'Cancelled' }),
    ).toBeInTheDocument()
  })

  it('displays an empty state when no tasks are returned', async () => {
    vi.mocked(getTasks).mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    })

    renderTasksPage('EMPLOYEE')

    expect(
      await screen.findByText('No onboarding tasks found.'),
    ).toBeInTheDocument()
  })

  it('loads employees for HR task management', async () => {
    renderTasksPage('HR_ADMIN')

    await screen.findByText('Complete employee orientation')

    await waitFor(() => {
      expect(getEmployees).toHaveBeenCalledWith({
        page: 1,
        page_size: 100,
      })
    })

    expect(
      within(screen.getByLabelText('Assigned user')).getByRole(
        'option',
        { name: 'Jane Smith' },
      ),
    ).toBeInTheDocument()
  })

  it('filters tasks by status and priority', async () => {
    renderTasksPage('EMPLOYEE')

    await screen.findByText('Complete employee orientation')

    fireEvent.change(screen.getByLabelText('Status'), {
      target: { value: 'IN_PROGRESS' },
    })

    await waitFor(() => {
      expect(getTasks).toHaveBeenLastCalledWith({
        page: 1,
        page_size: 20,
        status: 'IN_PROGRESS',
      })
    })

    fireEvent.change(screen.getByLabelText('Priority'), {
      target: { value: 'HIGH' },
    })

    await waitFor(() => {
      expect(getTasks).toHaveBeenLastCalledWith({
        page: 1,
        page_size: 20,
        status: 'IN_PROGRESS',
        priority: 'HIGH',
      })
    })
  })

  it('filters tasks by assigned employee', async () => {
    renderTasksPage('HR_ADMIN')

    await screen.findByText('Complete employee orientation')

    fireEvent.change(screen.getByLabelText('Assigned user'), {
      target: { value: '12' },
    })

    await waitFor(() => {
      expect(getTasks).toHaveBeenLastCalledWith({
        page: 1,
        page_size: 20,
        assigned_to: 12,
      })
    })
  })

  it('allows HR administrators to assign tasks', async () => {
    renderTasksPage('HR_ADMIN')

    await screen.findByText('Complete employee orientation')

    fireEvent.change(
      screen.getByRole('combobox', {
        name: 'Assign Complete employee orientation',
      }),
      {
        target: { value: '15' },
      },
    )

    fireEvent.click(screen.getByRole('button', { name: 'Assign' }))

    await waitFor(() => {
      expect(assignTask).toHaveBeenCalledWith(task.id, 15)
    })
  })

  it('does not allow employees to assign tasks', async () => {
    renderTasksPage('EMPLOYEE')

    await screen.findByText('Complete employee orientation')

    expect(
      screen.queryByRole('combobox', {
        name: 'Assign Complete employee orientation',
      }),
    ).not.toBeInTheDocument()

    expect(assignTask).not.toHaveBeenCalled()
    expect(getEmployees).not.toHaveBeenCalled()
  })
})
