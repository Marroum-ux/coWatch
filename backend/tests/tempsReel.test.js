import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import express from "express";
import { Server } from "socket.io";
import pool from "../config/db.js";
import salonRoutes from "../routes/salonRoutes.js";
import playlistRoutes from "../routes/playlistRoutes.js";
import { initIO } from "../socket/io.js";
import { enregistrer as enregistrerSalon } from "../socket/salonHandler.js";

let ioClient = null;
try {
  ioClient = createRequire(new URL("../../frontend/package.json", import.meta.url))("socket.io-client").io;
} catch {
  ioClient = null;
}
const SANS_CLIENT = ioClient ? false : "socket.io-client absent : lancer « npm install » dans frontend";

const VIDEO_1 = "TESTtr00001";
const VIDEO_2 = "TESTtr00002";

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

async function creerSalon(pseudonyme) {
  const { statut, corps } = await api("POST", "/api/salons", { pseudonyme });
  assert.equal(statut, 201, "création du salon (route de Khadidja)");
  salonsCrees.push(corps.salon.idSalle);
  return corps.salon;
}

async function rejoindreParCode(codeInvitation, pseudonyme) {
  const { statut, corps } = await api("POST", `/api/salons/code/${codeInvitation}/rejoindre`, { pseudonyme });
  assert.equal(statut, 201, "rejoindre par code (route de Khadidja)");
  return corps.participant;
}

function connecter() {
  const socket = ioClient(base, { transports: ["websocket"], forceNew: true, reconnection: false });
  socket.recus = [];
  socket.on("playlist:modifiee", (donnees) => socket.recus.push(donnees));
  sockets.push(socket);
  return new Promise((resolve, reject) => {
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });
}

async function entrerDansLaRoom(idSalle, idParticipant) {
  const socket = await connecter();
  const reponse = await new Promise((resolve) =>
    socket.emit("salon:rejoindre", { salonId: idSalle, idParticipant }, resolve)
  );
  assert.equal(reponse.ok, true, "salon:rejoindre (socket de Khadidja)");
  return socket;
}

