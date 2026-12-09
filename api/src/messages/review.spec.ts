import { describe, expect, it, vi } from 'vitest';
import type { Client } from '../generated/prisma/client.js';
import { MessagesService } from './messages.service.js';

const client = (id: string) => ({ id, firstName: 'Ana' }) as Client;

/** Prisma de mentira: visitas entregadas y cuántas reseñas se pidieron ya a cada cliente. */
function setup(visits: { id: string; clientId: string }[], askedBefore: string[] = []) {
  const findMany = vi.fn().mockResolvedValue(visits.map((v) => ({ ...v, client: client(v.clientId) })));
  const count = vi.fn(({ where }: { where: { clientId: string } }) =>
    Promise.resolve(askedBefore.includes(where.clientId) ? 1 : 0));
  const service = new MessagesService({ visit: { findMany }, message: { count } } as never, null as never, null as never, null as never);
  const enqueue = vi.spyOn(service, 'enqueue').mockResolvedValue({} as never);
  return { service, findMany, enqueue };
}

describe('reviewRequests', () => {
  it('pide la reseña una vez por entrega, al día siguiente', async () => {
    const { service, findMany, enqueue } = setup([{ id: 'v1', clientId: 'c1' }]);
    expect(await service.reviewRequests()).toBe(1);
    expect(enqueue).toHaveBeenCalledWith(expect.objectContaining({ kind: 'review', dedupeKey: 'review:v1' }));
    const { deliveredAt } = findMany.mock.calls[0][0].where;
    const hoursAgo = (d: Date) => (Date.now() - d.getTime()) / 3_600_000;
    expect(Math.round(hoursAgo(deliveredAt.lte))).toBe(18);
    expect(Math.round(hoursAgo(deliveredAt.gte))).toBe(7 * 24);
  });

  it('no la repite si ya se le pidió en el último año', async () => {
    const { service, enqueue } = setup([{ id: 'v1', clientId: 'c1' }, { id: 'v2', clientId: 'c2' }], ['c1']);
    expect(await service.reviewRequests()).toBe(1);
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledWith(expect.objectContaining({ dedupeKey: 'review:v2' }));
  });

  it('respeta la baja como cualquier mensaje de marketing', () => {
    const service = new MessagesService(null as never, null as never, null as never, null as never);
    const unsubscribed = { phone: '13055550101', smsConsentAt: new Date(), contactPref: 'sms', unsubscribedAt: new Date() } as Client;
    expect(service.channelFor(unsubscribed, 'review')).toHaveProperty('skip');
  });
});
