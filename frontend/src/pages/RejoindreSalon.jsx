
import { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import axios from 'axios'
import socket from '../services/socket'
import { EVENEMENTS } from '../services/evenements'

function RejoindreSalon() {
  const [pseudonyme, setPseudonyme] = useState("")
  const [erreur, setErreur] = useState("")
  const [message, setMessage] = useState("")
  const [salonExiste, setSalonExiste] = useState(null)
  const { codeInvitation } = useParams()

  // Vérifier si le salon existe au chargement de la page
  useEffect(() => {
    async function verifierSalon() {
      try {
        await axios.get(
          `http://localhost:3000/api/salons/code/${codeInvitation}`
        )

        setSalonExiste(true)
      } catch (error) {
        setSalonExiste(false)

        if (error.response?.status === 404) {
          setErreur("Salon introuvable.")
        } else {
          setErreur("Impossible de vérifier le salon.")
        }
      }
    }

    verifierSalon()
  }, [codeInvitation])

  // Rejoindre un salon
  async function rejoindre() {
    setErreur("")
    setMessage("")

    if (pseudonyme.trim() === "") {
      setErreur("Veuillez saisir un pseudonyme.")
      return
    }

    try {
      // Enregistrer le participant dans la base de données
      const response = await axios.post(
        `http://localhost:3000/api/salons/code/${codeInvitation}/rejoindre`,
        { pseudonyme: pseudonyme.trim() }
      )

      const participant = response.data.participant

      // Envoyer l'événement lorsque Socket.IO est connecté
      function envoyerEvenement() {
        socket.emit(
          EVENEMENTS.SALON_REJOINDRE,
          {
            salonId: participant.idSalle,
            idParticipant: participant.idParticipant,
          },
          (resultat) => {
            if (resultat.ok) {
              setMessage("Vous avez rejoint le salon avec succès !")
            } else {
              setErreur(
                "Impossible de rejoindre le salon en temps réel."
              )
            }
          }
        )
      }

      if (socket.connected) {
        envoyerEvenement()
      } else {
        socket.connect()

        socket.once("connect", () => {
          envoyerEvenement()
        })

        socket.once("connect_error", (error) => {
          console.error("Erreur Socket.IO :", error)
          setErreur("Connexion au serveur en temps réel impossible.")
        })
      }

    } catch (error) {
      console.error(error)

      setErreur(
        error.response?.data?.message ||
        "Impossible de rejoindre le salon."
      )
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col items-center justify-center">
      {salonExiste === null && (
        <p className="text-white">Vérification du salon...</p>
      )}

      {salonExiste === false && (
        <h1 className="text-3xl font-bold text-red-400">
          {erreur}
        </h1>
      )}

      {salonExiste === true && (
        <>
          <h1 className="text-4xl font-bold text-pink-400 mb-6">
            Rejoindre un salon
          </h1>

          <p className="text-white mb-4">
            Code du salon : {codeInvitation}
          </p>

          <input
            type="text"
            placeholder="Entre ton pseudonyme"
            value={pseudonyme}
            onChange={(e) => setPseudonyme(e.target.value)}
            className="text-white bg-gray-700 p-3 rounded-lg mb-4"
          />

          <button
            onClick={rejoindre}
            className="bg-pink-500 hover:bg-pink-600 text-white font-bold py-3 px-6 rounded-lg"
          >
            Rejoindre
          </button>

          {erreur && (
            <p className="text-red-400 mt-4">{erreur}</p>
          )}

          {message && (
            <p className="text-green-400 mt-4">{message}</p>
          )}
        </>
      )}
    </div>
  )
}

export default RejoindreSalon
