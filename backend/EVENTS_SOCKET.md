# Événements Socket.IO – coWatch

Ce document présente les événements Socket.IO permettant
aux utilisateurs d'un même salon de communiquer en temps réel.

## Architecture commune

Chaque salon utilise une room Socket.IO unique :

`salon:${salonId}`

Chaque participant est identifié par :

- `salonId` : identifiant du salon.
- `idParticipant` : identifiant unique du participant.
- `pseudonyme` : pseudonyme enregistré dans la base de données.
- `estCreateur` : indique si le participant est le créateur.

L'identité du participant est vérifiée par le serveur avant
son entrée dans la room.

Les noms des événements sont centralisés dans :

- `backend/socket/evenements.js`
- `frontend/src/services/evenements.js`

## 1. Rejoindre un salon (F01)

- **Événement :** `salon:rejoindre`
- **Sens :** client → serveur
- **Rôle :** rejoindre la room Socket.IO après validation
  du salon et du participant.

### Données envoyées

```js
{
  salonId,
  idParticipant
}
```

### Réponse en cas de succès

```js
{
  ok: true,
  participant: {
    idParticipant,
    pseudonyme,
    estCreateur
  }
}
```

### Réponse en cas d'erreur

```js
{
  ok: false,
  erreur
}
```

Un seul gestionnaire écoute cet événement :
`backend/socket/salonHandler.js`.

Après la réponse `ok: true`, si une vidéo est en cours dans
le salon, le serveur envoie aussi `video:etat` au participant
qui arrive (F02, carte 2.11), pour qu'il démarre à la bonne position.

## 2. Contrôler la vidéo (F02)

- **Événement :** `video:commande`
- **Sens :** client → serveur
- **Rôle :** transmettre une action sur la vidéo.
- **Autorisation :** créateur du salon uniquement
  (vérifié avec `estCreateur(socket)` de `socket/io.js`).

### Actions

Les actions sont centralisées dans `ACTIONS_VIDEO` (`evenements.js`).

| Action | Rôle | Données envoyées |
|---|---|---|
| `charger` | lancer une vidéo de la playlist | `{ action, idElement }` |
| `lecture` | reprendre la lecture | `{ action, position }` |
| `pause` | mettre en pause | `{ action, position }` |
| `deplacement` | changer de position | `{ action, position }` |

- `idElement` : identifiant de la vidéo dans la playlist
  (`element_playlist.id_element`).
- `position` : position en secondes (nombre ≥ 0).

### Exemples

```js
{ action: "charger", idElement: 1 }
{ action: "pause", position: 125.4 }
```

### Accusé de réception

```js
{ ok: true }
```

En cas d'erreur :

```js
{ ok: false, erreur }
```

Erreurs possibles :

- `PAS_DANS_SALON` : le socket n'a pas fait `salon:rejoindre`.
- `NON_CREATEUR` : l'émetteur n'est pas le créateur du salon.
- `COMMANDE_INVALIDE` : action inconnue, `idElement` ou `position`
  incorrect, ou aucune vidéo chargée.
- `VIDEO_INTROUVABLE` : la vidéo n'est pas dans la playlist du salon.
- `ERREUR_SERVEUR` : erreur interne.

### Historique (F05)

À l'action `charger` uniquement, le serveur appelle
`ajouterHistorique(salonId, idYoutube)`.
Une erreur d'historique ne bloque jamais la lecture.

## 3. Synchroniser la vidéo (F02)

- **Événement :** `video:etat`
- **Sens :** serveur → clients du salon
- **Rôle :** transmettre l'état de lecture de la vidéo
  afin que les participants restent synchronisés.

### Données reçues

```js
{
  idElement,
  idYoutube,
  titre,
  position,
  enLecture
}
```

- `position` : position en secondes, calculée par le serveur
  au moment de l'envoi :
  `position + (maintenant − dernière mise à jour)` si la vidéo joue.
- `enLecture` : `true` en lecture, `false` en pause.

### Destinataires

