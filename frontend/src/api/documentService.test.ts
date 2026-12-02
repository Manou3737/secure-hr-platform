
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AxiosProgressEvent } from 'axios'

import api from './client'
import { createDocument } from './documentService'
import type { HRDocument } from './documentService'

vi.mock('./client', () => ({
  default: {
    post: vi.fn(),
  },
}))

const mockDocument = { id: 'document-1' } as HRDocument

describe('documentService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.post).mockResolvedValue({
      data: mockDocument,
    } as never)
  })

  it('uploads a document using multipart FormData', async () => {
    const file = new File(['document content'], 'identity.pdf', {
      type: 'application/pdf',
    })

    const result = await createDocument({
      title: 'Identity document',
      document_type: 'IDENTITY_DOCUMENT',
      document_file: file,
      expires_at: '2027-12-31',
    })

    expect(result).toEqual(mockDocument)
    expect(api.post).toHaveBeenCalledTimes(1)

    const [, formData, config] = vi.mocked(api.post).mock.calls[0]!

    expect(formData).toBeInstanceOf(FormData)
    expect((formData as FormData).get('title')).toBe('Identity document')
    expect((formData as FormData).get('document_type')).toBe(
      'IDENTITY_DOCUMENT',
    )
    expect((formData as FormData).get('document_file')).toBe(file)
    expect((formData as FormData).get('expires_at')).toBe('2027-12-31')
    expect((formData as FormData).has('employee')).toBe(false)
    expect(config?.headers?.['Content-Type']).toBeUndefined()
  })

  it('reports upload progress through the callback', async () => {
    const onUploadProgress = vi.fn()

    const file = new File(['document content'], 'identity.pdf', {
      type: 'application/pdf',
    })

    await createDocument(
      {
        title: 'Identity document',
        document_type: 'IDENTITY_DOCUMENT',
        document_file: file,
      },
      onUploadProgress,
    )

    const config = vi.mocked(api.post).mock.calls[0]![2]

    config?.onUploadProgress?.({
      loaded: 45,
      total: 100,
    } as AxiosProgressEvent)

    expect(onUploadProgress).toHaveBeenCalledWith(45)
  })

  it('includes the employee ID when provided', async () => {
    const file = new File(['document content'], 'contract.pdf', {
      type: 'application/pdf',
    })

    await createDocument({
      title: 'Employment contract',
      document_type: 'EMPLOYMENT_CONTRACT',
      document_file: file,
      employee: 42,
    })

    const formData = vi.mocked(api.post).mock.calls[0]![1] as FormData

    expect(formData.get('employee')).toBe('42')
  })
})
