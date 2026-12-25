import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { sendNotification, WebPushError, findMany, deleteMany } = vi.hoisted(() => ({
  sendNotification: vi.fn(), findMany: vi.fn(), deleteMany: vi.fn(),
  WebPushError: class extends Error { constructor(public statusCode: number) { super('failed'); } }
}));
vi.mock('web-push', () => ({ sendNotification, WebPushError }));
vi.mock('../src/lib/prisma', () => ({ prisma: { pushSubscription: { findMany, deleteMany } } }));
const { renderPush, sendPush } = await import('../src/lib/push');

const job = (id: string, over = {}) => ({ id, title: `QA ${id}`, company: 'Acme', matchScore: 80, ...over });

describe('renderPush', () => {
  it('opens the job when there is one', () => {
    expect(renderPush([job('a')])).toMatchObject({ title: '80/100: QA a', body: 'Acme', url: '/jobs/a' });
  });
  it('sums up several and opens the list', () => {
    expect(renderPush(['a', 'b', 'c', 'd', 'e'].map(id => job(id)))).toMatchObject({ title: '5 new matches', body: '80: QA a at Acme\n80: QA b at Acme\n80: QA c at Acme\nand 2 more', url: '/' });
    expect(renderPush([job('a'), job('b')]).body).not.toContain('more');
  });
  it('stays under the size push services accept', () => {
    const long = '漢'.repeat(5000);
    expect(Buffer.byteLength(JSON.stringify(renderPush(['a', 'b', 'c'].map(id => job(id, { title: long, company: long })))))).toBeLessThan(3000);
  });
  it('gives a repeat the same tag, whatever the order', () => {
    expect(renderPush([job('a'), job('b')]).tag).toBe(renderPush([job('b'), job('a')]).tag);
  });
});

describe('sendPush', () => {
  const device = (name: string) => ({ endpoint: `https://${name}.test/secret-address`, p256dh: 'p', auth: 'a' });
  const message = renderPush([job('a')]);
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { vi.resetAllMocks(); });
  /** Each device's outcome: null when it arrives, or the status it fails with. */
  const send = (...outcomes: (number | null)[]) => {
    findMany.mockResolvedValue(outcomes.map((_, i) => device(`d${i}`)));
    for (const status of outcomes) if (status) sendNotification.mockRejectedValueOnce(new WebPushError(status)); else sendNotification.mockResolvedValueOnce({});
    return sendPush(message);
  };

  it('succeeds with no devices, so old matches are not saved up', async () => { expect(await send()).toBe(0); });
  it('forgets devices that are gone, without failing', async () => {
    expect(await send(410, null, 404)).toBe(1);
    expect(deleteMany.mock.calls.map(([query]) => query.where.endpoint)).toEqual([device('d0').endpoint, device('d2').endpoint]);
    expect(await send(410)).toBe(0);
  });
  it('keeps devices through a temporary failure, and fails only if nobody got it', async () => {
    expect(await send(500, null)).toBe(1);
    await expect(send(500)).rejects.toThrow('d0.test: status 500');
    expect(deleteMany).not.toHaveBeenCalled();
  });
  it('never reports the full address, which would let others send to the device', async () => {
    await expect(send(403)).rejects.not.toThrow('secret-address');
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-address');
  });
});
