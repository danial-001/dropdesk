import { AgencyShell } from '@/components/agency-shell';
import { pageResource, requireMember } from '@/server/http';
import { unreadActivity } from '@/server/services/activity';
import { getWorkspace } from '@/server/services/workspaces';

export default async function AgencyLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireMember();
  const [workspace, unread] = await Promise.all([
    pageResource(getWorkspace(actor)),
    unreadActivity(actor),
  ]);
  return (
    <AgencyShell
      workspace={{
        name: workspace.name,
        userName: workspace.userName,
        hasLogo: !!workspace.logoKey,
      }}
      unread={unread}
    >
      {children}
    </AgencyShell>
  );
}
