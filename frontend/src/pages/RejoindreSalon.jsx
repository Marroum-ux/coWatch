import { useState } from 'react'
import { useParams } from 'react-router-dom'
import axios from 'axios'

function RejoindreSalon() {
  const [pseudonyme, setPseudonyme] = useState("")
  const [erreur, setErreur] = useState("")
  const [message, setMessage] = useState("")
  const { codeInvitation } = useParams()

  async function rejoindre() {
    setErreur("")
    setMessage("")

    if (pseudonyme.trim() === "") {
      setErreur("Veuillez saisir un pseudonyme.")
      return
    }

    try {
      const response = await axios.post(
        `http://localhost:3000/api/salons/code/${codeInvitation}/rejoindre`,
        { pseudonyme: pseudonyme.trim() }
      )

      setMessage(response.data.message)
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
    </div>
  )
}

export default RejoindreSalon