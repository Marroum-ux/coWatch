
import { useState, useEffect } from 'react'
import axios from 'axios'
import './App.css'
import { Routes, Route, useNavigate } from 'react-router-dom'
import RejoindreSalon from './pages/RejoindreSalon'
import Salon from './pages/Salon'
import { URL_API } from './services/config'

function App() {
  const [message, setMessage] = useState("Connexion au serveur...")
  const [pseudonyme, setPseudonyme] = useState("")
  const [erreur, setErreur] = useState("")

  const navigate = useNavigate()

  useEffect(() => {
    axios
      .get(`${URL_API}/health`)
      .then((response) => {
        setMessage(response.data.message)
      })
      .catch((error) => {
        console.error(error)
        setMessage("Connexion impossible au serveur.")
      })
  }, [])

  async function creerSalon() {
    setErreur("")

    if (pseudonyme.trim() === "") {
      setErreur("Veuillez saisir un pseudonyme.")
      return
    }

    try {
      const response = await axios.post(
        `${URL_API}/salons`,
        { pseudonyme: pseudonyme.trim() }
      )

      const nouveauSalon = response.data.salon

      sessionStorage.setItem(
        `participant:${nouveauSalon.idSalle}`,
        nouveauSalon.idParticipant
      )

      sessionStorage.setItem(
        `invitation:${nouveauSalon.idSalle}`,
        nouveauSalon.codeInvitation
      )

      navigate(`/salon/${nouveauSalon.idSalle}`)

    } catch (error) {
      console.error(error)
      setErreur("Impossible de créer le salon.")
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

            <p className="text-xl text-white mb-8">
              {message}
            </p>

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

            {erreur && (
              <p className="text-red-400 mt-4">
                {erreur}
              </p>
            )}
          </div>
        }
      />

      <Route
        path="/rejoindre/:codeInvitation"
        element={<RejoindreSalon />}
      />

      <Route
        path="/salon/:salonId"
        element={<Salon />}
      />
    </Routes>
  )
}

export default App
