import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import {
  MemoryRouter,
  Routes,
  Route,
} from 'react-router-dom'

import OnboardingJourneyDetailPage from './OnboardingJourneyDetailPage'

import { getJourneyById } from '../../api/journeyService'
import { getTasks } from '../../api/taskService'

vi.mock('../../api/journeyService', () => ({
  getJourneyById: vi.fn(),
}))

vi.mock('../../api/taskService', () => ({
  getTasks: vi.fn(),
}))

const journeyId = '650e8400-e29b-41d4-a716-446655440000'

const mockJourney = {
  id: journeyId,
  employee: 12,
  employee_name: 'Jane Smith',
  template: '750e8400-e29b-41d4-a716-446655440000',
  template_name: 'New Employee Onboarding',
  template_version: 2,
  status: 'IN_PROGRESS' as const,
  started_at: '2026-11-20T10:00:00Z',
  target_completion_date: '2026-12-20',
  completed_at: null,
  created_by: 1,
  created_at: '2026-11-20T10:00:00Z',
  updated_at: '2026-11-21T10:00:00Z',
}

const mockTasks = {
  count: 2,
  next: null,
  previous: null,
  results: [
    {
      id: '850e8400-e29b-41d4-a716-446655440000',
      journey: journeyId,
      activity_template: 1,
      title: 'Complete employee orientation',
      description: 'Review onboarding materials',
      status: 'COMPLETED' as const,
      priority: 'HIGH' as const,
      assigned_to: 12,
      assigned_to_name: 'Jane Smith',
      due_date: '2026-12-01',
      started_at: '2026-11-20T10:00:00Z',
      completed_at: '2026-11-21T10:00:00Z',
      created_at: '2026-11-20T10:00:00Z',
      updated_at: '2026-11-21T10:00:00Z',
    },
    {
      id: '950e8400-e29b-41d4-a716-446655440000',
      journey: journeyId,
      activity_template: 2,
      title: 'Complete security training',
      description: 'Review security procedures',
      status: 'PENDING' as const,
      priority: 'MEDIUM' as const,
      assigned_to: 12,
      assigned_to_name: 'Jane Smith',
      due_date: '2026-12-10',
      started_at: null,
      completed_at: null,
      created_at: '2026-11-20T10:00:00Z',
      updated_at: '2026-11-20T10:00:00Z',
    },
  ],
}

function renderJourneyDetail(path = `/onboarding/journeys/${journeyId}`) {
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
          <Route
            path="/onboarding/journeys/:id"
            element={<OnboardingJourneyDetailPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('OnboardingJourneyDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    vi.mocked(getTasks).mockResolvedValue(mockTasks)
  })

  it('displays journey details returned by the API', async () => {
    vi.mocked(getJourneyById).mockResolvedValue(mockJourney)

    renderJourneyDetail()

    expect(
      await screen.findByText('Jane Smith'),
    ).toBeInTheDocument()

    expect(screen.getByText('New Employee Onboarding')).toBeInTheDocument()
    expect(screen.getByText('In Progress')).toBeInTheDocument()
    expect(screen.getByText('12/20/2026')).toBeInTheDocument()

    expect(getJourneyById).toHaveBeenCalledWith(journeyId)
  })

  it('displays journey tasks and their progress', async () => {
    vi.mocked(getJourneyById).mockResolvedValue(mockJourney)

    renderJourneyDetail()

    expect(
      await screen.findByText('Complete employee orientation'),
    ).toBeInTheDocument()

    expect(screen.getByText('Complete security training')).toBeInTheDocument()
    expect(
      await screen.findByText(/1\s*of\s*2\s*tasks completed/i),
    ).toBeInTheDocument()

    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '50',
    )

    expect(getTasks).toHaveBeenCalledWith({
      journey: journeyId,
      page: 1,
      page_size: 100,
      ordering: 'due_date',
    })
  })

  it('does not call the API when the journey ID is invalid', () => {
    renderJourneyDetail('/onboarding/journeys/invalid-id')

    expect(screen.getByText('Invalid journey ID.')).toBeInTheDocument()
    expect(getJourneyById).not.toHaveBeenCalled()
    expect(getTasks).not.toHaveBeenCalled()
  })

  it('displays a loading state while the journey request is pending', () => {
    vi.mocked(getJourneyById).mockImplementation(
      () => new Promise(() => {}),
    )

    renderJourneyDetail()

    expect(
      screen.getByText('Loading journey details...'),
    ).toBeInTheDocument()
  })

  it('displays an error when the journey API request fails', async () => {
    vi.mocked(getJourneyById).mockRejectedValue(
      new Error('Sensitive backend error details'),
    )

    renderJourneyDetail()

    expect(
      await screen.findByRole('button', { name: 'Retry' }),
    ).toBeInTheDocument()

    expect(
      screen.queryByText('Sensitive backend error details'),
    ).not.toBeInTheDocument()
  })

  it('provides a link back to the journeys list', async () => {
    vi.mocked(getJourneyById).mockResolvedValue(mockJourney)

    renderJourneyDetail()

    expect(
      await screen.findByRole('link', { name: /back to journeys/i }),
    ).toHaveAttribute('href', '/onboarding/journeys')
  })
})
