// backend/socket/io.js
// Donne accès à l'instance Socket.IO depuis n'importe quel module

let io = null;

export function initIO(instance) {
  io = instance;
}

export function getIO() {
  if (!io) {
    throw new Error('Socket.IO pas encore initialisé');
  }

  return io;
}

// Vérifier si le participant appartient à un salon
export const estDansSalon = (socket) =>
  Boolean(socket.data.salonId && socket.data.participant);

// Vérifier si le participant est le créateur
export const estCreateur = (socket) =>
  estDansSalon(socket) &&
  socket.data.participant.estCreateur === true;