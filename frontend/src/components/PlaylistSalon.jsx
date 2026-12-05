import { useEffect, useState } from "react";
import Playlist from "./Playlist";
import { chargerPlaylist, ajouterVideo, supprimerVideo } from "../services/playlistApi";

function PlaylistSalon({ idSalle, idParticipant, estCreateur = false }) {
  // Résultat du dernier chargement, associé au salon pour lequel il a été fait
  const [resultat, setResultat] = useState({ idSalle: null, videos: [], erreur: "" });

  useEffect(() => {
    if (!idSalle) return undefined;
    let actif = true; 

    chargerPlaylist(idSalle)
      .then((videos) => {
        if (actif) setResultat({ idSalle, videos, erreur: "" });
      })
      .catch((error) => {
        if (actif) setResultat({ idSalle, videos: [], erreur: error.message });
      });

    return () => {
      actif = false;
    };
  }, [idSalle]);

  
  const chargement = Boolean(idSalle) && resultat.idSalle !== idSalle;

  async function onAjouter(idYoutube, lien) {
    const { playlist } = await ajouterVideo(idSalle, lien, idParticipant);
    setResultat({ idSalle, videos: playlist, erreur: "" });
  }

  async function onSupprimer(idElement) {
    const { playlist } = await supprimerVideo(idSalle, idElement, idParticipant);
    setResultat({ idSalle, videos: playlist, erreur: "" });
  }

  return (
    <Playlist
      videos={chargement ? [] : resultat.videos}
      chargement={chargement}
      erreur={chargement ? "" : resultat.erreur}
      estCreateur={estCreateur}
      onAjouter={onAjouter}
      onSupprimer={onSupprimer}
    />
  );
}

export default PlaylistSalon;
