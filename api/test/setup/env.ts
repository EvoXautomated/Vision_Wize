// Entorno fijo de las pruebas de integración: sin proveedores (modo prueba),
// sin reloj automático y con la zona horaria de la tienda.
import 'dotenv/config';

Object.assign(process.env, {
  NODE_ENV: 'test',
  APP_SECRET: 'integration-secret',
  SHOP_TZ: 'America/New_York',
  PUBLIC_API_URL: 'http://localhost:4000',
  CORS_ORIGIN: 'http://localhost:3010',
  DISABLE_CRON: 'true',
  DEVICE_TRUST: 'true',
  RESEND_API_KEY: '',
  RESEND_WEBHOOK_SECRET: '',
  EMAIL_FROM: '',
  ALERT_EMAIL: '',
  TWILIO_ACCOUNT_SID: '',
  TWILIO_AUTH_TOKEN: '',
  TWILIO_FROM: '',
});
