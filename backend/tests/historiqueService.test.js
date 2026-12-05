import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import pool from "../config/db.js";
import { initIO } from "../socket/io.js";
import { ajouterHistorique, ErreurHistorique } from "../services/historiqueService.js";

const SALON_A = "test-historique-A";
const SALON_B = "test-historique-B";
const VIDEO_1 = "TESThist001";
const VIDEO_2 = "TESThist002";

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

async function nettoyer() {
  await pool.query("DELETE FROM salon WHERE id_salle LIKE 'test-historique-%'");
  await pool.query("DELETE FROM video_youtube WHERE id_youtube LIKE 'TESThist%'");
}

async function creerSalonTest(idSalle) {
  await pool.query("INSERT INTO salon (id_salle, code_invitation) VALUES ($1, $1)", [idSalle]);
  await pool.query("INSERT INTO playlist (id_salle) VALUES ($1)", [idSalle]);
  await pool.query("INSERT INTO historique (id_salle) VALUES ($1)", [idSalle]);
}

async function lignes(idSalle) {
  const r = await pool.query(
    "SELECT id_youtube, date_visionnage FROM element_historique WHERE id_salle = $1 ORDER BY id_element",
    [idSalle]
  );
  return r.rows;
}

async function attendreErreur(promesse, code) {
  await assert.rejects(promesse, (e) => {
    assert.ok(e instanceof ErreurHistorique);
    assert.equal(e.code, code);
    return true;
  });
}

before(() => initIO(fauxIO));

beforeEach(async () => {
  await nettoyer();
  await creerSalonTest(SALON_A);
  await creerSalonTest(SALON_B);
  await pool.query(
    `INSERT INTO video_youtube (id_youtube, titre, url) VALUES
     ($1, 'Vidéo un', $3), ($2, 'Vidéo deux', $4)`,
    [VIDEO_1, VIDEO_2, `https://www.youtube.com/watch?v=${VIDEO_1}`, `https://www.youtube.com/watch?v=${VIDEO_2}`]
  );
  emissions.length = 0;
  ioEnPanne = false;
});

after(async () => {
  await nettoyer();
  await pool.end();
});

