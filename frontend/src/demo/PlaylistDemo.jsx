// Page de démonstration du composant Playlist (membre 4, cartes 4.3 et 4.4)
// Point d'entrée : demo/main-playlist-demo.jsx (comme main.jsx pour App.jsx).
// Ouvrir http://localhost:5173/playlist-demo.html avec le frontend lancé (npm run dev).
// Fausses données : les vraies routes POST et GET arrivent aux cartes 4.6 et 4.7.
// Cette page ne touche pas à App.jsx et n'est pas incluse dans le site final.

import { useState } from "react";
import Playlist from "../components/Playlist";

// Volontairement dans le désordre pour vérifier le tri par position
const videosExemple = [
  { id_element: 3, id_youtube: "kJQP7kiw5Fk", titre: "Luis Fonsi - Despacito ft. Daddy Yankee", position: 3 },
  { id_element: 1, id_youtube: "dQw4w9WgXcQ", titre: "Rick Astley - Never Gonna Give You Up", position: 1 },
  { id_element: 2, id_youtube: "9bZkp7q19f0", titre: "PSY - GANGNAM STYLE", position: 2 },
  {
    id_element: 4,
    id_youtube: "jNQXAC9IVRw",
    titre: "Un titre de vidéo très long pour vérifier qu'il est bien coupé sur deux lignes sans casser la mise en page de la liste",
    position: 5,
  },
];

const cas = {
  liste: "Liste de vidéos",
  vide: "Playlist vide",
  chargement: "Chargement",
  erreur: "Erreur",
};

const attendre = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function Bouton({ actif, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 rounded ${actif ? "bg-pink-500" : "bg-gray-700 hover:bg-gray-600"}`}
    >
      {children}
    </button>
  );
}

function PlaylistDemo() {
  const [casActif, setCasActif] = useState("liste");
  const [estCreateur, setEstCreateur] = useState(true);
  const [serveurEnPanne, setServeurEnPanne] = useState(false);
  const [videos, setVideos] = useState(videosExemple);

  // Simule la future route POST /api/salons/:id/playlist (carte 4.6)
  async function ajouterVideo(idYoutube) {
    await attendre(600);
    if (serveurEnPanne) {
      throw new Error("Le serveur n'a pas pu ajouter la vidéo (erreur simulée).");
    }
    setVideos((liste) => {
      const positionMax = Math.max(0, ...liste.map((v) => v.position));
      const idMax = Math.max(0, ...liste.map((v) => v.id_element));
      return [
        ...liste,
        {
          id_element: idMax + 1,
          id_youtube: idYoutube,
          titre: `Nouvelle vidéo (${idYoutube})`,
          position: positionMax + 1,
        },
      ];
    });
  }

  const propsSelonCas = {
    liste: { videos },
    vide: { videos: [] },
    chargement: { chargement: true },
    erreur: { erreur: "Impossible de charger la playlist." },
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white p-8 flex flex-col items-center gap-4">
      <h1 className="text-3xl font-bold text-pink-400">Démo – composant Playlist</h1>

      <div className="flex gap-2 flex-wrap justify-center">
        {Object.entries(cas).map(([cle, libelle]) => (
          <Bouton key={cle} actif={casActif === cle} onClick={() => setCasActif(cle)}>
            {libelle}
          </Bouton>
        ))}
      </div>

      <div className="flex gap-2 flex-wrap justify-center">
        <Bouton actif={estCreateur} onClick={() => setEstCreateur(true)}>
          Je suis le créateur
        </Bouton>
        <Bouton actif={!estCreateur} onClick={() => setEstCreateur(false)}>
          Je suis un participant
        </Bouton>
        <Bouton actif={serveurEnPanne} onClick={() => setServeurEnPanne((v) => !v)}>
          Simuler une erreur serveur : {serveurEnPanne ? "oui" : "non"}
        </Bouton>
        <Bouton actif={false} onClick={() => setVideos(videosExemple)}>
          Réinitialiser la liste
        </Bouton>
      </div>

      <Playlist
        {...propsSelonCas[casActif]}
        estCreateur={estCreateur}
        onAjouter={ajouterVideo}
      />
    </div>
  );
}

export default PlaylistDemo;
