import { Shell } from '@/components/shell';
import { Setup } from '@/components/setup';
import { CreateQr } from '@/components/create-qr';
import { WorkspaceTabs } from '@/components/workspace-tabs';
import { currentUser } from '@/lib/server/auth';
import { getSettings } from '@/lib/server/app-settings';
import { publicOrigin, storageConfigured } from '@/lib/server/config';
import { HttpError } from '@/lib/server/http';

export const dynamic = 'force-dynamic';
export default async function CreatePage() {
  let user;
  try { user = await currentUser(); }
  catch (error) { return <Setup auth={error instanceof HttpError} message={error instanceof HttpError ? error.message : 'Could not connect to PostgreSQL.'}/>; }
  const settings = await getSettings();
  return <Shell email={user.email} development={user.development} active="create">
    <section className="page-heading"><div><h1>Create QR</h1><p>Choose content and set an expiry.</p></div></section>
    <WorkspaceTabs active="create"/>
    <CreateQr origin={publicOrigin()} storageReady={storageConfigured()} maxImageMb={settings.maxImageMb} maxVideoMb={settings.maxVideoMb} defaultValidityDays={settings.defaultValidityDays}/>
  </Shell>;
}
