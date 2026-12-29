import writeXlsxFile, { type Row } from 'write-excel-file/node';
import { csvRow } from '../common/csv.js';
import type { toClientJson } from './clients.service.js';

type ClientJson = ReturnType<typeof toClientJson>;

/**
 * Columnas de la exportación de clientes. Las de datos del cliente se llaman
 * como las que reconoce la importación, así que el archivo se puede volver a
 * importar; las demás salen en el informe como columnas sin usar.
 */
const COLUMNS: { header: string; width: number; date?: true; value: (c: ClientJson) => string | null }[] = [
  { header: 'Nombre', width: 16, value: (c) => c.firstName },
  { header: 'Apellido', width: 18, value: (c) => c.lastName },
  { header: 'Teléfono', width: 16, value: (c) => (c.phone ? `+${c.phone}` : null) },
  { header: 'Correo', width: 28, value: (c) => c.email },
  { header: 'Nacimiento', width: 12, date: true, value: (c) => c.birthDate },
  { header: 'Dirección', width: 30, value: (c) => c.address },
  { header: 'Vendedora', width: 18, value: (c) => c.seller?.fullName ?? null },
  { header: 'Último examen', width: 14, date: true, value: (c) => c.lastExamAt },
  { header: 'Próxima revisión', width: 16, date: true, value: (c) => c.nextExamDue },
  { header: 'Etiquetas', width: 24, value: (c) => c.tags.map((t) => t.name).join(', ') },
  { header: 'Acepta SMS', width: 11, value: (c) => (c.smsConsentAt ? 'Sí' : 'No') },
  { header: 'Acepta promociones por SMS', width: 26, value: (c) => (c.smsPromoConsentAt ? 'Sí' : 'No') },
  { header: 'Acepta correo', width: 13, value: (c) => (c.emailConsentAt ? 'Sí' : 'No') },
  { header: 'Baja', width: 6, value: (c) => (c.unsubscribedAt ? 'Sí' : 'No') },
  { header: 'Cómo nos conoció', width: 18, value: (c) => c.source },
  { header: 'Alta', width: 12, date: true, value: (c) => c.createdAt.toISOString().slice(0, 10) },
];

/** CSV con BOM para que Excel abra bien los acentos. */
export function clientsCsv(rows: ClientJson[]) {
  const head = csvRow(COLUMNS.map((col) => col.header));
  return `﻿${head}${rows.map((c) => csvRow(COLUMNS.map((col) => col.value(c)))).join('')}`;
}

/** `yyyy-MM-dd` como fecha de Excel (sin hora, sin zona). */
const excelDate = (ymd: string) => new Date(`${ymd}T00:00:00.000Z`);

/** Libro de Excel con una hoja «Clientes», cabecera fija y fechas como fechas. */
export function clientsXlsx(rows: ClientJson[]): Promise<Buffer> {
  const head: Row = COLUMNS.map((col) => ({ value: col.header, fontWeight: 'bold' as const }));
  const body: Row[] = rows.map((c) =>
    COLUMNS.map((col) => {
      const v = col.value(c);
      if (!v) return null;
      return col.date ? { value: excelDate(v), type: Date, format: 'mm/dd/yyyy' } : { value: v, type: String };
    }),
  );
  return writeXlsxFile([head, ...body], {
    sheet: 'Clientes',
    columns: COLUMNS.map((col) => ({ width: col.width })),
    stickyRowsCount: 1,
  }).toBuffer();
}
