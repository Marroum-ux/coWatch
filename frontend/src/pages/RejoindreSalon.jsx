
import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import axios from 'axios'
import { URL_API } from "../services/config";

function RejoindreSalon() {
  const [pseudonyme, setPseudonyme] = useState("")
  const [erreur, setErreur] = useState("")
  const [salonExiste, setSalonExiste] = useState(null)

  const { codeInvitation } = useParams()
  const navigate = useNavigate()

  // Vérifier si le salon existe
  useEffect(() => {
    async function verifierSalon() {
      try {
        await axios.get(
          `${URL_API}/salons/code/${codeInvitation}`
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

    if (pseudonyme.trim() === "") {
      setErreur("Veuillez saisir un pseudonyme.")
      return
    }

    try {
      const response = await axios.post(
        `${URL_API}/salons/code/${codeInvitation}/rejoindre`,
        { pseudonyme: pseudonyme.trim() }
      )

      const participant = response.data.participant

      sessionStorage.setItem(
        `participant:${participant.idSalle}`,
        participant.idParticipant
      )

      sessionStorage.setItem(
        `invitation:${participant.idSalle}`,
        codeInvitation
      )

      navigate(`/salon/${participant.idSalle}`)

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
        <p className="text-white">
          Vérification du salon...
        </p>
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
            <p className="text-red-400 mt-4">
              {erreur}
            </p>
          )}
        </>
      )}

    </div>
  )
}

export default RejoindreSalon
