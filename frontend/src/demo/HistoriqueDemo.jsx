import { useState } from "react";
import Historique from "../components/Historique";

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
    </div>
  );
}

export default HistoriqueDemo;
