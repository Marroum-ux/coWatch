// Tests de la validation des vidéos YouTube (F04 – membre 4, carte 4.5)
// Lancement (dans le dossier backend) :  node --test tests/videoService.test.js
// Utilise le testeur intégré à Node.js : rien à installer.
// YouTube n'est pas appelé : ses réponses sont simulées.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { extraireIdYoutube, urlVideo, urlMiniature } from "../utils/youtube.js";
import { validerVideo, recupererInfosVideo, ErreurVideo } from "../services/videoService.js";

const ID = "dQw4w9WgXcQ";

// Fausse fonction fetch qui renvoie la réponse voulue et garde l'adresse appelée
function fauxYoutube(statut, corps = {}) {
  const appels = [];
  const requete = async (adresse) => {
    appels.push(adresse);
    return {
      status: statut,
      ok: statut >= 200 && statut < 300,
      json: async () => {
        if (corps instanceof Error) throw corps;
        return corps;
      },
    };
  };
  requete.appels = appels;
  return requete;
}

async function attendreErreur(promesse, code, statut) {
  await assert.rejects(promesse, (e) => {
    assert.ok(e instanceof ErreurVideo, "doit être une ErreurVideo");
    assert.equal(e.code, code);
    assert.equal(e.statut, statut);
    assert.ok(e.message.length > 0);
    return true;
  });
}

describe("extraireIdYoutube (serveur)", () => {
  const acceptes = [
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&t=42s&list=PL1`,
    `https://www.youtube.com/watch?feature=share&v=${ID}`,
    `http://m.youtube.com/watch?v=${ID}`,
    `https://music.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube.com/live/${ID}`,
    `www.youtube.com/watch?v=${ID}`,
    `youtu.be/${ID}`,
    `  https://youtu.be/${ID}  `,
    ID,
  ];
  for (const lien of acceptes) {
    test(`accepte ${lien}`, () => assert.equal(extraireIdYoutube(lien), ID));
  }

  const refuses = [
    "", "   ", "bonjour",
    `https://www.google.com/watch?v=${ID}`,
    "https://www.youtube.com/watch?v=court",
    "https://www.youtube.com/",
    "https://www.youtube.com/channel/UC123",
    "https://youtu.be/",
    `https://evilyoutube.com/watch?v=${ID}`,
    `https://www.youtube.com/watch?v=${ID}!!`,
    null, undefined, 42, {},
  ];
  for (const lien of refuses) {
    test(`refuse ${JSON.stringify(lien)}`, () => assert.equal(extraireIdYoutube(lien), null));
  }
});

describe("validerVideo", () => {
  test("lien valide : renvoie id, titre, url et miniature", async () => {
    const requete = fauxYoutube(200, { title: "Rick Astley - Never Gonna Give You Up" });
    const video = await validerVideo(`https://youtu.be/${ID}`, requete);
    assert.deepEqual(video, {
      id_youtube: ID,
      titre: "Rick Astley - Never Gonna Give You Up",
      url: `https://www.youtube.com/watch?v=${ID}`,
      miniature: `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`,
    });
  });

  test("appelle oEmbed avec le lien officiel encodé", async () => {
    const requete = fauxYoutube(200, { title: "X" });
    await validerVideo(`https://www.youtube.com/shorts/${ID}`, requete);
    assert.equal(requete.appels.length, 1);
    assert.equal(
      requete.appels[0],
      `https://www.youtube.com/oembed?url=${encodeURIComponent(urlVideo(ID))}&format=json`
    );
  });

  test("lien invalide : LIEN_INVALIDE (400) sans appeler YouTube", async () => {
    const requete = fauxYoutube(200, { title: "X" });
    await attendreErreur(validerVideo("pas un lien", requete), "LIEN_INVALIDE", 400);
    assert.equal(requete.appels.length, 0);
  });

  test("vidéo inexistante (YouTube 404) : VIDEO_INTROUVABLE (404)", async () => {
    await attendreErreur(validerVideo(ID, fauxYoutube(404)), "VIDEO_INTROUVABLE", 404);
  });

  test("vidéo inexistante (YouTube 400) : VIDEO_INTROUVABLE (404)", async () => {
    await attendreErreur(validerVideo(ID, fauxYoutube(400)), "VIDEO_INTROUVABLE", 404);
  });

  test("vidéo privée ou intégration interdite (YouTube 401) : VIDEO_NON_INTEGRABLE (422)", async () => {
    await attendreErreur(validerVideo(ID, fauxYoutube(401)), "VIDEO_NON_INTEGRABLE", 422);
  });

  test("YouTube 403 : VIDEO_NON_INTEGRABLE (422)", async () => {
    await attendreErreur(validerVideo(ID, fauxYoutube(403)), "VIDEO_NON_INTEGRABLE", 422);
  });

  test("YouTube en panne (500) : YOUTUBE_INDISPONIBLE (503)", async () => {
    await attendreErreur(validerVideo(ID, fauxYoutube(500)), "YOUTUBE_INDISPONIBLE", 503);
  });

  test("pas de réseau / délai dépassé : YOUTUBE_INDISPONIBLE (503)", async () => {
    const sansReseau = async () => { throw new TypeError("fetch failed"); };
    await attendreErreur(validerVideo(ID, sansReseau), "YOUTUBE_INDISPONIBLE", 503);
  });

  test("réponse illisible : YOUTUBE_INDISPONIBLE (503)", async () => {
    await attendreErreur(
      validerVideo(ID, fauxYoutube(200, new SyntaxError("JSON"))),
      "YOUTUBE_INDISPONIBLE",
      503
    );
  });

  test("titre absent : titre de remplacement", async () => {
    const video = await recupererInfosVideo(ID, fauxYoutube(200, {}));
    assert.equal(video.titre, `Vidéo ${ID}`);
  });

  test("titre trop long : coupé à 255 caractères (taille de la colonne)", async () => {
    const video = await recupererInfosVideo(ID, fauxYoutube(200, { title: "a".repeat(400) }));
    assert.equal(video.titre.length, 255);
  });

  test("titre avec espaces autour : nettoyé", async () => {
    const video = await recupererInfosVideo(ID, fauxYoutube(200, { title: "  Titre  " }));
    assert.equal(video.titre, "Titre");
  });

  test("la miniature correspond à celle du frontend", () => {
    assert.equal(urlMiniature(ID), `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`);
  });
});
