import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

// Charge le script YouTube une seule fois
function chargerApiYouTube() {
  return new Promise((resolve) => {
    if (window.YT && window.YT.Player) return resolve(window.YT);
    const ancien = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (ancien) ancien();
      resolve(window.YT);
    };
    if (!document.getElementById("yt-api")) {
      const script = document.createElement("script");
      script.id = "yt-api";
      script.src = "https://www.youtube.com/iframe_api";
      document.body.appendChild(script);
    }
  });
}

const LecteurVideo = forwardRef(function LecteurVideo(
  { videoId, onPret, onEtatChange },
  ref
) {
  const conteneur = useRef(null);
  const lecteur = useRef(null);
  const pret = useRef(false);

  // Garder les fonctions du parent à jour sans recréer le lecteur
  const rappels = useRef({ onPret, onEtatChange });
  rappels.current = { onPret, onEtatChange };

  // Création du lecteur (une seule fois)
  useEffect(() => {
    let annule = false;

    chargerApiYouTube().then((YT) => {
      if (annule) return;
      const cible = document.createElement("div");
      conteneur.current.appendChild(cible);

      lecteur.current = new YT.Player(cible, {
        width: "100%",
        height: "100%",
        videoId: videoId || undefined,
        playerVars: { rel: 0, playsinline: 1 },
        events: {
          onReady: () => {
            pret.current = true;
            if (rappels.current.onPret) rappels.current.onPret();
          },
          onStateChange: (e) => {
            if (rappels.current.onEtatChange) rappels.current.onEtatChange(e.data);
          },
        },
      });
    });

    return () => {
      annule = true;
      pret.current = false;
      if (lecteur.current) lecteur.current.destroy();
      lecteur.current = null;
      if (conteneur.current) conteneur.current.innerHTML = "";
    };
  }, []);

  // Appelle une fonction du lecteur seulement s'il est prêt
  function appeler(nom, ...args) {
    if (!pret.current || !lecteur.current) return undefined;
    return lecteur.current[nom](...args);
  }

  // Fonctions utilisables par le salon
  useImperativeHandle(ref, () => ({
    lire: () => appeler("playVideo"),
    pause: () => appeler("pauseVideo"),
    allerA: (secondes) => appeler("seekTo", secondes, true),
    charger: (id, debut = 0) =>
      appeler("loadVideoById", { videoId: id, startSeconds: debut }),
    position: () => appeler("getCurrentTime") ?? 0,
  }));

  return <div ref={conteneur} className="w-full h-full" />;
});

export default LecteurVideo;