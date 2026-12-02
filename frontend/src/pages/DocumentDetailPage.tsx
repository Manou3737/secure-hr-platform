
import { useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import {
  createDocumentVersion,
  getDocumentById,
  getDocumentReviews,
  getDocumentVersions,
} from '../api/documentService'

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

function formatFileSize(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export default function DocumentDetailPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadError, setUploadError] = useState('')

  const fileInputRef = useRef<HTMLInputElement>(null)

  const isValidId =
    id !== undefined &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)

  const documentQuery = useQuery({
    queryKey: ['hr-document', id],
    queryFn: () => getDocumentById(id!),
    enabled: isValidId,
  })

  const document = documentQuery.data

  const versionsQuery = useQuery({
    queryKey: ['hr-document-versions', id],
    queryFn: () => getDocumentVersions(id!),
    enabled: isValidId && !!document,
  })

  const reviewsQuery = useQuery({
    queryKey: ['hr-document-reviews', id],
    queryFn: () => getDocumentReviews(id!),
    enabled: isValidId && !!document,
  })

  const versionMutation = useMutation({
    mutationFn: (file: File) =>
      createDocumentVersion(id!, file, setUploadProgress),

    onSuccess: async () => {
      setSelectedFile(null)
      setUploadProgress(0)
      setUploadError('')

      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['hr-document-versions', id],
        }),
        queryClient.invalidateQueries({
          queryKey: ['hr-document', id],
        }),
      ])
    },

    onError: () => {
      setUploadError(
        'Unable to upload this version. Check your permissions and try again.',
      )
    },
  })

  function handleVersionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!selectedFile || versionMutation.isPending) return

    setUploadError('')
    setUploadProgress(0)
    versionMutation.mutate(selectedFile)
  }

  if (!isValidId) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <ErrorMessage message="Invalid document ID." />
        <Link
          to="/documents"
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          Back to documents
        </Link>
      </div>
    )
  }

  if (documentQuery.isLoading) {
    return <Loading message="Loading document details..." />
  }

  if (documentQuery.isError || !document) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <ErrorMessage message="Unable to load this document. It may not exist or you may not have permission to view it." />

        <button
          type="button"
          onClick={() => documentQuery.refetch()}
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          Retry
        </button>

        <div>
          <Link
            to="/documents"
            className="text-sm font-semibold text-blue-700 hover:underline"
          >
            Back to documents
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          to="/documents"
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          ← Back to documents
        </Link>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
          Document details
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Document ID: {document.id}
        </p>
      </div>

      <section
        aria-label="Document information"
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="border-b border-slate-100 pb-4 text-lg font-semibold text-slate-900">
          Document information
        </h2>

        <div className="grid gap-6 pt-6 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Title
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {document.title}
            </p>
          </div>

          <div className="sm:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Original filename
            </p>
            <p className="mt-1 break-all text-sm text-slate-900">
              {document.original_filename}
            </p>
          </div>

          {[
            ['Document type', formatLabel(document.document_type)],
            ['Status', formatLabel(document.status)],
            ['Employee ID', String(document.employee)],
            ['File size', formatFileSize(document.size_bytes)],
            ['MIME type', document.mime_type],
            ['Uploaded by user ID', String(document.uploaded_by)],
            ['Verified by user ID', String(document.verified_by ?? '—')],
            ['Uploaded at', formatDate(document.uploaded_at)],
            ['Last updated', formatDate(document.updated_at)],
            ['Verified at', formatDate(document.verified_at)],
            ['Expiration date', document.expires_at ?? '—'],
          ].map(([label, value]) => (
            <div key={label}>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {label}
              </p>
              <p className="mt-1 break-words text-sm font-medium text-slate-900">
                {value}
              </p>
            </div>
          ))}

          {document.rejection_reason && (
            <div className="sm:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Rejection reason
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-900">
                {document.rejection_reason}
              </p>
            </div>
          )}
        </div>
      </section>

      <section
        aria-label="Document version history"
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="border-b border-slate-100 pb-4 text-lg font-semibold text-slate-900">
          Version history
        </h2>

        {versionsQuery.isLoading && (
          <p className="py-4 text-sm text-slate-500">
            Loading versions...
          </p>
        )}

        {versionsQuery.isError && (
          <ErrorMessage message="Unable to load document versions." />
        )}

        {versionsQuery.data?.length === 0 && (
          <p className="py-4 text-sm text-slate-500">
            No additional versions are available.
          </p>
        )}

        {versionsQuery.data && versionsQuery.data.length > 0 && (
          <div className="mt-4 divide-y divide-slate-100">
            {versionsQuery.data.map((version) => (
              <div
                key={version.id}
                className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Version {version.version_number}
                  </p>
                  <p className="mt-1 break-all text-sm text-slate-600">
                    {version.original_filename}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {version.mime_type} · {formatFileSize(version.size_bytes)}
                  </p>
                </div>

                <div className="text-sm text-slate-500 sm:text-right">
                  <p>Created by: {version.created_by}</p>
                  <p>{formatDate(version.created_at)}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={handleVersionSubmit}
          className="mt-6 space-y-4 border-t border-slate-100 pt-6"
        >
          <h3 className="text-base font-semibold text-slate-900">
            Upload a new version
          </h3>

          <div>
            <label
              htmlFor="document-version-file"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Select file
            </label>

            <input
              ref={fileInputRef}
              id="document-version-file"
              type="file"
              onChange={(event) =>
                setSelectedFile(event.target.files?.[0] ?? null)
              }
              disabled={versionMutation.isPending}
              className="block w-full text-sm text-slate-700 file:mr-4 file:rounded-lg file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
            />
          </div>

          {uploadError && (
            <p role="alert" className="text-sm text-red-700">
              {uploadError}
            </p>
          )}

          {versionMutation.isPending && (
            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-600">
                <span>Uploading version...</span>
                <span>{uploadProgress}%</span>
              </div>

              <div
                className="h-2 overflow-hidden rounded-full bg-slate-200"
                role="progressbar"
                aria-label="Upload progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={uploadProgress}
              >
                <div
                  className="h-full rounded-full bg-blue-600 transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {versionMutation.isSuccess && (
            <p role="status" className="text-sm text-green-700">
              New document version uploaded successfully.
            </p>
          )}

          <button
            type="submit"
            disabled={!selectedFile || versionMutation.isPending}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {versionMutation.isPending ? 'Uploading...' : 'Upload new version'}
          </button>
        </form>
      </section>

      <section
        aria-label="Document review history"
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="border-b border-slate-100 pb-4 text-lg font-semibold text-slate-900">
          Review history
        </h2>

        {reviewsQuery.isLoading && (
          <p className="py-4 text-sm text-slate-500">
            Loading review history...
          </p>
        )}

        {reviewsQuery.isError && (
          <ErrorMessage message="Unable to load document review history." />
        )}

        {reviewsQuery.data?.length === 0 && (
          <p className="py-4 text-sm text-slate-500">
            No reviews have been recorded for this document.
          </p>
        )}

        {reviewsQuery.data && reviewsQuery.data.length > 0 && (
          <div className="mt-4 divide-y divide-slate-100">
            {reviewsQuery.data.map((review) => (
              <div key={review.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">
                    {formatLabel(review.decision)}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatDate(review.reviewed_at)}
                  </p>
                </div>

                <p className="mt-1 text-sm text-slate-600">
                  Reviewer: {review.reviewer}
                  {review.version !== null &&
                    ` · Version: ${review.version}`}
                </p>

                {review.comment && (
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
                    {review.comment}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
