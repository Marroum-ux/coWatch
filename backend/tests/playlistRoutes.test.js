// Tests des routes POST et GET /api/salons/:idSalle/playlist (F04 – membre 4, cartes 4.6 et 4.7)
//
// Lancement (dans le dossier backend, PostgreSQL démarré, .env rempli) :
//   node --test --test-concurrency=1 tests/playlistRoutes.test.js
//
// - Utilise la vraie base PostgreSQL (celle du .env) avec des salons de test
//   préfixés « test-playlist- », supprimés à la fin (avec leurs vidéos de test).
// - YouTube est simulé : aucun appel réseau vers YouTube.
// - Lance son propre petit serveur Express : server.js n'est pas nécessaire.

import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import pool from "../config/db.js";
import playlistRoutes from "../routes/playlistRoutes.js";

const SALON_A = "test-playlist-A";
const SALON_B = "test-playlist-B";
// Identifiants au bon format (11 caractères) réservés aux tests
const VIDEO_1 = "TESTvideo01";
const VIDEO_2 = "TESTvideo02";
const VIDEO_INCONNUE = "TESTinconnu";
const VIDEO_PRIVEE = "TESTprivee1";
const VIDEOS_TEST = [VIDEO_1, VIDEO_2, VIDEO_INCONNUE, VIDEO_PRIVEE, "TESTpanne01"];

// ---------- YouTube simulé ----------
const fetchOriginal = globalThis.fetch;
let appelsYoutube = 0;
let youtubeEnPanne = false;

globalThis.fetch = async (adresse, options) => {
  const texte = String(adresse);
  if (!texte.startsWith("https://www.youtube.com/oembed")) {
    return fetchOriginal(adresse, options); // requêtes vers notre serveur de test
  }
  appelsYoutube++;
  if (youtubeEnPanne) throw new TypeError("fetch failed");
  const id = new URL(new URL(texte).searchParams.get("url")).searchParams.get("v");
  const reponse = (status, corps = {}) => ({
    status,
    ok: status >= 200 && status < 300,
    json: async () => corps,
  });
  if (id === VIDEO_INCONNUE) return reponse(404);
  if (id === VIDEO_PRIVEE) return reponse(401);
  return reponse(200, { title: `Titre de ${id}` });
};

// ---------- Serveur de test ----------
let serveur;
let base;

async function poster(idSalle, corps) {
  const reponse = await fetch(`${base}/api/salons/${idSalle}/playlist`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  return { statut: reponse.status, corps: await reponse.json() };
}

async function lire(idSalle) {
  const reponse = await fetch(`${base}/api/salons/${idSalle}/playlist`);
  return { statut: reponse.status, corps: await reponse.json() };
}

async function nombreElements(idSalle) {
  const r = await pool.query("SELECT count(*)::int AS n FROM element_playlist WHERE id_salle = $1", [idSalle]);
  return r.rows[0].n;
}

async function nettoyer() {
  await pool.query("DELETE FROM salon WHERE id_salle LIKE 'test-playlist-%'");
  await pool.query(
    "DELETE FROM video_youtube WHERE id_youtube = ANY($1) OR id_youtube LIKE 'TESTconc%'",
    [VIDEOS_TEST]
  );
}

async function creerVideoTest(idYoutube) {
  await pool.query(
    "INSERT INTO video_youtube (id_youtube, titre, url) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
    [idYoutube, `Titre de ${idYoutube}`, `https://www.youtube.com/watch?v=${idYoutube}`]
  );
}

async function creerSalonTest(idSalle) {
  // Comme salonService.creerSalon : salon + playlist + historique
  await pool.query("INSERT INTO salon (id_salle, code_invitation) VALUES ($1, $1)", [idSalle]);
  await pool.query("INSERT INTO playlist (id_salle) VALUES ($1)", [idSalle]);
  await pool.query("INSERT INTO historique (id_salle) VALUES ($1)", [idSalle]);
}

before(async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/salons", playlistRoutes);
  await new Promise((resolve) => {
    serveur = app.listen(0, resolve);
  });
  base = `http://localhost:${serveur.address().port}`;
});

beforeEach(async () => {
  await nettoyer();
  await creerSalonTest(SALON_A);
  await creerSalonTest(SALON_B);
  appelsYoutube = 0;
  youtubeEnPanne = false;
});

