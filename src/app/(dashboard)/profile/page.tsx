import { ProfileForm } from '@/components/profile-form';
import { PageTitle } from '@/components/ui';
import { ANSWER_FIELDS, AnswersSchema, kitConfigured } from '@/lib/kit';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';
export const maxDuration = 150;

export default async function Profile() {
  const profile = await prisma.candidateProfile.findUnique({ where: { id: 1 } });
  return <><div className="top"><PageTitle icon="profile">Profile</PageTitle><p className="muted">Used only to write your application drafts.</p></div>
    <ProfileForm resumeText={profile?.resumeText ?? ''} answers={AnswersSchema.parse(profile?.answers ?? {})} fields={ANSWER_FIELDS} canRead={kitConfigured()} saved={Boolean(profile)} /></>;
}
