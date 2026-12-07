import {
  EVENEMENTS,
  ERREURS,
  roomDuSalon,
} from './evenements.js';

import {
  trouverSalon,
  trouverParticipantDansSalon,
} from '../services/salonService.js';
import { versPublic } from './participantPublic.js';

// F02 (2.11) : état de la vidéo pour un participant qui arrive
import { etatPourEnvoi } from './videoHandler.js';

function envoyerListeParticipants(io, salonId) {
  const room = roomDuSalon(salonId);
  const sockets = io.sockets.adapter.rooms.get(room);

  const participants = new Map();

  for (const socketId of sockets || []) {
    const client = io.sockets.sockets.get(socketId);
    const participant = client?.data.participant;

    if (participant) {
      participants.set(
        participant.idParticipant,
        participant
      );
    }
  }

  io.to(room).emit(
    EVENEMENTS.SALON_PARTICIPANTS,
    [...participants.values()].map(versPublic)
  );
}

function participantPresent(io, salonId, idParticipant) {
  const sockets = io.sockets.adapter.rooms.get(
    roomDuSalon(salonId)
  );

  return [...(sockets || [])].some((socketId) => {
    const client = io.sockets.sockets.get(socketId);

    return client?.data.participant?.idParticipant
      === idParticipant;
  });
}

export function enregistrer(io, socket) {
  socket.on(
    EVENEMENTS.SALON_REJOINDRE,
    async (donnees = {}, cb = () => {}) => {
      if (typeof cb !== 'function') cb = () => {};

      try {
        const { salonId, idParticipant } = donnees || {};

        // Vérifier que le salon existe
        const salon = await trouverSalon(salonId);

        if (!salon) {
          return cb({
            ok: false,
            erreur: ERREURS.SALON_INTROUVABLE,
          });
        }

        // Vérifier l'identité du participant
        const participant = await trouverParticipantDansSalon(
          salonId,
          idParticipant
        );

        if (!participant) {
          return cb({
            ok: false,
            erreur: ERREURS.JETON_INVALIDE,
          });
        }

        if (!socket.connected) return;

        const ancienSalon = socket.data.salonId;
        const ancienParticipant = socket.data.participant;

        // Quitter l'ancien salon si nécessaire
        if (
          ancienSalon &&
          (ancienSalon !== salonId ||
            ancienParticipant?.idParticipant !== idParticipant)
        ) {
          await socket.leave(roomDuSalon(ancienSalon));

          if (
            ancienParticipant &&
            !participantPresent(
              io,
              ancienSalon,
              ancienParticipant.idParticipant
            )
          ) {
            io.to(roomDuSalon(ancienSalon)).emit(
              EVENEMENTS.PARTICIPANT_DECONNECTE,
              versPublic(ancienParticipant)
            );
          }

          envoyerListeParticipants(io, ancienSalon);
        }

        const dejaPresent = participantPresent(
          io,
          salonId,
          idParticipant
        );

        // Enregistrer l'identité validée
        socket.data.salonId = salonId;

        socket.data.participant = {
          idParticipant: participant.id_participant,
          pseudonyme: participant.pseudonyme,
          estCreateur: participant.est_createur,
        };

        // Rejoindre la room commune
        await socket.join(roomDuSalon(salonId));

        // Confirmer la connexion
        cb({
          ok: true,
          participant: socket.data.participant,
        });

        // F02 (2.11) : envoyer la vidéo en cours à celui qui arrive
        const etatVideo = etatPourEnvoi(salonId);
        if (etatVideo) {
          socket.emit(EVENEMENTS.VIDEO_ETAT, etatVideo);
        }

        // Notification d'arrivée
        if (!dejaPresent) {
          socket.to(roomDuSalon(salonId)).emit(
            EVENEMENTS.PARTICIPANT_CONNECTE,
            versPublic(socket.data.participant)
          );
        }

        // Actualiser la liste
        envoyerListeParticipants(io, salonId);

      } catch (error) {
        console.error(
          "Erreur lors de la connexion au salon :",
          error
        );

        cb({
          ok: false,
          erreur: ERREURS.ERREUR_SERVEUR,
        });
      }
    }
  );

  // Notification de départ
  socket.on('disconnect', () => {
    const { salonId, participant } = socket.data;

    if (!salonId || !participant) return;

    if (
      !participantPresent(
        io,
        salonId,
        participant.idParticipant
      )
    ) {
      io.to(roomDuSalon(salonId)).emit(
        EVENEMENTS.PARTICIPANT_DECONNECTE,
        versPublic(participant)
      );
    }

    envoyerListeParticipants(io, salonId);
  });
}