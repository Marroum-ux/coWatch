import { historiqueExiste, listerHistorique } from "../services/historiqueService.js";

export async function listerHistoriqueController(req, res) {
  const { idSalle } = req.params;

  try {
    if (!(await historiqueExiste(idSalle))) {
      return res.status(404).json({
        erreur: "SALON_INTROUVABLE",
        message: "Salon introuvable.",
      });
    }

    const historique = await listerHistorique(idSalle);
    res.status(200).json({ historique });
  } catch (error) {
    console.error("Erreur lecture historique :", error.message);
    res.status(500).json({
      erreur: "ERREUR_SERVEUR",
      message: "Impossible de charger l'historique.",
    });
  }
}
