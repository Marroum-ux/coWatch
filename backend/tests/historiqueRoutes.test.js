import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import pool from "../config/db.js";
import historiqueRoutes from "../routes/historiqueRoutes.js";
import { initIO } from "../socket/io.js";
import { ajouterHistorique } from "../services/historiqueService.js";

const SALON_A = "test-histget-A";
const SALON_B = "test-histget-B";
const VIDEO_1 = "TESThget001";
const VIDEO_2 = "TESThget002";
const VIDEO_3 = "TESThget003";

let serveur;
let base;

async function lire(idSalle) {
  const reponse = await fetch(`${base}/api/salons/${idSalle}/historique`);
  return { statut: reponse.status, corps: await reponse.json() };
}

async function nettoyer() {
  await pool.query("DELETE FROM salon WHERE id_salle LIKE 'test-histget-%'");
  await pool.query("DELETE FROM video_youtube WHERE id_youtube LIKE 'TESThget%'");
}

async function creerSalonTest(idSalle) {
  await pool.query("INSERT INTO salon (id_salle, code_invitation) VALUES ($1, $1)", [idSalle]);
  await pool.query("INSERT INTO playlist (id_salle) VALUES ($1)", [idSalle]);
  await pool.query("INSERT INTO historique (id_salle) VALUES ($1)", [idSalle]);
}

async function insererAvecDate(idSalle, idYoutube, date) {
  await pool.query(
    "INSERT INTO element_historique (id_salle, id_youtube, date_visionnage) VALUES ($1, $2, $3)",
    [idSalle, idYoutube, date]
  );
}

before(async () => {
  initIO({ to: () => ({ emit: () => {} }) });
  const app = express();
  app.use("/api/salons", historiqueRoutes);
  await new Promise((resolve) => {
    serveur = app.listen(0, resolve);
  });
  base = `http://localhost:${serveur.address().port}`;
});

beforeEach(async () => {
  await nettoyer();
  await creerSalonTest(SALON_A);
  await creerSalonTest(SALON_B);
  for (const [id, titre] of [[VIDEO_1, "Vidéo un"], [VIDEO_2, "Vidéo deux"], [VIDEO_3, "Vidéo trois"]]) {
    await pool.query("INSERT INTO video_youtube (id_youtube, titre, url) VALUES ($1, $2, $3)", [
      id,
      titre,
      `https://www.youtube.com/watch?v=${id}`,
    ]);
  }
});

after(async () => {
  await nettoyer();
  await new Promise((resolve) => serveur.close(resolve));
  await pool.end();
});

