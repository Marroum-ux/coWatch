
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

## 2. Contrôler la vidéo (F02)

- **Événement :** `video:commande`
- **Sens :** client → serveur
- **Rôle :** transmettre une action sur la vidéo.
- **Données prévues :** type d'action et position.
- **Autorisation :** créateur du salon uniquement.

Actions prévues :

- `charger`
- `lecture`
- `pause`
- `deplacement`

## 3. Synchroniser la vidéo (F02)

- **Événement :** `video:etat`
- **Sens :** serveur → clients du salon
- **Rôle :** transmettre l'état de lecture de la vidéo
  afin que les participants restent synchronisés.
- **Données prévues :** état de lecture et position actuelle.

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

## Organisation du code F03

### Backend

- `socket/salonHandler.js` : validation, gestion des rooms,
  liste des participants et notifications.
- `socket/chatHandler.js` : validation et diffusion des messages.

### Frontend

- `components/Chat.jsx` : interface de messagerie.
- `components/Participants.jsx` : liste des participants.
- `components/EspaceSalon.jsx` : gestion de la connexion
  Socket.IO, des événements et des états React.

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
- F03 : implémentée, intégrée avec F01 et testée.
- F02, F04 et F05 : contrats à compléter ou à confirmer
  par les membres responsables.
