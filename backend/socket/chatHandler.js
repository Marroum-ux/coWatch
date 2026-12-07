
import {
  EVENEMENTS,
  ERREURS,
  LIMITES,
  roomDuSalon,
} from './evenements.js';

import { estDansSalon } from './io.js';
import { idPublic } from './participantPublic.js';

export function enregistrer(io, socket) {
  socket.on(
    EVENEMENTS.CHAT_ENVOYER,
    (donnees = {}, cb = () => {}) => {

      if (typeof cb !== 'function') cb = () => {};

      const { salonId, participant } = socket.data;

      // Vérifier que le participant appartient au salon
      if (
        !estDansSalon(socket) ||
        !socket.rooms.has(roomDuSalon(salonId))
      ) {
        return cb({
          ok: false,
          erreur: ERREURS.PAS_DANS_SALON,
        });
      }

      // Vérifier le message
      const message = donnees?.message;

      if (
        typeof message !== 'string' ||
        !message.trim() ||
        message.trim().length > LIMITES.MESSAGE_MAX
      ) {
        return cb({
          ok: false,
          erreur: ERREURS.MESSAGE_INVALIDE,
        });
      }

      // Envoyer le message aux participants du salon
      io.to(roomDuSalon(salonId)).emit(
        EVENEMENTS.CHAT_MESSAGE,
        {
          salonId,
          idPublic: idPublic(participant.idParticipant),
          pseudonyme: participant.pseudonyme,
          message: message.trim(),
          date: new Date().toISOString(),
        }
      );

      cb({ ok: true });
    }
  );
}
