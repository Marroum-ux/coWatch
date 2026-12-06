import axios from "axios";

const API = "http://localhost:3000/api";

export async function chargerHistorique(idSalle) {
  try {
    const reponse = await axios.get(`${API}/salons/${encodeURIComponent(idSalle)}/historique`);
    return reponse.data.historique;
  } catch (error) {
    const erreur = new Error(error.response?.data?.message || "Impossible de charger l'historique.");
    erreur.code = error.response?.data?.erreur;
    erreur.statut = error.response?.status;
    throw erreur;
  }
}
