"use client";

import type { CSSProperties, ReactNode } from "react";
import { useTranslations } from "use-intl";
import { AgencyLines, AgencyTerms } from "@/components/data/AgencyPrint";
import { PrintSheet } from "@/components/data/PrintSheet";
import { useAgencySettings } from "@/lib/api/queries";
import type { AgencySettings, Pilgrim, UmrahPackageDetail } from "@/lib/api/types";
import { useMoney } from "@/lib/i18n/use-money";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";

/** What to print: the whole manifest, or one pilgrim's contract. */
export type PrintJob = { kind: "manifest" } | { kind: "contract"; pilgrim: Pilgrim };

/** Prints a package's manifest or a pilgrim's contract, then calls `onDone`. Styles are inline (see PrintSheet). */
export function UmrahPrint({ job, pkg, onDone }: { job: PrintJob; pkg: UmrahPackageDetail; onDone: () => void }) {
  const { data: settings, isPending } = useAgencySettings();
  return (
    <PrintSheet
      title={job.kind === "manifest" ? pkg.name : (t) => t("print.umrah.contract.fileName", { name: job.pilgrim.name })}
      ready={!isPending}
      onDone={onDone}
    >
      {job.kind === "manifest" ? (
        <ManifestSheet pkg={pkg} settings={settings} />
      ) : (
        <ContractSheet pkg={pkg} pilgrim={job.pilgrim} settings={settings} />
      )}
    </PrintSheet>
  );
}

/** The contract's standing clauses, in the order printed. */
const CLAUSES = ["accepted", "airline", "withdrawal", "laws", "binding"] as const;

type SheetProps = { pkg: UmrahPackageDetail; settings?: AgencySettings };

const TABLE: CSSProperties = { width: "100%", borderCollapse: "collapse", fontSize: 12, marginBottom: 20 };
const CELL: CSSProperties = { border: "1px solid #111", padding: 6 };
const HEAD: CSSProperties = { ...CELL, background: "#eee", fontWeight: "bold", textAlign: "center" };
const CENTER: CSSProperties = { ...CELL, textAlign: "center" };

const dateTime = (date: string | null, time: string | null) => (date ? <bdi dir="ltr">{[date, time].filter(Boolean).join(" ")}</bdi> : "—");

function AgencyHeader({ settings }: { settings?: AgencySettings }) {
  return (
    <>
      <h1 style={{ margin: 0, fontSize: 22 }}>{settings?.agencyName}</h1>
      <AgencyLines settings={settings} />
    </>
  );
}

/** The name on file, with the one in the passport under it. */
function PilgrimName({ pilgrim }: { pilgrim: Pilgrim }) {
  return (
    <>
      <bdi>{pilgrim.name}</bdi>
      {pilgrim.nameLatin && (
        <div style={{ fontWeight: "normal" }}>
          <bdi>{pilgrim.nameLatin}</bdi>
        </div>
      )}
    </>
  );
}

