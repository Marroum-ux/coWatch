import express from "express";
import {
  ajouterVideoController,
  listerPlaylistController,
} from "../controllers/playlistController.js";

const router = express.Router();
router.post("/:idSalle/playlist", ajouterVideoController);
router.get("/:idSalle/playlist", listerPlaylistController);

export default router;
