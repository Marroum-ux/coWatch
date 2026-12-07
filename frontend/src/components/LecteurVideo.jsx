import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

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

// Codes d'erreur envoyés par YouTube
function messageErreur(code) {
  switch (code) {
    case 2:
      return "Identifiant de vidéo invalide.";
    case 5:
      return "Cette vidéo ne peut pas être lue dans le navigateur.";
    case 100:
      return "Vidéo introuvable : elle a été supprimée ou est privée.";
    case 101:
    case 150:
      return "Le propriétaire de cette vidéo interdit sa lecture sur d'autres sites.";
    default:
      return "Impossible de lire cette vidéo.";
  }
}

const LecteurVideo = forwardRef(function LecteurVideo(
  { videoId, onPret, onEtatChange, onErreur },
  ref
) {
  const conteneur = useRef(null);
  const lecteur = useRef(null);
  const pret = useRef(false);
  const enAttente = useRef(null); // 2.11 : vidéo reçue avant que le lecteur soit prêt
  const [aVideo, setAVideo] = useState(Boolean(videoId));
  const [erreur, setErreur] = useState("");

  // Garder les fonctions du parent à jour sans recréer le lecteur
  const rappels = useRef({ onPret, onEtatChange, onErreur });
  rappels.current = { onPret, onEtatChange, onErreur };

  // Affiche l'erreur et prévient le parent
  function signalerErreur(code) {
    const message = messageErreur(code);
    setErreur(message);
    if (rappels.current.onErreur) rappels.current.onErreur(code, message);
  }

  // Lance le chargement d'une vidéo dans le lecteur YouTube
  function lancerChargement(id, debut, lire) {
    try {
      lecteur.current[lire ? "loadVideoById" : "cueVideoById"]({
        videoId: id,
        startSeconds: debut,
      });
    } catch {
      signalerErreur(2);
    }
  }

  // YouTube rejette parfois un identifiant invalide en dehors de onError
  // ("Uncaught (in promise) Error: Invalid video id") : on l'attrape ici
  useEffect(() => {
    function surRejet(event) {
      const texte = String(event.reason?.message || event.reason || "");
      if (texte.includes("Invalid video id")) {
        event.preventDefault();
        signalerErreur(2);
      }
    }
    window.addEventListener("unhandledrejection", surRejet);
    return () => window.removeEventListener("unhandledrejection", surRejet);
  }, []);

  // Création du lecteur (une seule fois)
  useEffect(() => {
    let annule = false;
    const element = conteneur.current;

    chargerApiYouTube().then((YT) => {
      if (annule) return;
      const cible = document.createElement("div");
      element.appendChild(cible);

      const options = {
        width: "100%",
        height: "100%",
        playerVars: {
          rel: 0,
          playsinline: 1,
          controls: 0,   // 2.7 : pas de contrôles YouTube, on utilise nos boutons
          disablekb: 1,  // 2.7 : pas de raccourcis clavier YouTube
        },
        events: {
          onReady: () => {
            pret.current = true;

            // 2.11 : charger la vidéo reçue pendant que le lecteur démarrait
            if (enAttente.current) {
              const { id, debut, lire } = enAttente.current;
              enAttente.current = null;
              lancerChargement(id, debut, lire);
            }

            if (rappels.current.onPret) rappels.current.onPret();
          },
          onStateChange: (e) => {
            if (rappels.current.onEtatChange) rappels.current.onEtatChange(e.data);
          },
          onError: (e) => signalerErreur(e.data),
        },
      };

      // N'ajouter videoId que s'il existe (sinon YouTube lit "undefined")
      if (videoId) options.videoId = videoId;

      try {
        lecteur.current = new YT.Player(cible, options);
      } catch {
        signalerErreur(2);
      }
    });

    return () => {
      annule = true;
      pret.current = false;
      enAttente.current = null;
      if (lecteur.current) lecteur.current.destroy();
      lecteur.current = null;
      if (element) element.innerHTML = "";
    };
    // Le lecteur YouTube ne doit être créé qu'une seule fois : pas de dépendances
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    // lire = false : la vidéo est préparée sans démarrer (salon en pause)
    charger: (id, debut = 0, lire = true) => {
      setErreur("");
      setAVideo(true);

      // 2.11 : lecteur pas encore prêt → on garde la vidéo en attente
      if (!pret.current || !lecteur.current) {
        enAttente.current = { id, debut, lire };
        return;
      }

      lancerChargement(id, debut, lire);
    },
    position: () => appeler("getCurrentTime") ?? 0,
    duree: () => appeler("getDuration") ?? 0,
  }));

  return (
    <div className="relative w-full h-full">
      <div ref={conteneur} className="w-full h-full" />

      {/* 2.7 : couche transparente qui bloque les clics directs sur la vidéo */}
      <div className="absolute inset-0" />

      {!aVideo && !erreur && (
        <div className="absolute inset-0 flex items-center justify-center bg-black text-gray-500">
          Aucune vidéo pour le moment
        </div>
      )}

      {erreur && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/80 text-red-400 p-4 text-center">
          {erreur}
        </div>
      )}
    </div>
  );
});

export default LecteurVideo;