import type ar from "../ar/common";
import type { Translation } from "../types";

export default {
  appName: "Elnouzalaa",
  defaultTitle: "Elnouzalaa - Tableau de bord de l’agence de voyages",
  description: "Logiciel de gestion pour agences de voyages et de tourisme - Elnouzalaa SaaS",
  titles: { package: "Programme Omra", lookups: "Données de référence", login: "Connexion", register: "Inscrire une agence" },
  money: "{amount} DA",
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
