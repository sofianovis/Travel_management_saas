"use client";

import type { CSSProperties, ReactNode } from "react";
import { PrintSheet } from "@/components/data/PrintSheet";
import { useAgencySettings } from "@/lib/api/queries";
import type { AgencySettings, Pilgrim, UmrahPackageDetail } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { ROOM_TYPE_LABELS } from "@/lib/labels";

/** What to print: the whole manifest, or one pilgrim's contract. */
export type PrintJob = { kind: "manifest" } | { kind: "contract"; pilgrim: Pilgrim };

/** Prints a package's manifest or a pilgrim's contract, then calls `onDone`. Styles are inline (see PrintSheet). */
export function UmrahPrint({ job, pkg, onDone }: { job: PrintJob; pkg: UmrahPackageDetail; onDone: () => void }) {
  const { data: settings, isPending } = useAgencySettings();
  return (
    <PrintSheet title={job.kind === "manifest" ? pkg.name : `عقد ${job.pilgrim.name}`} ready={!isPending} onDone={onDone}>
      {job.kind === "manifest" ? (
        <ManifestSheet pkg={pkg} settings={settings} />
      ) : (
        <ContractSheet pkg={pkg} pilgrim={job.pilgrim} settings={settings} />
      )}
    </PrintSheet>
  );
}

type SheetProps = { pkg: UmrahPackageDetail; settings?: AgencySettings };

const TABLE: CSSProperties = { width: "100%", borderCollapse: "collapse", fontSize: 12, marginBottom: 20 };
const CELL: CSSProperties = { border: "1px solid #111", padding: 6 };
const HEAD: CSSProperties = { ...CELL, background: "#eee", fontWeight: "bold", textAlign: "center" };
const CENTER: CSSProperties = { ...CELL, textAlign: "center" };

const dateTime = (date: string | null, time: string | null) => (date ? <bdi dir="ltr">{[date, time].filter(Boolean).join(" ")}</bdi> : "—");

function AgencyHeader({ settings }: { settings?: AgencySettings }) {
  const contact = [settings?.address, settings?.phone].filter(Boolean).join(" · ");
  return (
    <>
      <h1 style={{ margin: 0, fontSize: 22 }}>{settings?.agencyName}</h1>
      {contact && <p style={{ margin: "4px 0 0", fontSize: 12, color: "#444" }}>{contact}</p>}
    </>
  );
}

