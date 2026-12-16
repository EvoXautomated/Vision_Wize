import { describe, expect, it } from 'vitest';
import { classify, type Candidate, type KioskIdentity } from './match.js';

const input: KioskIdentity = { searchKey: 'maria gonzalez', phone: '13055550101', email: 'maria@example.com', birthDate: '1985-04-12' };
const cand = (patch: Partial<Candidate>): Candidate => ({
  id: 'c1', searchKey: 'otra persona', phone: null, email: null, birthDate: null, ...patch,
});

describe('classify', () => {
  it('sin candidatas → new', () => {
    expect(classify(input, [])).toEqual({ kind: 'new' });
  });
  it('mismo nombre y teléfono → same', () => {
    expect(classify(input, [cand({ id: 'a', searchKey: input.searchKey, phone: input.phone })])).toEqual({ kind: 'same', id: 'a' });
  });
  it('mismo nombre y correo → same', () => {
    expect(classify(input, [cand({ id: 'a', searchKey: input.searchKey, email: input.email })])).toEqual({ kind: 'same', id: 'a' });
  });
  it('mismo nombre y fecha de nacimiento, sin teléfono ni correo en común → same', () => {
    expect(classify(input, [cand({ id: 'a', searchKey: input.searchKey, birthDate: input.birthDate, phone: '19995550000', email: 'otro@example.com' })])).toEqual({ kind: 'same', id: 'a' });
  });
  it('mismo teléfono, otro nombre → possible_duplicate', () => {
    expect(classify(input, [cand({ id: 'a', phone: input.phone })])).toEqual({ kind: 'possible_duplicate', id: 'a' });
  });
  it('mismo nombre, ningún otro dato en común → possible_duplicate', () => {
    expect(classify(input, [cand({ id: 'a', searchKey: input.searchKey, phone: '19995550000', email: 'otro@example.com', birthDate: '1990-01-01' })])).toEqual({ kind: 'possible_duplicate', id: 'a' });
  });
  it('mismo nombre, candidata sin teléfono, correo ni fecha → possible_duplicate', () => {
    const sinDatos: KioskIdentity = { ...input, phone: null, email: null, birthDate: null };
    expect(classify(input, [cand({ id: 'a', searchKey: input.searchKey })])).toEqual({ kind: 'possible_duplicate', id: 'a' });
    expect(classify(sinDatos, [cand({ id: 'a', searchKey: input.searchKey })])).toEqual({ kind: 'possible_duplicate', id: 'a' });
  });
  it('dos fuertes → possible_duplicate con la primera', () => {
    expect(classify(input, [
      cand({ id: 'a', searchKey: input.searchKey, phone: input.phone }),
      cand({ id: 'b', searchKey: input.searchKey, email: input.email }),
    ])).toEqual({ kind: 'possible_duplicate', id: 'a' });
  });
  it('una con mismo correo y otra con mismo teléfono, ambas con otro nombre → possible_duplicate con la del teléfono', () => {
    expect(classify(input, [
      cand({ id: 'a', email: input.email }),
      cand({ id: 'b', phone: input.phone }),
    ])).toEqual({ kind: 'possible_duplicate', id: 'b' });
  });
});
