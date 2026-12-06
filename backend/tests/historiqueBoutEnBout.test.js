import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import express from "express";
import { Server } from "socket.io";
import pool from "../config/db.js";
import salonRoutes from "../routes/salonRoutes.js";
import playlistRoutes from "../routes/playlistRoutes.js";
import historiqueRoutes from "../routes/historiqueRoutes.js";
import { initIO } from "../socket/io.js";
import { enregistrer as enregistrerSalon } from "../socket/salonHandler.js";
import { ajouterHistorique } from "../services/historiqueService.js";

let ioClient = null;
try {
  ioClient = createRequire(new URL("../../frontend/package.json", import.meta.url))("socket.io-client").io;
} catch {
  ioClient = null;
}
const SANS_CLIENT = ioClient ? false : "socket.io-client absent : lancer « npm install » dans frontend";

const V1 = "TESTbeb0001";
const V2 = "TESTbeb0002";
const V3 = "TESTbeb0003";

const fetchOriginal = globalThis.fetch;
globalThis.fetch = async (adresse, options) => {
  const texte = String(adresse);
  if (!texte.startsWith("https://www.youtube.com/oembed")) return fetchOriginal(adresse, options);
  const id = new URL(new URL(texte).searchParams.get("url")).searchParams.get("v");
  return { status: 200, ok: true, json: async () => ({ title: `Titre de ${id}` }) };
};

let serveur;
let io;
let base;
const salonsCrees = [];
const sockets = [];

