import { getIO } from "./io.js";
import { EVENEMENTS, roomDuSalon } from "./evenements.js";

export function diffuserPlaylist(idSalle, playlist) {
  try {
    getIO().to(roomDuSalon(idSalle)).emit(EVENEMENTS.PLAYLIST_MODIFIEE, {
      idSalle,
      playlist,
    });
  } catch (error) {
    console.error("Diffusion playlist impossible :", error.message);
  }
}
