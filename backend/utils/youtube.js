// Outils YouTube côté serveur (F04 – membre 4, carte 4.5)
// Même logique que frontend/src/utils/youtube.js : le serveur revérifie toujours
// le lien, car une requête peut arriver sans passer par le formulaire.

// Un identifiant de vidéo YouTube fait toujours 11 caractères : lettres, chiffres, - et _
const FORMAT_ID = /^[A-Za-z0-9_-]{11}$/;

export function idYoutubeValide(id) {
  return typeof id === "string" && FORMAT_ID.test(id);
}

// Lien « officiel » d'une vidéo, enregistré dans la colonne video_youtube.url
export function urlVideo(idYoutube) {
  return `https://www.youtube.com/watch?v=${idYoutube}`;
}

// La miniature n'est pas stockée en base : elle se déduit de l'identifiant.
export function urlMiniature(idYoutube) {
  return `https://i.ytimg.com/vi/${idYoutube}/hqdefault.jpg`;
}

// Extrait l'identifiant d'une vidéo à partir d'un lien YouTube.
// Renvoie null si le texte n'est pas un lien de vidéo YouTube valide.
// Formats acceptés : youtube.com/watch?v=, m.youtube.com, music.youtube.com,
// youtu.be/, /shorts/, /embed/, /live/, lien sans https:// et identifiant seul.
export function extraireIdYoutube(texte) {
  if (typeof texte !== "string") return null;
  const saisie = texte.trim();
  if (idYoutubeValide(saisie)) return saisie;

  let url;
  try {
    url = new URL(/^https?:\/\//i.test(saisie) ? saisie : `https://${saisie}`);
  } catch {
    return null;
  }

  const hote = url.hostname.toLowerCase().replace(/^www\./, "");
  let id = null;

  if (hote === "youtu.be") {
    id = url.pathname.split("/")[1];
  } else if (["youtube.com", "m.youtube.com", "music.youtube.com"].includes(hote)) {
    if (url.pathname === "/watch") {
      id = url.searchParams.get("v");
    } else {
      const [, type, valeur] = url.pathname.split("/");
      if (["shorts", "embed", "live"].includes(type)) id = valeur;
    }
  }

  return idYoutubeValide(id) ? id : null;
}
