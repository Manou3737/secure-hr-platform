
import api from './client'
import type { PaginatedResponse } from './employeeService'

export interface DocumentFolder {
  id: number
  name: string
  parent: number | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface DocumentFolderParams {
  page?: number
  page_size?: number
  search?: string
  ordering?: string
}

export interface CreateDocumentFolderData {
  name: string
  parent?: number | null
}

export type UpdateDocumentFolderData = Partial<CreateDocumentFolderData> & {
  is_active?: boolean
}

const FOLDERS_URL = '/employees/document-folders/'

export async function getDocumentFolders(
  params: DocumentFolderParams = {},
): Promise<PaginatedResponse<DocumentFolder>> {
  const response = await api.get<PaginatedResponse<DocumentFolder>>(
    FOLDERS_URL,
    {
      params: {
        ...params,
        page: params.page ?? 1,
        page_size: params.page_size ?? 100,
      },
    },
  )

  return response.data
}

export async function createDocumentFolder(
  data: CreateDocumentFolderData,
): Promise<DocumentFolder> {
  const response = await api.post<DocumentFolder>(
    FOLDERS_URL,
    data,
  )

  return response.data
}

export async function updateDocumentFolder(
  id: number,
  data: UpdateDocumentFolderData,
): Promise<DocumentFolder> {
  const response = await api.patch<DocumentFolder>(
    `${FOLDERS_URL}${id}/`,
    data,
  )

  return response.data
}
