import { useState } from "react";
import axios from "axios";
import Playlist from "../components/Playlist";
import PlaylistSalon from "../components/PlaylistSalon";
import socket from "../services/socket";
import { EVENEMENTS, ACTIONS_VIDEO } from "../services/evenements";
import { URL_API } from "../services/config";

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

const API = URL_API;

function rejoindreRoom(salonId, idParticipant, surReponse) {
  const envoyer = () =>
    socket.emit(EVENEMENTS.SALON_REJOINDRE, { salonId, idParticipant }, (r) => surReponse(Boolean(r?.ok)));
  if (socket.connected) {
    envoyer();
  } else {
    socket.once("connect", envoyer);
    socket.connect();
  }
}

function lancerSurLeServeur(idElement) {
  return new Promise((resolve, reject) => {
    const delai = setTimeout(
      () => reject(new Error("Le lecteur vidéo (membre 2) ne répond pas encore.")),
      3000
    );
    socket.emit(EVENEMENTS.VIDEO_COMMANDE, { action: ACTIONS_VIDEO.CHARGER, idElement }, (r) => {
      clearTimeout(delai);
      if (r?.ok) resolve();
      else reject(new Error(r?.erreur || "Lancement refusé."));
    });
  });
}

function DemoServeurReel() {
  const [session, setSession] = useState(null);
  const [code, setCode] = useState("");
  const [saisieId, setSaisieId] = useState("");
  const [enDirect, setEnDirect] = useState(false);
  const [message, setMessage] = useState("");

  function ouvrir(nouvelleSession) {
    setMessage("");
    setEnDirect(false);
    setSession(nouvelleSession);
    if (nouvelleSession.idParticipant) {
      rejoindreRoom(nouvelleSession.idSalle, nouvelleSession.idParticipant, setEnDirect);
    }
  }

  async function creerSalonTest() {
    try {
      const { salon } = (await axios.post(`${API}/salons`, { pseudonyme: "Créateur démo" })).data;
      ouvrir({ ...salon, role: "createur" });
    } catch {
      setMessage("Impossible de créer un salon : le backend est-il lancé ?");
    }
  }

  async function rejoindreParCode(e) {
    e.preventDefault();
    try {
      const reponse = await axios.post(
        `${API}/salons/code/${encodeURIComponent(code.trim())}/rejoindre`,
        { pseudonyme: "Invité démo" }
      );
      ouvrir({ ...reponse.data.participant, codeInvitation: code.trim(), role: "invite" });
    } catch (error) {
      setMessage(error.response?.data?.message || "Impossible de rejoindre ce salon.");
    }
  }

  const champ = "flex-1 border border-gray-700 bg-transparent rounded p-2 text-sm";
  const bouton = "bg-gray-700 hover:bg-gray-600 px-3 py-2 rounded";

  return (
    <div className="w-full max-w-md border-t border-gray-700 pt-6 mt-6 flex flex-col items-center gap-3">
      <h2 className="text-2xl font-bold text-pink-400">Test avec le vrai serveur</h2>

      <button onClick={creerSalonTest} className={bouton}>
        Créer un salon (créateur)
      </button>

      <form className="flex gap-2 w-full" onSubmit={rejoindreParCode}>
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="code d'invitation" className={champ} />
        <button type="submit" className={bouton}>Rejoindre (invité)</button>
      </form>

      <form
        className="flex gap-2 w-full"
        onSubmit={(e) => {
          e.preventDefault();
          ouvrir({ idSalle: saisieId.trim(), idParticipant: "", role: "aucun" });
        }}
      >
        <input value={saisieId} onChange={(e) => setSaisieId(e.target.value)} placeholder="identifiant d'un salon (sans compte)" className={champ} />
        <button type="submit" className={bouton}>Charger</button>
      </form>

      {message && <p className="text-red-400">{message}</p>}

      {session && (
        <div className="text-gray-400 text-sm break-all w-full">
          <p>Salon : {session.idSalle}</p>
          {session.codeInvitation && <p>Code d'invitation : <span className="text-white font-bold">{session.codeInvitation}</span></p>}
          <p>
            {session.role === "createur" && "Vous êtes le créateur."}
            {session.role === "invite" && "Vous êtes un invité."}
            {session.role === "aucun" && "Sans identifiant : le serveur refusera l'ajout et la suppression."}
          </p>
          <p className={enDirect ? "text-green-400" : "text-gray-500"}>
            {enDirect ? "Temps réel : connecté à la room du salon" : "Temps réel : non connecté"}
          </p>
        </div>
      )}

      {session && (
        <PlaylistSalon
          key={`${session.idSalle}:${session.idParticipant}`}
          idSalle={session.idSalle}
          idParticipant={session.idParticipant}
          estCreateur={session.role !== "invite"}
          onLancer={lancerSurLeServeur}
        />
      )}
    </div>
  );
}

function PlaylistDemo() {
  const [casActif, setCasActif] = useState("liste");
  const [estCreateur, setEstCreateur] = useState(true);
  const [serveurEnPanne, setServeurEnPanne] = useState(false);
  const [videos, setVideos] = useState(videosExemple);
  const [idEnCours, setIdEnCours] = useState(null);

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

  async function lancerVideo(idElement) {
    await attendre(300);
    if (serveurEnPanne) {
      throw new Error("Le lecteur n'a pas pu lancer la vidéo (erreur simulée).");
    }
    setIdEnCours(idElement);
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
        onLancer={lancerVideo}
        idElementEnCours={idEnCours}
      />

      <DemoServeurReel />
    </div>
  );
}

export default PlaylistDemo;
