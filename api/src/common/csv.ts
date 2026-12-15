/** Una fila RFC 4180 con todas las celdas entre comillas. */
export const csvRow = (cells: Array<string | number | null | undefined>) =>
  cells.map((c) => `"${String(c ?? '').replaceAll('"', '""')}"`).join(',') +
  '\r\n';
