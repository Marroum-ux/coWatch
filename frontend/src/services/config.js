export const URL_SERVEUR =
  import.meta.env.VITE_URL_SERVEUR ||
  `${window.location.protocol}//${window.location.hostname}:3000`;

export const URL_API = `${URL_SERVEUR}/api`;
