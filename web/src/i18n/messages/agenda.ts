/** Agenda de citas en rejilla horaria (semana o día). */
export const es = {
  title: "Agenda",
  previousWeek: "Semana anterior",
  today: "Hoy",
  nextWeek: "Semana siguiente",
  previousDay: "Día anterior",
  nextDay: "Día siguiente",
  /** Primer y último día de la semana, ya con formato. */
  range: (from: string, to: string) => `${from} – ${to}`,
  goToDate: "Ir a otra fecha",
  view: "Vista",
  views: { week: "Semana", day: "Día" },
  newAppointment: "Nueva cita",
  queryLabel: "las citas",
  dayCount: (n: number) => (n === 1 ? "1 cita" : `${n} citas`),
  /** `day` es el día ya con formato («jueves 17 de diciembre»). */
  openDay: (day: string, n: number) => `${day}, ${n === 1 ? "1 cita" : `${n} citas`}. Ver el día`,
  /** Hueco libre de la rejilla: `day` y `time` ya con formato. */
  slot: (day: string, time: string) => `Agendar el ${day} a las ${time}`,
  hint: "Toca un hueco para agendar a esa hora. Al agendar se envía la confirmación al cliente y, 24 horas antes, un recordatorio.",
  hintReadOnly: "Toca una cita para ver sus detalles.",
}

export const en: typeof es = {
  title: "Schedule",
  previousWeek: "Previous week",
  today: "Today",
  nextWeek: "Next week",
  previousDay: "Previous day",
  nextDay: "Next day",
  range: (from, to) => `${from} – ${to}`,
  goToDate: "Go to another date",
  view: "View",
  views: { week: "Week", day: "Day" },
  newAppointment: "New appointment",
  queryLabel: "the appointments",
  dayCount: (n) => (n === 1 ? "1 appointment" : `${n} appointments`),
  openDay: (day, n) => `${day}, ${n === 1 ? "1 appointment" : `${n} appointments`}. View day`,
  slot: (day, time) => `Schedule on ${day} at ${time}`,
  hint: "Tap an open slot to schedule at that time. The client gets a confirmation and, 24 hours before, a reminder.",
  hintReadOnly: "Tap an appointment to see its details.",
}
