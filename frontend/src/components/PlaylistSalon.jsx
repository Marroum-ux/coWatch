// Playlist d'un salon reliée au serveur (F04 – membre 4, carte 4.7)
// C'est CE composant que la page du salon utilise :
//   <PlaylistSalon idSalle={salonId} estCreateur={participant.estCreateur} />
//
// - charge la playlist avec GET /api/salons/:idSalle/playlist
// - ajoute une vidéo avec POST (formulaire visible seulement pour le créateur)
// - l'affichage (titre, miniature, ordre) est fait par Playlist.jsx
// La mise à jour en temps réel chez les autres participants arrivera à la carte 4.10.

import { useEffect, useState } from "react";
import Playlist from "./Playlist";
import { chargerPlaylist, ajouterVideo } from "../services/playlistApi";

function PlaylistSalon({ idSalle, estCreateur = false }) {
  // Résultat du dernier chargement, associé au salon pour lequel il a été fait
  const [resultat, setResultat] = useState({ idSalle: null, videos: [], erreur: "" });

  useEffect(() => {
    if (!idSalle) return undefined;
    let actif = true; // ignore la réponse si le salon change ou si le composant disparaît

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

  // Le chargement est en cours tant que le résultat ne concerne pas le salon affiché
  const chargement = Boolean(idSalle) && resultat.idSalle !== idSalle;

  // Appelée par le formulaire : en cas d'erreur, le message remonte au formulaire
  async function onAjouter(idYoutube, lien) {
    const { playlist } = await ajouterVideo(idSalle, lien);
    setResultat({ idSalle, videos: playlist, erreur: "" });
  }

  return (
    <Playlist
      videos={chargement ? [] : resultat.videos}
      chargement={chargement}
      erreur={chargement ? "" : resultat.erreur}
      estCreateur={estCreateur}
      onAjouter={onAjouter}
    />
  );
}

export default PlaylistSalon;
