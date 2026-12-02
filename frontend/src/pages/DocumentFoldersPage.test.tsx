
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import {
  createDocumentFolder,
  getDocumentFolders,
  updateDocumentFolder,
} from '../api/documentFolderService'
import type { DocumentFolder } from '../api/documentFolderService'
import { getDocuments } from '../api/documentService'
import type { AuthUser } from '../auth/authService'
import DocumentFoldersPage from './DocumentFoldersPage'

vi.mock('../auth/useAuth', () => ({
  useAuth: vi.fn(),
}))

vi.mock('../api/documentFolderService', () => ({
  createDocumentFolder: vi.fn(),
  getDocumentFolders: vi.fn(),
  updateDocumentFolder: vi.fn(),
}))

vi.mock('../api/documentService', () => ({
  getDocuments: vi.fn(),
}))

const rootFolder: DocumentFolder = {
  id: 1,
  name: 'Employee Records',
  parent: null,
  is_active: true,
  created_at: '2026-11-20T10:00:00Z',
  updated_at: '2026-11-20T10:00:00Z',
}

const childFolder: DocumentFolder = {
  id: 2,
  name: 'Identity Documents',
  parent: 1,
  is_active: true,
  created_at: '2026-11-21T10:00:00Z',
  updated_at: '2026-11-21T10:00:00Z',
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

function renderFoldersPage(role: AuthUser['role']) {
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
        <DocumentFoldersPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('DocumentFoldersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    vi.mocked(getDocumentFolders).mockResolvedValue({
      count: 2,
      next: null,
      previous: null,
      results: [rootFolder, childFolder],
    })

    vi.mocked(getDocuments).mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    })

    vi.mocked(createDocumentFolder).mockImplementation(
      async (data) => ({
        ...rootFolder,
        id: 3,
        name: data.name,
        parent: data.parent ?? null,
      }),
    )

    vi.mocked(updateDocumentFolder).mockImplementation(
      async (id, data) => ({
        ...(id === 1 ? rootFolder : childFolder),
        ...data,
      }),
    )
  })

  it('displays root folders', async () => {
    renderFoldersPage('HR_ADMIN')

    expect(
      await screen.findByRole('button', {
        name: /Employee Records/,
      }),
    ).toBeInTheDocument()

    expect(
      screen.queryByRole('button', {
        name: /Identity Documents/,
      }),
    ).not.toBeInTheDocument()
  })

  it('navigates into a folder and displays its children', async () => {
    renderFoldersPage('HR_ADMIN')

    fireEvent.click(
      await screen.findByRole('button', {
        name: /Employee Records/,
      }),
    )

    expect(
      await screen.findByRole('button', {
        name: /Identity Documents/,
      }),
    ).toBeInTheDocument()

    expect(getDocuments).toHaveBeenCalledWith({
      page: 1,
      page_size: 100,
      folder: 1,
    })
  })

  it('creates a folder inside the selected folder', async () => {
    renderFoldersPage('HR_ADMIN')

    fireEvent.click(
      await screen.findByRole('button', {
        name: /Employee Records/,
      }),
    )

    await screen.findByRole('button', {
      name: /Identity Documents/,
    })

    fireEvent.change(screen.getByLabelText('New folder'), {
      target: { value: 'Contracts' },
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Create folder' }),
    )

    await waitFor(() => {
      expect(createDocumentFolder).toHaveBeenCalledWith({
        name: 'Contracts',
        parent: 1,
      })
    })
  })

  it('allows administrators to archive folders', async () => {
    renderFoldersPage('HR_ADMIN')

    await screen.findByRole('button', {
      name: /Employee Records/,
    })

    fireEvent.click(screen.getByRole('button', { name: 'Archive' }))

    await waitFor(() => {
      expect(updateDocumentFolder).toHaveBeenCalledWith(1, {
        is_active: false,
      })
    })
  })

  it('hides folder management actions from employees', async () => {
    renderFoldersPage('EMPLOYEE')

    await screen.findByRole('button', {
      name: /Employee Records/,
    })

    expect(
      screen.queryByLabelText('New folder'),
    ).not.toBeInTheDocument()

    expect(
      screen.queryByRole('button', { name: 'Archive' }),
    ).not.toBeInTheDocument()
  })

  it('displays an error when folders cannot be loaded', async () => {
    vi.mocked(getDocumentFolders).mockRejectedValue(
      new Error('Internal database details'),
    )

    renderFoldersPage('HR_ADMIN')

    expect(
      await screen.findByText(/unable to load folders/i),
    ).toBeInTheDocument()

    expect(
      screen.queryByText('Internal database details'),
    ).not.toBeInTheDocument()
  })
})
