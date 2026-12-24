import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { Gender, Pilgrim, UmrahBooking } from "@/lib/api/types";
import { GENDERS } from "@/lib/api/values";
import { isolated } from "@/lib/format";
import { useOptions } from "@/lib/i18n/use-options";
import { lacksSex, type AgeRule } from "@/lib/umrah/rooms";
import { cn } from "cn";
import { PersonRow } from "./PersonRow";

/** Those without a room in this hotel, by booking. Those whose sex is not on file come first: they cannot be placed. */
export function WaitingList({
  waiting,
  bookings,
  rule,
  ticked,
  onTick,
  onMove,
  onSex,
}: {
  waiting: readonly Pilgrim[];
  bookings: readonly UmrahBooking[];
  rule: AgeRule;
  ticked: ReadonlySet<string>;
  /** Ticks these people, or takes their ticks off. */
  onTick: (pilgrims: readonly Pilgrim[], on: boolean) => void;
  onMove: (pilgrim: Pilgrim) => void;
  onSex: (pilgrim: Pilgrim, gender: Gender) => void;
}) {
  const t = useTranslations("umrah.rooms");
  const options = useOptions();
  const unknown = waiting.filter((p) => lacksSex(p, rule));
  const groups = bookings
    .map((booking) => ({ booking, people: waiting.filter((p) => p.bookingId === booking.id && !unknown.includes(p)) }))
    .filter(({ people }) => people.length > 0);

  return (
    // On a computer it stays beside the rooms, above the bar of those ticked.
    <section
      aria-label={t("waiting", { count: waiting.length })}
      className="space-y-4 rounded-xl border bg-muted/30 p-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:overflow-y-auto"
    >
      <h2 className="text-sm font-bold">{t("waiting", { count: waiting.length })}</h2>
      {unknown.length > 0 && (
        <div className="space-y-2 rounded-lg border border-orange-200 bg-orange-50 p-3">
          <p className="text-xs font-bold text-orange-700">{t("sexFirst")}</p>
          <ul className="space-y-2">
            {unknown.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-medium text-gray-800">{p.name}</span>
                <span className="flex gap-1" role="group" aria-label={t("sexOf", { name: p.name })}>
                  {options("gender", GENDERS).map(({ value, label }) => (
                    <Button key={value} variant="outline" size="sm" onClick={() => onSex(p, value)} className="max-md:h-11">
                      {label}
                    </Button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {groups.map(({ booking, people }) => {
        const count = people.filter((p) => ticked.has(p.id)).length;
        const all = count === people.length;
        const alone = people.length === 1;
        return (
          <div key={booking.id}>
            {/* Someone who paid for themselves is named once. */}
            {!(alone && people[0].customerId === booking.customerId) && (
              <label className={cn("flex items-center gap-3 text-xs text-muted-foreground", !alone && "min-h-11 cursor-pointer border-b md:min-h-9")}>
                {!alone && (
                  <Checkbox
                    checked={all ? true : count > 0 ? "indeterminate" : false}
                    onCheckedChange={() => onTick(people, !all)}
                    aria-label={t("tickBooking", { reference: booking.reference })}
                  />
                )}
                <span>{t("booking", { reference: isolated(booking.reference), name: isolated(booking.customer.name) })}</span>
              </label>
            )}
            <ul className={alone ? undefined : "ps-4"}>
              {people.map((p) => (
                <PersonRow
                  key={p.id}
                  pilgrim={p}
                  rule={rule}
                  ticked={ticked.has(p.id)}
                  onTick={() => onTick([p], !ticked.has(p.id))}
                  onMove={() => onMove(p)}
                />
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
