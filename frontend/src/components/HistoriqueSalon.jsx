import { useEffect, useState } from "react";
import Historique from "./Historique";
import { chargerHistorique } from "../services/historiqueApi";
import socket from "../services/socket";
import { EVENEMENTS } from "../services/evenements";

function HistoriqueSalon({ idSalle, className }) {
  const [resultat, setResultat] = useState({ idSalle: null, entrees: [], erreur: "" });

  useEffect(() => {
    if (!idSalle) return undefined;
    let actif = true;

    function charger() {
      chargerHistorique(idSalle)
        .then((entrees) => {
          if (actif) setResultat({ idSalle, entrees, erreur: "" });
        })
        .catch((error) => {
          if (actif) setResultat({ idSalle, entrees: [], erreur: error.message });
        });
    }

    function onHistoriqueAjoute(donnees) {
      const entree = donnees?.entree;
      if (!actif || donnees?.idSalle !== idSalle || !entree) return;
      setResultat((precedent) => {
        if (precedent.idSalle !== idSalle) return precedent;
        if (precedent.entrees.some((e) => e.id_element === entree.id_element)) return precedent;
        return { ...precedent, entrees: [entree, ...precedent.entrees] };
      });
    }

    charger();
    socket.on(EVENEMENTS.HISTORIQUE_AJOUTE, onHistoriqueAjoute);
    socket.on("connect", charger);

    return () => {
      actif = false;
      socket.off(EVENEMENTS.HISTORIQUE_AJOUTE, onHistoriqueAjoute);
      socket.off("connect", charger);
    };
  }, [idSalle]);

  const chargement = Boolean(idSalle) && resultat.idSalle !== idSalle;

  return (
    <Historique
      entrees={chargement ? [] : resultat.entrees}
      chargement={chargement}
      erreur={chargement ? "" : resultat.erreur}
      className={className}
    />
  );
}

export default HistoriqueSalon;