describe("ajouterHistorique (carte 4.14)", () => {
  test("enregistre la vidéo et renvoie l'entrée au format commun", async () => {
    const entree = await ajouterHistorique(SALON_A, VIDEO_1);
    assert.deepEqual(Object.keys(entree).sort(), ["date_visionnage", "id_element", "id_youtube", "titre"]);
    assert.equal(entree.id_youtube, VIDEO_1);
    assert.equal(entree.titre, "Vidéo un");
    assert.ok(Number.isInteger(entree.id_element));
    assert.equal((await lignes(SALON_A)).length, 1);
  });

  test("la date est remplie par le serveur, au moment de l'enregistrement", async () => {
    const avant = Date.now();
    const entree = await ajouterHistorique(SALON_A, VIDEO_1);
    const date = new Date(entree.date_visionnage).getTime();
    assert.ok(Math.abs(date - avant) < 60000, "date proche de maintenant");
  });

  test("une vidéo lancée 2 fois crée 2 lignes", async () => {
    await ajouterHistorique(SALON_A, VIDEO_1);
    await ajouterHistorique(SALON_A, VIDEO_2);
    await ajouterHistorique(SALON_A, VIDEO_1);
    assert.deepEqual((await lignes(SALON_A)).map((l) => l.id_youtube), [VIDEO_1, VIDEO_2, VIDEO_1]);
  });

  test("chaque salon a son propre historique", async () => {
    await ajouterHistorique(SALON_A, VIDEO_1);
    await ajouterHistorique(SALON_B, VIDEO_2);
    assert.deepEqual((await lignes(SALON_A)).map((l) => l.id_youtube), [VIDEO_1]);
    assert.deepEqual((await lignes(SALON_B)).map((l) => l.id_youtube), [VIDEO_2]);
  });

  test("envoie historique:ajoute à la room du salon avec l'entrée", async () => {
    const entree = await ajouterHistorique(SALON_A, VIDEO_1);
    assert.equal(emissions.length, 1);
    const [e] = emissions;
    assert.equal(e.room, `salon:${SALON_A}`);
    assert.equal(e.evenement, "historique:ajoute");
    assert.equal(e.donnees.idSalle, SALON_A);
    assert.deepEqual(e.donnees.entree, JSON.parse(JSON.stringify(entree)));
  });

  test("salon inexistant : SALON_INTROUVABLE, rien enregistré ni envoyé", async () => {
    await attendreErreur(ajouterHistorique("test-historique-inconnu", VIDEO_1), "SALON_INTROUVABLE");
    assert.equal(emissions.length, 0);
  });

  test("vidéo jamais ajoutée à une playlist : VIDEO_INCONNUE, rien enregistré ni envoyé", async () => {
    await attendreErreur(ajouterHistorique(SALON_A, "AAAAAAAAAAA"), "VIDEO_INCONNUE");
    assert.equal((await lignes(SALON_A)).length, 0);
    assert.equal(emissions.length, 0);
  });

  test("paramètres invalides : refusés avant d'interroger la base", async () => {
    await attendreErreur(ajouterHistorique(SALON_A, "court"), "VIDEO_INVALIDE");
    await attendreErreur(ajouterHistorique(SALON_A, undefined), "VIDEO_INVALIDE");
    await attendreErreur(ajouterHistorique("", VIDEO_1), "SALON_INVALIDE");
    await attendreErreur(ajouterHistorique(null, VIDEO_1), "SALON_INVALIDE");
    assert.equal((await lignes(SALON_A)).length, 0);
  });

  test("si la diffusion échoue, la vidéo est quand même enregistrée", async () => {
    ioEnPanne = true;
    const entree = await ajouterHistorique(SALON_A, VIDEO_1);
    assert.equal(entree.id_youtube, VIDEO_1);
    assert.equal((await lignes(SALON_A)).length, 1);
  });

  test("retirer la vidéo de la playlist ne touche pas l'historique", async () => {
    await pool.query("INSERT INTO element_playlist (id_salle, id_youtube, position) VALUES ($1, $2, 1)", [SALON_A, VIDEO_1]);
    await ajouterHistorique(SALON_A, VIDEO_1);
    await pool.query("DELETE FROM element_playlist WHERE id_salle = $1", [SALON_A]);
    assert.equal((await lignes(SALON_A)).length, 1);
  });

  test("lancements simultanés : toutes les lignes sont enregistrées", async () => {
    await Promise.all(Array.from({ length: 10 }, () => ajouterHistorique(SALON_A, VIDEO_1)));
    assert.equal((await lignes(SALON_A)).length, 10);
    assert.equal(emissions.length, 10);
  });
});

describe("Date de visionnage côté serveur (carte 4.15)", () => {
  const procheDeMaintenant = (date) => Math.abs(new Date(date).getTime() - Date.now()) < 60000;

  test("la date est toujours celle du serveur, même si on essaie d'en fournir une", async () => {
    const entree = await ajouterHistorique(SALON_A, VIDEO_1, "2000-01-01T00:00:00Z");
    assert.ok(procheDeMaintenant(entree.date_visionnage));
  });

  test("la date enregistrée en base n'est jamais vide", async () => {
    await ajouterHistorique(SALON_A, VIDEO_1);
    const r = await pool.query("SELECT count(*)::int AS n FROM element_historique WHERE id_salle = $1 AND date_visionnage IS NULL", [SALON_A]);
    assert.equal(r.rows[0].n, 0);
  });

  test("deux lancements successifs : le second a une date égale ou plus récente", async () => {
    const premier = await ajouterHistorique(SALON_A, VIDEO_1);
    const second = await ajouterHistorique(SALON_A, VIDEO_2);
    assert.ok(new Date(second.date_visionnage) >= new Date(premier.date_visionnage));
  });

  test("l'heure reste juste quand Node et PostgreSQL n'ont pas le même fuseau horaire", async () => {
    const fuseauOriginal = process.env.TZ;
    try {
      for (const fuseau of ["America/New_York", "Asia/Tokyo", "UTC", "Europe/Paris"]) {
        process.env.TZ = fuseau;
        const entree = await ajouterHistorique(SALON_A, VIDEO_1);
        assert.ok(procheDeMaintenant(entree.date_visionnage), `fuseau ${fuseau}`);
      }
    } finally {
      if (fuseauOriginal === undefined) delete process.env.TZ;
      else process.env.TZ = fuseauOriginal;
    }
  });

  test("la date envoyée aux participants est au format ISO avec fuseau", async () => {
    await ajouterHistorique(SALON_A, VIDEO_1);
    const date = emissions[0].donnees.entree.date_visionnage;
    assert.match(date, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    assert.ok(procheDeMaintenant(date));
  });
});
