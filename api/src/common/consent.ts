/**
 * Textos de consentimiento que se le muestran al cliente junto a cada casilla.
 * Se guarda en la ficha el texto exacto que vio (Anexo C del contrato), así
 * que cambiar estos textos no altera los consentimientos ya dados.
 */
import type { Lang } from './error-i18n.js';

/**
 * Cada consentimiento se da por separado: avisos de la óptica por SMS (citas,
 * revisiones, lentes listos), promociones por SMS y correos.
 */
export const CONSENT_KINDS = ['sms', 'smsPromo', 'email'] as const;
export type ConsentKind = (typeof CONSENT_KINDS)[number];


const TEXTS = {
  es: {
    sms: (shop: string) =>
      `Acepto recibir mensajes de texto de ${shop} sobre mi atención: recordatorios de citas y de revisiones, y el aviso de que mis lentes están listos. ` +
      'Frecuencia variable. Pueden aplicar tarifas de mensajes y datos. Responda HELP para recibir ayuda o STOP para darse de baja. ' +
      'Aceptar no es condición para ninguna compra.',
    smsPromo: (shop: string) =>
      `Acepto recibir mensajes de texto de ${shop} con promociones y novedades. ` +
      'Frecuencia variable. Pueden aplicar tarifas de mensajes y datos. Responda HELP para recibir ayuda o STOP para darse de baja. ' +
      'Aceptar no es condición para ninguna compra.',
    email: (shop: string) =>
      `Acepto recibir correos de ${shop} con novedades y promociones. ` +
      'Puede darse de baja en cualquier momento con el enlace de cada correo.',
  },
  en: {
    sms: (shop: string) =>
      `I agree to receive text messages from ${shop} about my care: appointment and eye exam reminders, and the notice that my glasses are ready. ` +
      'Message frequency varies. Message and data rates may apply. Reply HELP for help or STOP to unsubscribe. ' +
      'Consent is not a condition of any purchase.',
    smsPromo: (shop: string) =>
      `I agree to receive text messages from ${shop} with promotions and news. ` +
      'Message frequency varies. Message and data rates may apply. Reply HELP for help or STOP to unsubscribe. ' +
      'Consent is not a condition of any purchase.',
    email: (shop: string) =>
      `I agree to receive emails from ${shop} with news and promotions. ` +
      'You can unsubscribe at any time using the link in each email.',
  },
} satisfies Record<Lang, Record<ConsentKind, (shop: string) => string>>;

/** Textos en el idioma de la app (el mismo que ve quien registra al cliente). */
export function consentTexts(shop: string, lang: Lang = 'es'): Record<ConsentKind, string> {
  const name = shop.trim() || (lang === 'en' ? 'the optical shop' : 'la óptica');
  return { sms: TEXTS[lang].sms(name), smsPromo: TEXTS[lang].smsPromo(name), email: TEXTS[lang].email(name) };
}
