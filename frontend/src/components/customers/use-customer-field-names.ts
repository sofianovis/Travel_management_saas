import { useTranslations } from "use-intl";
import type { CustomerType, Gender, MeningitisType } from "@/lib/api/types";
import type { FieldNames } from "@/lib/saving/save";

/** The customer's fields as the form calls them, for the question about a colleague's change. */
export function useCustomerFieldNames(): FieldNames {
  const form = useTranslations("customers.form");
  const files = useTranslations("customers.files");
  const labels = useTranslations("labels");
  return {
    type: { label: form("type"), text: (value) => labels(`customerType.${value as CustomerType}`) },
    firstName: form("firstName"),
    lastName: form("lastName"),
    firstNameLatin: form("firstNameLatin"),
    lastNameLatin: form("lastNameLatin"),
    gender: { label: form("gender"), text: (value) => labels(`gender.${value as Gender}`) },
    phone: form("phone"),
    whatsapp: form("whatsapp"),
    email: form("email"),
    address: form("address"),
    commune: form("commune"),
    wilaya: form("wilaya"),
    dateOfBirth: form("birthDate"),
    placeOfBirth: form("birthPlace"),
    nationality: form("nationality"),
    nin: form("nin"),
    passport: form("passport"),
    passportIssue: form("passportIssue"),
    passportExpiry: form("passportExpiry"),
    passportRenewing: { label: form("renewing"), text: null },
    passportExpected: form("passportExpected"),
    notes: form("notes"),
    tags: { label: form("tags"), text: null },
    followUps: { label: form("tabs.notes"), text: null },
    fatherName: form("fatherName"),
    fatherNameLatin: form("fatherNameLatin"),
    grandfatherName: form("grandfatherName"),
    grandfatherNameLatin: form("grandfatherNameLatin"),
    profession: form("profession"),
    contactName: form("contactName"),
    contactPhone: form("contactPhone"),
    meningitisDate: form("meningitisDate"),
    meningitisType: { label: form("meningitisType"), text: (value) => labels(`meningitisType.${value as MeningitisType}`) },
    mahramName: form("mahram"),
    mahramRelation: form("mahramRelation"),
    bloodType: form("blood"),
    healthIssues: form("healthIssues"),
    photoFileId: { label: files("photo"), text: null },
    passportFileId: { label: files("passport"), text: null },
    meningitisFileId: { label: files("vaccine"), text: null },
  };
}