function attendreEvenement(socket, nombre = 1, delai = 2000) {
  return new Promise((resolve, reject) => {
    const debut = Date.now();
    const verifier = () => {
      if (socket.recus.length >= nombre) return resolve(socket.recus[nombre - 1]);
      if (Date.now() - debut > delai) return reject(new Error("événement playlist:modifiee non reçu"));
      setTimeout(verifier, 20);
    };
    verifier();
  });
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

before(async () => {
  if (SANS_CLIENT) return;
  const app = express();
  app.use(express.json());
  app.use("/api/salons", salonRoutes);
  app.use("/api/salons", playlistRoutes);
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
  if (salonsCrees.length) {
    await pool.query("DELETE FROM salon WHERE id_salle = ANY($1)", [salonsCrees]);
  }
  await pool.query("DELETE FROM video_youtube WHERE id_youtube LIKE 'TESTtr%'");
  if (io) await new Promise((resolve) => io.close(() => resolve()));
  await pool.end();
  globalThis.fetch = fetchOriginal;
});

describe("Droits : vrais participants créés par les routes de Khadidja", { skip: SANS_CLIENT }, () => {
  test("le créateur peut ajouter et supprimer", async () => {
    const salon = await creerSalon("Maram");
    const ajout = await api("POST", `/api/salons/${salon.idSalle}/playlist`, { url: VIDEO_1 }, salon.idParticipant);
    assert.equal(ajout.statut, 201);
    const suppr = await api("DELETE", `/api/salons/${salon.idSalle}/playlist/${ajout.corps.element.id_element}`, undefined, salon.idParticipant);
    assert.equal(suppr.statut, 200);
  });

  test("un invité qui a rejoint par code reçoit 403 en ajout et en suppression", async () => {
    const salon = await creerSalon("Maram");
    const invite = await rejoindreParCode(salon.codeInvitation, "Farah");
    const ajoutInvite = await api("POST", `/api/salons/${salon.idSalle}/playlist`, { url: VIDEO_1 }, invite.idParticipant);
    assert.equal(ajoutInvite.statut, 403);
    assert.equal(ajoutInvite.corps.erreur, "NON_CREATEUR");

    const ajout = await api("POST", `/api/salons/${salon.idSalle}/playlist`, { url: VIDEO_1 }, salon.idParticipant);
    const supprInvite = await api("DELETE", `/api/salons/${salon.idSalle}/playlist/${ajout.corps.element.id_element}`, undefined, invite.idParticipant);
    assert.equal(supprInvite.statut, 403);
    assert.equal(supprInvite.corps.erreur, "NON_CREATEUR");

    const { corps } = await api("GET", `/api/salons/${salon.idSalle}/playlist`);
    assert.equal(corps.playlist.length, 1, "la vidéo est toujours là");
  });

  test("l'invité peut quand même consulter la playlist", async () => {
    const salon = await creerSalon("Maram");
    await rejoindreParCode(salon.codeInvitation, "Farah");
    await api("POST", `/api/salons/${salon.idSalle}/playlist`, { url: VIDEO_1 }, salon.idParticipant);
    const { statut, corps } = await api("GET", `/api/salons/${salon.idSalle}/playlist`);
    assert.equal(statut, 200);
    assert.equal(corps.playlist[0].titre, `Titre de ${VIDEO_1}`);
  });

  test("le créateur d'un autre salon reçoit 403", async () => {
    const salonA = await creerSalon("Maram");
    const salonB = await creerSalon("Khadidja");
    const { statut, corps } = await api("POST", `/api/salons/${salonA.idSalle}/playlist`, { url: VIDEO_1 }, salonB.idParticipant);
    assert.equal(statut, 403);
    assert.equal(corps.erreur, "PARTICIPANT_INCONNU");
  });
});

describe("Mises à jour en temps réel : vraie room Socket.IO", { skip: SANS_CLIENT }, () => {
  test("ajout par le créateur : l'invité reçoit la nouvelle playlist sans rien demander", async () => {
    const salon = await creerSalon("Maram");
    const invite = await rejoindreParCode(salon.codeInvitation, "Farah");
    const socketInvite = await entrerDansLaRoom(salon.idSalle, invite.idParticipant);

    await api("POST", `/api/salons/${salon.idSalle}/playlist`, { url: VIDEO_1 }, salon.idParticipant);

    const evenement = await attendreEvenement(socketInvite);
    assert.equal(evenement.idSalle, salon.idSalle);
    assert.deepEqual(evenement.playlist.map((v) => v.id_youtube), [VIDEO_1]);
    assert.equal(evenement.playlist[0].titre, `Titre de ${VIDEO_1}`);
  });

  test("suppression par le créateur : l'invité reçoit la playlist à jour", async () => {
    const salon = await creerSalon("Maram");
    const invite = await rejoindreParCode(salon.codeInvitation, "Farah");
    const socketInvite = await entrerDansLaRoom(salon.idSalle, invite.idParticipant);

    const a = await api("POST", `/api/salons/${salon.idSalle}/playlist`, { url: VIDEO_1 }, salon.idParticipant);
    await api("POST", `/api/salons/${salon.idSalle}/playlist`, { url: VIDEO_2 }, salon.idParticipant);
    await api("DELETE", `/api/salons/${salon.idSalle}/playlist/${a.corps.element.id_element}`, undefined, salon.idParticipant);

    const evenement = await attendreEvenement(socketInvite, 3);
    assert.deepEqual(evenement.playlist.map((v) => v.id_youtube), [VIDEO_2]);
  });

  test("tous les participants de la room reçoivent la mise à jour, créateur compris", async () => {
    const salon = await creerSalon("Maram");
    const invite1 = await rejoindreParCode(salon.codeInvitation, "Farah");
    const invite2 = await rejoindreParCode(salon.codeInvitation, "Messad");
    const sockets3 = await Promise.all([
      entrerDansLaRoom(salon.idSalle, salon.idParticipant),
      entrerDansLaRoom(salon.idSalle, invite1.idParticipant),
      entrerDansLaRoom(salon.idSalle, invite2.idParticipant),
    ]);

    await api("POST", `/api/salons/${salon.idSalle}/playlist`, { url: VIDEO_1 }, salon.idParticipant);

    for (const s of sockets3) await attendreEvenement(s);
  });

  test("un participant d'un autre salon ne reçoit rien", async () => {
    const salonA = await creerSalon("Maram");
    const salonB = await creerSalon("Khadidja");
    const socketA = await entrerDansLaRoom(salonA.idSalle, salonA.idParticipant);
    const socketB = await entrerDansLaRoom(salonB.idSalle, salonB.idParticipant);

    await api("POST", `/api/salons/${salonA.idSalle}/playlist`, { url: VIDEO_1 }, salonA.idParticipant);

    await attendreEvenement(socketA);
    await pause(200);
    assert.equal(socketB.recus.length, 0);
  });

  test("un socket connecté mais qui n'a pas rejoint de salon ne reçoit rien", async () => {
    const salon = await creerSalon("Maram");
    const socketCreateur = await entrerDansLaRoom(salon.idSalle, salon.idParticipant);
    const curieux = await connecter();

    await api("POST", `/api/salons/${salon.idSalle}/playlist`, { url: VIDEO_1 }, salon.idParticipant);

    await attendreEvenement(socketCreateur);
    await pause(200);
    assert.equal(curieux.recus.length, 0);
  });

  test("une tentative refusée (invité) ne déclenche aucune mise à jour", async () => {
    const salon = await creerSalon("Maram");
    const invite = await rejoindreParCode(salon.codeInvitation, "Farah");
    const socketCreateur = await entrerDansLaRoom(salon.idSalle, salon.idParticipant);
    const socketInvite = await entrerDansLaRoom(salon.idSalle, invite.idParticipant);

    const refus = await api("POST", `/api/salons/${salon.idSalle}/playlist`, { url: VIDEO_1 }, invite.idParticipant);
    assert.equal(refus.statut, 403);

    await pause(300);
    assert.equal(socketCreateur.recus.length, 0);
    assert.equal(socketInvite.recus.length, 0);
  });

  test("le contenu reçu en direct est identique à celui du GET", async () => {
    const salon = await creerSalon("Maram");
    const invite = await rejoindreParCode(salon.codeInvitation, "Farah");
    const socketInvite = await entrerDansLaRoom(salon.idSalle, invite.idParticipant);

    await api("POST", `/api/salons/${salon.idSalle}/playlist`, { url: VIDEO_1 }, salon.idParticipant);
    await api("POST", `/api/salons/${salon.idSalle}/playlist`, { url: VIDEO_2 }, salon.idParticipant);

    const enDirect = await attendreEvenement(socketInvite, 2);
    const { corps } = await api("GET", `/api/salons/${salon.idSalle}/playlist`);
    assert.deepEqual(enDirect.playlist, corps.playlist);
  });
});
