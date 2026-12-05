
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { getJourneyById } from '../../api/journeyService'
import { getTasks } from '../../api/taskService'

import Loading from '../../components/ui/Loading'
import ErrorMessage from '../../components/ui/ErrorMessage'

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function formatDate(value: string | null) {
  if (!value) return '—'

  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value)

  const date = dateOnly
    ? (() => {
        const [year, month, day] = value.split('-').map(Number)
        return new Date(year, month - 1, day)
      })()
    : new Date(value)

  return date.toLocaleDateString()
}

export default function OnboardingJourneyDetailPage() {
  const { id } = useParams()

  const isValidId =
    id !== undefined &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)

  const journeyQuery = useQuery({
    queryKey: ['onboarding-journey', id],
    queryFn: () => getJourneyById(id!),
    enabled: isValidId,
  })

  const tasksQuery = useQuery({
    queryKey: ['onboarding-tasks', { journey: id }],
    queryFn: () => getTasks({
      journey: id!,
      page: 1,
      page_size: 100,
      ordering: 'due_date',
    }),
    enabled: isValidId && Boolean(journeyQuery.data),
  })

  if (!isValidId) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <ErrorMessage message="Invalid journey ID." />
        <Link
          to="/onboarding/journeys"
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          Back to journeys
        </Link>
      </div>
    )
  }

  if (journeyQuery.isLoading) {
    return <Loading message="Loading journey details..." />
  }

  if (journeyQuery.isError || !journeyQuery.data) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <ErrorMessage message="Unable to load this journey. It may not exist or you may not have permission to view it." />
        <button
          type="button"
          onClick={() => journeyQuery.refetch()}
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          Retry
        </button>
        <div>
          <Link
            to="/onboarding/journeys"
            className="text-sm font-semibold text-blue-700 hover:underline"
          >
            Back to journeys
          </Link>
        </div>
      </div>
    )
  }

  const journey = journeyQuery.data
  const tasks = tasksQuery.data?.results ?? []
  const completedTasks = tasks.filter(
    (task) => task.status === 'COMPLETED',
  ).length
  const progress = tasks.length
    ? Math.round((completedTasks / tasks.length) * 100)
    : 0

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link
          to="/onboarding/journeys"
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          ← Back to journeys
        </Link>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
          Onboarding journey
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Journey ID: {journey.id}
        </p>
      </div>

      <section
        aria-label="Journey information"
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="border-b border-slate-100 pb-4 text-lg font-semibold text-slate-900">
          Journey information
        </h2>

        <dl className="grid gap-5 pt-5 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-slate-500">Employee</dt>
            <dd className="mt-1 font-medium text-slate-900">
              {journey.employee_name || `Employee #${journey.employee}`}
            </dd>
          </div>

          <div>
            <dt className="text-sm text-slate-500">Template</dt>
            <dd className="mt-1 font-medium text-slate-900">
              {journey.template_name}
            </dd>
          </div>

          <div>
            <dt className="text-sm text-slate-500">Template version</dt>
            <dd className="mt-1 font-medium text-slate-900">
              {journey.template_version}
            </dd>
          </div>

          <div>
            <dt className="text-sm text-slate-500">Status</dt>
            <dd className="mt-1 font-medium text-slate-900">
              {formatLabel(journey.status)}
            </dd>
          </div>

          <div>
            <dt className="text-sm text-slate-500">Started</dt>
            <dd className="mt-1 font-medium text-slate-900">
              {formatDate(journey.started_at)}
            </dd>
          </div>

          <div>
            <dt className="text-sm text-slate-500">Target completion</dt>
            <dd className="mt-1 font-medium text-slate-900">
              {formatDate(journey.target_completion_date)}
            </dd>
          </div>

          <div>
            <dt className="text-sm text-slate-500">Completed</dt>
            <dd className="mt-1 font-medium text-slate-900">
              {formatDate(journey.completed_at)}
            </dd>
          </div>
        </dl>
      </section>

      <section
        aria-label="Journey tasks"
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Journey tasks
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {completedTasks} of {tasks.length} tasks completed
            </p>
          </div>

          <span className="text-sm font-semibold text-slate-700">
            {progress}% complete
          </span>
        </div>

        <div
          className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-label="Journey progress"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-blue-600 transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>

        {tasksQuery.isLoading ? (
          <div className="py-6">
            <Loading message="Loading journey tasks..." />
          </div>
        ) : tasksQuery.isError ? (
          <div className="pt-5">
            <ErrorMessage message="Unable to load journey tasks." />
          </div>
        ) : tasks.length === 0 ? (
          <p className="py-6 text-sm text-slate-500">
            No tasks are available for this journey.
          </p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="px-3 py-3 font-medium">Task</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">Priority</th>
                  <th className="px-3 py-3 font-medium">Assigned to</th>
                  <th className="px-3 py-3 font-medium">Due date</th>
                  <th className="px-3 py-3 font-medium">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {tasks.map((task) => (
                  <tr key={task.id}>
                    <td className="px-3 py-3 font-medium text-slate-900">
                      {task.title}
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {formatLabel(task.status)}
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {formatLabel(task.priority)}
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {task.assigned_to_name || 'Unassigned'}
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {formatDate(task.due_date)}
                    </td>
                    <td className="px-3 py-3">
                      <Link
                        to={`/tasks/${task.id}`}
                        className="font-medium text-blue-700 hover:underline"
                      >
                        View task
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
