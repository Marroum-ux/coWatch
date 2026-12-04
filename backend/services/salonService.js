import { randomUUID } from "node:crypto";
import pool from "../config/db.js";

// Créer un salon
export async function creerSalon(pseudonyme) {
  const idSalle = randomUUID();
  const codeInvitation = randomUUID().slice(0, 8);
  const idParticipant = randomUUID();

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Enregistrer le salon
    await client.query(
      `INSERT INTO salon (id_salle, code_invitation)
       VALUES ($1, $2)`,
      [idSalle, codeInvitation]
    );

    // Enregistrer le créateur
    await client.query(
      `INSERT INTO participant_salon
       (id_salle, id_participant, pseudonyme, est_createur)
       VALUES ($1, $2, $3, $4)`,
      [idSalle, idParticipant, pseudonyme, true]
    );

    // Créer sa playlist
    await client.query(
      `INSERT INTO playlist (id_salle) VALUES ($1)`,
      [idSalle]
    );

    // Créer son historique
    await client.query(
      `INSERT INTO historique (id_salle) VALUES ($1)`,
      [idSalle]
    );

    await client.query("COMMIT");

    return {
      idSalle,
      codeInvitation,
      idParticipant
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// Rejoindre un salon
export async function rejoindreSalon(idSalle, pseudonyme) {
  const idParticipant = randomUUID();

  await pool.query(
    `INSERT INTO participant_salon
     (id_salle, id_participant, pseudonyme, est_createur)
     VALUES ($1, $2, $3, $4)`,
    [idSalle, idParticipant, pseudonyme, false]
  );

  return {
    idSalle,
    idParticipant,
    pseudonyme,
  };
}

// Rechercher un salon
export async function trouverSalon(idSalle) {
  const result = await pool.query(
    `SELECT id_salle, code_invitation
     FROM salon
     WHERE id_salle = $1`,
    [idSalle]
  );

  return result.rows[0] || null;
}

// Rechercher un salon avec son code d'invitation
export async function trouverSalonParCode(codeInvitation) {
  const result = await pool.query(
    `SELECT id_salle, code_invitation
     FROM salon
     WHERE code_invitation = $1`,
    [codeInvitation]
  );

  return result.rows[0] || null;
}

// Vérifier qu'un participant appartient à un salon
export async function trouverParticipantDansSalon(idSalle, idParticipant) {
  const result = await pool.query(
    `SELECT id_participant, id_salle, pseudonyme, est_createur
     FROM participant_salon
     WHERE id_salle = $1 AND id_participant = $2`,
    [idSalle, idParticipant]
  );

  return result.rows[0] || null;
}