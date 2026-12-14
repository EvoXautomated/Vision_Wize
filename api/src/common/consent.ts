/**
 * Textos de consentimiento que se le muestran al cliente junto a cada casilla.
 * Se guarda en la ficha el texto exacto que vio (Anexo C del contrato), así
 * que cambiar estos textos no altera los consentimientos ya dados.
 */
import type { Lang } from './error-i18n.js';

const TEXTS = {
  es: {
    sms: (shop: string) =>
      `Acepto recibir mensajes de texto de ${shop} con recordatorios de citas y revisiones, avisos y promociones. ` +
      'Frecuencia variable. Pueden aplicar tarifas de mensajes y datos. Responda STOP para darse de baja. ' +
      'Aceptar no es condición para ninguna compra.',
    email: (shop: string) =>
      `Acepto recibir correos de ${shop} con novedades y promociones. ` +
      'Puede darse de baja en cualquier momento con el enlace de cada correo.',
  },
  en: {
    sms: (shop: string) =>
      `I agree to receive text messages from ${shop} with appointment and eye exam reminders, notices and promotions. ` +
      'Message frequency varies. Message and data rates may apply. Reply STOP to unsubscribe. ' +
      'Consent is not a condition of any purchase.',
    email: (shop: string) =>
      `I agree to receive emails from ${shop} with news and promotions. ` +
      'You can unsubscribe at any time using the link in each email.',
  },
} satisfies Record<Lang, Record<'sms' | 'email', (shop: string) => string>>;

/** Textos en el idioma de la app (el mismo que ve quien registra al cliente). */
export function consentTexts(shop: string, lang: Lang = 'es') {
  const name = shop.trim() || (lang === 'en' ? 'the optical shop' : 'la óptica');
  return { sms: TEXTS[lang].sms(name), email: TEXTS[lang].email(name) };
}
