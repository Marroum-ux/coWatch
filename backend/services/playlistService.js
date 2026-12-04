// Accès à la base pour la playlist d'un salon (F04 – membre 4)
// Tables utilisées : playlist, element_playlist, video_youtube (schema.sql, inchangé)

import pool from "../config/db.js";

// Renvoie true si le salon existe et possède sa playlist
// (la ligne playlist est créée par salonService.creerSalon).
export async function playlistExiste(idSalle) {
  const resultat = await pool.query(
    "SELECT 1 FROM playlist WHERE id_salle = $1",
    [idSalle]
  );
  return resultat.rowCount === 1;
}

// Liste des vidéos de la playlist, dans l'ordre (sert aussi pour la carte 4.7)
export async function listerPlaylist(idSalle, client = pool) {
  const resultat = await client.query(
    `SELECT e.id_element, e.id_youtube, v.titre, e.position, e.date_ajout
     FROM element_playlist e
     JOIN video_youtube v ON v.id_youtube = e.id_youtube
     WHERE e.id_salle = $1
     ORDER BY e.position`,
    [idSalle]
  );
  return resultat.rows;
}

/**
 * Ajoute une vidéo à la fin de la playlist d'un salon (carte 4.6).
 * @param {string} idSalle
 * @param {{ id_youtube, titre, url }} video  infos déjà validées par videoService.validerVideo
 * @returns {Promise<object|null>} l'élément ajouté, ou null si le salon n'a pas de playlist
 */
export async function ajouterVideoPlaylist(idSalle, video) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Verrouille la playlist du salon : si deux ajouts arrivent en même temps,
    // le second attend le premier, et chacun obtient une position différente.
    const playlist = await client.query(
      "SELECT 1 FROM playlist WHERE id_salle = $1 FOR UPDATE",
      [idSalle]
    );
    if (playlist.rowCount === 0) {
      await client.query("ROLLBACK");
      return null;
    }

    // Catalogue partagé : on crée la vidéo si elle n'existe pas encore,
    // sinon on met juste son titre à jour.
    await client.query(
      `INSERT INTO video_youtube (id_youtube, titre, url)
       VALUES ($1, $2, $3)
       ON CONFLICT (id_youtube) DO UPDATE SET titre = EXCLUDED.titre`,
      [video.id_youtube, video.titre, video.url]
    );

    // Nouvelle vidéo en dernière position : MAX(position) + 1
    const ajout = await client.query(
      `INSERT INTO element_playlist (id_salle, id_youtube, position)
       SELECT $1::varchar, $2::varchar, COALESCE(MAX(position), 0) + 1
       FROM element_playlist
       WHERE id_salle = $1
       RETURNING id_element, id_youtube, position, date_ajout`,
      [idSalle, video.id_youtube]
    );

    await client.query("COMMIT");

    return { ...ajout.rows[0], titre: video.titre };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
