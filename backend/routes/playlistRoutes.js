// Routes de la playlist d'un salon (F04 – membre 4)
// Branché dans server.js sous /api/salons, comme salonRoutes.

import express from "express";
import { ajouterVideoController } from "../controllers/playlistController.js";

const router = express.Router();

// Ajouter une vidéo à la playlist du salon (carte 4.6)
router.post("/:idSalle/playlist", ajouterVideoController);

export default router;
