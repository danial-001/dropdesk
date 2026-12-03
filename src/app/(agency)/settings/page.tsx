import { removeWorkspace, updateWorkspace } from '@/app/actions';
import { ActionForm } from '@/components/action-form';
import { env } from '@/lib/env';
import { pageResource, requireMember } from '@/server/http';
import { getWorkspace } from '@/server/services/workspaces';

export const metadata = { title: 'Settings' };
export default async function Settings() {
  const workspace = await pageResource(getWorkspace(await requireMember()));
  return <div className="page-content settings stack">
    <div className="page-heading"><h1>Settings</h1></div>
    <section className="surface section stack">
      <h2>Workspace</h2>
      <ActionForm className="fields stack" action={updateWorkspace} button="Save settings">
        <label>Workspace name<input required name="workspace" defaultValue={workspace.name} maxLength={80}/></label>
        <label>Workspace logo<input type="file" name="logo" accept=".png,.jpg,.jpeg,.webp,.svg"/><small>PNG, JPEG, WebP or SVG up to 2 MB.</small></label>
        {workspace.logoKey && <label className="check-label"><input name="removeLogo" type="checkbox"/> Remove existing logo</label>}
      </ActionForm>
    </section>
    <section className="surface section stack"><h2>Workspace limits</h2>
      <ul className="limits-list"><li>{env.WORKSPACE_QUOTA_MB} MB of stored files per workspace.</li>
        <li>Up to {env.MAX_OPEN_REQUESTS} open requests.</li>
        <li>Files are removed {env.RETENTION_DAYS} days after a request closes.</li></ul>
    </section>
    <section className="surface section stack danger-zone">
      <h2>Delete workspace</h2><p>This permanently removes the workspace, account, requests and stored files.</p>
      <ActionForm className="fields stack" action={removeWorkspace} button="Delete workspace" variant="danger">
        <label>Type <strong>{workspace.name}</strong> to confirm<input required name="confirmation" autoComplete="off" maxLength={80}/></label>
      </ActionForm>
    </section>
  </div>;
}