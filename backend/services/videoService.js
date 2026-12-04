// Validation d'une vidéo YouTube avant son ajout à la playlist
// (F04 – membre 4, carte 4.5). Utilisé par la route POST /api/salons/:id/playlist (carte 4.6).
//
// Le titre est récupéré avec le service oEmbed de YouTube : gratuit, sans clé d'API.
// oEmbed sert aussi de vérification : il répond une erreur si la vidéo
// n'existe pas, est privée ou ne peut pas être intégrée dans un autre site.

import { extraireIdYoutube, urlVideo, urlMiniature } from "../utils/youtube.js";

const URL_OEMBED = "https://www.youtube.com/oembed";
const DELAI_MAX_MS = 5000;     // au-delà, on considère que YouTube ne répond pas
const TITRE_MAX = 255;         // taille de la colonne video_youtube.titre

// Erreur avec un code lisible par le frontend et le statut HTTP à renvoyer
export class ErreurVideo extends Error {
  constructor(code, message, statut) {
    super(message);
    this.name = "ErreurVideo";
    this.code = code;
    this.statut = statut;
  }
}

/**
 * Demande à YouTube les informations d'une vidéo.
 * @param {string} idYoutube  identifiant de 11 caractères (déjà vérifié)
 * @param {Function} [requete] fonction fetch, remplaçable dans les tests
 * @returns {Promise<{ id_youtube, titre, url, miniature }>}
 */
export async function recupererInfosVideo(idYoutube, requete = fetch) {
  const adresse = `${URL_OEMBED}?url=${encodeURIComponent(urlVideo(idYoutube))}&format=json`;

  let reponse;
  try {
    reponse = await requete(adresse, { signal: AbortSignal.timeout(DELAI_MAX_MS) });
  } catch {
    // Pas d'Internet, délai dépassé, YouTube injoignable...
    throw new ErreurVideo(
      "YOUTUBE_INDISPONIBLE",
      "YouTube ne répond pas pour le moment. Réessayez plus tard.",
      503
    );
  }

  if (reponse.status === 401 || reponse.status === 403) {
    throw new ErreurVideo(
      "VIDEO_NON_INTEGRABLE",
      "Cette vidéo est privée ou son propriétaire interdit sa lecture sur d'autres sites.",
      422
    );
  }
  if (reponse.status === 400 || reponse.status === 404) {
    throw new ErreurVideo("VIDEO_INTROUVABLE", "Cette vidéo YouTube n'existe pas.", 404);
  }
  if (!reponse.ok) {
    throw new ErreurVideo(
      "YOUTUBE_INDISPONIBLE",
      "YouTube ne répond pas pour le moment. Réessayez plus tard.",
      503
    );
  }

  let donnees;
  try {
    donnees = await reponse.json();
  } catch {
    throw new ErreurVideo("YOUTUBE_INDISPONIBLE", "Réponse inattendue de YouTube.", 503);
  }

  const titre =
    typeof donnees.title === "string" && donnees.title.trim()
      ? donnees.title.trim().slice(0, TITRE_MAX)
      : `Vidéo ${idYoutube}`;

  return {
    id_youtube: idYoutube,
    titre,
    url: urlVideo(idYoutube),
    miniature: urlMiniature(idYoutube),
  };
}

/**
 * Valide un lien envoyé par le client puis récupère les infos de la vidéo.
 * C'est la fonction que la route POST de la playlist appellera (carte 4.6).
 * @param {string} lien  lien YouTube (ou identifiant seul)
 * @param {Function} [requete] fonction fetch, remplaçable dans les tests
 * @throws {ErreurVideo} LIEN_INVALIDE, VIDEO_INTROUVABLE, VIDEO_NON_INTEGRABLE, YOUTUBE_INDISPONIBLE
 */
export async function validerVideo(lien, requete = fetch) {
  const idYoutube = extraireIdYoutube(lien);
  if (!idYoutube) {
    throw new ErreurVideo("LIEN_INVALIDE", "Lien YouTube invalide.", 400);
  }
  return recupererInfosVideo(idYoutube, requete);
}
