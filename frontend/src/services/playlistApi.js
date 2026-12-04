import axios from "axios";

const API = "http://localhost:3000/api";

function messageErreur(error, messageParDefaut) {
  const message = error.response?.data?.message || messageParDefaut;
  const erreur = new Error(message);
  erreur.code = error.response?.data?.erreur;
  erreur.statut = error.response?.status;
  return erreur;
}

export async function chargerPlaylist(idSalle) {
  try {
    const reponse = await axios.get(`${API}/salons/${encodeURIComponent(idSalle)}/playlist`);
    return reponse.data.playlist;
  } catch (error) {
    throw messageErreur(error, "Impossible de charger la playlist.");
  }
}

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

export async function supprimerVideo(idSalle, idElement) {
  try {
    const reponse = await axios.delete(
      `${API}/salons/${encodeURIComponent(idSalle)}/playlist/${encodeURIComponent(idElement)}`
    );
    return reponse.data;
  } catch (error) {
    throw messageErreur(error, "Impossible de supprimer la vidéo.");
  }
}
