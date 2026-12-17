import type ar from "../ar/common";
import type { Translation } from "../types";

export default {
  appName: "Elnouzalaa",
  defaultTitle: "Elnouzalaa - Tableau de bord de l’agence de voyages",
  description: "Logiciel de gestion pour agences de voyages et de tourisme - Elnouzalaa SaaS",
  titles: { package: "Programme Omra", lookups: "Données de référence", login: "Connexion", register: "Inscrire une agence" },
  money: "{amount} DA",
  comma: ", ",
  percent: "{value} %",
  close: "Fermer",
  cancel: "Annuler",
  back: "Retour",
  delete: "Supprimer",
  edit: "Modifier",
  change: "Changer",
  remove: "Retirer",
  saveChanges: "Enregistrer",
  all: "Tout",
  noPhone: "Sans téléphone",
  sort: {
    label: "Trier par",
    default: "Ordre par défaut",
    ascending: "Croissant",
    descending: "Décroissant",
  },
  files: {
    uploading: "Envoi du fichier…",
    uploadFailed: "L’envoi du fichier a échoué. Réessayez.",
    loading: "{name} (chargement)",
    openFailed: "Impossible d’ouvrir le fichier",
    tooLarge: "Le fichier dépasse 5 Mo",
    imageFailed: "Impossible de traiter l’image",
    notImage: "Ce fichier n’est pas une image valide",
  },
  print: {
    popup: "Autorisez les fenêtres contextuelles (pop-ups) pour imprimer ou exporter le document",
    failed: "Une erreur est survenue pendant la création du PDF",
  },
  customerPicker: {
    placeholder: "Tapez un nom ou un téléphone…",
    matches: "Clients correspondants",
    hint: "Choisissez un client dans la liste pour lier la réservation à sa fiche, ou gardez le nom saisi.",
    linked: "La réservation est liée à la fiche de ce client.",
  },
  errors: {
    failed: "L’opération a échoué",
    unreachable: "Impossible de joindre le serveur. Vérifiez la connexion, puis réessayez.",
    loading: "Impossible de charger les données",
  },
  pagination: {
    label: "Navigation entre les pages",
    range: "<b>{first}</b>–<b>{last}</b> sur <b>{total}</b>",
    previous: "Page précédente",
    next: "Page suivante",
    page: "Page {page}",
  },
} satisfies Translation<typeof ar>;
