
import { useParams, useNavigate } from 'react-router-dom'
import EspaceSalon from '../components/EspaceSalon'

function Salon() {
  const { salonId } = useParams()
  const navigate = useNavigate()

  const idParticipant = sessionStorage.getItem(
    `participant:${salonId}`
  )

  const codeInvitation = sessionStorage.getItem(
    `invitation:${salonId}`
  )

  async function copierLien() {
    const lien = `${window.location.origin}/rejoindre/${codeInvitation}`

    try {
      await navigator.clipboard.writeText(lien)
      alert("Lien copié")
    } catch (error) {
      console.error(error)
      alert("Impossible de copier le lien.")
    }
  }

  if (!idParticipant) {
    return (
      <div className="min-h-screen bg-gray-950 flex flex-col items-center justify-center">
        <p className="text-red-400 mb-4">
          Vous devez rejoindre le salon.
        </p>

        <button
          onClick={() => navigate("/")}
          className="bg-pink-500 text-white px-4 py-2 rounded-lg"
        >
          Retour à l'accueil
        </button>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white p-6">

      <h1 className="text-4xl font-bold text-pink-400 mb-4">
        coWatch
      </h1>

      <p>Identifiant du salon : {salonId}</p>

      {codeInvitation && (
        <div className="mb-6">
          <p>Code d'invitation : {codeInvitation}</p>

          <button
            onClick={copierLien}
            className="bg-pink-500 hover:bg-pink-600 text-white px-4 py-2 rounded-lg mt-3"
          >
            Copier le lien d'invitation
          </button>
        </div>
      )}

      <EspaceSalon
        key={`${salonId}:${idParticipant}`}
        salonId={salonId}
        idParticipant={idParticipant}
      />

    </div>
  )
}

export default Salon
