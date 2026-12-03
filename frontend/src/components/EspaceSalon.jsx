
import { useEffect, useState } from "react";
import socket from "../services/socket";
import { EVENEMENTS } from "../services/evenements";
import Chat from "./Chat";
import Participants from "./Participants";

function EspaceSalon({ salonId, idParticipant }) {
  const [participants, setParticipants] = useState([]);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState("");
  const [notifications, setNotifications] = useState([]);
  const [erreur, setErreur] = useState("");
  const [connecte, setConnecte] = useState(false);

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

    function rejoindreRoom() {
      setErreur("");

      socket.emit(
        EVENEMENTS.SALON_REJOINDRE,
        { salonId, idParticipant },
        (resultat) => {
          if (!actif) return;

          if (resultat.ok) {
            setConnecte(true);
          } else {
            setConnecte(false);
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

      socket.off("connect", rejoindreRoom);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);

      socket.disconnect();
    };
  }, [salonId, idParticipant]);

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

  return (
    <div className="w-full max-w-4xl mt-8 p-4">

      <p className="text-center mb-4 text-green-400">
        {connecte
          ? "Vous avez rejoint le salon en temps réel !"
          : "Connexion au salon..."}
      </p>

      {erreur && (
        <p className="text-red-400 mb-4">{erreur}</p>
      )}

      <div className="flex flex-wrap justify-center gap-4">

        <Chat
          messages={messages}
          message={message}
          setMessage={setMessage}
          envoyerMessage={envoyerMessage}
        />

        <Participants participants={participants} />

      </div>

      <div className="mt-4 text-center text-gray-400 text-sm">
        {notifications.slice(-5).map((notification, index) => (
          <p key={index}>{notification}</p>
        ))}
      </div>

    </div>
  );
}

export default EspaceSalon;
