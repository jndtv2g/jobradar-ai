'use server';
import { revalidatePath } from 'next/cache';
import { guarded } from '@/lib/guarded';
import type { Result } from '@/lib/guarded';
import { AnswersSchema, readResume, writeKit } from '@/lib/kit';
import { prisma } from '@/lib/prisma';

const MAX_PDF_BYTES = 4 * 1024 * 1024;
const MAX_RESUME_CHARS = 30_000;
/** A guard against a runaway bill, well above normal use. */
const MAX_KITS_PER_DAY = 25;

/** Returns the resume's text for you to check. Nothing is saved, and the PDF is not kept. */
export async function extractResume(form: FormData): Promise<Result<{ text: string }>> {
  return guarded<{ text: string }>(async () => {
    const file = form.get('resume');
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: 'Choose a PDF first.' };
    if (file.size > MAX_PDF_BYTES) return { ok: false, error: 'The PDF is larger than 4 MB.' };
    const pdf = Buffer.from(await file.arrayBuffer());
    if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') return { ok: false, error: 'That file is not a PDF.' };
    return { ok: true, text: await readResume(pdf) };
  });
}

export async function saveProfile(form: FormData): Promise<Result> {
  return guarded(async () => {
    const resumeText = String(form.get('resumeText') ?? '').trim();
    if (resumeText.length < 200) return { ok: false, error: 'The resume text looks too short.' };
    if (resumeText.length > MAX_RESUME_CHARS) return { ok: false, error: 'The resume text is too long.' };
    const answers = AnswersSchema.safeParse(Object.fromEntries([...form].filter(([, value]) => typeof value === 'string')));
    if (!answers.success) return { ok: false, error: 'Keep each answer under 500 characters.' };
    await prisma.candidateProfile.upsert({ where: { id: 1 }, create: { id: 1, resumeText, answers: answers.data }, update: { resumeText, answers: answers.data } });
    revalidatePath('/', 'layout');
    return { ok: true };
  });
}

export async function deleteProfile(): Promise<Result> {
  return guarded(async () => {
    // Drafts quote the resume, so they go too.
    await prisma.$transaction([prisma.applicationKit.deleteMany(), prisma.candidateProfile.deleteMany()]);
    revalidatePath('/', 'layout');
    return { ok: true };
  });
}

export async function prepareKit(jobId: string): Promise<Result> {
  return guarded(async () => {
    if (typeof jobId !== 'string') return { ok: false, error: 'Unknown job.' };
    const [job, profile, today] = await Promise.all([
      prisma.job.findUnique({ where: { id: jobId } }), prisma.candidateProfile.findUnique({ where: { id: 1 } }),
      prisma.applicationKit.count({ where: { createdAt: { gte: new Date(Date.now() - 86_400_000) } } })
    ]);
    if (!job) return { ok: false, error: 'Unknown job.' };
    if (!profile) return { ok: false, error: 'Add your resume on the Profile page first.' };
    if (today >= MAX_KITS_PER_DAY) return { ok: false, error: `Daily limit of ${MAX_KITS_PER_DAY} drafts reached. Try again tomorrow.` };
    const { kit, usage } = await writeKit(job, profile.resumeText, AnswersSchema.parse(profile.answers));
    await prisma.applicationKit.create({ data: { jobId, content: kit, ...usage } });
    revalidatePath(`/jobs/${jobId}`);
    return { ok: true };
  });
}