function ManifestSheet({ pkg, settings }: SheetProps) {
  return (
    <div style={{ color: "#111", background: "white" }}>
      <div style={{ textAlign: "center", borderBottom: "3px solid #111", paddingBottom: 10, marginBottom: 15 }}>
        <AgencyHeader settings={settings} />
        <h2 style={{ margin: "12px 0 0", fontSize: 18 }}>قائمة المسافرين (Manifest): {pkg.name}</h2>
      </div>
      <PairTable
        rows={[
          ["الخطوط الجوية", pkg.flight ?? "—", "مشرف الرحلة", pkg.guideName ?? "—"],
          ["الذهاب", dateTime(pkg.departure, pkg.departureTime), "العودة", dateTime(pkg.returnDate, pkg.returnTime)],
          ["مطار الإقلاع", pkg.departurePort ?? "—", "مطار الوصول", pkg.arrivalPort ?? "—"],
          ["فندق مكة", pkg.makkahHotel ?? "—", "فندق المدينة", pkg.madinahHotel ?? "—"],
        ]}
      />
      <table style={TABLE}>
        <thead>
          <tr>
            {["م", "الاسم الكامل", "تاريخ الميلاد", "الجنسية", "رقم الجواز", "رقم التأشيرة", "الغرفة", "الحافلة"].map((label) => (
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
                {p.name}
                {p.nameLatin && (
                  <div dir="ltr" style={{ fontWeight: "normal", textAlign: "right" }}>
                    {p.nameLatin}
                  </div>
                )}
              </td>
              <td style={CENTER}>{p.dateOfBirth ?? "—"}</td>
              <td style={CENTER}>{p.nationality ?? "—"}</td>
              <td style={CENTER}>{p.passport ?? "—"}</td>
              <td style={CENTER}>{p.visaNumber ?? "—"}</td>
              <td style={CENTER}>{[ROOM_TYPE_LABELS[p.roomType], p.roomNumber].filter(Boolean).join(" ")}</td>
              <td style={CENTER}>{p.busNumber ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Signatures right="ختم وتوقيع الوكالة" left="مشرف الرحلة" />
    </div>
  );
}

function ContractSheet({ pkg, pilgrim, settings }: SheetProps & { pilgrim: Pilgrim }) {
  const booking = pkg.bookings.find((b) => b.id === pilgrim.bookingId);
  return (
    <div style={{ color: "#111", background: "white", border: "5px double #111", padding: 18 }}>
      <div style={{ textAlign: "center", borderBottom: "2px solid #111", paddingBottom: 10, marginBottom: 15 }}>
        <AgencyHeader settings={settings} />
        <h2 style={{ margin: "12px 0 0", fontSize: 18 }}>عقد بيع رحلة سياحية (حج / عمرة)</h2>
        {booking && <p style={{ margin: "4px 0 0", fontSize: 12 }}>رقم الحجز: {booking.reference}</p>}
      </div>
      <p style={{ fontWeight: "bold" }}>الطرف الأول (الوكالة): {settings?.agencyName}</p>
      <p style={{ fontWeight: "bold" }}>الطرف الثاني (المعتمر):</p>
      <PairTable
        rows={[
          ["الاسم الكامل", pilgrim.name, "رقم الجواز", pilgrim.passport ?? "—"],
          ["الجنسية", pilgrim.nationality ?? "—", "تاريخ الميلاد", pilgrim.dateOfBirth ?? "—"],
        ]}
      />
      <p style={{ fontWeight: "bold" }}>تفاصيل البرنامج:</p>
      <PairTable
        rows={[
          ["البرنامج", pkg.name, "الخطوط الجوية", pkg.flight ?? "—"],
          ["الذهاب", dateTime(pkg.departure, pkg.departureTime), "العودة", dateTime(pkg.returnDate, pkg.returnTime)],
          ["فندق مكة", pkg.makkahHotel ?? "—", "فندق المدينة", pkg.madinahHotel ?? "—"],
          ["نوع الغرفة", ROOM_TYPE_LABELS[pilgrim.roomType], "الثمن المتفق عليه", formatMoney(pilgrim.price)],
        ]}
      />
      <p style={{ fontWeight: "bold", marginBottom: 4 }}>الشروط والأحكام:</p>
      <ol style={{ margin: 0, paddingInlineStart: 20, fontSize: 12, lineHeight: 1.8 }}>
        <li>يقر الطرف الثاني (المعتمر) باطلاعه وموافقته على تفاصيل البرنامج وتواريخ السفر وفنادق الإقامة المذكورة أعلاه.</li>
        <li>الوكالة غير مسؤولة عن أي تغييرات طارئة من قبل خطوط الطيران (تأجيل، تقديم، أو إلغاء الرحلة).</li>
        <li>في حالة انسحاب العميل بعد إصدار التأشيرة وحجز التذكرة، يتم خصم المصاريف الفعلية المترتبة على ذلك.</li>
        <li>يلتزم المعتمر باحترام قوانين وأنظمة المملكة العربية السعودية وتوجيهات مشرف الرحلة طيلة فترة الإقامة.</li>
        <li>يعتبر هذا العقد وثيقة رسمية ملزمة للطرفين بعد التوقيع عليها.</li>
      </ol>
      <Signatures right="توقيع وبصمة المعتمر" left="ختم وتوقيع الوكالة" />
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

function Signatures({ right, left }: { right: string; left: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-around", marginTop: 30, fontWeight: "bold", fontSize: 13, breakInside: "avoid" }}>
      {[right, left].map((label) => (
        <div key={label} style={{ textAlign: "center" }}>
          <p style={{ marginBottom: 40 }}>{label}</p>
          <p style={{ color: "#999" }}>................................</p>
        </div>
      ))}
    </div>
  );
}
