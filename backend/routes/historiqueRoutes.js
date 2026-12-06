import express from "express";
import { listerHistoriqueController } from "../controllers/historiqueController.js";

const router = express.Router();

router.get("/:idSalle/historique", listerHistoriqueController);

export default router;
