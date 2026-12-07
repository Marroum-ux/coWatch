import { createHash } from 'node:crypto';

export function idPublic(idParticipant) {
  return createHash('sha256').update(String(idParticipant)).digest('hex').slice(0, 16);
}

export function versPublic(participant) {
  return {
    idPublic: idPublic(participant.idParticipant),
    pseudonyme: participant.pseudonyme,
    estCreateur: participant.estCreateur,
  };
}
