
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'

import { useAuth } from '../../auth/useAuth'
import type { AuthUser } from '../../auth/authService'
import { getEmployees } from '../../api/employeeService'
import { getTemplates, startJourney } from '../../api/onboardingService'
import { getJourneys } from '../../api/journeyService'
import type { OnboardingJourney } from '../../api/journeyService'

import OnboardingJourneysPage from './OnboardingJourneysPage'

vi.mock('../../auth/useAuth', () => ({
  useAuth: vi.fn(),
}))

vi.mock('../../api/employeeService', () => ({
  getEmployees: vi.fn(),
}))

vi.mock('../../api/onboardingService', () => ({
  getTemplates: vi.fn(),
  startJourney: vi.fn(),
}))

vi.mock('../../api/journeyService', () => ({
  getJourneys: vi.fn(),
}))

const journey: OnboardingJourney = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  employee: 12,
  employee_name: 'Jane Smith',
  template: '650e8400-e29b-41d4-a716-446655440000',
  template_name: 'New Employee Onboarding',
  template_version: 2,
  status: 'IN_PROGRESS',
  started_at: '2026-11-20T10:00:00Z',
  target_completion_date: '2026-12-20',
  completed_at: null,
  created_by: 1,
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

const template = {
  id: journey.template,
  name: 'New Employee Onboarding',
  description: 'Standard onboarding',
  version: 2,
  status: 'PUBLISHED' as const,
  published_at: '2026-11-01T10:00:00Z',
  created_at: '2026-10-01T10:00:00Z',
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

function renderPage(role: AuthUser['role']) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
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
        <OnboardingJourneysPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('OnboardingJourneysPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    vi.mocked(getJourneys).mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [journey],
    })

    vi.mocked(getEmployees).mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [employee],
    })

    vi.mocked(getTemplates).mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [template],
    })

    vi.mocked(startJourney).mockResolvedValue(journey)
  })

  it('displays journeys returned by the API', async () => {
    renderPage('EMPLOYEE')

    expect(
      await screen.findByText('New Employee Onboarding'),
    ).toBeInTheDocument()

    expect(screen.getByText('Jane Smith')).toBeInTheDocument()
    expect(screen.getAllByText('In progress')).toHaveLength(2)

    expect(getJourneys).toHaveBeenCalledWith({
      page: 1,
      page_size: 20,
      ordering: '-created_at',
    })
  })

  it('links employees to their profile', async () => {
    renderPage('EMPLOYEE')

    const employeeLink = await screen.findByRole('link', {
      name: 'Jane Smith',
    })

    expect(employeeLink).toHaveAttribute('href', '/employees/12')
  })

  it('does not allow employees to create journeys', async () => {
    renderPage('EMPLOYEE')

    await screen.findByText('New Employee Onboarding')

    expect(
      screen.queryByRole('button', { name: /start journey/i }),
    ).not.toBeInTheDocument()

    expect(getEmployees).not.toHaveBeenCalled()
    expect(getTemplates).not.toHaveBeenCalled()
  })

  it('allows HR users to open the journey creation form', async () => {
    renderPage('HR_ADMIN')

    fireEvent.click(
      await screen.findByRole('button', { name: /start journey/i }),
    )

    expect(
      await screen.findByLabelText('Employee'),
    ).toBeInTheDocument()

    expect(
      screen.getByLabelText('Published template'),
    ).toBeInTheDocument()

    await waitFor(() => {
      expect(getEmployees).toHaveBeenCalled()
      expect(getTemplates).toHaveBeenCalledWith({
        page: 1,
        page_size: 100,
        status: 'PUBLISHED',
      })
    })
  })

  it('creates a journey with the selected employee and template', async () => {
    renderPage('HR_ADMIN')

    fireEvent.click(
      await screen.findByRole('button', { name: /start journey/i }),
    )

    await screen.findByLabelText('Employee')

    await waitFor(() => {
      expect(screen.getByRole('option', {
        name: /Jane Smith/,
      })).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText('Employee'), {
      target: { value: '12' },
    })

    fireEvent.change(screen.getByLabelText('Published template'), {
      target: { value: template.id },
    })

    fireEvent.change(
      screen.getByLabelText(/Target completion date/),
      { target: { value: '2026-12-20' } },
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Start journey' }),
    )

    await waitFor(() => {
      expect(startJourney).toHaveBeenCalledWith(
        {
          employee_id: 12,
          template_id: template.id,
          target_completion_date: '2026-12-20',
        },
        expect.any(Object),
      )
    })
  })
})
