// Draft privacy notice. A lawyer has to review it before real patients use the app.
import { getLang } from './i18n.js';

const TEXT = {
  en: ['Privacy (draft)', 'This is a test version and this notice has not been reviewed by a lawyer. Do not enter real health information yet. ToothView is not HIPAA compliant yet.', [
    ['What is kept', 'Signed out, everything stays on this phone. Signed in, your name, email, photos, X-rays, video, voice notes, symptoms, messages, visits and profile details are stored on a server (Supabase).'],
    ['Who sees it', 'You, and the dentist you send it to. The people who run the app can reach the database to operate it. It is not sold and there are no ads or tracking.'],
    ['Notifications', 'If you turn them on, your browser maker’s notification service delivers a general alert with no names or health details.'],
    ['Records', 'A check your dentist has reviewed cannot be deleted one by one. A log notes who created or changed checks and reviews, and when.'],
    ['Deleting your account', 'Account, then Delete my account, removes your profile, checks, photos and messages, including reviewed checks. Save anything you need first. The log of dates stays, without your name or health details. Dentists with patient checks must contact the app owner.'],
    ['Questions', 'Ask the dentist office or the person who gave you this app.'],
  ]],
  es: ['Privacidad (borrador)', 'Esta es una versión de prueba y un abogado no ha revisado este aviso. Todavía no escribas información de salud real. ToothView aún no cumple con HIPAA.', [
    ['Qué se guarda', 'Sin iniciar sesión, todo se queda en este teléfono. Con sesión, tu nombre, correo, fotos, radiografías, video, notas de voz, síntomas, mensajes, citas y datos de perfil se guardan en un servidor (Supabase).'],
    ['Quién lo ve', 'Tú y el dentista a quien se lo envías. Quienes administran la app pueden acceder a la base de datos para operarla. No se vende y no hay anuncios ni rastreo.'],
    ['Notificaciones', 'Si las activas, el servicio de notificaciones de tu navegador entrega un aviso general, sin nombres ni datos de salud.'],
    ['Expediente', 'Una consulta revisada por tu dentista no se puede borrar por separado. Un registro anota quién creó o cambió consultas y revisiones, y cuándo.'],
    ['Borrar tu cuenta', 'En Cuenta, Borrar mi cuenta elimina tu perfil, consultas, fotos y mensajes, incluidas las consultas revisadas. Guarda antes lo que necesites. Queda el registro de fechas, sin tu nombre ni datos de salud. Los dentistas con consultas de pacientes deben contactar al dueño de la app.'],
    ['Preguntas', 'Pregunta en el consultorio o a la persona que te dio esta app.'],
  ]],
};
export function privacy({ app }) {
  const [title, warning, parts] = TEXT[getLang() === 'es' ? 'es' : 'en'];
  app.innerHTML = `<h1>${title}</h1><p class="card small">${warning}</p>${parts.map(([h, p]) => `<div class="card"><b>${h}</b><p class="small">${p}</p></div>`).join('')}`;
}