after(async () => {
  await nettoyer();
  await new Promise((resolve) => serveur.close(resolve));
  await pool.end();
  globalThis.fetch = fetchOriginal;
});

// ---------- Tests ----------
describe("POST /api/salons/:idSalle/playlist", () => {
  test("lien valide : 201, vidéo en position 1 avec son titre", async () => {
    const { statut, corps } = await poster(SALON_A, { url: `https://youtu.be/${VIDEO_1}` });
    assert.equal(statut, 201);
    assert.equal(corps.element.id_youtube, VIDEO_1);
    assert.equal(corps.element.titre, `Titre de ${VIDEO_1}`);
    assert.equal(corps.element.position, 1);
    assert.ok(corps.element.id_element);
    assert.equal(corps.playlist.length, 1);
  });

  test("la vidéo est bien enregistrée en base (element_playlist + video_youtube)", async () => {
    await poster(SALON_A, { url: `https://www.youtube.com/watch?v=${VIDEO_1}` });
    assert.equal(await nombreElements(SALON_A), 1);
    const v = await pool.query("SELECT titre, url FROM video_youtube WHERE id_youtube = $1", [VIDEO_1]);
    assert.equal(v.rows[0].titre, `Titre de ${VIDEO_1}`);
    assert.equal(v.rows[0].url, `https://www.youtube.com/watch?v=${VIDEO_1}`);
  });

  test("ajouts successifs : positions 1, 2, 3 et playlist renvoyée dans l'ordre", async () => {
    await poster(SALON_A, { url: VIDEO_1 });
    await poster(SALON_A, { url: VIDEO_2 });
    const { corps } = await poster(SALON_A, { url: VIDEO_1 }); // même vidéo une 2e fois : autorisé
    assert.equal(corps.element.position, 3);
    assert.deepEqual(corps.playlist.map((e) => e.position), [1, 2, 3]);
    assert.deepEqual(corps.playlist.map((e) => e.id_youtube), [VIDEO_1, VIDEO_2, VIDEO_1]);
  });

  test("même vidéo ajoutée 2 fois : une seule ligne dans le catalogue video_youtube", async () => {
    await poster(SALON_A, { url: VIDEO_1 });
    await poster(SALON_A, { url: VIDEO_1 });
    const v = await pool.query("SELECT count(*)::int AS n FROM video_youtube WHERE id_youtube = $1", [VIDEO_1]);
    assert.equal(v.rows[0].n, 1);
    assert.equal(await nombreElements(SALON_A), 2);
  });

  test("ajouts simultanés de vidéos différentes : positions toutes différentes, aucune erreur", async () => {
    // 25 vidéos différentes envoyées en même temps (TESTconc001 ... TESTconc025)
    const resultats = await Promise.all(
      Array.from({ length: 25 }, (_, i) =>
        poster(SALON_A, { url: `TESTconc${String(i + 1).padStart(3, "0")}` })
      )
    );
    assert.ok(resultats.every((r) => r.statut === 201));
    const positions = resultats.map((r) => r.corps.element.position).sort((a, b) => a - b);
    assert.deepEqual(positions, Array.from({ length: 25 }, (_, i) => i + 1));
  });

  test("les positions sont propres à chaque salon", async () => {
    await poster(SALON_A, { url: VIDEO_1 });
    await poster(SALON_A, { url: VIDEO_2 });
    const { corps } = await poster(SALON_B, { url: VIDEO_2 });
    assert.equal(corps.element.position, 1);
    assert.equal(corps.playlist.length, 1);
    assert.equal(await nombreElements(SALON_A), 2);
  });

  test("lien invalide : 400 LIEN_INVALIDE, rien enregistré, YouTube pas appelé", async () => {
    const { statut, corps } = await poster(SALON_A, { url: "bonjour" });
    assert.equal(statut, 400);
    assert.equal(corps.erreur, "LIEN_INVALIDE");
    assert.equal(await nombreElements(SALON_A), 0);
    assert.equal(appelsYoutube, 0);
  });

  test("corps vide ou url absente : 400 LIEN_INVALIDE", async () => {
    assert.equal((await poster(SALON_A, {})).statut, 400);
    assert.equal((await poster(SALON_A, { url: "   " })).statut, 400);
    assert.equal((await poster(SALON_A, { url: 42 })).statut, 400);
    assert.equal((await poster(SALON_A)).statut, 400);
  });

  test("salon inexistant : 404 SALON_INTROUVABLE, YouTube pas appelé", async () => {
    const { statut, corps } = await poster("test-playlist-inexistant", { url: VIDEO_1 });
    assert.equal(statut, 404);
    assert.equal(corps.erreur, "SALON_INTROUVABLE");
    assert.equal(appelsYoutube, 0);
  });

  test("vidéo inexistante sur YouTube : 404 VIDEO_INTROUVABLE, rien enregistré", async () => {
    const { statut, corps } = await poster(SALON_A, { url: `https://youtu.be/${VIDEO_INCONNUE}` });
    assert.equal(statut, 404);
    assert.equal(corps.erreur, "VIDEO_INTROUVABLE");
    assert.equal(await nombreElements(SALON_A), 0);
  });

  test("vidéo privée ou non intégrable : 422 VIDEO_NON_INTEGRABLE, rien enregistré", async () => {
    const { statut, corps } = await poster(SALON_A, { url: VIDEO_PRIVEE });
    assert.equal(statut, 422);
    assert.equal(corps.erreur, "VIDEO_NON_INTEGRABLE");
    assert.equal(await nombreElements(SALON_A), 0);
  });

  test("YouTube injoignable : 503 YOUTUBE_INDISPONIBLE, rien enregistré", async () => {
    youtubeEnPanne = true;
    const { statut, corps } = await poster(SALON_A, { url: "TESTpanne01" });
    assert.equal(statut, 503);
    assert.equal(corps.erreur, "YOUTUBE_INDISPONIBLE");
    assert.equal(await nombreElements(SALON_A), 0);
  });

  test("chaque erreur a un message lisible pour le formulaire", async () => {
    const { corps } = await poster(SALON_A, { url: "bonjour" });
    assert.equal(typeof corps.message, "string");
    assert.ok(corps.message.length > 0);
  });
});

