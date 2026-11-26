'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Logout01Icon } from 'hugeicons-react';
import { AppSidebar } from '@/components/app-sidebar';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { useCurrentUser, useLogout } from '@/hooks/use-auth';

function formatDateTime(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function FullPageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
    </div>
  );
}

/**
 * Dashboard chrome. Regular roles get the sidebar layout; a temporary editor
 * (TEMP_EDITOR) is pinned to the edit page of the one survey it was issued
 * for, with no sidebar, since the API refuses everything else for it.
 */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: user, isLoading } = useCurrentUser();
  const logout = useLogout();

  const isTempEditor = user?.role === 'TEMP_EDITOR';
  const surveyId = user?.temp_access?.survey_id;
  const allowedPath = surveyId ? `/dashboard/survey/${surveyId}/edit` : null;
  const misplaced = isTempEditor && pathname !== allowedPath;

  const handleLogout = () => {
    logout.mutate(undefined, { onSettled: () => router.push('/login') });
  };

  useEffect(() => {
    if (!isTempEditor) return;
    if (!allowedPath) {
      // Access row gone or expired: nothing this account can do.
      handleLogout();
      return;
    }
    if (pathname !== allowedPath) router.replace(allowedPath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTempEditor, allowedPath, pathname]);

  if (isLoading && !user) return <FullPageSpinner />;

  if (isTempEditor) {
    if (misplaced) return <FullPageSpinner />;
    return (
      <div className="flex min-h-screen flex-col bg-muted/50">
        <header className="flex items-center justify-between gap-4 border-b bg-white px-6 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{user.email}</p>
            <p className="text-xs text-muted-foreground">
              Editor sementara · Survei #{surveyId}
              {user.temp_access?.expires_at &&
                ` · berlaku hingga ${formatDateTime(user.temp_access.expires_at)}`}
            </p>
          </div>
          <Button variant="outline" size="sm" className="gap-2" onClick={handleLogout}>
            <Logout01Icon className="h-4 w-4" />
            Keluar
          </Button>
        </header>
        <main className="flex flex-1 flex-col">{children}</main>
      </div>
    );
  }

  return (
    <SidebarProvider
      style={
        {
          '--sidebar-width': '380px',
        } as React.CSSProperties
      }
    >
      <AppSidebar />
      <SidebarInset className="bg-muted/50">{children}</SidebarInset>
    </SidebarProvider>
  );
}
