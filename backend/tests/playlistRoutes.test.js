import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import pool from "../config/db.js";
import playlistRoutes from "../routes/playlistRoutes.js";
import { initIO } from "../socket/io.js";

const emissions = [];
let ioEnPanne = false;
const fauxIO = {
  to: (room) => ({
    emit: (evenement, donnees) => {
      if (ioEnPanne) throw new Error("socket indisponible");
      emissions.push({ room, evenement, donnees: JSON.parse(JSON.stringify(donnees)) });
    },
  }),
};

const SALON_A = "test-playlist-A";
const SALON_B = "test-playlist-B";
const createurDe = (idSalle) => `${idSalle}-createur`;
const participantDe = (idSalle) => `${idSalle}-participant`;
const VIDEO_1 = "TESTvideo01";
const VIDEO_2 = "TESTvideo02";
const VIDEO_INCONNUE = "TESTinconnu";
const VIDEO_PRIVEE = "TESTprivee1";
const VIDEOS_TEST = [VIDEO_1, VIDEO_2, VIDEO_INCONNUE, VIDEO_PRIVEE, "TESTpanne01"];

const fetchOriginal = globalThis.fetch;
let appelsYoutube = 0;
let youtubeEnPanne = false;

globalThis.fetch = async (adresse, options) => {
  const texte = String(adresse);
  if (!texte.startsWith("https://www.youtube.com/oembed")) {
    return fetchOriginal(adresse, options); 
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

let serveur;
let base;

function entetes(idParticipant) {
  return idParticipant ? { "X-Id-Participant": idParticipant } : {};
}

async function poster(idSalle, corps, idParticipant = createurDe(idSalle)) {
  const reponse = await fetch(`${base}/api/salons/${idSalle}/playlist`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...entetes(idParticipant) },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  return { statut: reponse.status, corps: await reponse.json() };
}

async function lire(idSalle) {
  const reponse = await fetch(`${base}/api/salons/${idSalle}/playlist`);
  return { statut: reponse.status, corps: await reponse.json() };
}

async function supprimer(idSalle, idElement, idParticipant = createurDe(idSalle)) {
  const reponse = await fetch(`${base}/api/salons/${idSalle}/playlist/${idElement}`, {
    method: "DELETE",
    headers: entetes(idParticipant),
  });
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
  await pool.query("INSERT INTO salon (id_salle, code_invitation) VALUES ($1, $1)", [idSalle]);
  await pool.query("INSERT INTO playlist (id_salle) VALUES ($1)", [idSalle]);
  await pool.query("INSERT INTO historique (id_salle) VALUES ($1)", [idSalle]);
  await pool.query(
    `INSERT INTO participant_salon (id_salle, id_participant, pseudonyme, est_createur)
     VALUES ($1, $2, 'Créateur', TRUE), ($1, $3, 'Invité', FALSE)`,
    [idSalle, createurDe(idSalle), participantDe(idSalle)]
  );
}

before(async () => {
  initIO(fauxIO);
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
  emissions.length = 0;
  ioEnPanne = false;
});

after(async () => {
  await nettoyer();
  await new Promise((resolve) => serveur.close(resolve));
  await pool.end();
  globalThis.fetch = fetchOriginal;
});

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
    const { corps } = await poster(SALON_A, { url: VIDEO_1 }); 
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

describe("DELETE /api/salons/:idSalle/playlist/:idElement", () => {
  test("supprime la vidéo : 200 et playlist à jour renvoyée", async () => {
    const a = (await poster(SALON_A, { url: VIDEO_1 })).corps.element;
    await poster(SALON_A, { url: VIDEO_2 });
    const { statut, corps } = await supprimer(SALON_A, a.id_element);
    assert.equal(statut, 200);
    assert.deepEqual(corps.playlist.map((e) => e.id_youtube), [VIDEO_2]);
    assert.equal(await nombreElements(SALON_A), 1);
  });

  test("les positions des autres vidéos ne bougent pas, un nouvel ajout va à la fin", async () => {
    await poster(SALON_A, { url: VIDEO_1 });
    const milieu = (await poster(SALON_A, { url: VIDEO_2 })).corps.element;
    await poster(SALON_A, { url: VIDEO_1 });
    const { corps } = await supprimer(SALON_A, milieu.id_element);
    assert.deepEqual(corps.playlist.map((e) => e.position), [1, 3]);
    const ajout = await poster(SALON_A, { url: VIDEO_2 });
    assert.equal(ajout.corps.element.position, 4);
  });

  test("doublon : seule la ligne choisie est supprimée", async () => {
    const premier = (await poster(SALON_A, { url: VIDEO_1 })).corps.element;
    const second = (await poster(SALON_A, { url: VIDEO_1 })).corps.element;
    const { corps } = await supprimer(SALON_A, second.id_element);
    assert.deepEqual(corps.playlist.map((e) => e.id_element), [premier.id_element]);
  });

  test("le catalogue video_youtube et l'historique ne sont pas touchés", async () => {
    const a = (await poster(SALON_A, { url: VIDEO_1 })).corps.element;
    await pool.query("INSERT INTO element_historique (id_salle, id_youtube) VALUES ($1, $2)", [SALON_A, VIDEO_1]);
    await supprimer(SALON_A, a.id_element);
    const v = await pool.query("SELECT count(*)::int AS n FROM video_youtube WHERE id_youtube = $1", [VIDEO_1]);
    const h = await pool.query("SELECT count(*)::int AS n FROM element_historique WHERE id_salle = $1", [SALON_A]);
    assert.equal(v.rows[0].n, 1);
    assert.equal(h.rows[0].n, 1);
  });

  test("vidéo d'un autre salon : 404 ELEMENT_INTROUVABLE et rien supprimé", async () => {
    const b = (await poster(SALON_B, { url: VIDEO_1 })).corps.element;
    const { statut, corps } = await supprimer(SALON_A, b.id_element);
    assert.equal(statut, 404);
    assert.equal(corps.erreur, "ELEMENT_INTROUVABLE");
    assert.equal(await nombreElements(SALON_B), 1);
  });

  test("supprimer deux fois : 404 ELEMENT_INTROUVABLE la deuxième fois", async () => {
    const a = (await poster(SALON_A, { url: VIDEO_1 })).corps.element;
    assert.equal((await supprimer(SALON_A, a.id_element)).statut, 200);
    const { statut, corps } = await supprimer(SALON_A, a.id_element);
    assert.equal(statut, 404);
    assert.equal(corps.erreur, "ELEMENT_INTROUVABLE");
  });

  test("identifiant invalide : 400 ELEMENT_INVALIDE", async () => {
    for (const id of ["abc", "0", "-3", "1.5"]) {
      const { statut, corps } = await supprimer(SALON_A, id);
      assert.equal(statut, 400, `id ${id}`);
      assert.equal(corps.erreur, "ELEMENT_INVALIDE");
    }
  });

  test("salon inexistant : 404 SALON_INTROUVABLE", async () => {
    const { statut, corps } = await supprimer("test-playlist-inexistant", 1);
    assert.equal(statut, 404);
    assert.equal(corps.erreur, "SALON_INTROUVABLE");
  });

  test("le DELETE n'appelle jamais YouTube", async () => {
    const a = (await poster(SALON_A, { url: VIDEO_1 })).corps.element;
    appelsYoutube = 0;
    await supprimer(SALON_A, a.id_element);
    assert.equal(appelsYoutube, 0);
  });
});

describe("Droits du créateur (carte 4.9)", () => {
  test("POST sans identifiant : 401 PARTICIPANT_ABSENT, rien enregistré, YouTube pas appelé", async () => {
    const { statut, corps } = await poster(SALON_A, { url: VIDEO_1 }, null);
    assert.equal(statut, 401);
    assert.equal(corps.erreur, "PARTICIPANT_ABSENT");
    assert.equal(await nombreElements(SALON_A), 0);
    assert.equal(appelsYoutube, 0);
  });

  test("POST par un participant non créateur : 403 NON_CREATEUR, rien enregistré", async () => {
    const { statut, corps } = await poster(SALON_A, { url: VIDEO_1 }, participantDe(SALON_A));
    assert.equal(statut, 403);
    assert.equal(corps.erreur, "NON_CREATEUR");
    assert.equal(await nombreElements(SALON_A), 0);
    assert.equal(appelsYoutube, 0);
  });

  test("POST avec un identifiant inconnu : 403 PARTICIPANT_INCONNU", async () => {
    const { statut, corps } = await poster(SALON_A, { url: VIDEO_1 }, "inconnu");
    assert.equal(statut, 403);
    assert.equal(corps.erreur, "PARTICIPANT_INCONNU");
  });

  test("le créateur d'un salon n'a aucun droit sur un autre salon", async () => {
    const { statut, corps } = await poster(SALON_A, { url: VIDEO_1 }, createurDe(SALON_B));
    assert.equal(statut, 403);
    assert.equal(corps.erreur, "PARTICIPANT_INCONNU");
    assert.equal(await nombreElements(SALON_A), 0);
  });

  test("identifiant trop long : 401 PARTICIPANT_ABSENT", async () => {
    const { statut } = await poster(SALON_A, { url: VIDEO_1 }, "x".repeat(101));
    assert.equal(statut, 401);
  });

  test("DELETE sans identifiant : 401, la vidéo reste", async () => {
    const a = (await poster(SALON_A, { url: VIDEO_1 })).corps.element;
    const { statut } = await supprimer(SALON_A, a.id_element, null);
    assert.equal(statut, 401);
    assert.equal(await nombreElements(SALON_A), 1);
  });

  test("DELETE par un participant non créateur : 403 NON_CREATEUR, la vidéo reste", async () => {
    const a = (await poster(SALON_A, { url: VIDEO_1 })).corps.element;
    const { statut, corps } = await supprimer(SALON_A, a.id_element, participantDe(SALON_A));
    assert.equal(statut, 403);
    assert.equal(corps.erreur, "NON_CREATEUR");
    assert.equal(await nombreElements(SALON_A), 1);
  });

  test("DELETE par le créateur d'un autre salon : 403, la vidéo reste", async () => {
    const a = (await poster(SALON_A, { url: VIDEO_1 })).corps.element;
    const { statut } = await supprimer(SALON_A, a.id_element, createurDe(SALON_B));
    assert.equal(statut, 403);
    assert.equal(await nombreElements(SALON_A), 1);
  });

  test("le créateur peut ajouter et supprimer", async () => {
    const ajout = await poster(SALON_A, { url: VIDEO_1 }, createurDe(SALON_A));
    assert.equal(ajout.statut, 201);
    const suppr = await supprimer(SALON_A, ajout.corps.element.id_element, createurDe(SALON_A));
    assert.equal(suppr.statut, 200);
  });

  test("GET reste accessible à tous, sans identifiant", async () => {
    await poster(SALON_A, { url: VIDEO_1 });
    const { statut, corps } = await lire(SALON_A);
    assert.equal(statut, 200);
    assert.equal(corps.playlist.length, 1);
  });

  test("salon inexistant : 404 SALON_INTROUVABLE même avec un identifiant", async () => {
    const { statut, corps } = await poster("test-playlist-inexistant", { url: VIDEO_1 }, "quelquun");
    assert.equal(statut, 404);
    assert.equal(corps.erreur, "SALON_INTROUVABLE");
  });
});

describe("Diffusion en temps réel playlist:modifiee (carte 4.10)", () => {
  test("ajout : une émission vers la room du salon avec la playlist complète", async () => {
    const { corps } = await poster(SALON_A, { url: VIDEO_1 });
    assert.equal(emissions.length, 1);
    const [e] = emissions;
    assert.equal(e.room, `salon:${SALON_A}`);
    assert.equal(e.evenement, "playlist:modifiee");
    assert.equal(e.donnees.idSalle, SALON_A);
    assert.deepEqual(e.donnees.playlist, corps.playlist);
  });

  test("suppression : une émission avec la playlist à jour", async () => {
    const a = (await poster(SALON_A, { url: VIDEO_1 })).corps.element;
    await poster(SALON_A, { url: VIDEO_2 });
    emissions.length = 0;
    await supprimer(SALON_A, a.id_element);
    assert.equal(emissions.length, 1);
    assert.deepEqual(emissions[0].donnees.playlist.map((v) => v.id_youtube), [VIDEO_2]);
  });

  test("seule la room du salon modifié reçoit l'événement", async () => {
    await poster(SALON_B, { url: VIDEO_1 });
    assert.deepEqual(emissions.map((e) => e.room), [`salon:${SALON_B}`]);
  });

  test("aucune émission quand l'ajout est refusé", async () => {
    await poster(SALON_A, { url: "bonjour" });
    await poster(SALON_A, { url: VIDEO_INCONNUE });
    await poster(SALON_A, { url: VIDEO_1 }, participantDe(SALON_A));
    await poster(SALON_A, { url: VIDEO_1 }, null);
    assert.equal(emissions.length, 0);
  });

  test("aucune émission quand la suppression est refusée", async () => {
    const a = (await poster(SALON_A, { url: VIDEO_1 })).corps.element;
    emissions.length = 0;
    await supprimer(SALON_A, a.id_element, participantDe(SALON_A));
    await supprimer(SALON_A, 999999);
    await supprimer(SALON_A, "abc");
    assert.equal(emissions.length, 0);
  });

  test("le GET n'émet rien", async () => {
    await lire(SALON_A);
    assert.equal(emissions.length, 0);
  });

  test("si la diffusion échoue, l'ajout et la suppression réussissent quand même", async () => {
    ioEnPanne = true;
    const ajout = await poster(SALON_A, { url: VIDEO_1 });
    assert.equal(ajout.statut, 201);
    const suppr = await supprimer(SALON_A, ajout.corps.element.id_element);
    assert.equal(suppr.statut, 200);
  });
});
