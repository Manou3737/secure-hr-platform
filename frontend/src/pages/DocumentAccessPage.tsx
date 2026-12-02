
import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'

import {
  getDocumentAccessLogs,
  type DocumentAccessLogParams,
} from '../api/documentAccessService'

import Loading from '../components/ui/Loading'
import ErrorMessage from '../components/ui/ErrorMessage'

const PAGE_SIZE = 20

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function formatDate(value: string) {
  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString()
}

export default function DocumentAccessPage() {
  const [page, setPage] = useState(1)

  const [filters, setFilters] = useState({
    search: '',
    action: '',
    user: '',
    document: '',
    created_after: '',
    created_before: '',
  })

  const [appliedFilters, setAppliedFilters] =
    useState<DocumentAccessLogParams>({})

  const logsQuery = useQuery({
    queryKey: ['document-access-logs', page, appliedFilters],
    queryFn: () =>
      getDocumentAccessLogs({
        ...appliedFilters,
        page,
        page_size: PAGE_SIZE,
        ordering: '-created_at',
      }),
  })

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const params: DocumentAccessLogParams = {
      search: filters.search.trim() || undefined,
      action: filters.action.trim() || undefined,
      user: filters.user ? Number(filters.user) : undefined,
      document: filters.document.trim() || undefined,
      created_after: filters.created_after
        ? new Date(filters.created_after).toISOString()
        : undefined,
      created_before: filters.created_before
        ? new Date(filters.created_before).toISOString()
        : undefined,
    }

    setPage(1)
    setAppliedFilters(params)
  }

  function clearFilters() {
    setFilters({
      search: '',
      action: '',
      user: '',
      document: '',
      created_after: '',
      created_before: '',
    })

    setPage(1)
    setAppliedFilters({})
  }

  const logs = logsQuery.data?.results ?? []
  const count = logsQuery.data?.count ?? 0
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE))

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Document access logs
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Review document activity and access history.
        </p>
      </div>

      <section
        aria-label="Access log filters"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="log-search"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Search
              </label>

              <input
                id="log-search"
                value={filters.search}
                onChange={(event) =>
                  setFilters({ ...filters, search: event.target.value })
                }
                placeholder="User, email, path or details"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="log-action"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Action
              </label>

              <input
                id="log-action"
                value={filters.action}
                onChange={(event) =>
                  setFilters({ ...filters, action: event.target.value })
                }
                placeholder="Exact action value"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="log-user"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                User ID
              </label>

              <input
                id="log-user"
                type="number"
                min="1"
                value={filters.user}
                onChange={(event) =>
                  setFilters({ ...filters, user: event.target.value })
                }
                placeholder="User ID"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="log-document"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Document ID
              </label>

              <input
                id="log-document"
                value={filters.document}
                onChange={(event) =>
                  setFilters({ ...filters, document: event.target.value })
                }
                placeholder="Document UUID"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="log-created-after"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                From
              </label>

              <input
                id="log-created-after"
                type="datetime-local"
                value={filters.created_after}
                onChange={(event) =>
                  setFilters({
                    ...filters,
                    created_after: event.target.value,
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="log-created-before"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                To
              </label>

              <input
                id="log-created-before"
                type="datetime-local"
                value={filters.created_before}
                onChange={(event) =>
                  setFilters({
                    ...filters,
                    created_before: event.target.value,
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Apply filters
            </button>

            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Clear filters
            </button>
          </div>
        </form>
      </section>

      <section
        aria-label="Document access log results"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-slate-900">
            Activity history
          </h2>

          <p className="text-sm text-slate-500">
            {count} record{count === 1 ? '' : 's'}
          </p>
        </div>

        {logsQuery.isLoading && (
          <div className="p-6">
            <Loading message="Loading access logs..." />
          </div>
        )}

        {logsQuery.isError && (
          <div className="space-y-3 p-6">
            <ErrorMessage message="Unable to load document access logs." />

            <button
              type="button"
              onClick={() => logsQuery.refetch()}
              className="text-sm font-semibold text-blue-700 hover:underline"
            >
              Retry
            </button>
          </div>
        )}

        {!logsQuery.isLoading && !logsQuery.isError && logs.length === 0 && (
          <p className="p-8 text-center text-sm text-slate-500">
            No access records found.
          </p>
        )}

        {!logsQuery.isLoading && !logsQuery.isError && logs.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left">
                <thead className="bg-slate-50">
                  <tr>
                    {[
                      'Date',
                      'User',
                      'Document',
                      'Action',
                      'IP address',
                      'Details',
                    ].map((heading) => (
                      <th
                        key={heading}
                        scope="col"
                        className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-600">
                        {formatDate(log.created_at)}
                      </td>

                      <td className="px-5 py-4 text-sm text-slate-700">
                        <p>{log.user_email || 'Unknown user'}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          ID: {log.user ?? '—'}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-sm text-slate-700">
                        <p>{log.document_title || 'Unavailable document'}</p>
                        <p className="mt-1 break-all text-xs text-slate-500">
                          {log.document}
                        </p>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-sm font-medium text-slate-800">
                        {formatLabel(log.action)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-600">
                        {log.ip_address || '—'}
                      </td>

                      <td className="max-w-xs px-5 py-4 text-sm text-slate-600">
                        <p>{log.details || '—'}</p>
                        {log.request_path && (
                          <p className="mt-1 break-all text-xs text-slate-400">
                            {log.request_path}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-4">
              <p className="text-sm text-slate-500">
                Page {page} of {totalPages}
              </p>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || logsQuery.isFetching}
                  onClick={() => setPage((current) => current - 1)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium disabled:opacity-40"
                >
                  Previous
                </button>

                <button
                  type="button"
                  disabled={page >= totalPages || logsQuery.isFetching}
                  onClick={() => setPage((current) => current + 1)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
