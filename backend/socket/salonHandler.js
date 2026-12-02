import {
  EVENEMENTS,
  ERREURS,
  roomDuSalon,
} from './evenements.js';

import {
  trouverSalon,
  trouverParticipantDansSalon,
} from '../services/salonService.js';

export function enregistrer(io, socket) {
  socket.on(EVENEMENTS.SALON_REJOINDRE, async (donnees = {}, cb = () => {}) => {
    try {
      const { salonId, idParticipant } = donnees;

      // Vérifier que le salon existe
      const salon = await trouverSalon(salonId);

      if (!salon) {
        return cb({
          ok: false,
          erreur: ERREURS.SALON_INTROUVABLE,
        });
      }

      // Vérifier que le participant appartient au salon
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

      // Enregistrer les informations sur la connexion
      socket.data.salonId = salonId;
      socket.data.participant = {
        idParticipant: participant.id_participant,
        pseudonyme: participant.pseudonyme,
        estCreateur: participant.est_createur,
      };

      // Faire entrer le participant dans la room Socket.IO
      await socket.join(roomDuSalon(salonId));

      // Confirmer la connexion
      cb({
        ok: true,
        participant: socket.data.participant,
      });

    } catch (error) {
      console.error("Erreur lors de la connexion au salon :", error);

      cb({
        ok: false,
        erreur: ERREURS.ERREUR_SERVEUR,
      });
    }
  });
}