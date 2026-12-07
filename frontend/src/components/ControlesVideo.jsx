import { useEffect, useState } from "react";
import { ACTIONS_VIDEO } from "../services/evenements";

// Affiche un temps en secondes sous la forme 1:05 ou 1:02:05
function formaterTemps(secondes) {
  const total = Math.max(0, Math.floor(secondes || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

function ControlesVideo({ lecteurRef, actif, estCreateur, onCommande }) {
  const [position, setPosition] = useState(0);
  const [duree, setDuree] = useState(0);
  const [glisse, setGlisse] = useState(false); // l'utilisateur déplace la barre

  // Mettre à jour la barre toutes les 0,5 s
  useEffect(() => {
    const minuteur = setInterval(() => {
      const lecteur = lecteurRef.current;
      if (!lecteur || glisse) return;
      setPosition(lecteur.position());
      setDuree(lecteur.duree());
    }, 500);
    return () => clearInterval(minuteur);
  }, [lecteurRef, glisse]);

  function positionActuelle() {
    return lecteurRef.current ? lecteurRef.current.position() : 0;
  }

  // 2.5 : lecture et pause
  function lire() {
    onCommande(ACTIONS_VIDEO.LECTURE, positionActuelle());
  }

  function pause() {
    onCommande(ACTIONS_VIDEO.PAUSE, positionActuelle());
  }

  // 2.6 : déplacement, envoyé quand on relâche la barre
  function terminerDeplacement() {
    if (!glisse) return;
    setGlisse(false);
    onCommande(ACTIONS_VIDEO.DEPLACEMENT, position);
  }

  return (
    <div className="mt-4">
      <div className="flex items-center gap-3">
        <button
          onClick={lire}
          disabled={!actif}
          className="bg-pink-500 hover:bg-pink-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-2 px-4 rounded-lg"
        >
          ▶ Lecture
        </button>

        <button
          onClick={pause}
          disabled={!actif}
          className="bg-gray-700 hover:bg-gray-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-2 px-4 rounded-lg"
        >
          ⏸ Pause
        </button>

        <span className="text-gray-400 text-sm w-16 text-right">
          {formaterTemps(position)}
        </span>

        <input
          type="range"
          min="0"
          max={duree || 0}
          step="1"
          value={Math.min(position, duree || 0)}
          disabled={!actif || !duree}
          onChange={(e) => {
            setGlisse(true);
            setPosition(Number(e.target.value));
          }}
          onMouseUp={terminerDeplacement}
          onTouchEnd={terminerDeplacement}
          onKeyUp={terminerDeplacement}
          className="flex-1 accent-pink-500 disabled:cursor-not-allowed"
        />

        <span className="text-gray-400 text-sm w-16">
          {formaterTemps(duree)}
        </span>
      </div>

      {/* 2.7 : message pour les invités */}
      {!estCreateur && (
        <p className="text-gray-500 text-sm mt-2">
          Seul le créateur du salon peut contrôler la vidéo.
        </p>
      )}
    </div>
  );
}

export default ControlesVideo;