// Plain-language starting texts. The dentist picks one, edits it and sends it; nothing is generated from photos.
export const EXPLAIN = {
  cavity: { en: ['A spot that looks like a cavity.', 'A visit to check it, and a filling if needed.', 'It can grow and start to hurt.'], es: ['Una mancha que parece una caries.', 'Una visita para revisarla y un empaste si hace falta.', 'Puede crecer y empezar a doler.'] },
  crack: { en: ['A crack or chip in a tooth.', 'A visit so we can check how deep it is.', 'The tooth can break more.'], es: ['Una grieta o fractura en un diente.', 'Una visita para ver qué tan profunda es.', 'El diente se puede romper más.'] },
  gum: { en: ['Your gums look irritated.', 'Brush along the gum line, floss daily and come in for a cleaning.', 'Gum disease can damage what holds your teeth.'], es: ['Tus encías se ven irritadas.', 'Cepilla la línea de la encía, usa hilo cada día y ven a una limpieza.', 'La enfermedad de las encías puede dañar lo que sostiene los dientes.'] },
  plaque: { en: ['Buildup on your teeth.', 'A professional cleaning.', 'It can lead to cavities and sore gums.'], es: ['Acumulación sobre los dientes.', 'Una limpieza profesional.', 'Puede causar caries y encías adoloridas.'] },
  stain: { en: ['A stain on a tooth.', 'Nothing urgent. We can look at it at your next cleaning.', 'It usually stays a color change, but tell us if it grows.'], es: ['Una mancha en un diente.', 'Nada urgente. La vemos en tu próxima limpieza.', 'Normalmente es solo color, pero avísanos si crece.'] },
  wear: { en: ['Some wear on the enamel.', 'A visit to find the cause, such as grinding.', 'Teeth can become sensitive or chip.'], es: ['Algo de desgaste en el esmalte.', 'Una visita para buscar la causa, como rechinar los dientes.', 'Los dientes pueden ponerse sensibles o astillarse.'] },
  filling: { en: ['A filling or crown that may need repair.', 'A visit to check it.', 'Food and germs can get underneath.'], es: ['Un empaste o corona que quizá haya que reparar.', 'Una visita para revisarlo.', 'Comida y bacterias pueden meterse debajo.'] },
};
/** Ready-made text follows the reader's language; anything the dentist edited is shown as written. */
export function explanation(e, lang) {
  if (!e) return null;
  const made = EXPLAIN[e.key]?.[e.lang], parts = [e.saw, e.todo, e.wait];
  const same = made && parts.every((x, i) => x === made[i]);
  return { parts: same ? EXPLAIN[e.key][lang] : parts, lang: same ? lang : e.lang };
}