function ManifestSheet({ pkg, settings }: SheetProps) {
  const t = useTranslations("print.umrah");
  const labels = useTranslations("labels");
  const stored = useStoredLabels();
  return (
    <div style={{ color: "#111", background: "white" }}>
      <div style={{ textAlign: "center", borderBottom: "3px solid #111", paddingBottom: 10, marginBottom: 15 }}>
        <AgencyHeader settings={settings} />
        <h2 style={{ margin: "12px 0 0", fontSize: 18 }}>{t("manifest.title", { name: pkg.name })}</h2>
      </div>
      <PairTable
        rows={[
          [t("airline"), pkg.flight ?? "—", t("guide"), pkg.guideName ?? "—"],
          [t("departure"), dateTime(pkg.departure, pkg.departureTime), t("return"), dateTime(pkg.returnDate, pkg.returnTime)],
          [t("departurePort"), pkg.departurePort ?? "—", t("arrivalPort"), pkg.arrivalPort ?? "—"],
          [t("makkahHotel"), pkg.makkahHotel ?? "—", t("madinahHotel"), pkg.madinahHotel ?? "—"],
        ]}
      />
      <table style={TABLE}>
        <thead>
          <tr>
            {[
              t("manifest.index"),
              t("name"),
              t("birth"),
              t("nationality"),
              t("passport"),
              t("manifest.visa"),
              t("manifest.room"),
              t("manifest.bus"),
            ].map((label) => (
              <th key={label} style={HEAD}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {pkg.pilgrims.map((p, i) => (
            <tr key={p.id} style={{ breakInside: "avoid" }}>
              <td style={CENTER}>{i + 1}</td>
              <td style={{ ...CELL, fontWeight: "bold" }}>
                <PilgrimName pilgrim={p} />
              </td>
              <td style={CENTER}>{p.dateOfBirth ?? "—"}</td>
              <td style={CENTER}>{stored.nationality(p.nationality) ?? "—"}</td>
              <td style={CENTER}>{p.passport ?? "—"}</td>
              <td style={CENTER}>{p.visaNumber ?? "—"}</td>
              <td style={CENTER}>{[labels(`roomType.${p.roomType}`), p.roomNumber].filter(Boolean).join(" ")}</td>
              <td style={CENTER}>{p.busNumber ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Signatures first={t("agencySign")} second={t("guide")} />
    </div>
  );
}

function ContractSheet({ pkg, pilgrim, settings }: SheetProps & { pilgrim: Pilgrim }) {
  const t = useTranslations("print.umrah");
  const labels = useTranslations("labels");
  const stored = useStoredLabels();
  const money = useMoney();
  const booking = pkg.bookings.find((b) => b.id === pilgrim.bookingId);
  return (
    <div style={{ color: "#111", background: "white", border: "5px double #111", padding: 18 }}>
      <div style={{ textAlign: "center", borderBottom: "2px solid #111", paddingBottom: 10, marginBottom: 15 }}>
        <AgencyHeader settings={settings} />
        <h2 style={{ margin: "12px 0 0", fontSize: 18 }}>{t("contract.title")}</h2>
        {booking && <p style={{ margin: "4px 0 0", fontSize: 12 }}>{t("contract.reference", { value: booking.reference })}</p>}
      </div>
      <p style={{ fontWeight: "bold" }}>{t("contract.agency", { name: settings?.agencyName ?? "" })}</p>
      <p style={{ fontWeight: "bold" }}>{t("contract.pilgrim")}</p>
      <PairTable
        rows={[
          [t("name"), <PilgrimName key="name" pilgrim={pilgrim} />, t("passport"), pilgrim.passport ?? "—"],
          [t("nationality"), stored.nationality(pilgrim.nationality) ?? "—", t("birth"), pilgrim.dateOfBirth ?? "—"],
        ]}
      />
      <p style={{ fontWeight: "bold" }}>{t("contract.trip")}</p>
      <PairTable
        rows={[
          [t("contract.program"), pkg.name, t("airline"), pkg.flight ?? "—"],
          [t("departure"), dateTime(pkg.departure, pkg.departureTime), t("return"), dateTime(pkg.returnDate, pkg.returnTime)],
          [t("makkahHotel"), pkg.makkahHotel ?? "—", t("madinahHotel"), pkg.madinahHotel ?? "—"],
          [t("contract.roomType"), labels(`roomType.${pilgrim.roomType}`), t("contract.price"), money(pilgrim.price)],
        ]}
      />
      <p style={{ fontWeight: "bold", marginBottom: 4 }}>{t("contract.terms")}</p>
      <ol style={{ margin: 0, paddingInlineStart: 20, fontSize: 12, lineHeight: 1.8 }}>
        {CLAUSES.map((clause) => (
          <li key={clause}>{t(`contract.clauses.${clause}`)}</li>
        ))}
      </ol>
      <AgencyTerms settings={settings} />
      <Signatures first={t("contract.pilgrimSign")} second={t("agencySign")} />
    </div>
  );
}

/** Two label/value pairs per row. */
function PairTable({ rows }: { rows: Array<[string, ReactNode, string, ReactNode]> }) {
  return (
    <table style={TABLE}>
      <tbody>
        {rows.map(([label1, value1, label2, value2]) => (
          <tr key={label1}>
            <td style={{ ...HEAD, width: "18%" }}>{label1}</td>
            <td style={{ ...CELL, width: "32%" }}>{value1}</td>
            <td style={{ ...HEAD, width: "18%" }}>{label2}</td>
            <td style={{ ...CELL, width: "32%" }}>{value2}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Signatures({ first, second }: { first: string; second: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-around", marginTop: 30, fontWeight: "bold", fontSize: 13, breakInside: "avoid" }}>
      {[first, second].map((label) => (
        <div key={label} style={{ textAlign: "center" }}>
          <p style={{ marginBottom: 40 }}>{label}</p>
          <p style={{ color: "#999" }}>................................</p>
        </div>
      ))}
    </div>
  );
}
