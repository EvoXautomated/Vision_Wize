import { readSheet } from 'read-excel-file/node';
import { describe, expect, it } from 'vitest';
import { clientsCsv, clientsXlsx } from './export.js';
import type { toClientJson } from './clients.service.js';

const ana = {
  firstName: 'Ana',
  lastName: 'Pérez "La Rubia"',
  phone: '13055550101',
  email: 'ana@example.com',
  birthDate: '1990-03-14',
  address: null,
  seller: { fullName: 'Marta' },
  lastExamAt: '2026-01-10',
  nextExamDue: '2027-01-10',
  tags: [{ name: 'VIP' }, { name: 'Progresivos' }],
  smsConsentAt: new Date(),
  emailConsentAt: null,
  unsubscribedAt: null,
  source: 'Instagram',
  createdAt: new Date('2026-01-10T15:00:00Z'),
} as unknown as ReturnType<typeof toClientJson>;

describe('exportación de clientes', () => {
  it('CSV con BOM, cabecera en español y comillas escapadas', () => {
    const csv = clientsCsv([ana]);
    expect(csv.startsWith('﻿"Nombre","Apellido","Teléfono"')).toBe(true);
    expect(csv).toContain('"Pérez ""La Rubia"""');
    expect(csv).toContain('"VIP, Progresivos"');
  });

  it('Excel: se vuelve a leer igual, con las fechas como fechas', async () => {
    const buffer = await clientsXlsx([ana]);
    const [head, row] = await readSheet(buffer);
    expect(head.slice(0, 5)).toEqual(['Nombre', 'Apellido', 'Teléfono', 'Correo', 'Nacimiento']);
    expect(row[1]).toBe('Pérez "La Rubia"');
    expect(row[2]).toBe('+13055550101');
    expect(row[4]).toEqual(new Date('1990-03-14T00:00:00.000Z'));
    expect(row[5]).toBeNull(); // sin dirección
    expect(row[head.indexOf('Acepta SMS')]).toBe('Sí');
    expect(row[head.indexOf('Alta')]).toEqual(new Date('2026-01-10T00:00:00.000Z'));
  });

  it('Excel sin clientes: solo la cabecera', async () => {
    expect(await readSheet(await clientsXlsx([]))).toHaveLength(1);
  });
});
