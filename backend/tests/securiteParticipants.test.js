import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import express from "express";
import { Server } from "socket.io";
import pool from "../config/db.js";
import salonRoutes from "../routes/salonRoutes.js";
import { initIO } from "../socket/io.js";
import { enregistrer as enregistrerSalon } from "../socket/salonHandler.js";
import { enregistrer as enregistrerChat } from "../socket/chatHandler.js";
import { idPublic } from "../socket/participantPublic.js";

let ioClient = null;
try {
  ioClient = createRequire(new URL("../../frontend/package.json", import.meta.url))("socket.io-client").io;
} catch {
  ioClient = null;
}
const SANS_CLIENT = ioClient ? false : "socket.io-client absent : lancer « npm install » dans frontend";

let serveur;
let io;
let base;
const salonsCrees = [];
const sockets = [];

async function api(chemin, corps) {
  const reponse = await fetch(`${base}${chemin}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corps),
  });
  return reponse.json();
}

async function creerSalon(pseudonyme) {
  const { salon } = await api("/api/salons", { pseudonyme });
  salonsCrees.push(salon.idSalle);
  return salon;
}

async function rejoindreParCode(code, pseudonyme) {
  return (await api(`/api/salons/code/${code}/rejoindre`, { pseudonyme })).participant;
}

async function entrer(idSalle, idParticipant) {
  const socket = ioClient(base, { transports: ["websocket"], forceNew: true, reconnection: false });
  socket.tout = [];
  socket.onAny((evenement, ...donnees) => socket.tout.push({ evenement, donnees }));
  sockets.push(socket);
  await new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  socket.reponse = await new Promise((resolve) =>
    socket.emit("salon:rejoindre", { salonId: idSalle, idParticipant }, resolve)
  );
  assert.equal(socket.reponse.ok, true);
  return socket;
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const dernier = (socket, evenement) =>
  [...socket.tout].reverse().find((e) => e.evenement === evenement)?.donnees[0];

before(async () => {
  if (SANS_CLIENT) return;
  const app = express();
  app.use(express.json());
  app.use("/api/salons", salonRoutes);
  serveur = createServer(app);
  io = new Server(serveur);
  initIO(io);
  io.on("connection", (socket) => {
    enregistrerSalon(io, socket);
    enregistrerChat(io, socket);
  });
  await new Promise((resolve) => serveur.listen(0, resolve));
  base = `http://localhost:${serveur.address().port}`;
});

beforeEach(() => {
  while (sockets.length) sockets.pop().disconnect();
});

after(async () => {
  while (sockets.length) sockets.pop().disconnect();
  if (salonsCrees.length) await pool.query("DELETE FROM salon WHERE id_salle = ANY($1)", [salonsCrees]);
  if (io) await new Promise((resolve) => io.close(() => resolve()));
  await pool.end();
});

describe("L'identifiant secret du créateur ne fuit jamais vers les autres", { skip: SANS_CLIENT }, () => {
  test("rien de ce que reçoit un invité ne contient l'identifiant du créateur", async () => {
    const salon = await creerSalon("Maram");
    const createur = await entrer(salon.idSalle, salon.idParticipant);
    const inviteP = await rejoindreParCode(salon.codeInvitation, "Farah");
    const invite = await entrer(salon.idSalle, inviteP.idParticipant);

    await new Promise((resolve) => createur.emit("chat:envoyer", { message: "Bonjour" }, resolve));
    await pause(300);
    createur.disconnect();
    await pause(300);

    const recu = JSON.stringify(invite.tout);
    assert.ok(invite.tout.some((e) => e.evenement === "salon:participants"));
    assert.ok(invite.tout.some((e) => e.evenement === "chat:message"));
    assert.ok(invite.tout.some((e) => e.evenement === "participant:deconnecte"));
    assert.equal(recu.includes(salon.idParticipant), false, "fuite de l'identifiant du créateur");
  });

  test("le créateur ne reçoit pas non plus l'identifiant des invités", async () => {
    const salon = await creerSalon("Maram");
    const createur = await entrer(salon.idSalle, salon.idParticipant);
    const inviteP = await rejoindreParCode(salon.codeInvitation, "Farah");
    const invite = await entrer(salon.idSalle, inviteP.idParticipant);
    await new Promise((resolve) => invite.emit("chat:envoyer", { message: "Salut" }, resolve));
    await pause(300);
    assert.equal(JSON.stringify(createur.tout).includes(inviteP.idParticipant), false);
  });

  test("chacun reçoit toujours SON propre identifiant à l'entrée dans le salon", async () => {
    const salon = await creerSalon("Maram");
    const createur = await entrer(salon.idSalle, salon.idParticipant);
    assert.equal(createur.reponse.participant.idParticipant, salon.idParticipant);
  });
});

