
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import {
  getTemplateById,
  updateTemplate,
  publishTemplate,
  createPhase,
  updatePhase,
  deletePhase,
  createActivity,
  updateActivity,
  deleteActivity,
  type ActivityType,
  type OnboardingPhase,
  type OnboardingActivity,
} from '../../api/onboardingService'

import Loading from '../../components/ui/Loading'
import ErrorMessage from '../../components/ui/ErrorMessage'


const ACTIVITY_TYPES: ActivityType[] = [
  'TASK',
  'DOCUMENT',
  'TRAINING',
  'ACKNOWLEDGMENT',
]

export default function OnboardingTemplateDetailPage() {
  const { id } = useParams<{ id: string }>()

  const templateQuery = useQuery({
    queryKey: ['onboarding-template', id],
    queryFn: () => getTemplateById(id!),
    enabled: Boolean(id),
  })

  if (!id) {
    return <ErrorMessage message="Invalid onboarding template ID." />
  }

  if (templateQuery.isLoading) {
    return <Loading message="Loading onboarding template..." />
  }

  if (templateQuery.isError || !templateQuery.data) {
    return (
      <div className="space-y-3">
        <ErrorMessage message="Unable to load this onboarding template." />
        <button
          type="button"
          onClick={() => templateQuery.refetch()}
          className="text-sm font-semibold text-blue-700 underline"
        >
          Try again
        </button>
        <Link
          to="/onboarding/templates"
          className="block text-sm text-blue-700 underline"
        >
          Back to templates
        </Link>
      </div>
    )
  }

  return (
    <OnboardingTemplateEditor
      key={templateQuery.data.id}
      id={id}
      template={templateQuery.data}
    />
  )
}

type Template = NonNullable<
  Awaited<ReturnType<typeof getTemplateById>>
>

