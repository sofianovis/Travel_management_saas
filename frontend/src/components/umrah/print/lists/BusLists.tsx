import { useTranslations } from "use-intl";
import { isolated } from "@/lib/format";
import { guidePhones } from "@/lib/umrah/badges";
import { busesOf, phoneOf } from "@/lib/umrah/lists";
import { CELL, CENTER, HEAD, TABLE, type SheetProps } from "../parts";
import { ListPage, PhoneNumber, Summary, Traveller } from "./ListPage";

/** Hotel, Haram, visits, airport: the group is called several times a day. */
const ROLL_CALLS = 6;

/** For the guide, on pages of its own for each bus: who gets on, their phone, and boxes for the roll calls. */
export function BusLists(sheet: SheetProps) {
  const t = useTranslations("print.umrah.list.buses");
  const list = useTranslations("print.umrah.list");
  const print = useTranslations("print.umrah");
  const { pkg } = sheet;
  const buses = busesOf(pkg.pilgrims);
  return buses.map(({ bus, people }) => (
    <ListPage
      key={bus ?? ""}
      {...sheet}
      // A small group has one bus, that nobody numbers.
      title={bus ? t("title", { number: isolated(bus) }) : t(buses.length > 1 ? "without" : "whole")}
      details={
        <>
          <Summary
            parts={[
              list("people", { count: people.length }),
              pkg.guideName && (
                <>
                  {print("badge.guide")} <bdi>{pkg.guideName}</bdi>
                </>
              ),
              ...guidePhones(pkg).map(({ number }) => (
                <bdi key={number} dir="ltr">
                  {number}
                </bdi>
              )),
            ]}
          />
          <p style={{ margin: "0 0 10px", fontSize: 12, color: "#4b5563" }}>{t("rollCall")}</p>
        </>
      }
    >
      <table style={{ ...TABLE, tableLayout: "fixed", overflowWrap: "anywhere" }}>
        <colgroup>
          <col style={{ width: 30 }} />
          <col />
          <col style={{ width: 130 }} />
          {Array.from({ length: ROLL_CALLS }, (_, i) => (
            <col key={i} style={{ width: 42 }} />
          ))}
        </colgroup>
        <thead>
          <tr style={{ height: 44 }}>
            <th style={HEAD}>{print("manifest.index")}</th>
            <th style={HEAD}>{print("name")}</th>
            <th style={HEAD}>{t("phone")}</th>
            {Array.from({ length: ROLL_CALLS }, (_, i) => (
              <th key={i} style={CELL} />
            ))}
          </tr>
        </thead>
        <tbody>
          {people.map((p, index) => {
            const phone = phoneOf(p, pkg.bookings);
            return (
              <tr key={p.id} style={{ breakInside: "avoid" }}>
                <td style={CENTER}>{index + 1}</td>
                <td style={CELL}>
                  <Traveller person={p} />
                </td>
                <td style={CENTER}>
                  {phone ? <PhoneNumber number={phone.number} /> : "—"}
                  {phone && !phone.own && <div style={{ fontSize: 10 }}>{t("payer", { name: isolated(phone.payer) })}</div>}
                </td>
                {Array.from({ length: ROLL_CALLS }, (_, i) => (
                  <td key={i} style={CELL} />
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </ListPage>
  ));
}
