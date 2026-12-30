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

/**
 * Marca registrada en Twilio (A2P 10DLC). Va fija, no sale del nombre de Ajustes:
 * estos textos tienen que coincidir con los de la campaña. No cambiarlos aquí
 * sin cambiarlos también en Twilio. El español es la traducción.
 */
const BRAND = 'Visionwize Optical';
const TERMS = 'visionwize.com/terms-of-use';
const PRIVACY = 'visionwize.com/privacy-policy';
// En su propia línea: la app los separa y los pinta una sola vez, debajo de las casillas.
const LINKS_ES = `\nTérminos: ${TERMS} · Privacidad: ${PRIVACY}`;
const LINKS_EN = `\nTerms: ${TERMS} · Privacy: ${PRIVACY}`;

const TEXTS: Record<Lang, Record<ConsentKind, string>> = {
  es: {
    sms:
      `Acepto recibir mensajes de texto de ${BRAND} sobre mis citas, pedidos y ofertas ocasionales. ` +
      'La frecuencia de los mensajes varía. Pueden aplicarse tarifas de mensajes y datos. Responda STOP para darse de baja, HELP para recibir ayuda.' +
      LINKS_ES,
    smsPromo:
      `Acepto recibir mensajes de texto de ${BRAND} con promociones y novedades. ` +
      'Frecuencia variable. Pueden aplicar tarifas de mensajes y datos. Responda HELP para recibir ayuda o STOP para darse de baja. ' +
      `Aceptar no es condición para ninguna compra.${LINKS_ES}`,
    email:
      `Acepto recibir correos de ${BRAND} con novedades y promociones. ` +
      'Puede darse de baja en cualquier momento con el enlace de cada correo.',
  },
  en: {
    sms:
      `I agree to receive text messages from ${BRAND} about my appointments, orders and occasional offers. ` +
      'Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help.' +
      LINKS_EN,
    smsPromo:
      `I agree to receive text messages from ${BRAND} with promotions and news. ` +
      'Message frequency varies. Message and data rates may apply. Reply HELP for help or STOP to unsubscribe. ' +
      `Consent is not a condition of any purchase.${LINKS_EN}`,
    email:
      `I agree to receive emails from ${BRAND} with news and promotions. ` +
      'You can unsubscribe at any time using the link in each email.',
  },
};

/** Textos en el idioma de la app (el mismo que ve quien registra al cliente). */
export function consentTexts(lang: Lang = 'es'): Record<ConsentKind, string> {
  return { ...TEXTS[lang] };
}
