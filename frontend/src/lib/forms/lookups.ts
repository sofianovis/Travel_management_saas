import { z } from "zod";
import { requiredText } from "./fields";

/** Platform reference lists (POST /lookups/...): a name, and a code or a city. The API's rules are in lookup.dto.ts. */
const entry = (name: string, max: number, detail: z.ZodType<string, string>) => z.object({ name: requiredText(name, { max }), detail });

/** Codes are typed in any case; the API stores capitals. */
const code = (pattern: RegExp, message: string) => z.string().trim().regex(pattern, message);

export const airlineSchema = entry("اسم شركة الطيران", 120, code(/^[A-Z0-9]{2,3}$/i, "رمز شركة الطيران يتكون من حرفين أو ثلاثة (مثل AH)"));
export const hotelSchema = entry("اسم الفندق", 160, requiredText("المدينة", { max: 80 }));
export const airportSchema = entry("اسم المطار", 160, code(/^[A-Z]{3,4}$/i, "رمز المطار يتكون من 3 أو 4 أحرف (مثل ALG)"));

export type LookupSchema = typeof airlineSchema;
