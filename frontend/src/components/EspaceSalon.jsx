import { useEffect, useRef, useState } from "react";
import socket from "../services/socket";
import { EVENEMENTS, ACTIONS_VIDEO } from "../services/evenements";
import Chat from "./Chat";
import Participants from "./Participants";
import LecteurVideo from "./LecteurVideo";
import ControlesVideo from "./ControlesVideo";
import PlaylistSalon from "./PlaylistSalon";
import HistoriqueSalon from "./HistoriqueSalon";

// 2.10 : écart toléré (en secondes) avant de recaler la vidéo
const SEUIL_ECART = 1.5;
// 2.10 : fréquence de vérification chez les invités (en millisecondes)
const INTERVALLE_SYNCHRO = 2000;
// 2.11 : états YouTube où la vidéo ne joue pas (-1 non démarrée, 2 pause, 5 prête)
const ETATS_ARRETES = [-1, 2, 5];

function EspaceSalon({ salonId, idParticipant }) {
  // F03 : clé de sauvegarde des messages du participant
  const cleChat = `chat:${salonId}:${idParticipant}`;
  const [participants, setParticipants] = useState([]);
  const [messages, setMessages] = useState(() => {
  try {
    const sauvegarde = sessionStorage.getItem(cleChat);
    const historique = sauvegarde ? JSON.parse(sauvegarde) : [];
    return Array.isArray(historique) ? historique : [];
  } catch {
    return [];
  }
});
  const [message, setMessage] = useState("");
  const [notifications, setNotifications] = useState([]);
  const [erreur, setErreur] = useState("");
  const [connecte, setConnecte] = useState(false);
  const [videoChargee, setVideoChargee] = useState(false);
  const [estCreateur, setEstCreateur] = useState(false); // 2.7
  const [lectureBloquee, setLectureBloquee] = useState(false); // 2.11
  const lecteurRef = useRef(null);
  const videoActuelle = useRef(null); // identifiant YouTube déjà chargé
  const dernierEtat = useRef(null);   // 2.10 : dernier état reçu + heure de réception
  const etatLecteur = useRef(-1);     // 2.11 : dernier état du lecteur YouTube

  // F03 : sauvegarder les messages après chaque modification
useEffect(() => {
  try {
    sessionStorage.setItem(cleChat, JSON.stringify(messages));
  } catch (error) {
    console.error("Erreur de sauvegarde du chat :", error);
  }
}, [messages, cleChat]);

  // 2.10 : position où la vidéo devrait être maintenant
  function positionAttendue() {
    const e = dernierEtat.current;
    if (!e) return null;
    return e.enLecture
      ? e.position + (Date.now() - e.recuLe) / 1000
      : e.position;
  }

  useEffect(() => {
    let actif = true;

    function onParticipants(liste) {
      setParticipants(liste);
    }

    function onMessage(data) {
      if (data.salonId === salonId) {
        setMessages((previous) => [...previous, data]);
      }
    }

    function onArrivee(participant) {
      setNotifications((previous) => [
        ...previous,
        `${participant.pseudonyme} a rejoint le salon.`,
      ]);
    }

    function onDepart(participant) {
      setNotifications((previous) => [
        ...previous,
        `${participant.pseudonyme} a quitté le salon.`,
      ]);
    }

    // F02 (2.9 + 2.10 + 2.11) : appliquer l'état de la vidéo reçu du serveur
    function onVideoEtat(etat) {
      const lecteur = lecteurRef.current;
      if (!etat || !lecteur) return;

      // Mémoriser l'état et l'heure de réception
      dernierEtat.current = { ...etat, recuLe: Date.now() };

      // Nouvelle vidéo : on la charge à la bonne position,
      // en lecture ou en pause selon l'état du salon
      if (etat.idYoutube !== videoActuelle.current) {
        videoActuelle.current = etat.idYoutube;
        setVideoChargee(true);
        lecteur.charger(etat.idYoutube, etat.position, etat.enLecture);
        return;
      }

      // Même vidéo : on recale seulement si l'écart est trop grand
      const ecart = Math.abs(lecteur.position() - etat.position);
      if (ecart > SEUIL_ECART) lecteur.allerA(etat.position);

      if (etat.enLecture) lecteur.lire();
      else {
        lecteur.pause();
        setLectureBloquee(false);
      }
    }

    function rejoindreRoom() {
      setErreur("");

      socket.emit(
        EVENEMENTS.SALON_REJOINDRE,
        { salonId, idParticipant },
        (resultat) => {
          if (!actif) return;

          if (resultat.ok) {
            setConnecte(true);
            // 2.7 : le serveur indique si ce participant est le créateur
            setEstCreateur(resultat.participant?.estCreateur === true);
          } else {
            setConnecte(false);
            setEstCreateur(false);
            setErreur("Impossible de rejoindre le salon.");
          }
        }
      );
    }

    function onDisconnect() {
      setConnecte(false);
      setParticipants([]);
    }

    function onConnectError() {
      setErreur("Connexion au serveur impossible.");
    }

    // Enregistrer les écouteurs avant de rejoindre
    socket.on(EVENEMENTS.SALON_PARTICIPANTS, onParticipants);
    socket.on(EVENEMENTS.CHAT_MESSAGE, onMessage);
    socket.on(EVENEMENTS.PARTICIPANT_CONNECTE, onArrivee);
    socket.on(EVENEMENTS.PARTICIPANT_DECONNECTE, onDepart);
    socket.on(EVENEMENTS.VIDEO_ETAT, onVideoEtat);

    socket.on("connect", rejoindreRoom);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);

    if (socket.connected) {
      rejoindreRoom();
    } else {
      socket.connect();
    }

    return () => {
      actif = false;

      socket.off(EVENEMENTS.SALON_PARTICIPANTS, onParticipants);
      socket.off(EVENEMENTS.CHAT_MESSAGE, onMessage);
      socket.off(EVENEMENTS.PARTICIPANT_CONNECTE, onArrivee);
      socket.off(EVENEMENTS.PARTICIPANT_DECONNECTE, onDepart);
      socket.off(EVENEMENTS.VIDEO_ETAT, onVideoEtat);

      socket.off("connect", rejoindreRoom);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);

      socket.disconnect();
    };
  }, [salonId, idParticipant]);

  // 2.10 + 2.11 : chez les invités, vérifier régulièrement la vidéo
  useEffect(() => {
    if (estCreateur) return; // le créateur est la référence

    const minuteur = setInterval(() => {
      const lecteur = lecteurRef.current;
      const e = dernierEtat.current;
      if (!lecteur || !e) return;
      if (!lecteur.duree()) return; // vidéo pas encore chargée

      if (!e.enLecture) {
        setLectureBloquee(false);
        return;
      }

      // 2.11 : le salon joue, mais pas ce lecteur → lecture bloquée par le navigateur
      setLectureBloquee(ETATS_ARRETES.includes(etatLecteur.current));

      // 2.10 : recaler si l'écart est trop grand
      const attendue = positionAttendue();
      const ecart = Math.abs(lecteur.position() - attendue);
      if (ecart > SEUIL_ECART) {
        console.log(`Synchro : écart de ${ecart.toFixed(1)} s, recalage à ${attendue.toFixed(1)} s`);
        lecteur.allerA(attendue);
      }
    }, INTERVALLE_SYNCHRO);

    return () => clearInterval(minuteur);
  }, [estCreateur]);

  // F04 : bouton « Lancer » de la playlist -> charger la vidéo pour tout le salon
  function lancerVideo(idElement) {
    return new Promise((resolve, reject) => {
      const delai = setTimeout(
        () => reject(new Error("Le serveur ne répond pas.")),
        5000
      );
      socket.emit(
        EVENEMENTS.VIDEO_COMMANDE,
        { action: ACTIONS_VIDEO.CHARGER, idElement },
        (resultat) => {
          clearTimeout(delai);
          if (resultat?.ok) resolve();
          else reject(new Error("Impossible de lancer la vidéo."));
        }
      );
    });
  }

  // 2.11 : le clic de l'invité autorise le navigateur à lancer la vidéo
  function rejoindreLecture() {
    const lecteur = lecteurRef.current;
    if (!lecteur) return;
    const attendue = positionAttendue();
    if (attendue !== null) lecteur.allerA(attendue);
    lecteur.lire();
    setLectureBloquee(false);
  }

  function envoyerMessage() {
    if (!message.trim() || !connecte || !socket.connected) {
      return;
    }

    socket.emit(
      EVENEMENTS.CHAT_ENVOYER,
      { message: message.trim() },
      (resultat) => {
        if (resultat.ok) {
          setMessage("");
          setErreur("");
        } else {
          setErreur("Impossible d'envoyer le message.");
        }
      }
    );
  }

  // F02 (2.8) : envoyer une commande vidéo au serveur
  function envoyerCommande(action, position) {
    const lecteur = lecteurRef.current;
    // 2.7 : seul le créateur peut envoyer une commande
    if (!lecteur || !connecte || !estCreateur) return;

    // Le créateur voit l'effet tout de suite
    if (action === ACTIONS_VIDEO.LECTURE) lecteur.lire();
    else if (action === ACTIONS_VIDEO.PAUSE) lecteur.pause();
    else if (action === ACTIONS_VIDEO.DEPLACEMENT) lecteur.allerA(position);

    // Puis le serveur prévient les autres participants
    socket.emit(
      EVENEMENTS.VIDEO_COMMANDE,
      { action, position },
      (resultat) => {
        if (!resultat.ok) {
          setErreur(`Commande vidéo refusée : ${resultat.erreur}`);
        }
      }
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto mt-8 p-4">

      {/* État de la connexion */}
      <p className={`text-center mb-4 ${
        connecte ? "text-green-400" : "text-yellow-400"
      }`}>
        {connecte
          ? "Vous avez rejoint le salon en temps réel !"
          : "Connexion au salon..."}
      </p>

      {erreur && (
        <p className="text-red-400 mb-4">{erreur}</p>
      )}

      {/* Organisation principale du salon */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Colonne gauche : Vidéo et Playlist */}
        <div className="lg:col-span-2 flex flex-col gap-6">

          {/* F02 : Zone vidéo */}
          <section className="bg-gray-900 rounded-xl p-4 border border-gray-800">

            <h2 className="text-xl font-bold text-pink-400 mb-4">
              Vidéo
            </h2>

            <div className="relative aspect-video bg-black rounded-lg overflow-hidden">
              <LecteurVideo
                ref={lecteurRef}
                onPret={() => console.log("Lecteur prêt")}
                onEtatChange={(etat) => {
                  etatLecteur.current = etat;
                  if (etat === 1) setLectureBloquee(false);
                  console.log("État :", etat);
                }}
              />

              {/* 2.11 : bouton si le navigateur a bloqué la lecture automatique */}
              {lectureBloquee && !estCreateur && (
                <button
                  onClick={rejoindreLecture}
                  className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 text-white text-xl font-bold"
                >
                  ▶ Rejoindre la lecture
                </button>
              )}
            </div>

            <ControlesVideo
              lecteurRef={lecteurRef}
              actif={videoChargee && connecte && estCreateur}
              estCreateur={estCreateur}
              onCommande={envoyerCommande}
            />

          </section>

          {/* F04 : Zone playlist */}
          <section className="bg-gray-900 rounded-xl p-4 border border-gray-800">
            <PlaylistSalon
              className="w-full"
              idSalle={salonId}
              idParticipant={idParticipant}
              estCreateur={estCreateur}
              onLancer={lancerVideo}
            />
          </section>

          {/* F05 : Zone historique */}
          <section className="bg-gray-900 rounded-xl p-4 border border-gray-800">
            <HistoriqueSalon className="w-full" idSalle={salonId} />
          </section>

        </div>

        {/* Colonne droite : Chat et Participants */}
        <div className="flex flex-col gap-6 min-w-0">

          {/* F03 : Zone chat */}
          <section className="bg-gray-900 rounded-xl p-4 border border-gray-800">

            <Chat
              messages={messages}
              message={message}
              setMessage={setMessage}
              envoyerMessage={envoyerMessage}
            />

          </section>

          {/* F03 : Zone participants */}
          <section className="bg-gray-900 rounded-xl p-4 border border-gray-800">

            <Participants participants={participants} />

            {/* Notifications */}
            <div className="mt-4 border-t border-gray-700 pt-3 text-gray-400 text-sm">

              {notifications.slice(-5).map((notification, index) => (
                <p key={index}>{notification}</p>
              ))}

            </div>

          </section>

        </div>

      </div>

    </div>
  );
}

export default EspaceSalon;