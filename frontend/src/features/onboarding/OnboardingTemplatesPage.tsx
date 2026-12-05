
import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'

import {
  createTemplate,
  getTemplates,
  type OnboardingTemplate,
  type TemplateStatus,
} from '../../api/onboardingService'

import DataTable from '../../components/ui/DataTable'
import type { TableColumn } from '../../components/ui/DataTable'
import Loading from '../../components/ui/Loading'
import ErrorMessage from '../../components/ui/ErrorMessage'

const PAGE_SIZE = 20

const STATUS_OPTIONS: {
  value: TemplateStatus | ''
  label: string
}[] = [
  { value: '', label: 'All statuses' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'PUBLISHED', label: 'Published' },
  { value: 'RETIRED', label: 'Retired' },
]

function formatDate(value: string | null): string {
  if (!value) return '—'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return '—'

  return date.toLocaleDateString()
}

function formatStatus(status: TemplateStatus): string {
  return {
    DRAFT: 'Draft',
    PUBLISHED: 'Published',
    RETIRED: 'Retired',
  }[status]
}

export default function OnboardingTemplatesPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<TemplateStatus | ''>('')

  const [showCreateForm, setShowCreateForm] = useState(false)
  const [newTemplateName, setNewTemplateName] = useState('')
  const [newTemplateDescription, setNewTemplateDescription] =
    useState('')

  const {
    data,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['onboarding-templates', page, search, status],
    queryFn: () =>
      getTemplates({
        page,
        page_size: PAGE_SIZE,
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(status ? { status } : {}),
      }),
  })

  const createMutation = useMutation({
    mutationFn: createTemplate,
    onSuccess: async (template) => {
      await queryClient.invalidateQueries({
        queryKey: ['onboarding-templates'],
      })

      navigate(`/onboarding/templates/${template.id}`)
    },
  })

  function handleCreateTemplate(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    const name = newTemplateName.trim()

    if (!name) return

    createMutation.mutate({
      name,
      description: newTemplateDescription.trim(),
    })
  }

  function handleSearchChange(value: string) {
    setSearch(value)
    setPage(1)
  }

  function handleStatusChange(value: string) {
    setStatus(value as TemplateStatus | '')
    setPage(1)
  }

  function clearFilters() {
    setSearch('')
    setStatus('')
    setPage(1)
  }

  const columns: TableColumn<OnboardingTemplate>[] = [
    {
      key: 'name',
      header: 'Template name',
      render: (template) => (
        <Link
          to={`/onboarding/templates/${template.id}`}
          className="font-medium text-blue-700 hover:text-blue-900 hover:underline"
        >
          {template.name}
        </Link>
      ),
    },
    {
      key: 'version',
      header: 'Version',
      render: (template) => `v${template.version}`,
    },
    {
      key: 'status',
      header: 'Status',
      render: (template) => (
        <span
          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
            template.status === 'PUBLISHED'
              ? 'bg-green-100 text-green-800'
              : template.status === 'RETIRED'
                ? 'bg-slate-100 text-slate-600'
                : 'bg-amber-100 text-amber-800'
          }`}
        >
          {formatStatus(template.status)}
        </span>
      ),
    },
    {
      key: 'phase_count',
      header: 'Phases',
      render: (template) => template.phase_count ?? 0,
    },
    {
      key: 'published_at',
      header: 'Published date',
      render: (template) => formatDate(template.published_at),
    },
    {
      key: 'created_at',
      header: 'Created',
      render: (template) => formatDate(template.created_at),
    },
  ]

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Onboarding templates
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create, organize and manage employee onboarding templates.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateForm((previous) => !previous)}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          {showCreateForm ? 'Cancel' : '+ Create Template'}
        </button>
      </div>

      {/* Create template form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateTemplate}
          className="space-y-4 rounded-lg border border-slate-200 bg-white p-5"
        >
          <h2 className="text-lg font-semibold text-slate-900">
            Create onboarding template
          </h2>

          <div>
            <label
              htmlFor="new-template-name"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Template name
            </label>
            <input
              id="new-template-name"
              type="text"
              value={newTemplateName}
              onChange={(event) =>
                setNewTemplateName(event.target.value)
              }
              required
              maxLength={255}
              placeholder="e.g. New Employee Onboarding"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="new-template-description"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Description
            </label>
            <textarea
              id="new-template-description"
              value={newTemplateDescription}
              onChange={(event) =>
                setNewTemplateDescription(event.target.value)
              }
              rows={3}
              placeholder="Describe the purpose of this onboarding template..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {createMutation.isError && (
            <ErrorMessage message="Unable to create the template. Please check your information and try again." />
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={
                createMutation.isPending ||
                !newTemplateName.trim()
              }
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {createMutation.isPending
                ? 'Creating...'
                : 'Create Template'}
            </button>
          </div>
        </form>
      )}

      {/* Template filters */}
      <section
        aria-label="Template filters"
        className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2"
      >
        <div>
          <label
            htmlFor="template-search"
            className="mb-1 block text-sm font-medium text-slate-700"
          >
            Search templates
          </label>
          <input
            id="template-search"
            type="search"
            value={search}
            onChange={(event) =>
              handleSearchChange(event.target.value)
            }
            placeholder="Search by template name..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label
            htmlFor="template-status"
            className="mb-1 block text-sm font-medium text-slate-700"
          >
            Filter by status
          </label>
          <select
            id="template-status"
            value={status}
            onChange={(event) =>
              handleStatusChange(event.target.value)
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </section>

      {(search || status) && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={clearFilters}
            className="text-sm font-medium text-blue-700 underline hover:text-blue-900"
          >
            Clear all filters
          </button>
        </div>
      )}

      {/* Loading */}
      {isLoading && (
        <Loading message="Loading onboarding templates..." />
      )}

      {/* Error */}
      {isError && (
        <div className="space-y-3">
          <ErrorMessage message="Unable to load onboarding templates. Please try again." />
          <button
            type="button"
            onClick={() => refetch()}
            className="text-sm font-semibold text-red-700 underline"
          >
            Try again
          </button>
        </div>
      )}

      {/* Templates table */}
      {data && !isError && (
        <DataTable<OnboardingTemplate>
          columns={columns}
          data={data.results}
          rowKey={(template) => template.id}
          emptyMessage="No onboarding templates found."
          pageSize={PAGE_SIZE}
          serverPagination={{
            page,
            totalCount: data.count,
            onPageChange: setPage,
          }}
        />
      )}
    </div>
  )
}
