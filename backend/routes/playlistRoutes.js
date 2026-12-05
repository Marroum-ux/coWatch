import express from "express";
import {
  ajouterVideoController,
  listerPlaylistController,
  supprimerVideoController,
} from "../controllers/playlistController.js";
import { exigerCreateur } from "../middlewares/estCreateur.js";

const router = express.Router();
router.post("/:idSalle/playlist", exigerCreateur, ajouterVideoController);
router.get("/:idSalle/playlist", listerPlaylistController);
router.delete("/:idSalle/playlist/:idElement", exigerCreateur, supprimerVideoController);

export default router;
