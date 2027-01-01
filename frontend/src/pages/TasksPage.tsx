
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { getEmployees } from '../api/employeeService'
import {
  assignTask,
  getTasks,
  transitionTask,
} from '../api/taskService'
import type {
  OnboardingTask,
  TaskPriority,
  TaskStatus,
} from '../api/taskService'

import DataTable from '../components/ui/DataTable'
import type { TableColumn } from '../components/ui/DataTable'
import StatusBadge from '../components/ui/StatusBadge'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import Loading from '../components/ui/Loading'
import ErrorMessage from '../components/ui/ErrorMessage'

const PAGE_SIZE = 20

const ALLOWED_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  PENDING: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  BLOCKED: ['PENDING'],
  COMPLETED: [],
  CANCELLED: [],
}

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function formatDate(value: string | null) {
  if (!value) return '—'

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)

  if (dateOnlyMatch) {
    const [, year, month, day] = dateOnlyMatch

    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
    }).format(
      new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))),
    )
  }

  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-US')
}

function getPriorityClass(priority: string) {
  switch (priority) {
    case 'URGENT':
      return 'bg-red-100 text-red-800'
    case 'HIGH':
      return 'bg-orange-100 text-orange-800'
    case 'MEDIUM':
      return 'bg-yellow-100 text-yellow-800'
    case 'LOW':
      return 'bg-slate-100 text-slate-700'
    default:
      return 'bg-slate-100 text-slate-700'
  }
}

