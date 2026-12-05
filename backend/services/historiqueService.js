import pool from "../config/db.js";
import { idYoutubeValide } from "../utils/youtube.js";
import { diffuserEntreeHistorique } from "../socket/historiqueSocket.js";

export class ErreurHistorique extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ErreurHistorique";
    this.code = code;
  }
}

export async function ajouterHistorique(idSalle, idYoutube) {
  if (typeof idSalle !== "string" || idSalle.trim() === "") {
    throw new ErreurHistorique("SALON_INVALIDE", "Identifiant de salon invalide.");
  }
  if (!idYoutubeValide(idYoutube)) {
    throw new ErreurHistorique("VIDEO_INVALIDE", "Identifiant YouTube invalide.");
  }

  const historique = await pool.query(
    "SELECT 1 FROM historique WHERE id_salle = $1",
    [idSalle]
  );
  if (historique.rowCount === 0) {
    throw new ErreurHistorique("SALON_INTROUVABLE", "Salon introuvable.");
  }

  let resultat;
  try {
    resultat = await pool.query(
      `WITH ajout AS (
         INSERT INTO element_historique (id_salle, id_youtube)
         VALUES ($1, $2)
         RETURNING id_element, id_youtube, date_visionnage
       )
       SELECT ajout.id_element, ajout.id_youtube, v.titre,
              ajout.date_visionnage AT TIME ZONE current_setting('TimeZone') AS date_visionnage
       FROM ajout
       JOIN video_youtube v ON v.id_youtube = ajout.id_youtube`,
      [idSalle, idYoutube]
    );
  } catch (error) {
    if (error.code === "23503") {
      throw new ErreurHistorique(
        "VIDEO_INCONNUE",
        "Cette vidéo n'a jamais été ajoutée à une playlist."
      );
    }
    throw error;
  }

  const entree = resultat.rows[0];
  diffuserEntreeHistorique(idSalle, entree);
  return entree;
}

export async function historiqueExiste(idSalle) {
  const resultat = await pool.query("SELECT 1 FROM historique WHERE id_salle = $1", [idSalle]);
  return resultat.rowCount === 1;
}

export async function listerHistorique(idSalle) {
  const resultat = await pool.query(
    `SELECT e.id_element, e.id_youtube, v.titre,
            e.date_visionnage AT TIME ZONE current_setting('TimeZone') AS date_visionnage
     FROM element_historique e
     JOIN video_youtube v ON v.id_youtube = e.id_youtube
     WHERE e.id_salle = $1
     ORDER BY e.date_visionnage DESC, e.id_element DESC`,
    [idSalle]
  );
  return resultat.rows;
}