describe("GET /api/salons/:idSalle/playlist", () => {
  test("playlist vide : 200 et tableau vide", async () => {
    const { statut, corps } = await lire(SALON_A);
    assert.equal(statut, 200);
    assert.deepEqual(corps.playlist, []);
  });

  test("renvoie les vidéos ajoutées avec titre, position et date", async () => {
    await poster(SALON_A, { url: VIDEO_1 });
    await poster(SALON_A, { url: VIDEO_2 });
    const { statut, corps } = await lire(SALON_A);
    assert.equal(statut, 200);
    assert.equal(corps.playlist.length, 2);
    const [premiere] = corps.playlist;
    assert.equal(premiere.id_youtube, VIDEO_1);
    assert.equal(premiere.titre, `Titre de ${VIDEO_1}`);
    assert.equal(premiere.position, 1);
    assert.ok(premiere.id_element);
    assert.ok(!Number.isNaN(Date.parse(premiere.date_ajout)));
  });

  test("triée par position même si les positions ne se suivent pas", async () => {
    await creerVideoTest(VIDEO_1);
    await creerVideoTest(VIDEO_2);
    // positions 5, 2, 9 insérées dans le désordre (cas d'une playlist après suppressions)
    await pool.query(
      `INSERT INTO element_playlist (id_salle, id_youtube, position)
       VALUES ($1, $2, 5), ($1, $3, 2), ($1, $2, 9)`,
      [SALON_A, VIDEO_1, VIDEO_2]
    );
    const { corps } = await lire(SALON_A);
    assert.deepEqual(corps.playlist.map((e) => e.position), [2, 5, 9]);
  });

  test("ne renvoie que la playlist du salon demandé", async () => {
    await poster(SALON_A, { url: VIDEO_1 });
    await poster(SALON_B, { url: VIDEO_2 });
    await poster(SALON_B, { url: VIDEO_2 });
    assert.equal((await lire(SALON_A)).corps.playlist.length, 1);
    assert.equal((await lire(SALON_B)).corps.playlist.length, 2);
  });

  test("salon inexistant : 404 SALON_INTROUVABLE", async () => {
    const { statut, corps } = await lire("test-playlist-inexistant");
    assert.equal(statut, 404);
    assert.equal(corps.erreur, "SALON_INTROUVABLE");
  });

  test("le GET n'appelle jamais YouTube", async () => {
    await poster(SALON_A, { url: VIDEO_1 });
    appelsYoutube = 0;
    await lire(SALON_A);
    assert.equal(appelsYoutube, 0);
  });
});
