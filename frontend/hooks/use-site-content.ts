import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import type {
  SiteContent,
  SitePageKey,
  SitePageRecord,
  SitePageSummary,
} from '@/lib/site-content';

const KEY = ['site-content'] as const;

function usePageQuery(key: string | undefined) {
  return useQuery({
    queryKey: [...KEY, 'detail', key],
    queryFn: () => apiClient.get<SitePageRecord>(`/site-content/${key}/`),
    enabled: !!key,
  });
}

/** A page's content for client components; undefined until the API answers. */
export function useSiteContent<K extends SitePageKey>(key: K): SiteContent<K> | undefined {
  const { data } = usePageQuery(key);
  return data?.content as SiteContent<K> | undefined;
}

/** CMS: schema and content of one page. */
export function useSitePage(key: string | undefined) {
  return usePageQuery(key);
}

/** CMS: every editable page. */
export function useSitePages() {
  return useQuery({
    queryKey: [...KEY, 'list'],
    queryFn: () => apiClient.get<SitePageSummary[]>('/site-content/'),
  });
}

/** CMS: send the changed fields; the rest of the page stays as saved. */
export function useSaveSitePage(key: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (content: Record<string, unknown>) =>
      apiClient.patch<SitePageRecord>(`/site-content/${key}/`, { content }),
    onSuccess: (record) => {
      queryClient.setQueryData([...KEY, 'detail', key], record);
      queryClient.invalidateQueries({ queryKey: [...KEY, 'list'] });
    },
  });
}
