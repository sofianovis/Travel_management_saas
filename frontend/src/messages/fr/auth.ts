import type ar from "../ar/auth";
import type { Translation } from "../types";

export default {
  email: "Adresse e-mail",
  password: "Mot de passe",
  login: {
    title: "Plateforme Elnouzalaa",
    subtitle: "Bon retour ! Connectez-vous pour gérer votre agence",
    newAgency: "Nouvelle agence ? <link>Inscrivez-la maintenant</link>",
    forgotten: "Mot de passe oublié ? Demandez à l’administrateur de votre agence de le réinitialiser depuis la page Paramètres.",
    submit: "Se connecter",
    submitting: "Connexion…",
    wrongCredentials: "Adresse e-mail ou mot de passe incorrect",
    failed: "La connexion a échoué",
  },
  register: {
    title: "Rejoignez Elnouzalaa",
    subtitle: "Créez gratuitement le compte de votre agence et organisez votre activité",
    haveAccount: "Vous avez déjà un compte ? <link>Se connecter</link>",
    agencyName: "Nom de l’agence",
    agencyPlaceholder: "Agence de voyages et de tourisme…",
    subdomain: "Sous-domaine (adresse de votre espace)",
    subdomainHelp: "Lettres latines minuscules, chiffres et tiret (-), de 3 à 63 caractères.",
    subdomainInvalid: "Le sous-domaine doit comporter de 3 à 63 lettres latines minuscules, chiffres ou tirets (-)",
    subdomainReserved: "Ce sous-domaine est réservé",
    adminName: "Nom de l’administrateur",
    adminPlaceholder: "Nom et prénom",
    passwordHelp: "8 caractères au minimum.",
    submit: "Créer le compte et commencer",
    submitting: "Création du compte…",
    failed: "Une erreur est survenue pendant l’inscription",
  },
} satisfies Translation<typeof ar>;
