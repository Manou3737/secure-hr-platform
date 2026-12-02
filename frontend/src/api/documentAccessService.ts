
import api from './client'
import type { PaginatedResponse } from './employeeService'

export interface DocumentAccessLog {
  id: string | number
  document: string
  document_title: string | null
  user: number | null
  user_email: string | null
  action: string
  ip_address: string | null
  user_agent: string
  request_path: string
  details: string
  created_at: string
}

export interface DocumentAccessLogParams {
  page?: number
  page_size?: number
  action?: string
  user?: number
  document?: string
  created_after?: string
  created_before?: string
  search?: string
  ordering?: string
}

export async function getDocumentAccessLogs(
  params: DocumentAccessLogParams = {},
): Promise<PaginatedResponse<DocumentAccessLog>> {
  const response = await api.get<PaginatedResponse<DocumentAccessLog>>(
    '/employees/document-access-logs/',
    {
      params: {
        page: params.page ?? 1,
        page_size: params.page_size ?? 20,
        action: params.action || undefined,
        user: params.user || undefined,
        document: params.document || undefined,
        created_after: params.created_after || undefined,
        created_before: params.created_before || undefined,
        search: params.search || undefined,
        ordering: params.ordering ?? '-created_at',
      },
    },
  )

  return response.data
}
