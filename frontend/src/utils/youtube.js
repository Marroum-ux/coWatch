// Outils YouTube partagés (membre 4)

// Un identifiant de vidéo YouTube fait toujours 11 caractères : lettres, chiffres, - et _
const FORMAT_ID = /^[A-Za-z0-9_-]{11}$/;

// La miniature n'est pas stockée en base : elle se déduit de l'identifiant YouTube.
export function urlMiniature(idYoutube) {
  return `https://i.ytimg.com/vi/${idYoutube}/hqdefault.jpg`;
}

// Extrait l'identifiant d'une vidéo à partir d'un lien YouTube.
// Renvoie null si le texte n'est pas un lien de vidéo YouTube valide.
// Formats acceptés :
//   https://www.youtube.com/watch?v=dQw4w9WgXcQ   (avec ou sans autres paramètres)
//   https://m.youtube.com/watch?v=...  et  https://music.youtube.com/watch?v=...
//   https://youtu.be/dQw4w9WgXcQ
//   https://www.youtube.com/shorts/dQw4w9WgXcQ
//   https://www.youtube.com/embed/dQw4w9WgXcQ
//   https://www.youtube.com/live/dQw4w9WgXcQ
//   dQw4w9WgXcQ                                    (identifiant seul)
export function extraireIdYoutube(texte) {
  if (typeof texte !== "string") return null;
  const saisie = texte.trim();
  if (FORMAT_ID.test(saisie)) return saisie;

  let url;
  try {
    // Accepte aussi un lien collé sans https://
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

  return id && FORMAT_ID.test(id) ? id : null;
}