describe("GET /api/salons/:idSalle/historique (carte 4.16)", () => {
  test("historique vide : 200 et tableau vide", async () => {
    const { statut, corps } = await lire(SALON_A);
    assert.equal(statut, 200);
    assert.deepEqual(corps.historique, []);
  });

  test("renvoie les vidéos au format commun avec leur titre", async () => {
    await ajouterHistorique(SALON_A, VIDEO_1);
    const { corps } = await lire(SALON_A);
    assert.equal(corps.historique.length, 1);
    const [entree] = corps.historique;
    assert.deepEqual(Object.keys(entree).sort(), ["date_visionnage", "id_element", "id_youtube", "titre"]);
    assert.equal(entree.id_youtube, VIDEO_1);
    assert.equal(entree.titre, "Vidéo un");
  });

  test("trié du plus récent au plus ancien, même si enregistré dans le désordre", async () => {
    await insererAvecDate(SALON_A, VIDEO_1, "2026-12-01 10:00:00");
    await insererAvecDate(SALON_A, VIDEO_3, "2026-12-03 10:00:00");
    await insererAvecDate(SALON_A, VIDEO_2, "2026-12-02 10:00:00");
    const { corps } = await lire(SALON_A);
    assert.deepEqual(corps.historique.map((e) => e.id_youtube), [VIDEO_3, VIDEO_2, VIDEO_1]);
  });

  test("même date : la dernière enregistrée apparaît en premier", async () => {
    await insererAvecDate(SALON_A, VIDEO_1, "2026-12-01 10:00:00");
    await insererAvecDate(SALON_A, VIDEO_2, "2026-12-01 10:00:00");
    const { corps } = await lire(SALON_A);
    assert.deepEqual(corps.historique.map((e) => e.id_youtube), [VIDEO_2, VIDEO_1]);
  });

  test("une vidéo regardée plusieurs fois apparaît plusieurs fois", async () => {
    await ajouterHistorique(SALON_A, VIDEO_1);
    await ajouterHistorique(SALON_A, VIDEO_2);
    await ajouterHistorique(SALON_A, VIDEO_1);
    const { corps } = await lire(SALON_A);
    assert.deepEqual(corps.historique.map((e) => e.id_youtube), [VIDEO_1, VIDEO_2, VIDEO_1]);
  });

  test("ne renvoie que l'historique du salon demandé", async () => {
    await ajouterHistorique(SALON_A, VIDEO_1);
    await ajouterHistorique(SALON_B, VIDEO_2);
    await ajouterHistorique(SALON_B, VIDEO_3);
    assert.deepEqual((await lire(SALON_A)).corps.historique.map((e) => e.id_youtube), [VIDEO_1]);
    assert.equal((await lire(SALON_B)).corps.historique.length, 2);
  });

  test("salon inexistant : 404 SALON_INTROUVABLE", async () => {
    const { statut, corps } = await lire("test-histget-inconnu");
    assert.equal(statut, 404);
    assert.equal(corps.erreur, "SALON_INTROUVABLE");
  });

  test("accessible à tous, sans identifiant de participant", async () => {
    await ajouterHistorique(SALON_A, VIDEO_1);
    const reponse = await fetch(`${base}/api/salons/${SALON_A}/historique`);
    assert.equal(reponse.status, 200);
  });

  test("dates au format ISO et justes, quel que soit le fuseau de Node", async () => {
    const fuseauOriginal = process.env.TZ;
    try {
      await ajouterHistorique(SALON_A, VIDEO_1);
      for (const fuseau of ["America/New_York", "Asia/Tokyo", "Europe/Paris"]) {
        process.env.TZ = fuseau;
        const { corps } = await lire(SALON_A);
        const date = corps.historique[0].date_visionnage;
        assert.match(date, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
        assert.ok(Math.abs(new Date(date) - Date.now()) < 60000, `fuseau ${fuseau}`);
      }
    } finally {
      if (fuseauOriginal === undefined) delete process.env.TZ;
      else process.env.TZ = fuseauOriginal;
    }
  });

  test("même date que celle renvoyée lors de l'enregistrement", async () => {
    const entree = await ajouterHistorique(SALON_A, VIDEO_1);
    const { corps } = await lire(SALON_A);
    assert.equal(corps.historique[0].date_visionnage, new Date(entree.date_visionnage).toISOString());
    assert.equal(corps.historique[0].id_element, entree.id_element);
  });

  test("l'historique reste après le retrait de la vidéo de la playlist et le départ d'un participant", async () => {
    await pool.query("INSERT INTO element_playlist (id_salle, id_youtube, position) VALUES ($1, $2, 1)", [SALON_A, VIDEO_1]);
    await pool.query(
      "INSERT INTO participant_salon (id_salle, id_participant, pseudonyme) VALUES ($1, 'test-p', 'Invité')",
      [SALON_A]
    );
    await ajouterHistorique(SALON_A, VIDEO_1);
    await pool.query("DELETE FROM element_playlist WHERE id_salle = $1", [SALON_A]);
    await pool.query("DELETE FROM participant_salon WHERE id_salle = $1", [SALON_A]);
    const { corps } = await lire(SALON_A);
    assert.equal(corps.historique.length, 1);
  });
});
