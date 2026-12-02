
import { useState, useEffect } from 'react'
import axios from 'axios'
import socket from './services/socket'
import { EVENEMENTS } from './services/evenements'
import './App.css'
import { Routes, Route } from 'react-router-dom'
import RejoindreSalon from './pages/RejoindreSalon'

function App() {
  const [message, setMessage] = useState("Connexion au serveur...")
  const [salon, setSalon] = useState(null)
  const [pseudonyme, setPseudonyme] = useState("")
  const [erreur, setErreur] = useState("")
  const [messageSocket, setMessageSocket] = useState("")

  useEffect(() => {
    axios
      .get("http://localhost:3000/api/health")
      .then((response) => {
        setMessage(response.data.message)
      })
      .catch((error) => {
        console.error(error)
        setMessage("Connexion impossible au serveur.")
      })
  }, [])

  useEffect(() => {
    socket.connect()

    socket.on("connect", () => {
      console.log("Connecté au serveur Socket.IO :", socket.id)
    })

    socket.on("disconnect", () => {
      console.log("Déconnecté du serveur Socket.IO")
    })

    return () => {
      socket.off("connect")
      socket.off("disconnect")
      socket.disconnect()
    }
  }, [])

  // Créer un salon
  async function creerSalon() {
    setErreur("")
    setMessageSocket("")

    if (pseudonyme.trim() === "") {
      setErreur("Veuillez saisir un pseudonyme.")
      return
    }

    try {
      const response = await axios.post(
        "http://localhost:3000/api/salons",
        { pseudonyme: pseudonyme.trim() }
      )

      const nouveauSalon = response.data.salon
      setSalon(nouveauSalon)

      // Connecter le créateur à sa room Socket.IO
      function rejoindreRoom() {
        socket.emit(
          EVENEMENTS.SALON_REJOINDRE,
          {
            salonId: nouveauSalon.idSalle,
            idParticipant: nouveauSalon.idParticipant,
          },
          (resultat) => {
            if (resultat.ok) {
              setMessageSocket("Tu as rejoint ton salon en temps réel !")
            } else {
              setErreur("Impossible de rejoindre le salon en temps réel.")
            }
          }
        )
      }

      if (socket.connected) {
        rejoindreRoom()
      } else {
        socket.connect()

        socket.once("connect", rejoindreRoom)

        socket.once("connect_error", (error) => {
          console.error(error)
          setErreur("Connexion Socket.IO impossible.")
        })
      }

    } catch (error) {
      console.error(error)
      setErreur("Impossible de créer le salon.")
    }
  }

  // Copier le lien d'invitation
  async function copierLien() {
    const lien = `${window.location.origin}/rejoindre/${salon.codeInvitation}`

    try {
      await navigator.clipboard.writeText(lien)
      alert("Lien copié")
    } catch (error) {
      console.error("Erreur lors de la copie :", error)
      setErreur("Impossible de copier le lien.")
    }
  }

  return (
    <Routes>
      <Route
        path="/"
        element={
          <div className="min-h-screen bg-gray-950 flex flex-col items-center justify-center">
            <h1 className="text-5xl font-bold text-pink-400 mb-6">
              coWatch
            </h1>

            <p className="text-xl text-white mb-8">{message}</p>

            <input
              type="text"
              placeholder="Entre ton pseudonyme"
              value={pseudonyme}
              onChange={(e) => setPseudonyme(e.target.value)}
              className="text-white bg-gray-700 p-3 rounded-lg mb-4"
            />

            <button
              onClick={creerSalon}
              className="bg-pink-500 hover:bg-pink-600 text-white font-bold py-3 px-6 rounded-lg"
            >
              Créer un salon
            </button>

            {salon && (
              <div className="mt-8 text-center text-white">
                <h2 className="text-2xl font-bold mb-3">
                  Salon créé !
                </h2>

                <p>Identifiant : {salon.idSalle}</p>
                <p>Code d'invitation : {salon.codeInvitation}</p>

                <button
                  onClick={copierLien}
                  className="bg-pink-500 hover:bg-pink-600 text-white font-bold py-2 px-4 rounded-lg mt-4"
                >
                  Copier le lien
                </button>
              </div>
            )}

            {messageSocket && (
              <p className="text-green-400 mt-4">{messageSocket}</p>
            )}

            {erreur && (
              <p className="text-red-400 mt-4">{erreur}</p>
            )}
          </div>
        }
      />

      <Route
        path="/rejoindre/:codeInvitation"
        element={<RejoindreSalon />}
      />
    </Routes>
  )
}

export default App
