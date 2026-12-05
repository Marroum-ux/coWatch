import { trouverParticipantDansSalon, trouverSalon } from "../services/salonService.js";

export async function exigerCreateur(req, res, next) {
  const { idSalle } = req.params;
  const idParticipant = req.get("X-Id-Participant");

  try {
    if (!idParticipant || idParticipant.length > 100) {
      return res.status(401).json({
        erreur: "PARTICIPANT_ABSENT",
        message: "Identifiant du participant manquant.",
      });
    }

    const participant = await trouverParticipantDansSalon(idSalle, idParticipant);

    if (!participant) {
      if (!(await trouverSalon(idSalle))) {
        return res.status(404).json({
          erreur: "SALON_INTROUVABLE",
          message: "Salon introuvable.",
        });
      }
      return res.status(403).json({
        erreur: "PARTICIPANT_INCONNU",
        message: "Vous ne faites pas partie de ce salon.",
      });
    }

    if (!participant.est_createur) {
      return res.status(403).json({
        erreur: "NON_CREATEUR",
        message: "Seul le créateur du salon peut modifier la playlist.",
      });
    }

    req.participant = participant;
    next();
  } catch (error) {
    console.error("Erreur vérification créateur :", error.message);
    res.status(500).json({
      erreur: "ERREUR_SERVEUR",
      message: "Impossible de vérifier vos droits.",
    });
  }
}
