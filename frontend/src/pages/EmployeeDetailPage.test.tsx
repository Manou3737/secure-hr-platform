import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
} from '@testing-library/react'

import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getEmployeeById } from '../api/employeeService'
import type { EmployeeProfile } from '../api/employeeService'
import { getDocuments } from '../api/documentService'
import type { HRDocument } from '../api/documentService'
import EmployeeDetailPage from './EmployeeDetailPage'

vi.mock('../api/employeeService', () => ({
  getEmployeeById: vi.fn(),
}))
vi.mock('../api/documentService', () => ({
  getDocuments: vi.fn(),
}))
const employee: EmployeeProfile = {
  id: 1,
  user: 10,
  user_name: 'John Doe',
  user_email: 'john.doe@example.com',
  employee_id: 'EMP-001',
  department: 2,
  department_name: 'Engineering',
  position: 3,
  position_title: 'Developer',
  site: null,
  phone: '5551234567',
  hire_date: '2025-01-15',
  date_of_birth: null,
  address: 'Private address',
  created_at: '2025-01-15T10:00:00Z',
  updated_at: '2025-01-15T10:00:00Z',
}

const document: HRDocument = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  employee: 1,
  folder: null,
  title: 'Employment contract',
  document_type: 'EMPLOYMENT_CONTRACT',
  original_filename: 'contract.pdf',
  mime_type: 'application/pdf',
  size_bytes: 2048,
  checksum_sha256: 'a'.repeat(64),
  status: 'VERIFIED',
  uploaded_by: 10,
  verified_by: 20,
  uploaded_at: '2026-11-20T10:00:00Z',
  updated_at: '2026-11-20T10:00:00Z',
  verified_at: '2026-11-21T10:00:00Z',
  rejection_reason: '',
  expires_at: null,
  metadata: {},
}
function renderEmployeeDetailPage(path = '/employees/1') {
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
            path="/employees/:id"
            element={<EmployeeDetailPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('EmployeeDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getEmployeeById).mockResolvedValue(employee)
    vi.mocked(getDocuments).mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [document],
    })
  })

  it('displays employee professional information using API labels', async () => {
    renderEmployeeDetailPage()

    expect(
      await screen.findByText('Employee details'),
    ).toBeInTheDocument()

    expect(screen.getByText('EMP-001')).toBeInTheDocument()
    expect(screen.getByText('10')).toBeInTheDocument()
    expect(screen.getByText('Engineering')).toBeInTheDocument()
    expect(screen.getByText('Developer')).toBeInTheDocument()
    expect(screen.getByText('2025-01-15')).toBeInTheDocument()

    expect(getEmployeeById).toHaveBeenCalledWith(1)
    expect(getEmployeeById).toHaveBeenCalledTimes(1)

    expect(
      screen.getByRole('link', { name: /back to employees/i }),
    ).toHaveAttribute('href', '/employees')
  })

  it('does not display private employee information', async () => {
    renderEmployeeDetailPage()

    expect(
      await screen.findByText('Employee details'),
    ).toBeInTheDocument()

    expect(screen.queryByText('Private address')).not.toBeInTheDocument()
    expect(screen.queryByText('5551234567')).not.toBeInTheDocument()
  })

  it('displays an invalid ID message without calling the API', () => {
    renderEmployeeDetailPage('/employees/invalid')

    expect(screen.getByText('Invalid employee ID.')).toBeInTheDocument()
    expect(getEmployeeById).not.toHaveBeenCalled()
  })

  it('displays an error when employee loading fails', async () => {
    vi.mocked(getEmployeeById).mockRejectedValue(
      new Error('Request failed'),
    )

    renderEmployeeDetailPage()

    expect(
      await screen.findByText(
        'Unable to load this employee record.',
      ),
    ).toBeInTheDocument()
  })

  it('displays a loading state while employee data is pending', () => {
    vi.mocked(getEmployeeById).mockReturnValue(
      new Promise(() => {}),
    )

    renderEmployeeDetailPage()

    expect(
      screen.getByText('Loading employee details...'),
    ).toBeInTheDocument()
  })

  it('falls back to IDs if the API labels are empty', async () => {
    vi.mocked(getEmployeeById).mockResolvedValue({
      ...employee,
      department_name: '',
      position_title: '',
    })

    renderEmployeeDetailPage()

    expect(
      await screen.findByText('Professional information'),
    ).toBeInTheDocument()

    expect(screen.getByText('Department #2')).toBeInTheDocument()
    expect(screen.getByText('Position #3')).toBeInTheDocument()
  })

  it('does not load documents before the Documents tab is selected', async () => {
    renderEmployeeDetailPage()

    expect(
      await screen.findByText('Employee details'),
    ).toBeInTheDocument()

    expect(getDocuments).not.toHaveBeenCalled()
  })

  it('loads documents filtered by the employee profile ID', async () => {
    renderEmployeeDetailPage()

    fireEvent.click(
      await screen.findByRole('tab', { name: 'Documents' }),
    )

    expect(
      await screen.findByText('Employment contract'),
    ).toBeInTheDocument()

    expect(getDocuments).toHaveBeenCalledWith({
      employee: 1,
      page: 1,
      page_size: 20,
    })

    expect(getDocuments).toHaveBeenCalledTimes(1)
  })

  it('links document titles to their detail pages', async () => {
    renderEmployeeDetailPage()

    fireEvent.click(
      await screen.findByRole('tab', { name: 'Documents' }),
    )

    const documentLink = await screen.findByRole('link', {
      name: 'Employment contract',
    })

    expect(documentLink).toHaveAttribute(
      'href',
      `/documents/${document.id}`,
    )
  })

  it('displays a loading state while documents are pending', async () => {
    vi.mocked(getDocuments).mockReturnValue(
      new Promise(() => {}),
    )

    renderEmployeeDetailPage()

    fireEvent.click(
      await screen.findByRole('tab', { name: 'Documents' }),
    )

    expect(
      await screen.findByText('Loading employee documents...'),
    ).toBeInTheDocument()
  })

  it('displays a safe error when documents cannot be loaded', async () => {
    vi.mocked(getDocuments).mockRejectedValue(
      new Error('Internal database details'),
    )

    renderEmployeeDetailPage()

    fireEvent.click(
      await screen.findByRole('tab', { name: 'Documents' }),
    )

    expect(
      await screen.findByText(
        'Unable to load employee documents.',
      ),
    ).toBeInTheDocument()

    expect(
      screen.queryByText('Internal database details'),
    ).not.toBeInTheDocument()
  })

  it('displays an empty state when the employee has no accessible documents', async () => {
    vi.mocked(getDocuments).mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    })

    renderEmployeeDetailPage()

    fireEvent.click(
      await screen.findByRole('tab', { name: 'Documents' }),
    )

    expect(
      await screen.findByText(
        'No accessible documents found for this employee.',
      ),
    ).toBeInTheDocument()
  })

  it('does not load documents if the employee profile cannot be loaded', async () => {
    vi.mocked(getEmployeeById).mockRejectedValue(
      new Error('Request failed'),
    )

    renderEmployeeDetailPage()

    expect(
      await screen.findByText(
        'Unable to load this employee record.',
      ),
    ).toBeInTheDocument()

    expect(getDocuments).not.toHaveBeenCalled()
  })
})
