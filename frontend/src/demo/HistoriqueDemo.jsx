import { useState } from "react";
import axios from "axios";
import Historique from "../components/Historique";
import HistoriqueSalon from "../components/HistoriqueSalon";
import socket from "../services/socket";
import { EVENEMENTS } from "../services/evenements";
import { URL_API } from "../services/config";

const ilYa = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();

const entreesExemple = [
  { id_element: 2, id_youtube: "9bZkp7q19f0", titre: "PSY - GANGNAM STYLE", date_visionnage: ilYa(12) },
  { id_element: 5, id_youtube: "dQw4w9WgXcQ", titre: "Rick Astley - Never Gonna Give You Up", date_visionnage: ilYa(0) },
  { id_element: 1, id_youtube: "kJQP7kiw5Fk", titre: "Luis Fonsi - Despacito ft. Daddy Yankee", date_visionnage: ilYa(60 * 3) },
  { id_element: 4, id_youtube: "dQw4w9WgXcQ", titre: "Rick Astley - Never Gonna Give You Up", date_visionnage: ilYa(60 * 30) },
  {
    id_element: 3,
    id_youtube: "jNQXAC9IVRw",
    titre: "Un titre de vidéo très long pour vérifier qu'il est bien coupé sur deux lignes sans casser la mise en page",
    date_visionnage: ilYa(60 * 24 * 3),
  },
];

const cas = {
  liste: { libelle: "Historique", props: { entrees: entreesExemple } },
  vide: { libelle: "Historique vide", props: { entrees: [] } },
  chargement: { libelle: "Chargement", props: { chargement: true } },
  erreur: { libelle: "Erreur", props: { erreur: "Impossible de charger l'historique." } },
};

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

function DemoServeurReel() {
  const [idSalle, setIdSalle] = useState("");
  const [saisie, setSaisie] = useState("");
  const [enDirect, setEnDirect] = useState(false);
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState("");

  async function creerSalon() {
    setMessage("");
    try {
      const { salon } = (await axios.post(`${URL_API}/salons`, { pseudonyme: "Démo historique" })).data;
      setSaisie(salon.idSalle);
      setIdSalle(salon.idSalle);
      setEnDirect(false);
      rejoindreRoom(salon.idSalle, salon.idParticipant, setEnDirect);
    } catch {
      setMessage("Impossible de créer un salon : le backend est-il lancé ?");
    }
  }

  const bouton = "bg-gray-700 hover:bg-gray-600 px-3 py-2 rounded";

  return (
    <div className="w-full max-w-md border-t border-gray-700 pt-6 mt-6 flex flex-col items-center gap-3">
      <h2 className="text-2xl font-bold text-pink-400">Test avec le vrai serveur</h2>

      <button onClick={creerSalon} className={bouton}>
        Créer un salon
      </button>

      <form
        className="flex gap-2 w-full"
        onSubmit={(e) => {
          e.preventDefault();
          setEnDirect(false);
          setIdSalle(saisie.trim());
        }}
      >
        <input
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          placeholder="identifiant d'un salon"
          className="flex-1 border border-gray-700 bg-transparent rounded p-2 text-sm"
        />
        <button type="submit" className={bouton}>Charger</button>
      </form>

      {message && <p className="text-red-400">{message}</p>}

      {idSalle && (
        <div className="text-gray-400 text-sm break-all w-full flex flex-col gap-1">
          <p>Salon : {idSalle}</p>
          <p className={enDirect ? "text-green-400" : "text-gray-500"}>
            {enDirect ? "Temps réel : connecté à la room du salon" : "Temps réel : non connecté"}
          </p>
          <button onClick={() => setVersion((v) => v + 1)} className={`${bouton} self-start`}>
            Recharger l'historique
          </button>
        </div>
      )}

      {idSalle && <HistoriqueSalon key={`${idSalle}:${version}`} idSalle={idSalle} />}
    </div>
  );
}

function HistoriqueDemo() {
  const [casActif, setCasActif] = useState("liste");

  return (
    <div className="min-h-screen bg-gray-950 text-white p-8 flex flex-col items-center gap-4">
      <h1 className="text-3xl font-bold text-pink-400">Démo – composant Historique</h1>

      <div className="flex gap-2 flex-wrap justify-center">
        {Object.entries(cas).map(([cle, { libelle }]) => (
          <button
            key={cle}
            onClick={() => setCasActif(cle)}
            className={`px-4 py-2 rounded ${casActif === cle ? "bg-pink-500" : "bg-gray-700 hover:bg-gray-600"}`}
          >
            {libelle}
          </button>
        ))}
      </div>

      <Historique {...cas[casActif].props} />

      <DemoServeurReel />
    </div>
  );
}

export default HistoriqueDemo;
