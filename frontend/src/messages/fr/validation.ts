import type ar from "../ar/validation";
import type { Translation } from "../types";

// The field's name comes first with a colon, so its gender never matters.
export default {
  required: "{label} : champ obligatoire",
  lengthBetween: "{label} : entre {min} et {max} caractères",
  tooLong: "Texte trop long ({max} caractères au maximum)",
  emailRequired: "L’adresse e-mail est obligatoire",
  emailInvalid: "Adresse e-mail non valide",
  passwordRequired: "Le mot de passe est obligatoire",
  passwordTooShort: "Le mot de passe doit comporter au moins {min} caractères",
  phoneRequired: "Le numéro de téléphone est obligatoire",
  phoneInvalid: "Numéro de téléphone non valide",
  dateInvalid: "Date incomplète ou non valide",
  dateYears: "L’année doit être comprise entre 1900 et 2100",
  dateFuture: "Cette date n’est pas encore passée",
  notNumber: "{label} : saisissez un nombre",
  negative: "{label} : ne peut pas être négatif",
  notPositive: "{label} : doit être supérieur à zéro",
  tooLarge: "{label} : montant trop élevé",
  twoDecimals: "{label} : deux chiffres après la virgule au maximum",
} satisfies Translation<typeof ar>;
