import express from "express";
import {
  ajouterVideoController,
  listerPlaylistController,
  supprimerVideoController,
} from "../controllers/playlistController.js";

const router = express.Router();
router.post("/:idSalle/playlist", ajouterVideoController);
router.get("/:idSalle/playlist", listerPlaylistController);
router.delete("/:idSalle/playlist/:idElement", supprimerVideoController);

export default router;
