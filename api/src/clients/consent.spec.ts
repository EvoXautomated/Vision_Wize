import { describe, expect, it } from 'vitest';
import { consentTexts } from '../common/consent.js';
import { consentData } from './clients.service.js';

const texts = consentTexts();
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
    expect(texts.smsPromo).toMatch(/promociones/);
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
  const en = consentTexts('en');
  it('el aviso de SMS es, letra por letra, el de la campaña de Twilio', () => {
    expect(en.sms).toBe(
      'I agree to receive text messages from Visionwize Optical about my appointments, orders and occasional offers. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help.\nTerms: visionwize.com/terms-of-use · Privacy: visionwize.com/privacy-policy',
    );
    expect(texts.sms).toBe(
      'Acepto recibir mensajes de texto de Visionwize Optical sobre mis citas, pedidos y ofertas ocasionales. La frecuencia de los mensajes varía. Pueden aplicarse tarifas de mensajes y datos. Responda STOP para darse de baja, HELP para recibir ayuda.\nTérminos: visionwize.com/terms-of-use · Privacidad: visionwize.com/privacy-policy',
    );
  });
  it('los tres llevan la marca; los de SMS, además, tarifas, HELP, STOP y los enlaces legales', () => {
    for (const text of [...Object.values(texts), ...Object.values(en)]) expect(text).toContain('Visionwize Optical');
    for (const text of [texts.sms, texts.smsPromo]) {
      expect(text).toMatch(/tarifas.*HELP|tarifas.*STOP/);
      expect(text).toMatch(/\nTérminos: visionwize\.com\/terms-of-use · Privacidad: visionwize\.com\/privacy-policy$/);
    }
    for (const text of [en.sms, en.smsPromo]) {
      expect(text).toMatch(/HELP/);
      expect(text).toMatch(/STOP/);
      expect(text).toMatch(/\nTerms: visionwize\.com\/terms-of-use · Privacy: visionwize\.com\/privacy-policy$/);
    }
  });
});