export default function TasksPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<TaskStatus | ''>('')
  const [priority, setPriority] = useState<TaskPriority | ''>('')
  const [assignedTo, setAssignedTo] = useState('')
  const [assignmentSelections, setAssignmentSelections] = useState<
    Record<string, string>
  >({})
  const [selectedTask, setSelectedTask] = useState<OnboardingTask | null>(null)
  const [targetStatus, setTargetStatus] = useState<TaskStatus | null>(null)

  const role = user?.role

  const canManageTasks =
    role === 'SUPER_ADMIN' ||
    role === 'HR_ADMIN' ||
    role === 'HR_MANAGER'

  const tasksQuery = useQuery({
    queryKey: ['onboarding-tasks', page, status, priority, assignedTo],
    queryFn: () =>
      getTasks({
        page,
        page_size: PAGE_SIZE,
        ...(status ? { status } : {}),
        ...(priority ? { priority } : {}),
        ...(assignedTo ? { assigned_to: Number(assignedTo) } : {}),
      }),
    enabled: user !== null,
  })

  const employeesQuery = useQuery({
    queryKey: ['onboarding-assignees'],
    queryFn: () => getEmployees({ page: 1, page_size: 100 }),
    enabled: user !== null && canManageTasks,
  })

  const transitionMutation = useMutation({
    mutationFn: (input: { id: string; targetStatus: TaskStatus }) =>
      transitionTask(input.id, input.targetStatus),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['onboarding-tasks'],
      })
      setSelectedTask(null)
      setTargetStatus(null)
    },
  })

  const assignmentMutation = useMutation({
    mutationFn: (input: { taskId: string; userId: number }) =>
      assignTask(input.taskId, input.userId),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: ['onboarding-tasks'],
      })
      setAssignmentSelections((previous) => {
        const next = { ...previous }
        delete next[variables.taskId]
        return next
      })
    },
  })

  function requestTransition(task: OnboardingTask, nextStatus: TaskStatus) {
    setSelectedTask(task)
    setTargetStatus(nextStatus)
  }

  function confirmTransition() {
    if (!selectedTask || !targetStatus) return

    transitionMutation.mutate({
      id: selectedTask.id,
      targetStatus,
    })
  }

  const employees = employeesQuery.data?.results ?? []

  const columns: TableColumn<OnboardingTask>[] = [
    {
      key: 'title',
      header: 'Task',
      render: (task) => (
        <div className="min-w-40">
          <Link
            to={`/onboarding/tasks/${task.id}`}
            className="font-medium text-blue-700 hover:underline"
          >
            {task.title}
          </Link>
          {task.description && (
            <p className="mt-1 text-xs text-slate-500">
              {task.description}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (task) => (
        <span
          className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${getPriorityClass(task.priority)}`}
        >
          {formatLabel(task.priority)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (task) => <StatusBadge status={task.status} />,
    },
    {
      key: 'assigned_to',
      header: 'Assigned to',
      render: (task) => (
        <div className="min-w-44 space-y-2">
          <span className="block text-sm">
            {task.assigned_to_name ||
              (task.assigned_to ? `User #${task.assigned_to}` : 'Unassigned')}
          </span>

          {canManageTasks && (
            <div className="flex flex-wrap gap-1">
              <select
                aria-label={`Assign ${task.title}`}
                value={
                  assignmentSelections[task.id] ??
                  (task.assigned_to?.toString() ?? '')
                }
                onChange={(event) =>
                  setAssignmentSelections((previous) => ({
                    ...previous,
                    [task.id]: event.target.value,
                  }))
                }
                disabled={employeesQuery.isLoading || assignmentMutation.isPending}
                className="max-w-44 rounded border border-slate-300 px-2 py-1 text-xs"
              >
                <option value="">Unassigned</option>
                {employees.map((employee) => (
                  <option key={employee.user} value={employee.user}>
                    {employee.user_name || employee.user_email}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={
                  assignmentMutation.isPending ||
                  !assignmentSelections[task.id] ||
                  assignmentSelections[task.id] ===
                    task.assigned_to?.toString()
                }
                onClick={() => {
                  const userId = Number(assignmentSelections[task.id])
                  if (userId) {
                    assignmentMutation.mutate({
                      taskId: task.id,
                      userId,
                    })
                  }
                }}
                className="text-xs font-medium text-blue-700 underline disabled:opacity-40"
              >
                Assign
              </button>
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'due_date',
      header: 'Due date',
      render: (task) => formatDate(task.due_date),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (task) => {
        const availableTransitions = ALLOWED_TRANSITIONS[task.status]

        if (!canManageTasks || availableTransitions.length === 0) {
          return <span className="text-sm text-slate-400">—</span>
        }

        return (
          <div className="flex flex-wrap gap-2">
            {availableTransitions.map((nextStatus) => (
              <button
                key={nextStatus}
                type="button"
                onClick={() => requestTransition(task, nextStatus)}
                disabled={transitionMutation.isPending}
                className="text-sm font-medium text-blue-700 underline disabled:opacity-50"
              >
                {formatLabel(nextStatus)}
              </button>
            ))}
          </div>
        )
      },
    },
  ]

  if (!user) {
    return (
      <div className="mx-auto max-w-7xl">
        <ErrorMessage message="Unable to identify the current user." />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-slate-900">
          Onboarding Tasks
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          View onboarding tasks and track their progress according to your
          access permissions.
        </p>
      </section>

      <section className="flex flex-wrap items-end gap-4 rounded-lg border border-slate-200 bg-white p-4">
        <div>
          <label htmlFor="task-status" className="mb-1 block text-sm font-medium">
            Status
          </label>
          <select
            id="task-status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as TaskStatus | '')
              setPage(1)
            }}
            className="rounded border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All statuses</option>
            {(['PENDING', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED'] as const).map(
              (value) => (
                <option key={value} value={value}>
                  {formatLabel(value)}
                </option>
              ),
            )}
          </select>
        </div>

        <div>
          <label htmlFor="task-priority" className="mb-1 block text-sm font-medium">
            Priority
          </label>
          <select
            id="task-priority"
            value={priority}
            onChange={(event) => {
              setPriority(event.target.value as TaskPriority | '')
              setPage(1)
            }}
            className="rounded border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All priorities</option>
            {(['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const).map((value) => (
              <option key={value} value={value}>
                {formatLabel(value)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="task-assignee" className="mb-1 block text-sm font-medium">
            Assigned user
          </label>
          <select
            id="task-assignee"
            value={assignedTo}
            onChange={(event) => {
              setAssignedTo(event.target.value)
              setPage(1)
            }}
            className="rounded border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All users</option>
            {employees.map((employee) => (
              <option key={employee.user} value={employee.user}>
                {employee.user_name || employee.user_email}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            setStatus('')
            setPriority('')
            setAssignedTo('')
            setPage(1)
          }}
          className="text-sm font-medium text-blue-700 underline"
        >
          Clear filters
        </button>
      </section>

      {transitionMutation.isError && (
        <ErrorMessage message="The task status could not be changed. Check the task prerequisites, its current status and your permissions." />
      )}

      {assignmentMutation.isError && (
        <ErrorMessage message="The task could not be assigned. Check the selected employee and your permissions." />
      )}

      {employeesQuery.isError && canManageTasks && (
        <ErrorMessage message="Unable to load employees for task assignment." />
      )}

      {tasksQuery.isLoading && (
        <Loading message="Loading onboarding tasks..." />
      )}

      {tasksQuery.isError && (
        <div className="space-y-3">
          <ErrorMessage message="Unable to load onboarding tasks." />
          <button
            type="button"
            onClick={() => tasksQuery.refetch()}
            className="text-sm font-semibold text-blue-700 underline"
          >
            Try again
          </button>
        </div>
      )}

      {tasksQuery.data && !tasksQuery.isError && (
        <DataTable<OnboardingTask>
          columns={columns}
          data={tasksQuery.data.results}
          rowKey={(task) => task.id}
          emptyMessage="No onboarding tasks found."
          pageSize={PAGE_SIZE}
          serverPagination={{
            page,
            totalCount: tasksQuery.data.count,
            onPageChange: setPage,
          }}
        />
      )}

      <ConfirmDialog
        open={selectedTask !== null && targetStatus !== null}
        title="Change task status"
        message={
          selectedTask && targetStatus
            ? `Change "${selectedTask.title}" from ${formatLabel(selectedTask.status)} to ${formatLabel(targetStatus)}?`
            : ''
        }
        confirmLabel="Confirm"
        cancelLabel="Cancel"
        variant="primary"
        onConfirm={confirmTransition}
        onCancel={() => {
          if (!transitionMutation.isPending) {
            setSelectedTask(null)
            setTargetStatus(null)
          }
        }}
      />
    </div>
  )
}
