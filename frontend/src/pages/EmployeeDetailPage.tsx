
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { getJourneys } from '../api/journeyService'
import { getTasks } from '../api/taskService'
import { getEmployeeById } from '../api/employeeService'
import { getDocuments } from '../api/documentService'

import Loading from '../components/ui/Loading'
import ErrorMessage from '../components/ui/ErrorMessage'

type EmployeeTab = 'profile' | 'documents'

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export default function EmployeeDetailPage() {
  const { id } = useParams()
  const [activeTab, setActiveTab] = useState<EmployeeTab>('profile')

  const employeeId = Number(id)

  const isValidId =
    id !== undefined &&
    /^\d+$/.test(id) &&
    Number.isSafeInteger(employeeId) &&
    employeeId > 0

  const employeeQuery = useQuery({
    queryKey: ['employee', employeeId],
    queryFn: () => getEmployeeById(employeeId),
    enabled: isValidId,
  })

  const employee = employeeQuery.data

  const journeysQuery = useQuery({
    queryKey: ['employee-onboarding-journeys', employeeId],
    queryFn: () =>
      getJourneys({
        employee: employeeId,
        page: 1,
        page_size: 20,
      }),
    enabled: isValidId && Boolean(employee),
  })

  const journey = journeysQuery.data?.results[0]
  const journeyId = journey?.id

  const onboardingTasksQuery = useQuery({
    queryKey: ['employee-onboarding-tasks', employeeId, journeyId],
    queryFn: () => {
      if (!journeyId) {
        throw new Error('Onboarding journey is unavailable.')
      }

      return getTasks({
        journey: journeyId,
        page: 1,
        page_size: 100,
      })
    },
    enabled: Boolean(journeyId),
  })

  const documentsQuery = useQuery({
    queryKey: ['employee-documents', employeeId],
    queryFn: () =>
      getDocuments({
        employee: employeeId,
        page: 1,
        page_size: 20,
      }),
    enabled:
      isValidId &&
      Boolean(employee) &&
      activeTab === 'documents',
  })

  const onboardingTasks = onboardingTasksQuery.data?.results ?? []

  const completedTasks = onboardingTasks.filter(
    (task) => task.status === 'COMPLETED',
  ).length

  const blockedTasks = onboardingTasks.filter(
    (task) => task.status === 'BLOCKED',
  ).length

  const pendingTasks = onboardingTasks.filter(
    (task) => task.status === 'PENDING',
  ).length

  const inProgressTasks = onboardingTasks.filter(
    (task) => task.status === 'IN_PROGRESS',
  ).length

  const activeTasks = onboardingTasks.filter(
    (task) => task.status !== 'CANCELLED',
  )

  const progressPercentage =
    activeTasks.length > 0
      ? Math.round((completedTasks / activeTasks.length) * 100)
      : 0

  const today = new Date().toISOString().slice(0, 10)

  const overdueTasks = onboardingTasks.filter(
    (task) =>
      task.due_date &&
      task.due_date < today &&
      !['COMPLETED', 'CANCELLED'].includes(task.status),
  )

  if (!isValidId) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <ErrorMessage message="Invalid employee ID." />
        <Link
          to="/employees"
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          Back to employees
        </Link>
      </div>
    )
  }

  if (employeeQuery.isLoading) {
    return <Loading message="Loading employee details..." />
  }

  if (employeeQuery.isError || !employee) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <ErrorMessage message="Unable to load this employee record." />

        <button
          type="button"
          onClick={() => employeeQuery.refetch()}
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          Retry
        </button>

        <div>
          <Link
            to="/employees"
            className="text-sm font-semibold text-blue-700 hover:underline"
          >
            Back to employees
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          to="/employees"
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          ← Back to employees
        </Link>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
          Employee details
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Employee ID: {employee.employee_id}
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Employee details sections"
        className="flex gap-6 border-b border-slate-200"
      >
        <button
          id="profile-tab"
          type="button"
          role="tab"
          aria-selected={activeTab === 'profile'}
          aria-controls="profile-panel"
          onClick={() => setActiveTab('profile')}
          className={`border-b-2 px-1 pb-3 text-sm font-semibold ${
            activeTab === 'profile'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          Profile
        </button>

        <button
          id="documents-tab"
          type="button"
          role="tab"
          aria-selected={activeTab === 'documents'}
          aria-controls="documents-panel"
          onClick={() => setActiveTab('documents')}
          className={`border-b-2 px-1 pb-3 text-sm font-semibold ${
            activeTab === 'documents'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          Documents
        </button>
      </div>

      {activeTab === 'profile' && (
        <>
          <section
            id="profile-panel"
            role="tabpanel"
            aria-labelledby="profile-tab"
            aria-label="Employee information"
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="border-b border-slate-100 pb-4 text-lg font-semibold text-slate-900">
              Professional information
            </h2>

            <div className="grid gap-6 pt-6 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Employee ID
                </p>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {employee.employee_id}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  User ID
                </p>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {employee.user}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Department
                </p>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {employee.department_name || `Department #${employee.department}`}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Position
                </p>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {employee.position_title || `Position #${employee.position}`}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Hire date
                </p>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {employee.hire_date}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Record created
                </p>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {new Date(employee.created_at).toLocaleString()}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Last updated
                </p>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {new Date(employee.updated_at).toLocaleString()}
                </p>
              </div>
            </div>
          </section>

          <section
            aria-label="Employee onboarding summary"
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Onboarding progress
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Track this employee's onboarding journey and tasks.
                </p>
              </div>

              {journey && (
                <span className="rounded-full bg-blue-50 px-3 py-1 text-sm font-medium text-blue-700">
                  {formatLabel(journey.status)}
                </span>
              )}
            </div>

            {journeysQuery.isLoading && (
              <p role="status" className="mt-4 text-sm text-slate-500">
                Loading onboarding information...
              </p>
            )}

            {journeysQuery.isError && (
              <p role="alert" className="mt-4 text-sm text-red-700">
                Unable to load onboarding information.
              </p>
            )}

            {journeysQuery.isSuccess && !journey && (
              <p className="mt-4 text-sm text-slate-500">
                No onboarding journey is associated with this employee.
              </p>
            )}

            {journey && (
              <>
                <div className="mt-5">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium text-slate-700">
                      Task completion
                    </span>
                    <span className="font-semibold text-slate-900">
                      {onboardingTasksQuery.isSuccess
                        ? `${progressPercentage}%`
                        : '—'}
                    </span>
                  </div>

                  <div
                    className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"
                    role="progressbar"
                    aria-label="Onboarding task completion"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={
                      onboardingTasksQuery.isSuccess
                        ? progressPercentage
                        : 0
                    }
                  >
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{
                        width: `${
                          onboardingTasksQuery.isSuccess
                            ? progressPercentage
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                {onboardingTasksQuery.isLoading && (
                  <p role="status" className="mt-4 text-sm text-slate-500">
                    Loading onboarding tasks...
                  </p>
                )}

                {onboardingTasksQuery.isError && (
                  <p role="alert" className="mt-4 text-sm text-red-700">
                    Unable to load onboarding tasks.
                  </p>
                )}

                {onboardingTasksQuery.isSuccess && (
                  <>
                    <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-lg bg-slate-50 p-3">
                        <p className="text-2xl font-semibold text-slate-900">
                          {onboardingTasks.length}
                        </p>
                        <p className="text-xs text-slate-500">Total tasks</p>
                      </div>

                      <div className="rounded-lg bg-green-50 p-3">
                        <p className="text-2xl font-semibold text-green-700">
                          {completedTasks}
                        </p>
                        <p className="text-xs text-green-700">Completed</p>
                      </div>

                      <div className="rounded-lg bg-amber-50 p-3">
                        <p className="text-2xl font-semibold text-amber-700">
                          {inProgressTasks + pendingTasks}
                        </p>
                        <p className="text-xs text-amber-700">
                          Pending / In progress
                        </p>
                      </div>

                      <div className="rounded-lg bg-red-50 p-3">
                        <p className="text-2xl font-semibold text-red-700">
                          {blockedTasks}
                        </p>
                        <p className="text-xs text-red-700">Blocked</p>
                      </div>
                    </div>

                    {overdueTasks.length > 0 && (
                      <p className="mt-4 text-sm font-medium text-red-700">
                        {overdueTasks.length} overdue task(s) require attention.
                      </p>
                    )}

                    {onboardingTasks.length === 0 && (
                      <p className="mt-4 text-sm text-slate-500">
                        This onboarding journey has no tasks.
                      </p>
                    )}
                  </>
                )}

                <div className="mt-5 border-t border-slate-100 pt-4 text-sm text-slate-500">
                  <p>
                    Target completion:{' '}
                    {journey.target_completion_date
                      ? new Date(
                          `${journey.target_completion_date}T00:00:00`,
                        ).toLocaleDateString()
                      : 'Not specified'}
                  </p>
                </div>
              </>
            )}
          </section>
        </>
      )}

      {activeTab === 'documents' && (
        <section
          id="documents-panel"
          role="tabpanel"
          aria-labelledby="documents-tab"
          aria-label="Employee documents"
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="mb-5">
            <h2 className="text-lg font-semibold text-slate-900">
              Employee documents
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Documents accessible for this employee.
            </p>
          </div>

          {documentsQuery.isLoading && (
            <Loading message="Loading employee documents..." />
          )}

          {documentsQuery.isError && (
            <div className="space-y-3">
              <ErrorMessage message="Unable to load employee documents." />
              <button
                type="button"
                onClick={() => documentsQuery.refetch()}
                className="text-sm font-semibold text-blue-700 hover:underline"
              >
                Retry
              </button>
            </div>
          )}

          {documentsQuery.isSuccess &&
            documentsQuery.data.results.length === 0 && (
              <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
                No accessible documents found for this employee.
              </p>
            )}

          {documentsQuery.isSuccess &&
            documentsQuery.data.results.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                      <th className="py-3 pr-4">Document</th>
                      <th className="py-3 pr-4">Type</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3">Uploaded</th>
                    </tr>
                  </thead>
                  <tbody>
                    {documentsQuery.data.results.map((document) => (
                      <tr
                        key={document.id}
                        className="border-b border-slate-100 last:border-0"
                      >
                        <td className="py-4 pr-4 font-medium">
                          <Link
                            to={`/documents/${document.id}`}
                            className="text-blue-700 hover:underline"
                          >
                            {document.title}
                          </Link>
                        </td>
                        <td className="py-4 pr-4 text-slate-600">
                          {formatLabel(document.document_type)}
                        </td>
                        <td className="py-4 pr-4 text-slate-600">
                          {formatLabel(document.status)}
                        </td>
                        <td className="py-4 text-slate-600">
                          {new Date(document.uploaded_at).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </section>
      )}
    </div>
  )
}
