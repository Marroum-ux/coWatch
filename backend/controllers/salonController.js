import {
  creerSalon,
  trouverSalon,
  trouverSalonParCode,
  rejoindreSalon,
} from "../services/salonService.js";

// Créer un salon
export async function creerSalonController(req, res) {
  try {
    const { pseudonyme } = req.body;

    if (!pseudonyme || pseudonyme.trim() === "") {
      return res.status(400).json({
        message: "Veuillez saisir un pseudonyme.",
      });
    }

    const salon = await creerSalon(pseudonyme.trim());

    res.status(201).json({
      message: "Salon créé avec succès !",
      salon,
    });
  } catch (error) {
    console.error("Erreur création salon :", error.message);

    res.status(500).json({
      message: "Impossible de créer le salon.",
    });
  }
}

// Vérifier si un salon existe
export async function verifierSalonController(req, res) {
  try {
    const { idSalle } = req.params;

    const salon = await trouverSalon(idSalle);

    if (!salon) {
      return res.status(404).json({
        message: "Salon introuvable.",
      });
    }

    res.status(200).json({
      message: "Salon trouvé !",
      salon,
    });
  } catch (error) {
    console.error("Erreur recherche salon :", error.message);

    res.status(500).json({
      message: "Impossible de vérifier le salon.",
    });
  }
}

// Vérifier un salon avec son code d'invitation
export async function verifierSalonParCodeController(req, res) {
  try {
    const { codeInvitation } = req.params;

    const salon = await trouverSalonParCode(codeInvitation);

    if (!salon) {
      return res.status(404).json({
        message: "Salon introuvable.",
      });
    }

    res.status(200).json({
      message: "Salon trouvé !",
      salon,
    });
  } catch (error) {
    console.error("Erreur recherche salon :", error.message);

    res.status(500).json({
      message: "Impossible de vérifier le salon.",
    });
  }
}

// Rejoindre un salon
export async function rejoindreSalonController(req, res) {
  try {
    const { codeInvitation } = req.params;
    const { pseudonyme } = req.body;

    if (!pseudonyme || pseudonyme.trim() === "") {
      return res.status(400).json({
        message: "Veuillez saisir un pseudonyme.",
      });
    }

    // Rechercher le salon grâce au code d'invitation
    const salon = await trouverSalonParCode(codeInvitation);

    if (!salon) {
      return res.status(404).json({
        message: "Salon introuvable.",
      });
    }

    // Enregistrer le participant dans le salon trouvé
    const participant = await rejoindreSalon(
      salon.id_salle,
      pseudonyme.trim()
    );

    res.status(201).json({
      message: "Vous avez rejoint le salon !",
      participant,
    });
  } catch (error) {
    console.error("Erreur pour rejoindre le salon :", error.message);

    res.status(500).json({
      message: "Impossible de rejoindre le salon.",
    });
  }
}