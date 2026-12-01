import express from "express";

import {
  creerSalonController,
  verifierSalonController,
  rejoindreSalonController,

} from "../controllers/salonController.js";

const router = express.Router();

// Route pour créer un salon
router.post("/", creerSalonController);

// Route pour vérifier l'existence d'un salon
router.get("/:idSalle", verifierSalonController);

// Route pour rejoindre un salon avec son code d'invitation
router.post("/code/:codeInvitation/rejoindre", rejoindreSalonController);

export default router;