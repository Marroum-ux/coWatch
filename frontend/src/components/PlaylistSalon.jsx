import { useEffect, useState } from "react";
import Playlist from "./Playlist";
import { chargerPlaylist, ajouterVideo, supprimerVideo } from "../services/playlistApi";
import socket from "../services/socket";
import { EVENEMENTS } from "../services/evenements";

function PlaylistSalon({ idSalle, idParticipant, estCreateur = false, onLancer, idElementEnCours, className }) {
  const [resultat, setResultat] = useState({ idSalle: null, videos: [], erreur: "" });
  const [lecture, setLecture] = useState({ idSalle: null, idElement: null });

  useEffect(() => {
    if (!idSalle) return undefined;
    let actif = true;

    function charger() {
      chargerPlaylist(idSalle)
        .then((videos) => {
          if (actif) setResultat({ idSalle, videos, erreur: "" });
        })
        .catch((error) => {
          if (actif) setResultat({ idSalle, videos: [], erreur: error.message });
        });
    }

    function onPlaylistModifiee(donnees) {
      if (actif && donnees?.idSalle === idSalle && Array.isArray(donnees.playlist)) {
        setResultat({ idSalle, videos: donnees.playlist, erreur: "" });
      }
    }

    function onVideoEtat(etat) {
      if (actif && etat && etat.idElement !== undefined) {
        setLecture({ idSalle, idElement: etat.idElement });
      }
    }

    charger();
    socket.on(EVENEMENTS.PLAYLIST_MODIFIEE, onPlaylistModifiee);
    socket.on(EVENEMENTS.VIDEO_ETAT, onVideoEtat);
    socket.on("connect", charger);

    return () => {
      actif = false;
      socket.off(EVENEMENTS.PLAYLIST_MODIFIEE, onPlaylistModifiee);
      socket.off(EVENEMENTS.VIDEO_ETAT, onVideoEtat);
      socket.off("connect", charger);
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
      onLancer={onLancer}
      className={className}
      idElementEnCours={
        idElementEnCours !== undefined
          ? idElementEnCours
          : lecture.idSalle === idSalle
            ? lecture.idElement
            : null
      }
    />
  );
}

export default PlaylistSalon;
