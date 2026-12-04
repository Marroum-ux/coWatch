// Appels au serveur pour la playlist (F04 – membre 4, cartes 4.6 et 4.7)
import axios from "axios";

const API = "http://localhost:3000/api";

// Transforme une erreur axios en Error avec le message lisible du serveur,
// pour que le formulaire et le composant puissent l'afficher tel quel.
function messageErreur(error, messageParDefaut) {
  const message = error.response?.data?.message || messageParDefaut;
  const erreur = new Error(message);
  erreur.code = error.response?.data?.erreur;
  erreur.statut = error.response?.status;
  return erreur;
}

// GET /api/salons/:idSalle/playlist -> tableau trié par position
export async function chargerPlaylist(idSalle) {
  try {
    const reponse = await axios.get(`${API}/salons/${encodeURIComponent(idSalle)}/playlist`);
    return reponse.data.playlist;
  } catch (error) {
    throw messageErreur(error, "Impossible de charger la playlist.");
  }
}

// POST /api/salons/:idSalle/playlist -> { element, playlist }
export async function ajouterVideo(idSalle, url) {
  try {
    const reponse = await axios.post(
      `${API}/salons/${encodeURIComponent(idSalle)}/playlist`,
      { url }
    );
    return reponse.data;
  } catch (error) {
    throw messageErreur(error, "Impossible d'ajouter la vidéo.");
  }
}
