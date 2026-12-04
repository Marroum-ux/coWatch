// Contrôleur de la playlist d'un salon (F04 – membre 4)

import { validerVideo, ErreurVideo } from "../services/videoService.js";
import {
  playlistExiste,
  ajouterVideoPlaylist,
  listerPlaylist,
} from "../services/playlistService.js";

// POST /api/salons/:idSalle/playlist   (carte 4.6)
// Corps : { "url": "https://www.youtube.com/watch?v=..." }
// Réponse 201 : { message, element, playlist }
// Erreurs : { erreur: "CODE", message }
//   400 LIEN_INVALIDE · 404 SALON_INTROUVABLE · 404 VIDEO_INTROUVABLE
//   422 VIDEO_NON_INTEGRABLE · 503 YOUTUBE_INDISPONIBLE · 500 ERREUR_SERVEUR
// Les droits du créateur seront ajoutés à la carte 4.9.
export async function ajouterVideoController(req, res) {
  const { idSalle } = req.params;
  const url = req.body?.url;

  try {
    if (typeof url !== "string" || url.trim() === "") {
      return res.status(400).json({
        erreur: "LIEN_INVALIDE",
        message: "Veuillez saisir un lien YouTube.",
      });
    }

    // On vérifie le salon avant d'interroger YouTube (inutile si le salon n'existe pas)
    if (!(await playlistExiste(idSalle))) {
      return res.status(404).json({
        erreur: "SALON_INTROUVABLE",
        message: "Salon introuvable.",
      });
    }

    const video = await validerVideo(url);
    const element = await ajouterVideoPlaylist(idSalle, video);

    if (!element) {
      // Le salon a été supprimé entre-temps
      return res.status(404).json({
        erreur: "SALON_INTROUVABLE",
        message: "Salon introuvable.",
      });
    }

    const playlist = await listerPlaylist(idSalle);

    res.status(201).json({
      message: "Vidéo ajoutée à la playlist !",
      element,
      playlist,
    });
  } catch (error) {
    if (error instanceof ErreurVideo) {
      return res.status(error.statut).json({
        erreur: error.code,
        message: error.message,
      });
    }

    console.error("Erreur ajout vidéo playlist :", error.message);
    res.status(500).json({
      erreur: "ERREUR_SERVEUR",
      message: "Impossible d'ajouter la vidéo.",
    });
  }
}

// GET /api/salons/:idSalle/playlist   (carte 4.7)
// Réponse 200 : { playlist: [ { id_element, id_youtube, titre, position, date_ajout } ] }
//   triée par position (la miniature se calcule à partir de id_youtube)
// Erreurs : 404 SALON_INTROUVABLE · 500 ERREUR_SERVEUR
export async function listerPlaylistController(req, res) {
  const { idSalle } = req.params;

  try {
    if (!(await playlistExiste(idSalle))) {
      return res.status(404).json({
        erreur: "SALON_INTROUVABLE",
        message: "Salon introuvable.",
      });
    }

    const playlist = await listerPlaylist(idSalle);
    res.status(200).json({ playlist });
  } catch (error) {
    console.error("Erreur lecture playlist :", error.message);
    res.status(500).json({
      erreur: "ERREUR_SERVEUR",
      message: "Impossible de charger la playlist.",
    });
  }
}
