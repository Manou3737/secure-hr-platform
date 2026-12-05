import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import OnboardingTemplateDetailPage from './OnboardingTemplateDetailPage'
import {
  getTemplateById,
  updateTemplate,
  publishTemplate,
  createPhase,
  updatePhase,
  deletePhase,
  createActivity,
  updateActivity,
  deleteActivity,
} from '../../api/onboardingService'

vi.mock('../../api/onboardingService', () => ({
  getTemplateById: vi.fn(),
  updateTemplate: vi.fn(),
  publishTemplate: vi.fn(),
  createPhase: vi.fn(),
  updatePhase: vi.fn(),
  deletePhase: vi.fn(),
  createActivity: vi.fn(),
  updateActivity: vi.fn(),
  deleteActivity: vi.fn(),
}))

const mockedGetTemplate = vi.mocked(getTemplateById)
const mockedUpdateTemplate = vi.mocked(updateTemplate)
const mockedPublishTemplate = vi.mocked(publishTemplate)
const mockedCreatePhase = vi.mocked(createPhase)
const mockedUpdatePhase = vi.mocked(updatePhase)
const mockedDeletePhase = vi.mocked(deletePhase)
const mockedCreateActivity = vi.mocked(createActivity)
const mockedUpdateActivity = vi.mocked(updateActivity)
const mockedDeleteActivity = vi.mocked(deleteActivity)

const template = {
  id: 'template-1',
  name: 'New Employee Onboarding',
  description: 'Welcome and integration process',
  version: 1,
  status: 'DRAFT' as const,
  published_at: null,
  created_at: '2026-12-01T10:00:00Z',
  phase_count: 1,
  phases: [
    {
      id: 'phase-1',
      template: 'template-1',
      name: 'First week',
      description: 'Initial onboarding activities',
      order: 1,
      activities: [
        {
          id: 'activity-1',
          phase: 'phase-1',
          name: 'Complete HR paperwork',
          description: 'Submit required documents',
          activity_type: 'DOCUMENT' as const,
          order: 1,
          is_required: true,
          default_due_days: 7,
        },
      ],
    },
  ],
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter
        initialEntries={['/onboarding/templates/template-1']}
      >
        <Routes>
          <Route
            path="/onboarding/templates/:id"
            element={<OnboardingTemplateDetailPage />}
          />
          <Route
            path="/onboarding/templates"
            element={<h1>Templates list</h1>}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('OnboardingTemplateDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    mockedGetTemplate.mockResolvedValue(template as never)
    mockedUpdateTemplate.mockResolvedValue(template as never)
    mockedPublishTemplate.mockResolvedValue({
      ...template,
      status: 'PUBLISHED',
    } as never)
    mockedCreatePhase.mockResolvedValue({} as never)
    mockedUpdatePhase.mockResolvedValue({} as never)
    mockedDeletePhase.mockResolvedValue({} as never)
    mockedCreateActivity.mockResolvedValue({} as never)
    mockedUpdateActivity.mockResolvedValue({} as never)
    mockedDeleteActivity.mockResolvedValue({} as never)
  })

  it('displays template information, phases and activities', async () => {
    renderPage()

    expect(
      await screen.findByRole('heading', {
        name: 'New Employee Onboarding',
      }),
    ).toBeInTheDocument()

    expect(screen.getByText('Version 1 · DRAFT')).toBeInTheDocument()
    expect(screen.getByLabelText('Template name')).toHaveValue(
      'New Employee Onboarding',
    )
    expect(screen.getByLabelText('Description')).toHaveValue(
      'Welcome and integration process',
    )
    expect(screen.getByText('1. First week')).toBeInTheDocument()
    expect(screen.getByText('1. Complete HR paperwork')).toBeInTheDocument()
    expect(screen.getByText('DOCUMENT · Required · Due in 7 days')).toBeInTheDocument()
  })

  it('updates template information', async () => {
    renderPage()

    const nameInput = await screen.findByLabelText('Template name')
    fireEvent.change(nameInput, {
      target: { value: 'Updated Onboarding' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mockedUpdateTemplate).toHaveBeenCalled()
    })

    expect(mockedUpdateTemplate.mock.calls[0][0]).toBe('template-1')
    expect(mockedUpdateTemplate.mock.calls[0][1]).toEqual({
      name: 'Updated Onboarding',
      description: 'Welcome and integration process',
    })
  })

  it('creates a new phase', async () => {
    renderPage()

    fireEvent.change(
      await screen.findByRole('textbox', { name: 'Phase name' }),
      { target: { value: 'Second week' } },
    )
    fireEvent.change(screen.getByRole('textbox', { name: 'Phase description' }), {
      target: { value: 'Follow-up activities' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Add phase' }))

    await waitFor(() => {
      expect(mockedCreatePhase).toHaveBeenCalled()
    })

    expect(mockedCreatePhase.mock.calls[0][0]).toEqual({
      template: 'template-1',
      name: 'Second week',
      description: 'Follow-up activities',
      order: 2,
    })
  })

  it('creates an activity in the selected phase', async () => {
    renderPage()

    fireEvent.click(
      await screen.findByRole('button', {
        name: '+ Add activity to this phase',
      }),
    )

    fireEvent.change(screen.getByRole('textbox', { name: 'Activity name' }), {
      target: { value: 'Attend security training' },
    })

    fireEvent.change(screen.getByLabelText('Activity type'), {
      target: { value: 'TRAINING' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Add activity' }))

    await waitFor(() => {
      expect(mockedCreateActivity).toHaveBeenCalled()
    })

    expect(mockedCreateActivity.mock.calls[0][0]).toEqual({
      phase: 'phase-1',
      name: 'Attend security training',
      description: '',
      activity_type: 'TRAINING',
      order: 1,
      is_required: true,
      default_due_days: 7,
    })
  })

  it('publishes a draft template after confirmation', async () => {
    renderPage()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Publish template' }),
    )

    expect(window.confirm).toHaveBeenCalledWith(
      'Publish this template? Its structure will become read-only.',
    )

    await waitFor(() => {
      expect(mockedPublishTemplate).toHaveBeenCalledWith('template-1')
    })
  })

  it('makes a published template read-only', async () => {
    mockedGetTemplate.mockResolvedValue({
      ...template,
      status: 'PUBLISHED',
      published_at: '2026-12-02T10:00:00Z',
    } as never)

    renderPage()

    expect(
      await screen.findByText(
        'This template is published. Its structure is read-only.',
      ),
    ).toBeInTheDocument()

    expect(screen.getByLabelText('Template name')).toBeDisabled()
    expect(screen.getByLabelText('Description')).toBeDisabled()
    expect(
      screen.queryByRole('button', { name: 'Publish template' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Add phase' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: '+ Add activity to this phase' }),
    ).not.toBeInTheDocument()
  })

  it('does not publish when confirmation is cancelled', async () => {
    vi.mocked(window.confirm).mockReturnValue(false)

    renderPage()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Publish template' }),
    )

    expect(mockedPublishTemplate).not.toHaveBeenCalled()
  })

  it('displays an error when the template cannot be loaded', async () => {
    mockedGetTemplate.mockRejectedValue(new Error('Network error'))

    renderPage()

    expect(
      await screen.findByText('Unable to load this onboarding template.'),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('button', { name: 'Try again' }),
    ).toBeInTheDocument()
  })
})
