const FORMAT_ID = /^[A-Za-z0-9_-]{11}$/;
export function idYoutubeValide(id) {
  return typeof id === "string" && FORMAT_ID.test(id);
}
export function urlVideo(idYoutube) {
  return `https://www.youtube.com/watch?v=${idYoutube}`;
}

export function urlMiniature(idYoutube) {
  return `https://i.ytimg.com/vi/${idYoutube}/hqdefault.jpg`;
}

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