async function api(methode, chemin, corps, idParticipant) {
  const headers = { "Content-Type": "application/json" };
  if (idParticipant) headers["X-Id-Participant"] = idParticipant;
  const reponse = await fetch(`${base}${chemin}`, {
    method: methode,
    headers,
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  return { statut: reponse.status, corps: await reponse.json() };
}

async function creerSalon(pseudonyme, videos = [V1, V2, V3]) {
  const { statut, corps } = await api("POST", "/api/salons", { pseudonyme });
  assert.equal(statut, 201);
  salonsCrees.push(corps.salon.idSalle);
  for (const v of videos) {
    const ajout = await api("POST", `/api/salons/${corps.salon.idSalle}/playlist`, { url: v }, corps.salon.idParticipant);
    assert.equal(ajout.statut, 201);
  }
  return corps.salon;
}

async function rejoindreParCode(codeInvitation, pseudonyme) {
  const { statut, corps } = await api("POST", `/api/salons/code/${codeInvitation}/rejoindre`, { pseudonyme });
  assert.equal(statut, 201);
  return corps.participant;
}

async function entrerDansLaRoom(idSalle, idParticipant) {
  const socket = ioClient(base, { transports: ["websocket"], forceNew: true, reconnection: false });
  socket.recus = [];
  socket.on("historique:ajoute", (donnees) => socket.recus.push(donnees));
  sockets.push(socket);
  await new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  const reponse = await new Promise((resolve) =>
    socket.emit("salon:rejoindre", { salonId: idSalle, idParticipant }, resolve)
  );
  assert.equal(reponse.ok, true);
  return socket;
}

function attendreEvenements(socket, nombre, delai = 2000) {
  return new Promise((resolve, reject) => {
    const debut = Date.now();
    const verifier = () => {
      if (socket.recus.length >= nombre) return resolve(socket.recus);
      if (Date.now() - debut > delai) return reject(new Error(`${socket.recus.length}/${nombre} événements reçus`));
      setTimeout(verifier, 20);
    };
    verifier();
  });
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const historique = async (idSalle) => (await api("GET", `/api/salons/${idSalle}/historique`)).corps.historique;
const ids = (liste) => liste.map((e) => e.id_youtube);

before(async () => {
  if (SANS_CLIENT) return;
  const app = express();
  app.use(express.json());
  app.use("/api/salons", salonRoutes);
  app.use("/api/salons", playlistRoutes);
  app.use("/api/salons", historiqueRoutes);
  serveur = createServer(app);
  io = new Server(serveur);
  initIO(io);
  io.on("connection", (socket) => enregistrerSalon(io, socket));
  await new Promise((resolve) => serveur.listen(0, resolve));
  base = `http://localhost:${serveur.address().port}`;
});

beforeEach(() => {
  while (sockets.length) sockets.pop().disconnect();
});

after(async () => {
  while (sockets.length) sockets.pop().disconnect();
  if (salonsCrees.length) await pool.query("DELETE FROM salon WHERE id_salle = ANY($1)", [salonsCrees]);
  await pool.query("DELETE FROM video_youtube WHERE id_youtube LIKE 'TESTbeb%'");
  if (io) await new Promise((resolve) => io.close(() => resolve()));
  await pool.end();
  globalThis.fetch = fetchOriginal;
});

describe("4.18 – Chaque salon a son propre historique", { skip: SANS_CLIENT }, () => {
  test("les vidéos lancées dans un salon n'apparaissent pas dans l'autre", async () => {
    const a = await creerSalon("Maram");
    const b = await creerSalon("Khadidja");
    await ajouterHistorique(a.idSalle, V1);
    await ajouterHistorique(b.idSalle, V2);
    await ajouterHistorique(a.idSalle, V3);
    assert.deepEqual(ids(await historique(a.idSalle)), [V3, V1]);
    assert.deepEqual(ids(await historique(b.idSalle)), [V2]);
  });

  test("la même vidéo lancée dans deux salons donne deux entrées séparées", async () => {
    const a = await creerSalon("Maram");
    const b = await creerSalon("Khadidja");
    const ea = await ajouterHistorique(a.idSalle, V1);
    const eb = await ajouterHistorique(b.idSalle, V1);
    assert.notEqual(ea.id_element, eb.id_element);
    assert.deepEqual((await historique(a.idSalle)).map((e) => e.id_element), [ea.id_element]);
    assert.deepEqual((await historique(b.idSalle)).map((e) => e.id_element), [eb.id_element]);
  });

  test("l'événement historique:ajoute n'arrive que dans la room du salon concerné", async () => {
    const a = await creerSalon("Maram");
    const b = await creerSalon("Khadidja");
    const socketA = await entrerDansLaRoom(a.idSalle, a.idParticipant);
    const socketB = await entrerDansLaRoom(b.idSalle, b.idParticipant);
    await ajouterHistorique(a.idSalle, V1);
    await attendreEvenements(socketA, 1);
    await pause(200);
    assert.equal(socketB.recus.length, 0);
    assert.equal(socketA.recus[0].idSalle, a.idSalle);
  });

  test("supprimer un salon n'efface pas l'historique d'un autre", async () => {
    const a = await creerSalon("Maram");
    const b = await creerSalon("Khadidja");
    await ajouterHistorique(a.idSalle, V1);
    await ajouterHistorique(b.idSalle, V2);
    await pool.query("DELETE FROM salon WHERE id_salle = $1", [a.idSalle]);
    assert.equal((await api("GET", `/api/salons/${a.idSalle}/historique`)).statut, 404);
    assert.deepEqual(ids(await historique(b.idSalle)), [V2]);
  });
});

describe("4.19 – L'historique est conservé après une reconnexion", { skip: SANS_CLIENT }, () => {
  test("un invité qui quitte puis revient retrouve tout, y compris ce qui a été lancé pendant son absence", async () => {
    const salon = await creerSalon("Maram");
    const invite = await rejoindreParCode(salon.codeInvitation, "Farah");
    const socketInvite = await entrerDansLaRoom(salon.idSalle, invite.idParticipant);
    await ajouterHistorique(salon.idSalle, V1);
    await attendreEvenements(socketInvite, 1);

    socketInvite.disconnect();
    await ajouterHistorique(salon.idSalle, V2);

    const retour = await rejoindreParCode(salon.codeInvitation, "Farah");
    await entrerDansLaRoom(salon.idSalle, retour.idParticipant);
    assert.deepEqual(ids(await historique(salon.idSalle)), [V2, V1]);
  });

  test("un invité qui se reconnecte avec le même identifiant retrouve l'historique et reçoit les suivants", async () => {
    const salon = await creerSalon("Maram");
    const invite = await rejoindreParCode(salon.codeInvitation, "Farah");
    (await entrerDansLaRoom(salon.idSalle, invite.idParticipant)).disconnect();
    await ajouterHistorique(salon.idSalle, V1);

    const reconnecte = await entrerDansLaRoom(salon.idSalle, invite.idParticipant);
    assert.deepEqual(ids(await historique(salon.idSalle)), [V1]);
    await ajouterHistorique(salon.idSalle, V3);
    const [evenement] = await attendreEvenements(reconnecte, 1);
    assert.equal(evenement.entree.id_youtube, V3);
  });

  test("l'historique reste quand tout le monde se déconnecte, créateur compris", async () => {
    const salon = await creerSalon("Maram");
    const invite = await rejoindreParCode(salon.codeInvitation, "Farah");
    const s1 = await entrerDansLaRoom(salon.idSalle, salon.idParticipant);
    const s2 = await entrerDansLaRoom(salon.idSalle, invite.idParticipant);
    await ajouterHistorique(salon.idSalle, V1);
    await ajouterHistorique(salon.idSalle, V2);
    s1.disconnect();
    s2.disconnect();
    await pause(200);
    assert.deepEqual(ids(await historique(salon.idSalle)), [V2, V1]);
  });

  test("l'historique reste après le retrait des vidéos de la playlist", async () => {
    const salon = await creerSalon("Maram");
    await ajouterHistorique(salon.idSalle, V1);
    const { corps } = await api("GET", `/api/salons/${salon.idSalle}/playlist`);
    for (const e of corps.playlist) {
      await api("DELETE", `/api/salons/${salon.idSalle}/playlist/${e.id_element}`, undefined, salon.idParticipant);
    }
    assert.deepEqual(ids(await historique(salon.idSalle)), [V1]);
  });
});

describe("4.20 – Enregistrement et affichage : plusieurs vidéos dans 2 salons", { skip: SANS_CLIENT }, () => {
  test("lancements entrelacés dans 2 salons : base, GET et temps réel concordent", async () => {
    const a = await creerSalon("Maram");
    const b = await creerSalon("Messad");
    const inviteA = await rejoindreParCode(a.codeInvitation, "Farah");
    const inviteB = await rejoindreParCode(b.codeInvitation, "Khadidja");
    const socketA = await entrerDansLaRoom(a.idSalle, inviteA.idParticipant);
    const socketB = await entrerDansLaRoom(b.idSalle, inviteB.idParticipant);

    await ajouterHistorique(a.idSalle, V1);
    await ajouterHistorique(b.idSalle, V2);
    await ajouterHistorique(a.idSalle, V2);
    await ajouterHistorique(b.idSalle, V3);
    await ajouterHistorique(a.idSalle, V1);

    const histA = await historique(a.idSalle);
    const histB = await historique(b.idSalle);
    assert.deepEqual(ids(histA), [V1, V2, V1]);
    assert.deepEqual(ids(histB), [V3, V2]);

    const enBase = await pool.query(
      "SELECT id_salle, count(*)::int AS n FROM element_historique WHERE id_salle = ANY($1) GROUP BY id_salle",
      [[a.idSalle, b.idSalle]]
    );
    const nombre = Object.fromEntries(enBase.rows.map((r) => [r.id_salle, r.n]));
    assert.equal(nombre[a.idSalle], 3);
    assert.equal(nombre[b.idSalle], 2);

    const recusA = await attendreEvenements(socketA, 3);
    const recusB = await attendreEvenements(socketB, 2);
    await pause(200);
    assert.equal(socketA.recus.length, 3);
    assert.equal(socketB.recus.length, 2);
    assert.deepEqual(recusA.map((e) => e.entree).reverse(), histA);
    assert.deepEqual(recusB.map((e) => e.entree).reverse(), histB);
  });

  test("chaque entrée affichée a un titre, une date ISO récente et un identifiant unique", async () => {
    const a = await creerSalon("Maram");
    const b = await creerSalon("Messad");
    for (const v of [V1, V2, V3]) await ajouterHistorique(a.idSalle, v);
    for (const v of [V3, V1]) await ajouterHistorique(b.idSalle, v);
    const toutes = [...(await historique(a.idSalle)), ...(await historique(b.idSalle))];
    assert.equal(toutes.length, 5);
    assert.equal(new Set(toutes.map((e) => e.id_element)).size, 5);
    for (const e of toutes) {
      assert.equal(e.titre, `Titre de ${e.id_youtube}`);
      assert.match(e.date_visionnage, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
      assert.ok(Math.abs(new Date(e.date_visionnage) - Date.now()) < 60000);
    }
  });

  test("lancements simultanés dans 2 salons : rien n'est perdu ni mélangé", async () => {
    const a = await creerSalon("Maram");
    const b = await creerSalon("Messad");
    await Promise.all([
      ...Array.from({ length: 8 }, (_, i) => ajouterHistorique(a.idSalle, [V1, V2, V3][i % 3])),
      ...Array.from({ length: 5 }, (_, i) => ajouterHistorique(b.idSalle, [V3, V2][i % 2])),
    ]);
    assert.equal((await historique(a.idSalle)).length, 8);
    assert.equal((await historique(b.idSalle)).length, 5);
  });
});
