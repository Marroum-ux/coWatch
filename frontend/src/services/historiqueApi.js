import axios from "axios";
import { URL_API } from "./config";

const API = URL_API;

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
