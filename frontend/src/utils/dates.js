const formatComplet = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short" });
const formatJour = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
const formatHeure = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });

export function dateComplete(date) {
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? "" : formatComplet.format(d);
}

export function dateRelative(date, maintenant = Date.now()) {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "";

  const secondes = Math.round((maintenant - d.getTime()) / 1000);
  if (secondes < 60) return "à l'instant";

  const minutes = Math.floor(secondes / 60);
  if (minutes < 60) return `il y a ${minutes} min`;

  const heures = Math.floor(minutes / 60);
  if (heures < 24) return `il y a ${heures} h`;

  return `le ${formatJour.format(d)} à ${formatHeure.format(d)}`;
}

export function dateIso(date) {
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}
