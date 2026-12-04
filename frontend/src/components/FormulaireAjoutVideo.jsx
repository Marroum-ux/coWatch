// Formulaire d'ajout d'une vidéo à la playlist (F04 – membre 4, carte 4.4)
// Affiché par Playlist uniquement pour le créateur du salon.
//
// Props :
//   onAjouter : fonction appelée avec (idYoutube, lien) quand le lien est valide.
//               Elle peut être asynchrone (appel au serveur, carte 4.6) :
//               - si elle réussit, le champ est vidé ;
//               - si elle lève une erreur, son message est affiché sous le champ.

import { useState } from "react";
import { extraireIdYoutube } from "../utils/youtube";

function FormulaireAjoutVideo({ onAjouter }) {
  const [lien, setLien] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoiEnCours, setEnvoiEnCours] = useState(false);

  async function envoyer(event) {
    event.preventDefault();
    if (envoiEnCours) return;

    const idYoutube = extraireIdYoutube(lien);
    if (!idYoutube) {
      setErreur("Lien YouTube invalide. Exemple : https://www.youtube.com/watch?v=dQw4w9WgXcQ");
      return;
    }

    setErreur("");
    setEnvoiEnCours(true);
    try {
      await onAjouter(idYoutube, lien.trim());
      setLien("");
    } catch (e) {
      setErreur(e?.message || "Impossible d'ajouter la vidéo.");
    } finally {
      setEnvoiEnCours(false);
    }
  }

  return (
    <form onSubmit={envoyer} className="mb-4" noValidate>
      <label htmlFor="lien-youtube" className="block mb-1 text-sm text-gray-400">
        Ajouter une vidéo YouTube
      </label>

      <div className="flex gap-2">
        <input
          id="lien-youtube"
          type="url"
          value={lien}
          onChange={(e) => {
            setLien(e.target.value);
            if (erreur) setErreur("");
          }}
          placeholder="https://www.youtube.com/watch?v=..."
          disabled={envoiEnCours}
          aria-invalid={Boolean(erreur)}
          aria-describedby={erreur ? "erreur-lien-youtube" : undefined}
          className="flex-1 border border-gray-700 bg-transparent rounded p-2 disabled:opacity-50"
        />

        <button
          type="submit"
          disabled={envoiEnCours || !lien.trim()}
          className="bg-pink-500 hover:bg-pink-600 text-white font-bold px-4 rounded disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {envoiEnCours ? "Ajout..." : "Ajouter"}
        </button>
      </div>

      {erreur && (
        <p id="erreur-lien-youtube" className="text-red-400 text-sm mt-1" role="alert">
          {erreur}
        </p>
      )}
    </form>
  );
}

export default FormulaireAjoutVideo;
