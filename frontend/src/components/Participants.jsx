
function Participants({ participants }) {
  return (
    <div className="w-full max-w-xs bg-gray-800 rounded-xl p-4 text-white">

      <h2 className="text-xl font-bold text-pink-400 mb-4">
        Participants ({participants.length})
      </h2>

      {participants.length === 0 && (
        <p className="text-gray-400">
          Aucun participant connecté.
        </p>
      )}

      {participants.map((participant) => (
        <div
          key={participant.idParticipant}
          className="flex items-center gap-2 mb-3"
        >
          <span className="w-2 h-2 rounded-full bg-green-400 shrink-0" />

          <span>
            {participant.pseudonyme}
          </span>

          {participant.estCreateur && (
            <span className="text-xs text-yellow-400">
              Créateur
            </span>
          )}
        </div>
      ))}

    </div>
  );
}

export default Participants;
