import axios from "axios";
import { URL_API } from "./config";

const API = URL_API;

function messageErreur(error, messageParDefaut) {
  const message = error.response?.data?.message || messageParDefaut;
  const erreur = new Error(message);
  erreur.code = error.response?.data?.erreur;
  erreur.statut = error.response?.status;
  return erreur;
}

function entetesParticipant(idParticipant) {
  return idParticipant ? { headers: { "X-Id-Participant": idParticipant } } : {};
}

export async function chargerPlaylist(idSalle) {
  try {
    const reponse = await axios.get(`${API}/salons/${encodeURIComponent(idSalle)}/playlist`);
    return reponse.data.playlist;
  } catch (error) {
    throw messageErreur(error, "Impossible de charger la playlist.");
  }
}

export async function ajouterVideo(idSalle, url, idParticipant) {
  try {
    const reponse = await axios.post(
      `${API}/salons/${encodeURIComponent(idSalle)}/playlist`,
      { url },
      entetesParticipant(idParticipant)
    );
    return reponse.data;
  } catch (error) {
    throw messageErreur(error, "Impossible d'ajouter la vidéo.");
  }
}

export async function supprimerVideo(idSalle, idElement, idParticipant) {
  try {
    const reponse = await axios.delete(
      `${API}/salons/${encodeURIComponent(idSalle)}/playlist/${encodeURIComponent(idElement)}`,
      entetesParticipant(idParticipant)
    );
    return reponse.data;
  } catch (error) {
    throw messageErreur(error, "Impossible de supprimer la vidéo.");
  }
}
