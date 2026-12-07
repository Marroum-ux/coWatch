import { useEffect, useState } from "react";
import { urlMiniature } from "../utils/youtube";
import { dateComplete, dateIso, dateRelative } from "../utils/dates";

function Historique({ entrees = [], chargement = false, erreur = "", className = "mt-8 w-full max-w-md" }) {
  const [maintenant, setMaintenant] = useState(() => Date.now());

  useEffect(() => {
    const minuteur = setInterval(() => setMaintenant(Date.now()), 60000);
    return () => clearInterval(minuteur);
  }, []);

  const entreesTriees = [...entrees].sort(
    (a, b) => new Date(b.date_visionnage) - new Date(a.date_visionnage)
  );

  return (
    <section className={className} aria-labelledby="titre-historique">
      <h2 id="titre-historique" className="text-xl font-bold text-pink-400 mb-4">
        Historique ({entreesTriees.length})
      </h2>

      {chargement && <p className="text-gray-500">Chargement de l'historique...</p>}

      {!chargement && erreur && (
        <p className="text-red-400" role="alert">
          {erreur}
        </p>
      )}

      {!chargement && !erreur && entreesTriees.length === 0 && (
        <p className="text-gray-500">Aucune vidéo regardée pour le moment.</p>
      )}

      {!chargement && !erreur && entreesTriees.length > 0 && (
        <ul className="flex flex-col gap-3">
          {entreesTriees.map((entree) => (
            <li
              key={entree.id_element}
              className="flex items-center gap-3 border border-gray-700 rounded p-2"
            >
              <img
                src={urlMiniature(entree.id_youtube)}
                alt={`Miniature de ${entree.titre}`}
                loading="lazy"
                className="w-28 h-16 shrink-0 object-cover rounded bg-gray-800 text-[0px]"
              />

              <div className="flex-1 min-w-0">
                <p className="font-medium line-clamp-2" title={entree.titre}>
                  {entree.titre}
                </p>
                <time
                  dateTime={dateIso(entree.date_visionnage)}
                  title={dateComplete(entree.date_visionnage)}
                  className="text-sm text-gray-400"
                >
                  {dateRelative(entree.date_visionnage, maintenant)}
                </time>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default Historique;
