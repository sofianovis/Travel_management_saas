import type ar from "../ar/dashboard";
import type { Translation } from "../types";

export default {
  subtitle: "Vue d’ensemble de l’activité de votre agence.",
  ownMoney: "Les encaissements, le graphique et les dernières opérations ne montrent que ce que vous avez saisi.",
  period: "Période",
  periods: {
    all: "Tout",
    month: "Ce mois-ci",
    week: "Cette semaine",
    today: "Aujourd’hui",
  },
  newPayment: "Nouveau paiement",
  collected: "Encaissements ({period})",
  debts: "Reste à payer par les clients (tout)",
  customers: "Clients ({period})",
  pilgrims: "Pèlerins ({period})",
  loadFailed: "Impossible de charger les données.",
  chart: {
    title: "Encaissements des 7 derniers jours",
    empty: "Aucune donnée.",
  },
  target: {
    label: "Objectif de ventes",
    title: "Objectif de ventes (ce mois)",
    percent: "Part atteinte : ",
    reached: "Atteint : <b>{amount}</b>",
    goal: "Objectif : {amount}",
  },
  tasks: {
    title: "Tâches rapides",
    empty: "Aucune tâche. Ajoutez la première.",
    placeholder: "Ajouter une tâche…",
    label: "Nouvelle tâche",
    add: "Ajouter la tâche",
    remove: "Supprimer la tâche : {text}",
  },
  departures: {
    title: "Prochains départs",
    empty: "Aucun départ programmé prochainement.",
    seats: "{booked, number} places sur {capacity, number}",
  },
  due: {
    title: "Paiements à suivre",
    empty: "Aucun paiement en retard ni attendu dans les 7 jours.",
    late: "En retard",
    soon: "Dans les 7 jours",
    bookings: "{count, plural, one {# réservation} other {# réservations}}",
    since: "En retard depuis le {date}",
    before: "Au plus tard le {date}",
  },
  topDebts: {
    title: "Reste à payer par les clients",
    empty: "Rien ne reste à payer.",
    more: "Tous les restes à payer",
  },
  topCustomers: {
    title: "Meilleurs clients",
    empty: "Aucun paiement pour l’instant.",
  },
  recent: {
    title: "Dernières opérations",
    empty: "Aucune opération enregistrée pour l’instant.",
    income: "Encaissement",
    expense: "Décaissement",
    more: "Toutes les opérations",
  },
  expiry: {
    licence: {
      soon: "La licence de l’agence prend fin le <day>{date}</day>, dans {days, plural, one {# jour} other {# jours}}.",
      today: "La licence de l’agence prend fin aujourd’hui (<day>{date}</day>).",
      ended: "La licence de l’agence a pris fin le <day>{date}</day>.",
    },
    insurance: {
      soon: "L’assurance de l’agence prend fin le <day>{date}</day>, dans {days, plural, one {# jour} other {# jours}}.",
      today: "L’assurance de l’agence prend fin aujourd’hui (<day>{date}</day>).",
      ended: "L’assurance de l’agence a pris fin le <day>{date}</day>.",
    },
    help: "Après le renouvellement, saisissez la nouvelle date dans les paramètres pour faire disparaître ce message.",
    action: "Mettre à jour la date",
  },
} satisfies Translation<typeof ar>;
