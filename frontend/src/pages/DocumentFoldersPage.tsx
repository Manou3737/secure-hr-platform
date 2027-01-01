
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/useAuth'
import {
  createDocumentFolder,
  getDocumentFolders,
  updateDocumentFolder,
  type DocumentFolder,
  type CreateDocumentFolderData,
} from '../api/documentFolderService'

import { getDocuments } from '../api/documentService'
const EMPTY_FOLDERS: DocumentFolder[] = []

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString()
}

export default function DocumentFoldersPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const [selectedFolderId, setSelectedFolderId] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [newFolderName, setNewFolderName] = useState('')
  const [formError, setFormError] = useState('')

  const role = user?.role
  const canManage = role === 'SUPER_ADMIN' || role === 'HR_ADMIN'

  const foldersQuery = useQuery({
    queryKey: ['document-folders', search],
    queryFn: () =>
      getDocumentFolders({
        page: 1,
        page_size: 100,
        ...(search.trim() ? { search: search.trim() } : {}),
      }),
    enabled: user !== null,
  })

  const documentsQuery = useQuery({
    queryKey: ['hr-documents', 'folder', selectedFolderId],
    queryFn: () =>
      getDocuments({
        page: 1,
        page_size: 100,
        folder: selectedFolderId!,
      }),
    enabled: user !== null && selectedFolderId !== null,
  })

  const folders = useMemo(
    () => foldersQuery.data?.results ?? EMPTY_FOLDERS,
    [foldersQuery.data?.results],
  )

  const selectedFolder = folders.find(
    (folder) => folder.id === selectedFolderId,
  )

  const visibleFolders = useMemo(() => {
    if (search.trim()) {
      return folders
    }

    return folders.filter(
      (folder) => folder.parent === selectedFolderId,
    )
  }, [folders, search, selectedFolderId])

  const breadcrumbs = useMemo(() => {
    const result: DocumentFolder[] = []
    let current = selectedFolder

    while (current) {
      result.unshift(current)
      current = folders.find(
        (folder) => folder.id === current?.parent,
      )
    }

    return result
  }, [folders, selectedFolder])

  const createMutation = useMutation({
    mutationFn: (data: CreateDocumentFolderData) =>
      createDocumentFolder(data),
    onSuccess: async () => {
      setNewFolderName('')
      setFormError('')
      await queryClient.invalidateQueries({
        queryKey: ['document-folders'],
      })
    },
    onError: () => {
      setFormError('Unable to create the folder. Check its name and parent.')
    },
  })

  const archiveMutation = useMutation({
    mutationFn: (folder: DocumentFolder) =>
      updateDocumentFolder(folder.id, {
        is_active: !folder.is_active,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['document-folders'],
      })
    },
  })

  function handleCreateFolder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')

    const name = newFolderName.trim()

    if (!name) {
      setFormError('Enter a folder name.')
      return
    }

    createMutation.mutate({
      name,
      parent: selectedFolderId,
    })
  }

  function navigateToParent() {
    setSelectedFolderId(selectedFolder?.parent ?? null)
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            Document folders
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Organize and browse HR documents.
          </p>
        </div>

        <Link
          to="/documents"
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Back to documents
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button
          type="button"
          onClick={() => setSelectedFolderId(null)}
          className="font-medium text-blue-600 hover:underline"
        >
          All folders
        </button>

        {breadcrumbs.map((folder) => (
          <span key={folder.id} className="flex items-center gap-2">
            <span className="text-slate-400">/</span>
            <button
              type="button"
              onClick={() => setSelectedFolderId(folder.id)}
              className="font-medium text-blue-600 hover:underline"
            >
              {folder.name}
            </button>
          </span>
        ))}
      </div>

      {canManage && (
        <form
          onSubmit={handleCreateFolder}
          className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4"
        >
          <div className="min-w-0 flex-1">
            <label
              htmlFor="new-folder-name"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              New folder
            </label>
            <input
              id="new-folder-name"
              value={newFolderName}
              onChange={(event) => setNewFolderName(event.target.value)}
              placeholder="Folder name"
              maxLength={150}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <button
            type="submit"
            disabled={createMutation.isPending}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {createMutation.isPending ? 'Creating...' : 'Create folder'}
          </button>

          {formError && (
            <p className="w-full text-sm text-red-600">{formError}</p>
          )}
        </form>
      )}

      <div>
        <label htmlFor="folder-search" className="sr-only">
          Search folders
        </label>
        <input
          id="folder-search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search folders..."
          className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      </div>

      {foldersQuery.isLoading ? (
        <p className="text-sm text-slate-500">Loading folders...</p>
      ) : foldersQuery.isError ? (
        <p className="text-sm text-red-600">
          Unable to load folders. Please try again.
        </p>
      ) : (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 py-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-800">
                {search.trim()
                  ? 'Search results'
                  : selectedFolder
                    ? selectedFolder.name
                    : 'Folders'}
              </h2>

              {selectedFolder && !search.trim() && (
                <button
                  type="button"
                  onClick={navigateToParent}
                  className="text-sm font-medium text-blue-600 hover:underline"
                >
                  Go back
                </button>
              )}
            </div>
          </div>

          {visibleFolders.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              No folders found.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {visibleFolders.map((folder) => (
                <li
                  key={folder.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('')
                      setSelectedFolderId(folder.id)
                    }}
                    className="flex min-w-0 items-center gap-3 text-left"
                  >
                    <span className="text-xl">📁</span>
                    <span>
                      <span className="block font-medium text-slate-800">
                        {folder.name}
                      </span>
                      <span className="text-xs text-slate-500">
                        {folder.is_active ? 'Active' : 'Archived'}
                        {' · '}
                        Created {formatDate(folder.created_at)}
                      </span>
                    </span>
                  </button>

                  {canManage && (
                    <button
                      type="button"
                      onClick={() => archiveMutation.mutate(folder)}
                      disabled={archiveMutation.isPending}
                      className="text-sm font-medium text-slate-500 hover:text-red-600 disabled:opacity-50"
                    >
                      {folder.is_active ? 'Archive' : 'Restore'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {selectedFolderId !== null && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="font-semibold text-slate-800">
              Documents in this folder
            </h2>
          </div>

          {documentsQuery.isLoading ? (
            <p className="p-4 text-sm text-slate-500">
              Loading documents...
            </p>
          ) : documentsQuery.isError ? (
            <p className="p-4 text-sm text-red-600">
              Unable to load documents.
            </p>
          ) : documentsQuery.data?.results.length ? (
            <ul className="divide-y divide-slate-100">
              {documentsQuery.data.results.map((document) => (
                <li
                  key={document.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <p className="font-medium text-slate-800">
                      {document.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      {document.original_filename}
                      {' · '}
                      {document.status}
                    </p>
                  </div>

                  <Link
                    to={`/documents/${document.id}`}
                    className="text-sm font-medium text-blue-600 hover:underline"
                  >
                    View document
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-4 text-sm text-slate-500">
              No documents in this folder.
            </p>
          )}
        </section>
      )}
    </div>
  )
}