function OnboardingTemplateEditor({
  id,
  template,
}: {
  id: string
  template: Template
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [name, setName] = useState(template.name)
  const [description, setDescription] = useState(template.description)

  const [phaseName, setPhaseName] = useState('')
  const [phaseDescription, setPhaseDescription] = useState('')
  const [phaseOrder, setPhaseOrder] = useState(
    (template.phases?.length ?? 0) + 1,
  )
  const [editingPhaseId, setEditingPhaseId] = useState<string | null>(null)

  const [activityPhaseId, setActivityPhaseId] = useState('')
  const [activityName, setActivityName] = useState('')
  const [activityDescription, setActivityDescription] = useState('')
  const [activityType, setActivityType] = useState<ActivityType>('TASK')
  const [activityOrder, setActivityOrder] = useState(1)
  const [activityRequired, setActivityRequired] = useState(true)
  const [activityDueDays, setActivityDueDays] = useState(7)
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null)

  const isDraft = template.status === 'DRAFT'

  async function refreshTemplate() {
    await queryClient.invalidateQueries({
      queryKey: ['onboarding-template', id],
    })
    await queryClient.invalidateQueries({
      queryKey: ['onboarding-templates'],
    })
  }

  const templateMutation = useMutation({
    mutationFn: () => updateTemplate(id, { name, description }),
    onSuccess: refreshTemplate,
  })

  const publishMutation = useMutation({
    mutationFn: () => publishTemplate(id),
    onSuccess: refreshTemplate,
  })

  const phaseMutation = useMutation({
    mutationFn: () => {
      if (editingPhaseId) {
        return updatePhase(editingPhaseId, {
          name: phaseName,
          description: phaseDescription,
          order: phaseOrder,
        })
      }

      return createPhase({
        template: id,
        name: phaseName,
        description: phaseDescription,
        order: phaseOrder,
      })
    },
    onSuccess: async () => {
      setPhaseName('')
      setPhaseDescription('')
      setPhaseOrder((template.phases?.length ?? 0) + 2)
      setEditingPhaseId(null)
      await refreshTemplate()
    },
  })

  const phaseDeleteMutation = useMutation({
    mutationFn: deletePhase,
    onSuccess: refreshTemplate,
  })

  const activityMutation = useMutation({
    mutationFn: () => {
      if (editingActivityId) {
        return updateActivity(editingActivityId, {
          name: activityName,
          description: activityDescription,
          activity_type: activityType,
          order: activityOrder,
          is_required: activityRequired,
          default_due_days: activityDueDays,
        })
      }

      return createActivity({
        phase: activityPhaseId,
        name: activityName,
        description: activityDescription,
        activity_type: activityType,
        order: activityOrder,
        is_required: activityRequired,
        default_due_days: activityDueDays,
      })
    },
    onSuccess: async () => {
      resetActivityForm()
      await refreshTemplate()
    },
  })

  const activityDeleteMutation = useMutation({
    mutationFn: deleteActivity,
    onSuccess: refreshTemplate,
  })

  function resetPhaseForm() {
    setPhaseName('')
    setPhaseDescription('')
    setPhaseOrder((template.phases?.length ?? 0) + 1)
    setEditingPhaseId(null)
  }

  function resetActivityForm() {
    setActivityPhaseId('')
    setActivityName('')
    setActivityDescription('')
    setActivityType('TASK')
    setActivityOrder(1)
    setActivityRequired(true)
    setActivityDueDays(7)
    setEditingActivityId(null)
  }

  function editPhase(phase: OnboardingPhase) {
    setEditingPhaseId(phase.id)
    setPhaseName(phase.name)
    setPhaseDescription(phase.description)
    setPhaseOrder(phase.order)
  }

  function editActivity(
    phase: OnboardingPhase,
    activity: OnboardingActivity,
  ) {
    setActivityPhaseId(phase.id)
    setActivityName(activity.name)
    setActivityDescription(activity.description)
    setActivityType(activity.activity_type)
    setActivityOrder(activity.order)
    setActivityRequired(activity.is_required)
    setActivityDueDays(activity.default_due_days)
    setEditingActivityId(activity.id)
  }

  function handleDeletePhase(phase: OnboardingPhase) {
    if (
      window.confirm(
        `Delete phase "${phase.name}"? Its activities may also be affected.`,
      )
    ) {
      phaseDeleteMutation.mutate(phase.id)
    }
  }

  function handleDeleteActivity(activity: OnboardingActivity) {
    if (window.confirm(`Delete activity "${activity.name}"?`)) {
      activityDeleteMutation.mutate(activity.id)
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/onboarding/templates"
            className="text-sm font-medium text-blue-700 hover:underline"
          >
            ← Back to templates
          </Link>

          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            {template.name}
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Version {template.version} · {template.status}
          </p>
        </div>

        {isDraft && (
          <button
            type="button"
            disabled={publishMutation.isPending}
            onClick={() => {
              if (
                window.confirm(
                  'Publish this template? Its structure will become read-only.',
                )
              ) {
                publishMutation.mutate()
              }
            }}
            className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
          >
            {publishMutation.isPending ? 'Publishing...' : 'Publish template'}
          </button>
        )}
      </div>

      {(templateMutation.isError ||
        publishMutation.isError ||
        phaseMutation.isError ||
        phaseDeleteMutation.isError ||
        activityMutation.isError ||
        activityDeleteMutation.isError) && (
        <ErrorMessage message="The operation could not be completed. Check the information and try again." />
      )}

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">
          Template information
        </h2>

        <form
          onSubmit={(event) => {
            event.preventDefault()
            templateMutation.mutate()
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="template-name"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Template name
            </label>
            <input
              id="template-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={!isDraft}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="template-description"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Description
            </label>
            <textarea
              id="template-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={!isDraft}
              rows={3}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
            />
          </div>

          {isDraft && (
            <button
              type="submit"
              disabled={templateMutation.isPending}
              className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-900 disabled:opacity-50"
            >
              {templateMutation.isPending ? 'Saving...' : 'Save changes'}
            </button>
          )}
        </form>
      </section>

      <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Onboarding phases
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Organize the onboarding process into ordered phases.
          </p>
        </div>

        {template.phases?.map((phase) => (
          <div
            key={phase.id}
            className="space-y-4 rounded-lg border border-slate-200 p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-slate-900">
                  {phase.order}. {phase.name}
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  {phase.description || 'No description'}
                </p>
              </div>

              {isDraft && (
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => editPhase(phase)}
                    className="text-sm font-medium text-blue-700 hover:underline"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePhase(phase)}
                    disabled={phaseDeleteMutation.isPending}
                    className="text-sm font-medium text-red-700 hover:underline"
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-slate-700">
                Activities
              </h4>

              {phase.activities?.length ? (
                phase.activities.map((activity) => (
                  <div
                    key={activity.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {activity.order}. {activity.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {activity.activity_type} ·{' '}
                        {activity.is_required ? 'Required' : 'Optional'} · Due
                        in {activity.default_due_days} days
                      </p>
                      {activity.description && (
                        <p className="mt-1 text-sm text-slate-600">
                          {activity.description}
                        </p>
                      )}
                    </div>

                    {isDraft && (
                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={() => editActivity(phase, activity)}
                          className="text-sm font-medium text-blue-700 hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteActivity(activity)}
                          disabled={activityDeleteMutation.isPending}
                          className="text-sm font-medium text-red-700 hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500">
                  No activities in this phase.
                </p>
              )}
            </div>

            {isDraft && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    resetActivityForm()
                    setActivityPhaseId(phase.id)
                  }}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
                >
                  + Add activity to this phase
                </button>

                {activityPhaseId === phase.id && (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault()
                      activityMutation.mutate()
                    }}
                    className="mt-4 space-y-3 rounded-lg border border-dashed border-blue-300 bg-blue-50/40 p-4"
                  >
                    <h3 className="font-semibold text-slate-900">
                      {editingActivityId ? 'Edit activity' : 'Add an activity'}
                    </h3>

                    <label className="block text-sm font-medium text-slate-700">
                      Activity name
                      <input
                        value={activityName}
                        onChange={(event) =>
                          setActivityName(event.target.value)
                        }
                        required
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </label>

                    <label className="block text-sm font-medium text-slate-700">
                      Description
                      <textarea
                        value={activityDescription}
                        onChange={(event) =>
                          setActivityDescription(event.target.value)
                        }
                        rows={2}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </label>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="block text-sm font-medium text-slate-700">
                        Activity type
                        <select
                          value={activityType}
                          onChange={(event) =>
                            setActivityType(event.target.value as ActivityType)
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          {ACTIVITY_TYPES.map((type) => (
                            <option key={type} value={type}>
                              {type}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block text-sm font-medium text-slate-700">
                        Order
                        <input
                          type="number"
                          min="1"
                          value={activityOrder}
                          onChange={(event) =>
                            setActivityOrder(Number(event.target.value))
                          }
                          required
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                      </label>

                      <label className="block text-sm font-medium text-slate-700">
                        Default due days
                        <input
                          type="number"
                          min="0"
                          value={activityDueDays}
                          onChange={(event) =>
                            setActivityDueDays(Number(event.target.value))
                          }
                          required
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                      </label>

                      <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={activityRequired}
                          onChange={(event) =>
                            setActivityRequired(event.target.checked)
                          }
                          className="rounded border-slate-300"
                        />
                        Required activity
                      </label>
                    </div>

                    <div className="flex gap-3">
                      <button
                        type="submit"
                        disabled={activityMutation.isPending}
                        className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                      >
                        {activityMutation.isPending
                          ? 'Saving...'
                          : editingActivityId
                            ? 'Update activity'
                            : 'Add activity'}
                      </button>

                      <button
                        type="button"
                        onClick={resetActivityForm}
                        className="text-sm font-medium text-slate-600 hover:underline"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </div>
        ))}

        {(!template.phases || template.phases.length === 0) && (
          <p className="text-sm text-slate-500">
            No phases have been added yet.
          </p>
        )}

        {isDraft && (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              phaseMutation.mutate()
            }}
            className="space-y-3 rounded-lg border border-dashed border-slate-300 p-4"
          >
            <h3 className="font-semibold text-slate-900">
              {editingPhaseId ? 'Edit phase' : 'Add a phase'}
            </h3>

            <input
              aria-label="Phase name"
              placeholder="Phase name"
              value={phaseName}
              onChange={(event) => setPhaseName(event.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />

            <textarea
              aria-label="Phase description"
              placeholder="Description"
              value={phaseDescription}
              onChange={(event) => setPhaseDescription(event.target.value)}
              rows={2}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />

            <input
              aria-label="Phase order"
              type="number"
              min="1"
              value={phaseOrder}
              onChange={(event) =>
                setPhaseOrder(Number(event.target.value))
              }
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={phaseMutation.isPending}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {phaseMutation.isPending
                  ? 'Saving...'
                  : editingPhaseId
                    ? 'Update phase'
                    : 'Add phase'}
              </button>

              {editingPhaseId && (
                <button
                  type="button"
                  onClick={resetPhaseForm}
                  className="text-sm font-medium text-slate-600 hover:underline"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        )}
      </section>

      {template.status !== 'DRAFT' && (
        <p className="rounded-lg bg-slate-100 p-4 text-sm text-slate-600">
          This template is {template.status.toLowerCase()}. Its structure is
          read-only.
        </p>
      )}

      <button
        type="button"
        onClick={() => navigate('/onboarding/templates')}
        className="text-sm font-medium text-blue-700 hover:underline"
      >
        Back to templates
      </button>
    </div>
  )
}
