const FORMAT_ID = /^[A-Za-z0-9_-]{11}$/;

export function urlMiniature(idYoutube) {
  return `https://i.ytimg.com/vi/${idYoutube}/hqdefault.jpg`;
}

export function extraireIdYoutube(texte) {
  if (typeof texte !== "string") return null;
  const saisie = texte.trim();
  if (FORMAT_ID.test(saisie)) return saisie;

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

  return id && FORMAT_ID.test(id) ? id : null;
}
