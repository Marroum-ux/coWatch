import { useState } from "react";
import axios from "axios";
import Playlist from "../components/Playlist";
import PlaylistSalon from "../components/PlaylistSalon";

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

// Partie 2 : la vraie playlist d'un salon, chargée depuis le serveur
function DemoServeurReel({ estCreateur }) {
  const [saisie, setSaisie] = useState("");
  const [idSalle, setIdSalle] = useState("");
  const [idParticipant, setIdParticipant] = useState("");
  const [message, setMessage] = useState("");

  async function creerSalonTest() {
    setMessage("");
    try {
      // Le pseudonyme est demandé par la version de Khadidja, ignoré par celle de main
      const reponse = await axios.post("http://localhost:3000/api/salons", { pseudonyme: "Démo" });
      const id = reponse.data.salon.idSalle;
      setSaisie(id);
      setIdSalle(id);
      setIdParticipant(reponse.data.salon.idParticipant);
    } catch {
      setMessage("Impossible de créer un salon : le backend est-il lancé ?");
    }
  }

  return (
    <div className="w-full max-w-md border-t border-gray-700 pt-6 mt-6 flex flex-col items-center gap-3">
      <h2 className="text-2xl font-bold text-pink-400">Test avec le vrai serveur</h2>

      <button onClick={creerSalonTest} className="bg-gray-700 hover:bg-gray-600 px-4 py-2 rounded">
        Créer un salon de test
      </button>

      <form
        className="flex gap-2 w-full"
        onSubmit={(e) => {
          e.preventDefault();
          const id = saisie.trim();
          if (id !== idSalle) setIdParticipant("");
          setIdSalle(id);
        }}
      >
        <input
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          placeholder="ou colle l'identifiant d'un salon"
          className="flex-1 border border-gray-700 bg-transparent rounded p-2 text-sm"
        />
        <button type="submit" className="bg-gray-700 hover:bg-gray-600 px-3 rounded">
          Charger
        </button>
      </form>

      {message && <p className="text-red-400">{message}</p>}
      {idSalle && <p className="text-gray-400 text-sm break-all">Salon : {idSalle}</p>}
      {idSalle && (
        <p className="text-gray-400 text-sm break-all">
          {idParticipant
            ? `Connecté comme créateur (${idParticipant})`
            : "Aucun identifiant de participant : le serveur refusera l'ajout et la suppression."}
        </p>
      )}

      {idSalle && (
        <PlaylistSalon idSalle={idSalle} idParticipant={idParticipant} estCreateur={estCreateur} />
      )}
    </div>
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

  async function supprimerVideo(idElement) {
    await attendre(400);
    if (serveurEnPanne) {
      throw new Error("Le serveur n'a pas pu supprimer la vidéo (erreur simulée).");
    }
    setVideos((liste) => liste.filter((v) => v.id_element !== idElement));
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
        onSupprimer={supprimerVideo}
      />

      <DemoServeurReel estCreateur={estCreateur} />
    </div>
  );
}

export default PlaylistDemo;
