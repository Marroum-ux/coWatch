// Vérification manuelle avec le VRAI YouTube (F04 – membre 4, carte 4.5)
// Lancement (dans le dossier backend) :
//   node tests/verifier-video-youtube.js "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
// Affiche les infos de la vidéo, ou l'erreur que la future route POST renverra.

import { validerVideo, ErreurVideo } from "../services/videoService.js";

const lien = process.argv[2];
if (!lien) {
  console.log('Usage : node tests/verifier-video-youtube.js "<lien YouTube>"');
  process.exit(1);
}

try {
  const video = await validerVideo(lien);
  console.log("Vidéo valide :");
  console.log(video);
} catch (e) {
  if (e instanceof ErreurVideo) {
    console.log(`Refusée -> HTTP ${e.statut} ${e.code} : ${e.message}`);
  } else {
    console.error("Erreur inattendue :", e);
  }
  process.exitCode = 1;
}