- `charger` : tout le salon, créateur compris.
- `lecture`, `pause`, `deplacement` : les autres participants
  (le créateur applique l'action directement chez lui).
- Arrivée d'un participant : seulement celui qui arrive.

### Côté client

- Nouvelle vidéo : chargement à la position reçue,
  en lecture ou en pause selon `enLecture`.
- Même vidéo : recalage seulement si l'écart dépasse 1,5 s.
- Toutes les 2 s, chez les invités : recalage automatique
  si l'écart avec la position attendue dépasse 1,5 s.
- Si le navigateur bloque la lecture automatique, un bouton
  « Rejoindre la lecture » est affiché.

L'état est gardé en mémoire par le serveur (pas en base de données).

## 4. Envoyer un message (F03)

- **Événement :** `chat:envoyer`
- **Sens :** client → serveur
- **Rôle :** envoyer un message aux participants du même salon.

### Données envoyées

```js
{
  message
}
```

Le pseudonyme et l'identifiant du participant sont récupérés
depuis les informations validées par le serveur.

Conditions :

- Le participant doit appartenir à la room du salon.
- Le message ne doit pas être vide.
- La longueur maximale est de 500 caractères.

### Accusé de réception

```js
{ ok: true }
```

En cas d'erreur :

```js
{ ok: false, erreur }
```

## 5. Recevoir un message (F03)

- **Événement :** `chat:message`
- **Sens :** serveur → clients du salon
- **Rôle :** diffuser un message à tous les participants
  connectés au même salon, y compris son auteur.

### Données reçues

```js
{
  salonId,
  idParticipant,
  pseudonyme,
  message,
  date
}
```

La date est générée par le serveur au format ISO 8601.

Les messages ne sont pas enregistrés dans la base de données.

## 6. Liste des participants (F03)

- **Événement :** `salon:participants`
- **Sens :** serveur → clients du salon
- **Rôle :** actualiser la liste des participants connectés.

### Données reçues

```js
[
  {
    idParticipant,
    pseudonyme,
    estCreateur
  }
]
```

La liste est actualisée automatiquement lors des arrivées,
des départs et des changements de salon.

Un participant connecté avec plusieurs sockets n'apparaît
qu'une seule fois dans la liste.

## 7. Arrivée d'un participant (F03)

- **Événement :** `participant:connecte`
- **Sens :** serveur → autres clients du salon
- **Rôle :** notifier l'arrivée d'un participant.

### Données reçues

```js
{
  idParticipant,
  pseudonyme,
  estCreateur
}
```

## 8. Départ d'un participant (F03)

- **Événement :** `participant:deconnecte`
- **Sens :** serveur → clients restants du salon
- **Rôle :** notifier le départ d'un participant.

### Données reçues

```js
{
  idParticipant,
  pseudonyme,
  estCreateur
}
```

La notification est envoyée lorsque le participant
n'est plus connecté au salon.

## 9. Mettre à jour la playlist (F04)

- **Événement :** `playlist:modifiee`
- **Sens :** serveur → clients du salon
- **Rôle :** informer les participants qu'une modification
  de la playlist a été effectuée.
- **Données prévues :** nouvelle liste de vidéos.

## 10. Mettre à jour l'historique (F05)

- **Événement :** `historique:ajoute`
- **Sens :** serveur → clients du salon
- **Rôle prévu :** informer les participants de l'ajout
  d'une vidéo à l'historique du salon.

## Organisation du code F02

### Backend

- `socket/videoHandler.js` : réception de `video:commande`,
  vérifications, état de la vidéo de chaque salon (en mémoire),
  diffusion de `video:etat` et appel de l'historique.
- `socket/salonHandler.js` : envoi de `video:etat`
  au participant qui arrive.

### Frontend

- `components/LecteurVideo.jsx` : lecteur YouTube (API IFrame),
  gestion des erreurs, fonctions `lire`, `pause`, `allerA`,
  `charger`, `position`, `duree`.
- `components/ControlesVideo.jsx` : boutons Lecture et Pause,
  barre de progression (désactivés pour les non-créateurs).
- `components/EspaceSalon.jsx` : envoi des commandes,
  réception de `video:etat` et synchronisation.

## Règles d'intégration

- Utiliser la room commune `salon:${salonId}`.
- Utiliser `salonId` et `idParticipant`.
- Ne pas faire confiance au pseudonyme envoyé directement
  par le client lors des échanges Socket.IO.
- Ne pas créer un deuxième gestionnaire `salon:rejoindre`.
- Utiliser les constantes définies dans `evenements.js`.
- Isoler les communications entre les différents salons.

## État d'avancement

- F01 : implémentée et testée.
- F02 : implémentée et testée (Chrome, Chrome navigation privée, Edge).
  Reste : lancement depuis le bouton « Lancer » de la playlist (F04).
- F03 : implémentée, intégrée avec F01 et testée.
- F04 et F05 : contrats à compléter ou à confirmer
  par les membres responsables.