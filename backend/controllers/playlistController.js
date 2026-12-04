import { validerVideo, ErreurVideo } from "../services/videoService.js";
import {
  playlistExiste,
  ajouterVideoPlaylist,
  listerPlaylist,
} from "../services/playlistService.js";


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

    if (!(await playlistExiste(idSalle))) {
      return res.status(404).json({
        erreur: "SALON_INTROUVABLE",
        message: "Salon introuvable.",
      });
    }

    const video = await validerVideo(url);
    const element = await ajouterVideoPlaylist(idSalle, video);

    if (!element) {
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
