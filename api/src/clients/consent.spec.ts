import { describe, expect, it } from 'vitest';
import { consentTexts } from '../common/consent.js';
import { consentData } from './clients.service.js';

const texts = consentTexts('Óptica Sol');
const now = new Date('2026-12-08T15:00:00Z');
const before = new Date('2026-01-10T15:00:00Z');

describe('consentData', () => {
  it('al darlo guarda la fecha, el texto mostrado y el origen', () => {
    expect(consentData({ sms: true, email: false }, null, texts, 'checkin', now)).toEqual({
      smsConsentAt: now,
      smsConsentText: texts.sms,
      smsConsentSource: 'checkin',
    });
  });

  it('avisos y promociones por SMS se dan y se retiran por separado', () => {
    expect(consentData({ sms: false, smsPromo: true }, null, texts, 'kiosk', now)).toEqual({
      smsPromoConsentAt: now,
      smsPromoConsentText: texts.smsPromo,
      smsPromoConsentSource: 'kiosk',
    });
    expect(consentData({ smsPromo: false }, { smsConsentAt: before, smsPromoConsentAt: before, emailConsentAt: null }, texts, 'edit', now)).toEqual({
      smsPromoConsentAt: null,
      smsPromoConsentText: null,
      smsPromoConsentSource: null,
    });
    // Cada texto dice lo suyo: los avisos no hablan de promociones.
    expect(texts.sms).not.toMatch(/promoci/i);
    expect(texts.smsPromo).toMatch(/promociones/);
    expect(consentTexts('Sol', 'en').sms).not.toMatch(/promotion/i);
  });

  it('no es obligatorio: sin casillas no guarda nada', () => {
    expect(consentData({}, null, texts, 'checkin', now)).toEqual({});
    expect(consentData({ sms: false, email: false }, null, texts, 'checkin', now)).toEqual({});
  });

  it('si ya estaba dado no lo cambia (conserva el texto que vio entonces)', () => {
    expect(consentData({ sms: true }, { smsConsentAt: before, smsPromoConsentAt: null, emailConsentAt: null }, texts, 'edit', now)).toEqual({});
  });

  it('al retirarlo vacía fecha, texto y origen', () => {
    expect(consentData({ email: false }, { smsConsentAt: null, smsPromoConsentAt: null, emailConsentAt: before }, texts, 'edit', now)).toEqual({
      emailConsentAt: null,
      emailConsentText: null,
      emailConsentSource: null,
    });
  });
});

describe('consentTexts', () => {
  it('el aviso de SMS lleva la óptica, tarifas y STOP', () => {
    expect(texts.sms).toContain('Óptica Sol');
    expect(texts.sms).toMatch(/tarifas/);
    expect(texts.sms).toMatch(/STOP/);
    expect(consentTexts('Óptica Sol', 'en').sms).toMatch(/Reply HELP for help or STOP/);
  });
  it('sin nombre de óptica usa uno genérico', () => {
    expect(consentTexts('  ').sms).toContain('la óptica');
  });
});
