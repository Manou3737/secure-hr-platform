
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'

import { getEmployees } from '../../api/employeeService'
import {
  getTemplates,
} from '../../api/onboardingService'
import type { OnboardingTemplate } from '../../api/onboardingService'
import {
  startJourney,
} from '../../api/onboardingService'
import type { OnboardingJourney, JourneyStatus } from '../../api/journeyService'
import { getJourneys } from '../../api/journeyService'
import { useAuth } from '../../auth/useAuth'

import DataTable from '../../components/ui/DataTable'
import type { TableColumn } from '../../components/ui/DataTable'
import Loading from '../../components/ui/Loading'
import ErrorMessage from '../../components/ui/ErrorMessage'

const PAGE_SIZE = 20

const STATUS_OPTIONS: { value: JourneyStatus | ''; label: string }[] = [
  { value: '', label: 'All statuses' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'SUSPENDED', label: 'Suspended' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

function formatDate(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString()
}

function formatStatus(status: JourneyStatus): string {
  return {
    PENDING: 'Pending',
    IN_PROGRESS: 'In progress',
    SUSPENDED: 'Suspended',
    COMPLETED: 'Completed',
    CANCELLED: 'Cancelled',
  }[status]
}

function statusClass(status: JourneyStatus): string {
  switch (status) {
    case 'COMPLETED':
      return 'bg-green-100 text-green-800'
    case 'IN_PROGRESS':
      return 'bg-blue-100 text-blue-800'
    case 'SUSPENDED':
      return 'bg-amber-100 text-amber-800'
    case 'CANCELLED':
      return 'bg-slate-100 text-slate-600'
    default:
      return 'bg-yellow-100 text-yellow-800'
  }
}

export default function OnboardingJourneysPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const role = user?.role
  const canManageJourneys =
    role === 'SUPER_ADMIN' ||
    role === 'HR_ADMIN' ||
    role === 'HR_MANAGER'

  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<JourneyStatus | ''>('')
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [employeeId, setEmployeeId] = useState('')
  const [templateId, setTemplateId] = useState('')
  const [targetDate, setTargetDate] = useState('')

  const journeysQuery = useQuery({
    queryKey: ['onboarding-journeys', page, status],
    queryFn: () =>
      getJourneys({
        page,
        page_size: PAGE_SIZE,
        ordering: '-created_at',
      }),
    enabled: user !== null,
  })

  const employeesQuery = useQuery({
    queryKey: ['onboarding-journey-employees'],
    queryFn: () => getEmployees({ page: 1, page_size: 100 }),
    enabled: user !== null && canManageJourneys && showCreateForm,
  })

  const templatesQuery = useQuery({
    queryKey: ['onboarding-journey-templates'],
    queryFn: () =>
      getTemplates({
        page: 1,
        page_size: 100,
        status: 'PUBLISHED',
      }),
    enabled: user !== null && canManageJourneys && showCreateForm,
  })

  const createMutation = useMutation({
    mutationFn: startJourney,
    onSuccess: async (journey) => {
      await queryClient.invalidateQueries({
        queryKey: ['onboarding-journeys'],
      })
      setShowCreateForm(false)
      setEmployeeId('')
      setTemplateId('')
      setTargetDate('')
      navigate(`/onboarding/journeys/${journey.id}`)
    },
  })

  function handleCreateJourney(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!employeeId || !templateId) return

    createMutation.mutate({
      employee_id: Number(employeeId),
      template_id: templateId,
      ...(targetDate ? { target_completion_date: targetDate } : {}),
    })
  }

  const journeys = (journeysQuery.data?.results ?? []).filter(
    (journey) => !status || journey.status === status,
  )

  const columns: TableColumn<OnboardingJourney>[] = [
    {
      key: 'employee_name',
      header: 'Employee',
      render: (journey) => (
        <Link
          to={`/employees/${journey.employee}`}
          className="font-medium text-blue-700 hover:underline"
        >
          {journey.employee_name || `Employee #${journey.employee}`}
        </Link>
      ),
    },
    {
      key: 'template_name',
      header: 'Template',
      render: (journey) => journey.template_name || '—',
    },
    {
      key: 'template_version',
      header: 'Version',
      render: (journey) => `v${journey.template_version}`,
    },
    {
      key: 'status',
      header: 'Status',
      render: (journey) => (
        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(journey.status)}`}>
          {formatStatus(journey.status)}
        </span>
      ),
    },
    {
      key: 'target_completion_date',
      header: 'Target date',
      render: (journey) => formatDate(journey.target_completion_date),
    },
    {
      key: 'created_at',
      header: 'Created',
      render: (journey) => formatDate(journey.created_at),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (journey) => (
        <Link
          to={`/onboarding/journeys/${journey.id}`}
          className="font-medium text-blue-700 hover:underline"
        >
          View details
        </Link>
      ),
    },
  ]

  if (journeysQuery.isLoading) return <Loading />

  if (journeysQuery.isError) {
    return (
      <div className="space-y-3">
        <ErrorMessage message="Unable to load onboarding journeys." />
        <button
          type="button"
          onClick={() => journeysQuery.refetch()}
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Onboarding journeys</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track employee onboarding progress and deadlines.
          </p>
        </div>

        {canManageJourneys && (
          <button
            type="button"
            onClick={() => setShowCreateForm((previous) => !previous)}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            {showCreateForm ? 'Cancel' : '+ Start journey'}
          </button>
        )}
      </div>

      {showCreateForm && canManageJourneys && (
        <form
          onSubmit={handleCreateJourney}
          className="space-y-4 rounded-lg border border-slate-200 bg-white p-5"
        >
          <h2 className="text-lg font-semibold text-slate-900">
            Start an onboarding journey
          </h2>

          {employeesQuery.isLoading || templatesQuery.isLoading ? (
            <Loading />
          ) : employeesQuery.isError || templatesQuery.isError ? (
            <ErrorMessage message="Unable to load employees or published templates." />
          ) : (
            <>
              <div>
                <label htmlFor="journey-employee" className="mb-1 block text-sm font-medium text-slate-700">
                  Employee
                </label>
                <select
                  id="journey-employee"
                  value={employeeId}
                  onChange={(event) => setEmployeeId(event.target.value)}
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select an employee</option>
                  {employeesQuery.data?.results.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.user_name} — {employee.employee_id}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="journey-template" className="mb-1 block text-sm font-medium text-slate-700">
                  Published template
                </label>
                <select
                  id="journey-template"
                  value={templateId}
                  onChange={(event) => setTemplateId(event.target.value)}
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select a template</option>
                  {templatesQuery.data?.results.map((template: OnboardingTemplate) => (
                    <option key={template.id} value={template.id}>
                      {template.name} — v{template.version}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="journey-target-date" className="mb-1 block text-sm font-medium text-slate-700">
                  Target completion date (optional)
                </label>
                <input
                  id="journey-target-date"
                  type="date"
                  value={targetDate}
                  onChange={(event) => setTargetDate(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </>
          )}

          {createMutation.isError && (
            <ErrorMessage message="Unable to start the journey. Please verify the employee and template." />
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={
                createMutation.isPending ||
                !employeeId ||
                !templateId ||
                employeesQuery.isLoading ||
                templatesQuery.isLoading
              }
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {createMutation.isPending ? 'Starting...' : 'Start journey'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col gap-2 sm:max-w-xs">
        <label htmlFor="journey-status" className="text-sm font-medium text-slate-700">
          Filter by status
        </label>
        <select
          id="journey-status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as JourneyStatus | '')
            setPage(1)
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <DataTable
        columns={columns}
        data={journeys}
        rowKey={(journey) => journey.id}
        emptyMessage="No onboarding journeys found."
        pageSize={PAGE_SIZE}
        serverPagination={{
          page,
          totalCount: journeysQuery.data?.count ?? 0,
          onPageChange: setPage,
        }}
      />
    </div>
  )
}
