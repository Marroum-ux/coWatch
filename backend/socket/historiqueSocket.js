import { getIO } from "./io.js";
import { EVENEMENTS, roomDuSalon } from "./evenements.js";

export function diffuserEntreeHistorique(idSalle, entree) {
  try {
    getIO().to(roomDuSalon(idSalle)).emit(EVENEMENTS.HISTORIQUE_AJOUTE, {
      idSalle,
      entree,
    });
  } catch (error) {
    console.error("Diffusion historique impossible :", error.message);
  }
}
