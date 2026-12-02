
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getDocumentAccessLogs,
  type DocumentAccessLog,
} from '../api/documentAccessService'
import DocumentAccessPage from './DocumentAccessPage'

vi.mock('../api/documentAccessService', () => ({
  getDocumentAccessLogs: vi.fn(),
}))

const log: DocumentAccessLog = {
  id: 1,
  document: 'document-uuid-001',
  document_title: 'Employment Contract',
  user: 10,
  user_email: 'employee@example.com',
  action: 'DOWNLOAD',
  ip_address: '192.0.2.10',
  user_agent: 'Test browser',
  request_path: '/api/v1/employees/hr-documents/download/',
  details: 'Document downloaded successfully.',
  created_at: '2026-11-20T10:00:00Z',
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
      <DocumentAccessPage />
    </QueryClientProvider>,
  )
}

function mockLogs(
  results: DocumentAccessLog[] = [log],
  count = results.length,
  next: string | null = null,
) {
  vi.mocked(getDocumentAccessLogs).mockResolvedValue({
    count,
    next,
    previous: null,
    results,
  })
}

describe('DocumentAccessPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockLogs()
  })

  it('displays document access logs', async () => {
    renderPage()

    expect(
      await screen.findByText('Employment Contract'),
    ).toBeInTheDocument()

    expect(
      screen.getByText('employee@example.com'),
    ).toBeInTheDocument()

    expect(
      screen.getByText('Download'),
    ).toBeInTheDocument()

    expect(
      screen.getByText('192.0.2.10'),
    ).toBeInTheDocument()

    expect(getDocumentAccessLogs).toHaveBeenCalledWith(
      expect.objectContaining({
        page: 1,
        page_size: 20,
        ordering: '-created_at',
      }),
    )
  })

  it('applies search and action filters', async () => {
    renderPage()

    await screen.findByText('Employment Contract')

    fireEvent.change(screen.getByLabelText('Search'), {
      target: { value: 'employee@example.com' },
    })

    fireEvent.change(screen.getByLabelText('Action'), {
      target: { value: 'DOWNLOAD' },
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Apply filters' }),
    )

    await waitFor(() => {
      expect(getDocumentAccessLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: 'employee@example.com',
          action: 'DOWNLOAD',
          page: 1,
          page_size: 20,
        }),
      )
    })
  })

  it('applies user and document filters', async () => {
    renderPage()

    await screen.findByText('Employment Contract')

    fireEvent.change(screen.getByLabelText('User ID'), {
      target: { value: '10' },
    })

    fireEvent.change(screen.getByLabelText('Document ID'), {
      target: { value: 'document-uuid-001' },
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Apply filters' }),
    )

    await waitFor(() => {
      expect(getDocumentAccessLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({
          user: 10,
          document: 'document-uuid-001',
        }),
      )
    })
  })

  it('clears filters', async () => {
    renderPage()

    await screen.findByText('Employment Contract')

    fireEvent.change(screen.getByLabelText('Search'), {
      target: { value: 'employee@example.com' },
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Apply filters' }),
    )

    await waitFor(() => {
      expect(getDocumentAccessLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: 'employee@example.com',
        }),
      )
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Clear filters' }),
    )

    await waitFor(() => {
      expect(getDocumentAccessLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 1,
          ordering: '-created_at',
        }),
      )
    })

    expect(screen.getByLabelText('Search')).toHaveValue('')
  })

  it('displays an empty state', async () => {
    mockLogs([], 0)

    renderPage()

    expect(
      await screen.findByText('No access records found.'),
    ).toBeInTheDocument()
  })

  it('displays an error and allows retry', async () => {
    vi.mocked(getDocumentAccessLogs)
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        count: 1,
        next: null,
        previous: null,
        results: [log],
      })

    renderPage()

    expect(
      await screen.findByText(
        'Unable to load document access logs.',
      ),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(
      await screen.findByText('Employment Contract'),
    ).toBeInTheDocument()
  })

  it('supports pagination', async () => {
    vi.mocked(getDocumentAccessLogs).mockImplementation(
      async (params) => ({
        count: 21,
        next: (params?.page ?? 1) === 1 ? 'next-page' : null,
        previous: (params?.page ?? 1) === 2 ? 'previous-page' : null,
        results: [log],
      }),
    )

    renderPage()

    expect(
      await screen.findByText('Page 1 of 2'),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(
      await screen.findByText('Page 2 of 2'),
    ).toBeInTheDocument()

    expect(getDocumentAccessLogs).toHaveBeenLastCalledWith(
      expect.objectContaining({
        page: 2,
        page_size: 20,
      }),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Previous' }))

    expect(
      await screen.findByText('Page 1 of 2'),
    ).toBeInTheDocument()
  })
})
