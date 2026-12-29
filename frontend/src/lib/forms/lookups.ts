import { z } from "zod";
import { tr } from "@/lib/i18n/browser";
import { requiredText, type FieldLabel } from "./fields";

/** Platform reference lists (POST /lookups/...): a name, and a code or a city. The API's rules are in lookup.dto.ts. */
const entry = (name: FieldLabel, max: number, detail: z.ZodType<string, string>) => z.object({ name: requiredText(name, { max }), detail });

/** Codes are typed in any case; the API stores capitals. */
const code = (pattern: RegExp, message: () => string) => z.string().trim().regex(pattern, { error: message });

export const airlineSchema = entry(
  () => tr("platform.rules.airlineName"),
  120,
  code(/^[A-Z0-9]{2,3}$/i, () => tr("platform.rules.airlineCode")),
);
export const hotelSchema = entry(
  () => tr("platform.rules.hotelName"),
  160,
  requiredText(() => tr("platform.rules.city"), { max: 80 }),
);
export const airportSchema = entry(
  () => tr("platform.rules.airportName"),
  160,
  code(/^[A-Z]{3,4}$/i, () => tr("platform.rules.airportCode")),
);

export type LookupSchema = typeof airlineSchema;
