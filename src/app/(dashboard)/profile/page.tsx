import { Notifications } from '@/components/notifications';
import { ProfileForm } from '@/components/profile-form';
import { PageTitle } from '@/components/ui';
import { ANSWER_FIELDS, AnswersSchema, kitConfigured } from '@/lib/kit';
import { prisma } from '@/lib/prisma';
import { pushConfigured } from '@/lib/push';

export const dynamic = 'force-dynamic';
export const maxDuration = 150;

export default async function Profile() {
  const profile = await prisma.candidateProfile.findUnique({ where: { id: 1 } });
  return <><PageTitle note="Your resume and answers are used only to write your application drafts.">Profile</PageTitle>
    <section className="box notifications"><h2>Notifications</h2><p className="muted">One notification per scan when it finds strong matches. Each device is set separately.</p>
      {process.env.VAPID_PUBLIC_KEY && pushConfigured() ? <Notifications publicKey={process.env.VAPID_PUBLIC_KEY} /> : <p className="muted">To use them, add the notification keys described in the README.</p>}
    </section>
    <ProfileForm resumeText={profile?.resumeText ?? ''} answers={AnswersSchema.parse(profile?.answers ?? {})} fields={ANSWER_FIELDS} canRead={kitConfigured()} saved={Boolean(profile)} /></>;
}
