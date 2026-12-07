import { useState } from "react";
import { urlMiniature } from "../utils/youtube";
import FormulaireAjoutVideo from "./FormulaireAjoutVideo";

function Playlist({
  videos = [],
  chargement = false,
  erreur = "",
  estCreateur = false,
  onAjouter,
  onSupprimer,
  onLancer,
  idElementEnCours = null,
  className = "mt-8 w-full max-w-md",
}) {
  const [enCours, setEnCours] = useState(null);
  const [erreurAction, setErreurAction] = useState("");
  const peutSupprimer = estCreateur && Boolean(onSupprimer);
  const peutLancer = estCreateur && Boolean(onLancer);

  async function executer(action, video, messageParDefaut) {
    if (enCours !== null) return;
    setErreurAction("");
    setEnCours({ action, id: video.id_element });
    try {
      await (action === "supprimer" ? onSupprimer : onLancer)(video.id_element);
    } catch (e) {
      setErreurAction(e?.message || messageParDefaut);
    } finally {
      setEnCours(null);
    }
  }

  const occupe = (action, video) => enCours?.action === action && enCours?.id === video.id_element;

  const videosTriees = [...videos].sort((a, b) => a.position - b.position);

  return (
    <section className={className} aria-labelledby="titre-playlist">
      <h2 id="titre-playlist" className="text-xl font-bold text-pink-400 mb-4">
        Playlist ({videosTriees.length})
      </h2>

      {estCreateur && onAjouter && <FormulaireAjoutVideo onAjouter={onAjouter} />}

      {(peutSupprimer || peutLancer) && erreurAction && (
        <p className="text-red-400 text-sm mb-2" role="alert">
          {erreurAction}
        </p>
      )}

      {chargement && (
        <p className="text-gray-500">Chargement de la playlist...</p>
      )}

      {!chargement && erreur && (
        <p className="text-red-400" role="alert">
          {erreur}
        </p>
      )}

      {!chargement && !erreur && videosTriees.length === 0 && (
        <p className="text-gray-500">La playlist est vide.</p>
      )}

      {!chargement && !erreur && videosTriees.length > 0 && (
        <ol className="flex flex-col gap-3">
          {videosTriees.map((video, index) => {
            const estEnCours = video.id_element === idElementEnCours;
            return (
            <li
              key={video.id_element}
              aria-current={estEnCours ? "true" : undefined}
              className={`flex items-center gap-3 border rounded p-2 ${
                estEnCours ? "border-pink-500 bg-pink-500/10" : "border-gray-700"
              }`}
            >
              <span className="w-6 text-center font-bold text-pink-400">
                {index + 1}
              </span>

              <img
                src={urlMiniature(video.id_youtube)}
                alt={`Miniature de ${video.titre}`}
                loading="lazy"
                className="w-28 h-16 shrink-0 object-cover rounded bg-gray-800 text-[0px]"
              />

              <div className="flex-1 min-w-0">
                <p className="font-medium line-clamp-2" title={video.titre}>
                  {video.titre}
                </p>
                {estEnCours && (
                  <span className="text-xs font-bold text-pink-400">En cours</span>
                )}
              </div>

              {(peutLancer || peutSupprimer) && (
                <div className="shrink-0 flex flex-col gap-1">
                  {peutLancer && (
                    <button
                      type="button"
                      onClick={() => executer("lancer", video, "Impossible de lancer la vidéo.")}
                      disabled={enCours !== null}
                      aria-label={`Lancer ${video.titre}`}
                      title="Lancer pour tout le salon"
                      className="text-sm text-white bg-pink-500 hover:bg-pink-600 rounded px-2 py-1 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {occupe("lancer", video) ? "..." : "Lancer"}
                    </button>
                  )}
                  {peutSupprimer && (
                    <button
                      type="button"
                      onClick={() => executer("supprimer", video, "Impossible de supprimer la vidéo.")}
                      disabled={enCours !== null}
                      aria-label={`Supprimer ${video.titre}`}
                      title="Supprimer de la playlist"
                      className="text-sm text-gray-400 hover:text-red-400 border border-gray-700 hover:border-red-400 rounded px-2 py-1 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {occupe("supprimer", video) ? "..." : "Supprimer"}
                    </button>
                  )}
                </div>
              )}
            </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

export default Playlist;
