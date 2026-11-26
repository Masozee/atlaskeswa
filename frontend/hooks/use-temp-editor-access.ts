/**
 * Temporary editor login for a single survey response (admin only).
 *
 * The backend issues `<id>@atlaskeswa.id` with a random password valid for
 * two days; that account can only open and save this survey's edit page.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

export interface TempEditorAccess {
  email: string;
  exists: boolean;
  is_active?: boolean;
  expires_at?: string;
  created_at?: string;
  updated_at?: string;
  created_by_name?: string | null;
  /** Only present in the response that generated it; never stored server-side in plain text. */
  password?: string;
}

const key = (id: number) => ['survey-temp-access', id] as const;

export function useTempEditorAccess(id: number, enabled = true) {
  return useQuery({
    queryKey: key(id),
    queryFn: () => apiClient.get<TempEditorAccess>(`/surveys/responses/${id}/temp-access/`),
    enabled: enabled && Number.isFinite(id),
  });
}

export function useGenerateTempEditorAccess(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.post<TempEditorAccess>(`/surveys/responses/${id}/temp-access/`, {}),
    onSuccess: (data) => {
      // Cache without the password so it is not shown again after a refetch.
      const rest = { ...data };
      delete rest.password;
      queryClient.setQueryData(key(id), rest);
    },
  });
}

export function useRevokeTempEditorAccess(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.delete<TempEditorAccess>(`/surveys/responses/${id}/temp-access/`),
    onSuccess: (data) => queryClient.setQueryData(key(id), data),
  });
}
