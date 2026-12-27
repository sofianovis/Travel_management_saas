import { useTranslations } from "use-intl";
import type { Pilgrim, UmrahStay } from "@/lib/api/types";
import { isolatedDay } from "@/lib/format";
import { useStayCity } from "@/lib/i18n/use-stay-city";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { roomCounts, roomingOf, type ListOptions } from "@/lib/umrah/lists";
import { stayEnd } from "@/lib/umrah/offer";
import { CELL, CENTER, HEAD, TABLE, type SheetProps } from "../parts";
import { ListPage, Summary, Traveller } from "./ListPage";

/** For the reception of each hotel, on pages of its own: who sleeps in which room. */
export function HotelLists({ options, ...sheet }: SheetProps & { options: ListOptions }) {
  return sheet.pkg.stays
    .filter((stay) => options.stayId === null || stay.id === options.stayId)
    .map((stay) => <HotelList key={stay.id} stay={stay} passports={options.passports} {...sheet} />);
}

function HotelList({ stay, passports, ...sheet }: SheetProps & { stay: UmrahStay; passports: boolean }) {
  const t = useTranslations("print.umrah.list.hotels");
  const list = useTranslations("print.umrah.list");
  const print = useTranslations("print.umrah");
  const umrah = useTranslations("umrah");
  const labels = useTranslations("labels");
  const stored = useStoredLabels();
  const cityOf = useStayCity();
  const { rooms, waiting } = roomingOf(sheet.pkg, stay.id);
  const end = stayEnd({ arrival: stay.arrival ?? "", nights: stay.nights });

  const heads = [t("number"), t("roomType"), print("manifest.index"), print("name"), ...(passports ? [print("nationality"), print("passport")] : [])];
  // Counted from room to room, to check the total at a glance.
  const before = rooms.map((_, i) => rooms.slice(0, i).reduce((sum, { people }) => sum + people.length, 0));
  const person = (p: Pilgrim, index: number) => (
    <>
      <td style={CENTER}>{index + 1}</td>
      <td style={CELL}>
        <Traveller person={p} />
      </td>
      {passports && (
        <>
          <td style={CENTER}>{stored.nationality(p.nationality) ?? "—"}</td>
          <td style={CENTER}>
            <bdi>{p.passport ?? "—"}</bdi>
          </td>
        </>
      )}
    </>
  );

  return (
    <ListPage
      {...sheet}
      title={t("title")}
      details={
        <>
          <p style={{ margin: "0 0 6px", fontSize: 16, fontWeight: "bold" }}>
            {stay.hotel && (
              <>
                <bdi>{stay.hotel}</bdi> ·{" "}
              </>
            )}
            {cityOf(stay)}
          </p>
          <Summary
            parts={[
              stay.arrival && (end ? print("stayDates", { from: isolatedDay(stay.arrival), to: isolatedDay(end) }) : isolatedDay(stay.arrival)),
              stay.nights && umrah("nights", { count: stay.nights }),
              stay.meals && labels(`stayMeals.${stay.meals}`),
            ]}
          />
          <Summary
            parts={[
              list("people", { count: sheet.pkg.pilgrims.length }),
              t("rooms", { count: rooms.length }),
              ...roomCounts(rooms).map(({ roomType, count }) => t("type", { type: labels(`roomType.${roomType}`), count })),
            ]}
          />
        </>
      }
    >
      <table style={TABLE}>
        <thead>
          <tr>
            {heads.map((head) => (
              <th key={head} style={HEAD}>
                {head}
              </th>
            ))}
          </tr>
        </thead>
        {rooms.map(({ room, people }, i) => (
          // A room is never cut between two pages.
          <tbody key={room.id} style={{ breakInside: "avoid", borderTop: "2px solid #111" }}>
            {people.map((p, place) => (
              <tr key={p.id}>
                {place === 0 && (
                  <>
                    {/* The hotel's own number only: ours means nothing there. Empty, the reception writes it. */}
                    <td rowSpan={people.length} style={{ ...CENTER, width: 80, fontSize: 16, fontWeight: "bold" }}>
                      <bdi>{room.number}</bdi>
                    </td>
                    <td rowSpan={people.length} style={{ ...CENTER, width: 80 }}>
                      {labels(`roomType.${room.roomType}`)}
                    </td>
                  </>
                )}
                {person(p, before[i] + place)}
              </tr>
            ))}
          </tbody>
        ))}
        {waiting.length > 0 && (
          <tbody style={{ borderTop: "2px solid #111" }}>
            {waiting.map((p, place) => (
              <tr key={p.id} style={{ breakInside: "avoid" }}>
                <td colSpan={2} style={CENTER}>
                  {t("waiting")}
                </td>
                {person(p, sheet.pkg.pilgrims.length - waiting.length + place)}
              </tr>
            ))}
          </tbody>
        )}
      </table>
    </ListPage>
  );
}
