
import { Link, useParams } from 'react-router-dom'
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useState } from 'react'

import { useAuth } from '../auth/useAuth'
import {
  getTaskById,
  getTaskHistory,
  getTaskDependencies,
  getTasks,
  assignTask,
  transitionTask,
  updateTaskDetails,
  createTaskDependency,
  deleteTaskDependency,
  type TaskStatus,
  type TaskPriority,
} from '../api/taskService'
import { getEmployees } from '../api/employeeService'

import Loading from '../components/ui/Loading'
import ErrorMessage from '../components/ui/ErrorMessage'

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function formatDate(value: string | null) {
  if (!value) return '—'

  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString()
}

export default function TaskDetailPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const role = user?.role

  const canManageTasks =
    role === 'SUPER_ADMIN' ||
    role === 'HR_ADMIN' ||
    role === 'HR_MANAGER'

  const [assigneeId, setAssigneeId] = useState('')
  const [prerequisiteTaskId, setPrerequisiteTaskId] = useState('')

  const [isEditingDetails, setIsEditingDetails] = useState(false)
  const [editPriority, setEditPriority] = useState<TaskPriority>('MEDIUM')
  const [editDueDate, setEditDueDate] = useState('')

  const isValidId =
    id !== undefined &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      id,
    )

  const taskQuery = useQuery({
    queryKey: ['onboarding-task', id],
    queryFn: () => getTaskById(id!),
    enabled: isValidId,
  })

  const task = taskQuery.data

  const historyQuery = useQuery({
    queryKey: ['onboarding-task-history', id],
    queryFn: () => getTaskHistory(id!),
    enabled: isValidId && Boolean(task),
  })

  const dependenciesQuery = useQuery({
    queryKey: ['onboarding-task-dependencies', id],
    queryFn: () => getTaskDependencies(id!),
    enabled: isValidId && Boolean(task),
  })

  const employeesQuery = useQuery({
    queryKey: ['onboarding-assignees'],
    queryFn: () => getEmployees({ page: 1, page_size: 100 }),
    enabled: isValidId && Boolean(task) && canManageTasks,
  })

  const availableTasksQuery = useQuery({
    queryKey: ['onboarding-task-dependency-options'],
    queryFn: () => getTasks({ page: 1, page_size: 100 }),
    enabled: isValidId && Boolean(task) && canManageTasks,
  })

  const assignmentMutation = useMutation({
    mutationFn: () => assignTask(id!, Number(assigneeId)),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['onboarding-task', id],
        }),
        queryClient.invalidateQueries({
          queryKey: ['onboarding-tasks'],
        }),
      ])

      setAssigneeId('')
    },
  })

  const transitionMutation = useMutation({
    mutationFn: (targetStatus: TaskStatus) =>
      transitionTask(id!, targetStatus),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['onboarding-task', id],
        }),
        queryClient.invalidateQueries({
          queryKey: ['onboarding-task-history', id],
        }),
        queryClient.invalidateQueries({
          queryKey: ['onboarding-tasks'],
        }),
      ])
    },
  })

  const updateDetailsMutation = useMutation({
    mutationFn: () =>
      updateTaskDetails(id!, {
        priority: editPriority,
        due_date: editDueDate || null,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['onboarding-task', id],
        }),
        queryClient.invalidateQueries({
          queryKey: ['onboarding-task-history', id],
        }),
        queryClient.invalidateQueries({
          queryKey: ['onboarding-tasks'],
        }),
      ])

      setIsEditingDetails(false)
    },
  })

  const createDependencyMutation = useMutation({
    mutationFn: () =>
      createTaskDependency(prerequisiteTaskId, id!),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['onboarding-task-dependencies', id],
      })

      setPrerequisiteTaskId('')
    },
  })

  const deleteDependencyMutation = useMutation({
    mutationFn: (dependencyId: string) =>
      deleteTaskDependency(dependencyId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['onboarding-task-dependencies', id],
      })
    },
  })

  if (!isValidId) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <ErrorMessage message="Invalid task ID." />
        <Link
          to="/tasks"
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          Back to tasks
        </Link>
      </div>
    )
  }

  if (taskQuery.isLoading) {
    return <Loading message="Loading task details..." />
  }

  if (taskQuery.isError || !task) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <ErrorMessage message="Unable to load this task. It may not exist or you may not have permission to view it." />

        <button
          type="button"
          onClick={() => taskQuery.refetch()}
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          Retry
        </button>

        <div>
          <Link
            to="/tasks"
            className="text-sm font-semibold text-blue-700 hover:underline"
          >
            Back to tasks
          </Link>
        </div>
      </div>
    )
  }

  const prerequisiteTasks =
    dependenciesQuery.data?.filter(
      (dependency) => dependency.dependent_task === task.id,
    ) ?? []

  const dependentTasks =
    dependenciesQuery.data?.filter(
      (dependency) => dependency.prerequisite_task === task.id,
    ) ?? []

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          to="/tasks"
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          ← Back to tasks
        </Link>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
          Task details
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Task ID: {task.id}
        </p>
      </div>

      <section
        aria-label="Task information"
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="border-b border-slate-100 pb-4 text-lg font-semibold text-slate-900">
          Task information
        </h2>

        {canManageTasks && (
          <div className="border-b border-slate-100 py-5">
            <h3 className="text-sm font-semibold text-slate-700">
              Change task status
            </h3>

            <div className="mt-3 flex flex-wrap gap-2">
              {task.status === 'PENDING' && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      transitionMutation.mutate('IN_PROGRESS')
                    }
                    disabled={transitionMutation.isPending}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    Start task
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      transitionMutation.mutate('CANCELLED')
                    }
                    disabled={transitionMutation.isPending}
                    className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 disabled:opacity-50"
                  >
                    Cancel task
                  </button>
                </>
              )}

              {task.status === 'IN_PROGRESS' && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      transitionMutation.mutate('COMPLETED')
                    }
                    disabled={transitionMutation.isPending}
                    className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    Complete task
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      transitionMutation.mutate('CANCELLED')
                    }
                    disabled={transitionMutation.isPending}
                    className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 disabled:opacity-50"
                  >
                    Cancel task
                  </button>
                </>
              )}

              {task.status === 'BLOCKED' && (
                <button
                  type="button"
                  onClick={() =>
                    transitionMutation.mutate('PENDING')
                  }
                  disabled={transitionMutation.isPending}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  Reopen task
                </button>
              )}
            </div>

            {transitionMutation.isError && (
              <p role="alert" className="mt-3 text-sm text-red-600">
                Unable to change task status. Check task dependencies
                and try again.
              </p>
            )}
          </div>
        )}

        {canManageTasks && (
          <div className="space-y-5 border-b border-slate-100 py-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-700">
                Assign task
              </h3>

              {employeesQuery.isError ? (
                <p className="mt-2 text-sm text-red-600">
                  Unable to load employees.
                </p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  <select
                    aria-label="Assign task"
                    value={assigneeId}
                    onChange={(event) =>
                      setAssigneeId(event.target.value)
                    }
                    disabled={
                      employeesQuery.isLoading ||
                      assignmentMutation.isPending
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Select an employee</option>

                    {(employeesQuery.data?.results ?? []).map(
                      (employee) => (
                        <option
                          key={employee.user}
                          value={employee.user}
                        >
                          {employee.user_name || employee.user_email}
                        </option>
                      ),
                    )}
                  </select>

                  <button
                    type="button"
                    disabled={
                      !assigneeId ||
                      assigneeId === task.assigned_to?.toString() ||
                      assignmentMutation.isPending
                    }
                    onClick={() => assignmentMutation.mutate()}
                    className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
                  >
                    {assignmentMutation.isPending
                      ? 'Assigning...'
                      : 'Assign'}
                  </button>
                </div>
              )}

              {assignmentMutation.isError && (
                <p className="mt-2 text-sm text-red-600">
                  Unable to assign this task.
                </p>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-700">
                Add prerequisite
              </h3>

              {availableTasksQuery.isError ? (
                <p className="mt-2 text-sm text-red-600">
                  Unable to load available tasks.
                </p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  <select
                    aria-label="Prerequisite task"
                    value={prerequisiteTaskId}
                    onChange={(event) =>
                      setPrerequisiteTaskId(event.target.value)
                    }
                    disabled={
                      availableTasksQuery.isLoading ||
                      createDependencyMutation.isPending
                    }
                    className="min-w-56 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Select a prerequisite</option>

                    {(availableTasksQuery.data?.results ?? [])
                      .filter((candidate) => candidate.id !== task.id)
                      .map((candidate) => (
                        <option
                          key={candidate.id}
                          value={candidate.id}
                        >
                          {candidate.title}
                        </option>
                      ))}
                  </select>

                  <button
                    type="button"
                    disabled={
                      !prerequisiteTaskId ||
                      createDependencyMutation.isPending ||
                      dependenciesQuery.data?.some(
                        (dependency) =>
                          dependency.prerequisite_task ===
                            prerequisiteTaskId &&
                          dependency.dependent_task === task.id,
                      )
                    }
                    onClick={() =>
                      createDependencyMutation.mutate()
                    }
                    className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
                  >
                    Add dependency
                  </button>
                </div>
              )}

              {createDependencyMutation.isError && (
                <p className="mt-2 text-sm text-red-600">
                  Unable to create this dependency.
                </p>
              )}
            </div>
          </div>
        )}

        <div className="grid gap-6 pt-6 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Title
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {task.title}
            </p>
          </div>

          <div className="sm:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Description
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-900">
              {task.description || '—'}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Status
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {formatLabel(task.status)}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Priority
            </p>

            {!isEditingDetails ? (
              <>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {formatLabel(task.priority)}
                </p>

                {canManageTasks &&
                  !['COMPLETED', 'CANCELLED'].includes(task.status) && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditPriority(task.priority)
                        setEditDueDate(task.due_date ?? '')
                        setIsEditingDetails(true)
                      }}
                      className="mt-2 text-sm font-semibold text-blue-700 hover:underline"
                    >
                      Edit task
                    </button>
                  )}
              </>
            ) : (
              <div className="mt-3 space-y-3">
                <div>
                  <label
                    htmlFor="task-priority"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Priority
                  </label>
                  <select
                    id="task-priority"
                    value={editPriority}
                    onChange={(event) =>
                      setEditPriority(event.target.value as TaskPriority)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="task-due-date"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Due date
                  </label>
                  <input
                    id="task-due-date"
                    type="date"
                    value={editDueDate}
                    onChange={(event) => setEditDueDate(event.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                {updateDetailsMutation.isError && (
                  <p role="alert" className="text-sm text-red-600">
                    Unable to update task details. Please try again.
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={updateDetailsMutation.isPending}
                    onClick={() => updateDetailsMutation.mutate()}
                    className="rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {updateDetailsMutation.isPending ? 'Saving...' : 'Save'}
                  </button>

                  <button
                    type="button"
                    disabled={updateDetailsMutation.isPending}
                    onClick={() => {
                      setIsEditingDetails(false)
                      updateDetailsMutation.reset()
                    }}
                    className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Journey ID
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {task.journey}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Activity template ID
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {task.activity_template}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Assigned to
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {task.assigned_to_name ||
                (task.assigned_to
                  ? `User #${task.assigned_to}`
                  : 'Unassigned')}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Due date
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {task.due_date ?? '—'}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Started at
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {formatDate(task.started_at)}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Completed at
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {formatDate(task.completed_at)}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Created at
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {formatDate(task.created_at)}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Last updated
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {formatDate(task.updated_at)}
            </p>
          </div>
        </div>
      </section>

      <section
        aria-label="Task dependencies"
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="border-b border-slate-100 pb-4 text-lg font-semibold text-slate-900">
          Task dependencies
        </h2>

        {dependenciesQuery.isLoading ? (
          <p className="pt-4 text-sm text-slate-500">
            Loading dependencies...
          </p>
        ) : dependenciesQuery.isError ? (
          <p className="pt-4 text-sm text-red-600">
            Unable to load task dependencies.
          </p>
        ) : (
          <div className="space-y-5 pt-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-700">
                Prerequisite tasks
              </h3>

              {prerequisiteTasks.length ? (
                <ul className="mt-2 list-inside list-disc space-y-2 text-sm text-slate-700">
                  {prerequisiteTasks.map((dependency) => (
                    <li
                      key={dependency.id}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>{dependency.prerequisite_title}</span>

                      {canManageTasks && (
                        <button
                          type="button"
                          onClick={() =>
                            deleteDependencyMutation.mutate(dependency.id)
                          }
                          disabled={deleteDependencyMutation.isPending}
                          className="text-xs font-medium text-red-600 hover:underline disabled:opacity-40"
                        >
                          Remove
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-500">
                  No prerequisite tasks.
                </p>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-700">
                Dependent tasks
              </h3>

              {dependentTasks.length ? (
                <ul className="mt-2 list-inside list-disc space-y-2 text-sm text-slate-700">
                  {dependentTasks.map((dependency) => (
                    <li
                      key={dependency.id}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>{dependency.dependent_title}</span>

                      {canManageTasks && (
                        <button
                          type="button"
                          onClick={() =>
                            deleteDependencyMutation.mutate(dependency.id)
                          }
                          disabled={deleteDependencyMutation.isPending}
                          className="text-xs font-medium text-red-600 hover:underline disabled:opacity-40"
                        >
                          Remove
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-500">
                  No dependent tasks.
                </p>
              )}
            </div>

            {deleteDependencyMutation.isError && (
              <p className="mt-3 text-sm text-red-600">
                Unable to remove this dependency.
              </p>
            )}
          </div>
        )}
      </section>

      <section
        aria-label="Task history"
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="border-b border-slate-100 pb-4 text-lg font-semibold text-slate-900">
          Workflow history
        </h2>

        {historyQuery.isLoading ? (
          <p className="pt-4 text-sm text-slate-500">
            Loading workflow history...
          </p>
        ) : historyQuery.isError ? (
          <p className="pt-4 text-sm text-red-600">
            Unable to load workflow history.
          </p>
        ) : historyQuery.data?.results?.length ? (
          <div className="divide-y divide-slate-100">
            {historyQuery.data.results.map((event) => (
              <div key={event.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">
                    {formatLabel(event.event_type)}
                  </p>
                  <span className="text-xs text-slate-500">
                    {formatDate(event.created_at)}
                  </span>
                </div>

                <p className="mt-1 text-sm text-slate-600">
                  Actor: {event.actor_name || 'System'}
                </p>

                <p className="mt-1 text-sm text-slate-600">
                  Outcome: {formatLabel(event.outcome)}
                </p>

                {event.details && (
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                    {JSON.stringify(event.details, null, 2)}
                  </pre>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="pt-4 text-sm text-slate-500">
            No workflow history available.
          </p>
        )}
      </section>
    </div>
  )
}