describe("La liste et les notifications marchent toujours", { skip: SANS_CLIENT }, () => {
  test("liste des participants : pseudonyme, badge créateur et idPublic", async () => {
    const salon = await creerSalon("Maram");
    await entrer(salon.idSalle, salon.idParticipant);
    const inviteP = await rejoindreParCode(salon.codeInvitation, "Farah");
    const invite = await entrer(salon.idSalle, inviteP.idParticipant);
    await pause(200);
    const liste = dernier(invite, "salon:participants");
    assert.equal(liste.length, 2);
    const maram = liste.find((p) => p.pseudonyme === "Maram");
    const farah = liste.find((p) => p.pseudonyme === "Farah");
    assert.equal(maram.estCreateur, true);
    assert.equal(farah.estCreateur, false);
    assert.deepEqual(Object.keys(maram).sort(), ["estCreateur", "idPublic", "pseudonyme"]);
    assert.notEqual(maram.idPublic, farah.idPublic);
  });

  test("l'idPublic d'une personne est toujours le même (liste, chat, départ)", async () => {
    const salon = await creerSalon("Maram");
    const createur = await entrer(salon.idSalle, salon.idParticipant);
    const inviteP = await rejoindreParCode(salon.codeInvitation, "Farah");
    const invite = await entrer(salon.idSalle, inviteP.idParticipant);
    await new Promise((resolve) => createur.emit("chat:envoyer", { message: "Bonjour" }, resolve));
    await pause(200);
    createur.disconnect();
    await pause(300);
    const attendu = idPublic(salon.idParticipant);
    assert.equal(dernier(invite, "chat:message").idPublic, attendu);
    assert.equal(dernier(invite, "participant:deconnecte").idPublic, attendu);
    const avantDepart = invite.tout.filter((e) => e.evenement === "salon:participants").map((e) => e.donnees[0]);
    assert.ok(avantDepart.some((l) => l.some((p) => p.idPublic === attendu)));
  });

  test("notifications d'arrivée et de départ : pseudonyme présent", async () => {
    const salon = await creerSalon("Maram");
    const createur = await entrer(salon.idSalle, salon.idParticipant);
    const inviteP = await rejoindreParCode(salon.codeInvitation, "Farah");
    const invite = await entrer(salon.idSalle, inviteP.idParticipant);
    await pause(200);
    assert.equal(dernier(createur, "participant:connecte").pseudonyme, "Farah");
    invite.disconnect();
    await pause(300);
    assert.equal(dernier(createur, "participant:deconnecte").pseudonyme, "Farah");
  });

  test("message du chat : pseudonyme et texte toujours présents", async () => {
    const salon = await creerSalon("Maram");
    const createur = await entrer(salon.idSalle, salon.idParticipant);
    await new Promise((resolve) => createur.emit("chat:envoyer", { message: "Bonjour" }, resolve));
    await pause(200);
    const msg = dernier(createur, "chat:message");
    assert.equal(msg.pseudonyme, "Maram");
    assert.equal(msg.message, "Bonjour");
    assert.equal(msg.salonId, salon.idSalle);
  });
});
