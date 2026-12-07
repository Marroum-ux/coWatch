// backend/socket/videoHandler.js  (membre 2 – F02 Vidéo synchronisée)
import pool from "../config/db.js";
import { EVENEMENTS, ACTIONS_VIDEO, ERREURS, roomDuSalon } from "./evenements.js";
import { estDansSalon, estCreateur } from "./io.js";
import { ajouterHistorique } from "../services/historiqueService.js";

// État de la vidéo de chaque salon, gardé en mémoire
// salonId -> { idElement, idYoutube, titre, position, enLecture, misAJourLe }
const etats = new Map();

// Retrouver une vidéo de la playlist du salon à partir de son id_element
async function trouverElementPlaylist(idSalle, idElement) {
  const resultat = await pool.query(
    `SELECT e.id_element, e.id_youtube, v.titre
     FROM element_playlist e
     JOIN video_youtube v ON v.id_youtube = e.id_youtube
     WHERE e.id_salle = $1 AND e.id_element = $2`,
    [idSalle, idElement]
  );
  return resultat.rows[0] || null;
}

// État à envoyer, avec la position calculée au moment de l'envoi
export function etatPourEnvoi(salonId) {
  const e = etats.get(salonId);
  if (!e) return null;

  const position = e.enLecture
    ? e.position + (Date.now() - e.misAJourLe) / 1000
    : e.position;

  return {
    idElement: e.idElement,
    idYoutube: e.idYoutube,
    titre: e.titre,
    position,
    enLecture: e.enLecture,
  };
}

export function enregistrer(io, socket) {
  socket.on(EVENEMENTS.VIDEO_COMMANDE, async (donnees, cb = () => {}) => {
    try {
      // 1. Vérifications
      if (!estDansSalon(socket)) {
        return cb({ ok: false, erreur: ERREURS.PAS_DANS_SALON });
      }
      if (!estCreateur(socket)) {
        return cb({ ok: false, erreur: ERREURS.NON_CREATEUR });
      }

      const salonId = socket.data.salonId;
      const room = roomDuSalon(salonId);
      const { action } = donnees || {};

      // 2. Charger une vidéo de la playlist
      if (action === ACTIONS_VIDEO.CHARGER) {
        const idElement = Number(donnees.idElement);
        if (!Number.isInteger(idElement)) {
          return cb({ ok: false, erreur: ERREURS.COMMANDE_INVALIDE });
        }

        const video = await trouverElementPlaylist(salonId, idElement);
        if (!video) {
          return cb({ ok: false, erreur: ERREURS.VIDEO_INTROUVABLE });
        }

        etats.set(salonId, {
          idElement: video.id_element,
          idYoutube: video.id_youtube,
          titre: video.titre,
          position: 0,
          enLecture: true,
          misAJourLe: Date.now(),
        });

        io.to(room).emit(EVENEMENTS.VIDEO_ETAT, etatPourEnvoi(salonId)); // tout le salon
        cb({ ok: true });

        // Historique (F05, Maram) : seulement au lancement d'une vidéo.
        // Une erreur d'historique ne doit jamais bloquer la lecture.
        try {
          await ajouterHistorique(salonId, video.id_youtube);
        } catch (error) {
          console.error("Historique non enregistré :", error.message);
        }
        return;
      }

      // 3. Lecture, pause, déplacement
      const e = etats.get(salonId);
      const position = Number(donnees.position);
      if (!e || !Number.isFinite(position) || position < 0) {
        return cb({ ok: false, erreur: ERREURS.COMMANDE_INVALIDE });
      }

      if (action === ACTIONS_VIDEO.LECTURE) e.enLecture = true;
      else if (action === ACTIONS_VIDEO.PAUSE) e.enLecture = false;
      else if (action !== ACTIONS_VIDEO.DEPLACEMENT) {
        return cb({ ok: false, erreur: ERREURS.COMMANDE_INVALIDE });
      }

      e.position = position;
      e.misAJourLe = Date.now();

      socket.to(room).emit(EVENEMENTS.VIDEO_ETAT, etatPourEnvoi(salonId)); // les autres seulement
      cb({ ok: true });
    } catch (err) {
      console.error("Erreur video:commande :", err);
      cb({ ok: false, erreur: ERREURS.ERREUR_SERVEUR });
    }
  });
}