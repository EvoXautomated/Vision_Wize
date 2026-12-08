import { describe, expect, it } from 'vitest';
import { lastWeek, renderSummary, type WeekStats } from './weekly-summary.service.js';

// SHOP_TZ = America/New_York (por defecto).
describe('lastWeek', () => {
  it('es la última semana completa, de lunes a domingo, en hora de la tienda', () => {
    // Lunes 7 de diciembre de 2026, 9:00 en Nueva York.
    const w = lastWeek(new Date('2026-12-07T14:00:00Z'));
    expect(w.monday).toBe('2026-11-30');
    expect(w.sunday).toBe('2026-12-06');
    expect(w.from.toISOString()).toBe('2026-11-30T05:00:00.000Z'); // 00:00 en Nueva York
    expect(w.to.toISOString()).toBe('2026-12-07T05:00:00.000Z');
    expect(w.prevFrom.toISOString()).toBe('2026-11-23T05:00:00.000Z');
  });

  it('el domingo por la noche (ya lunes en UTC) sigue contando la semana anterior', () => {
    expect(lastWeek(new Date('2026-12-07T03:00:00Z')).monday).toBe('2026-11-23');
  });
});

const stats = (patch: Partial<WeekStats> = {}): WeekStats => ({
  newClients: 3, visits: 10, delivered: 4, noShows: 1, appointments: 8,
  sent: 20, failed: 0, unsubscribed: 0, reviews: 2, campaigns: [], ...patch,
});

describe('renderSummary', () => {
  const data = {
    shop: 'Óptica Sol',
    monday: '2026-11-30',
    sunday: '2026-12-06',
    week: stats({ failed: 2, campaigns: [{ name: 'Navidad', recipients: 120 }] }),
    prev: stats({ newClients: 1 }),
    upcoming: { appointments: 12, overdue: 40, calls: 5 },
  };

  it('compara con la semana anterior y lista lo pendiente', () => {
    const { subject, body } = renderSummary(data);
    expect(subject).toBe('Resumen semanal de Óptica Sol: del 30 de noviembre al 6 de diciembre');
    expect(body).toContain('Clientes nuevos: 3 (semana anterior: 1)');
    expect(body).toContain('Mensajes enviados: 20 (2 fallaron)');
    expect(body).toContain('Campañas: «Navidad» a 120');
    expect(body).toContain('Llamadas pendientes en «Por llamar»: 5');
  });

  it('en el mismo mes no repite el nombre del mes', () => {
    const { subject } = renderSummary({ ...data, monday: '2026-12-07', sunday: '2026-12-13' });
    expect(subject).toContain('del 7 al 13 de diciembre');
  });
});
