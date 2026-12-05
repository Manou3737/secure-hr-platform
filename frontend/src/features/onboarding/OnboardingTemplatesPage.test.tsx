import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import OnboardingTemplatesPage from './OnboardingTemplatesPage'
import { createTemplate, getTemplates } from '../../api/onboardingService'

vi.mock('../../api/onboardingService', () => ({
  createTemplate: vi.fn(),
  getTemplates: vi.fn(),
}))

const mockedGetTemplates = vi.mocked(getTemplates)
const mockedCreateTemplate = vi.mocked(createTemplate)

const templates = [
  {
    id: 'template-1',
    name: 'New Employee Onboarding',
    description: 'Standard onboarding',
    version: 1,
    status: 'PUBLISHED' as const,
    published_at: '2026-12-01T10:00:00Z',
    created_at: '2026-11-20T10:00:00Z',
    phase_count: 3,
  },
  {
    id: 'template-2',
    name: 'IT Onboarding',
    description: 'IT department onboarding',
    version: 2,
    status: 'DRAFT' as const,
    published_at: null,
    created_at: '2026-11-25T10:00:00Z',
    phase_count: 2,
  },
]

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/onboarding/templates']}>
        <Routes>
          <Route
            path="/onboarding/templates"
            element={<OnboardingTemplatesPage />}
          />
          <Route
            path="/onboarding/templates/:id"
            element={<div>Template detail page</div>}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('OnboardingTemplatesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedGetTemplates.mockResolvedValue({
      count: templates.length,
      next: null,
      previous: null,
      results: templates,
    })
  })

  it('displays onboarding templates returned by the API', async () => {
    renderPage()

    expect(
      await screen.findByText('New Employee Onboarding'),
    ).toBeInTheDocument()
    expect(screen.getByText('IT Onboarding')).toBeInTheDocument()

    expect(screen.getByText('Published', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText('Draft', { selector: 'span' })).toBeInTheDocument()

    expect(screen.getByText('v1')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('loads templates with the expected pagination parameters', async () => {
    renderPage()

    await screen.findByText('New Employee Onboarding')

    expect(mockedGetTemplates).toHaveBeenCalledWith({
      page: 1,
      page_size: 20,
    })
  })

  it('filters templates by search text', async () => {
    renderPage()

    await screen.findByText('New Employee Onboarding')

    fireEvent.change(screen.getByLabelText('Search templates'), {
      target: { value: 'IT' },
    })

    await waitFor(() => {
      expect(mockedGetTemplates).toHaveBeenLastCalledWith({
        page: 1,
        page_size: 20,
        search: 'IT',
      })
    })
  })

  it('filters templates by status', async () => {
    renderPage()

    await screen.findByText('New Employee Onboarding')

    fireEvent.change(screen.getByLabelText('Filter by status'), {
      target: { value: 'DRAFT' },
    })

    await waitFor(() => {
      expect(mockedGetTemplates).toHaveBeenLastCalledWith({
        page: 1,
        page_size: 20,
        status: 'DRAFT',
      })
    })
  })

  it('clears active filters', async () => {
    renderPage()

    await screen.findByText('New Employee Onboarding')

    fireEvent.change(screen.getByLabelText('Search templates'), {
      target: { value: 'IT' },
    })

    await screen.findByText('Clear all filters')

    fireEvent.click(screen.getByText('Clear all filters'))

    await waitFor(() => {
      expect(mockedGetTemplates).toHaveBeenLastCalledWith({
        page: 1,
        page_size: 20,
      })
    })
  })

  it('opens the creation form', async () => {
    renderPage()

    await screen.findByText('New Employee Onboarding')
    fireEvent.click(screen.getByRole('button', { name: '+ Create Template' }))

    expect(
      screen.getByRole('heading', { name: 'Create onboarding template' }),
    ).toBeInTheDocument()
  })

  it('creates a template and navigates to its detail page', async () => {
    mockedCreateTemplate.mockResolvedValue({
      ...templates[1],
      id: 'new-template',
      name: 'Security Onboarding',
    })

    renderPage()

    await screen.findByText('New Employee Onboarding')
    fireEvent.click(screen.getByRole('button', { name: '+ Create Template' }))

    fireEvent.change(screen.getByLabelText('Template name'), {
      target: { value: '  Security Onboarding  ' },
    })

    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: '  Security induction  ' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Create Template' }))

    await waitFor(() => {
      expect(mockedCreateTemplate).toHaveBeenCalled()
    })

    expect(mockedCreateTemplate.mock.calls[0][0]).toEqual({
      name: 'Security Onboarding',
      description: 'Security induction',
    })

    expect(
      await screen.findByText('Template detail page'),
    ).toBeInTheDocument()
  })

  it('displays an error when templates cannot be loaded', async () => {
    mockedGetTemplates.mockRejectedValue(new Error('Network error'))

    renderPage()

    expect(
      await screen.findByText(
        'Unable to load onboarding templates. Please try again.',
      ),
    ).toBeInTheDocument()
  })
})
