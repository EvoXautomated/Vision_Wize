/** Datos de identidad ya normalizados; birthDate en formato aaaa-mm-dd. */
export interface KioskIdentity {
  searchKey: string;
  phone: string | null;
  email: string | null;
  birthDate: string | null;
}
export interface Candidate extends KioskIdentity {
  id: string;
}
export type Match =
  | { kind: 'new' }
  | { kind: 'same'; id: string }
  | { kind: 'possible_duplicate'; id: string };

// Los nulos nunca cuentan como coincidencia.
const eq = (a: string | null, b: string | null) => a !== null && b !== null && a === b;

/**
 * Decide si un registro es nuevo, la misma persona o un posible duplicado.
 * `candidates`: fichas vivas que comparten nombre, teléfono o correo, de la más reciente a la más antigua.
 * Coincidencia fuerte = mismo nombre y (mismo teléfono, correo o fecha de nacimiento).
 */
export function classify(input: KioskIdentity, candidates: Candidate[]): Match {
  if (candidates.length === 0) return { kind: 'new' };
  const sameName = (c: Candidate) => c.searchKey === input.searchKey;
  const strong = (c: Candidate) =>
    sameName(c) && (eq(c.phone, input.phone) || eq(c.email, input.email) || eq(c.birthDate, input.birthDate));

  const strongOnes = candidates.filter(strong);
  if (strongOnes.length === 1) return { kind: 'same', id: strongOnes[0].id };

  // Más parecida: fuertes, luego teléfono, luego correo, luego nombre; a igualdad, la primera.
  const tiers: Array<(c: Candidate) => boolean> = [strong, (c) => eq(c.phone, input.phone), (c) => eq(c.email, input.email), sameName];
  for (const test of tiers) {
    const found = candidates.find(test);
    if (found) return { kind: 'possible_duplicate', id: found.id };
  }
  return { kind: 'possible_duplicate', id: candidates[0].id };
}
