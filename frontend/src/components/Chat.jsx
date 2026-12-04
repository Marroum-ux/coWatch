
function Chat({
  messages,
  message,
  setMessage,
  envoyerMessage
}) {
  return (
    <div className="w-full max-w-md bg-gray-800 rounded-xl p-4 text-white">

      <h2 className="text-2xl font-bold text-pink-400 mb-4">
        Chat du salon
      </h2>

      <div className="bg-gray-900 rounded-lg p-4 h-64 overflow-y-auto mb-4">

        {messages.length === 0 && (
          <p className="text-gray-400">
            Aucun message pour le moment.
          </p>
        )}

        {messages.map((msg, index) => (
          <div key={index} className="mb-3">

            <span className="text-gray-400 text-xs">
              {new Date(msg.date).toLocaleTimeString()}
            </span>

            <p className="wrap-break-words">
              <strong className="text-pink-400">
                {msg.pseudonyme}:
              </strong>{" "}
              {msg.message}
            </p>

          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") envoyerMessage();
          }}
          placeholder="Votre message..."
          maxLength={500}
          className="bg-gray-700 rounded-lg p-2 flex-1 min-w-0"
        />

        <button
          onClick={envoyerMessage}
          className="bg-pink-500 hover:bg-pink-600 px-4 rounded-lg"
        >
          Envoyer
        </button>
      </div>

    </div>
  );
}

export default Chat;
