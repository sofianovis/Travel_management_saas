import type { CSSProperties } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useTranslations } from "use-intl";
import type { Pilgrim } from "@/lib/api/types";
import { useStayCity } from "@/lib/i18n/use-stay-city";
import {
  BADGE_HOTELS,
  BADGE_SIZES,
  badgeHotels,
  badgesPerPage,
  fromAbroad,
  guidePhones,
  nameScale,
  pagesOf,
  showsPhoto,
  type BadgeSize,
  type PhotoChoice,
} from "@/lib/umrah/badges";
import type { SheetProps } from "./parts";

/** How staff want their badges. */
export interface BadgeOptions {
  size: BadgeSize;
  photos: PhotoChoice;
}
type BadgeProps = SheetProps & BadgeOptions & { pictures: ReadonlyMap<string, string> };

/** Read by whoever finds a lost pilgrim, so in both languages whatever that of the badge. */
const LOST = { ar: "إذا ضللت الطريق فاتصلوا بمرشدي", en: "If I am lost, please call my guide" };

const INK = "#1F2937";
const PALE = "#4b5563";
const BLOCK: CSSProperties = { margin: 0, lineHeight: 1.25, overflowWrap: "anywhere" };
/** Cut at its end when too long. The room below is for the tails of the Arabic letters, which would be cut too. */
const ONE_LINE: CSSProperties = {
  ...BLOCK,
  overflow: "hidden",
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
  paddingBottom: "0.2em",
  marginBottom: "-0.2em",
};
const mm = (size: number) => `${size}mm`;

/**
 * What a badge looks like in each size; lengths in millimetres, letters in points.
 * The longest names, two lines of phones and all the hotels just fit: count again before making anything larger.
 */
const LOOKS = {
  large: { padding: 6, gap: 3, logo: 13, agency: 13, name: 19, latin: 13, photo: [35, 45], qr: 33, text: 11, phone: 15, lost: 10.5 },
  small: { padding: 3, gap: 1.2, logo: 7, agency: 8, name: 10.5, latin: 7.5, photo: [17, 22], qr: 17, text: 7, phone: 8.5, lost: 6.5 },
} as const;

/** A4 pages of badges, to print at their real size and cut along the lines ("sheets" in lib/print-document.ts). */
export function BadgeSheet({ people, ...badge }: BadgeProps & { people: readonly Pilgrim[] }) {
  const { width, height, columns } = BADGE_SIZES[badge.size];
  return pagesOf(people, badgesPerPage(badge.size)).map((page) => (
    <div
      key={page[0].id}
      style={{ width: "210mm", height: "297mm", display: "grid", placeContent: "center", breakAfter: "page", overflow: "hidden" }}
    >
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, ${mm(width)})`, gridAutoRows: mm(height) }}>
        {page.map((pilgrim) => (
          <Badge key={pilgrim.id} pilgrim={pilgrim} {...badge} />
        ))}
      </div>
    </div>
  ));
}

/** One badge. Its line is where to cut. */
export function Badge({ pilgrim, pkg, settings, logo, size, photos, pictures }: BadgeProps & { pilgrim: Pilgrim }) {
  const t = useTranslations("print.umrah.badge");
  const city = useStayCity();
  const look = LOOKS[size];
  const large = size === "large";
  const { width, height } = BADGE_SIZES[size];
  const phones = guidePhones(pkg);
  // Two numbers with their countries: a little smaller, to share the line.
  const phoneSize = look.phone * (phones.reduce((sum, { number }) => sum + number.length, 0) > 28 ? 0.85 : 1);

  const names = (
    <div style={{ textAlign: large ? "center" : "start", minWidth: 0 }}>
      <p style={{ ...BLOCK, fontWeight: "bold", fontSize: `${look.name * nameScale(pilgrim.name)}pt` }}>
        <bdi>{pilgrim.name}</bdi>
      </p>
      {pilgrim.nameLatin && (
        <p style={{ ...BLOCK, fontSize: `${look.latin * nameScale(pilgrim.nameLatin)}pt` }}>
          <bdi dir="ltr">{pilgrim.nameLatin}</bdi>
        </p>
      )}
    </div>
  );
  const picture = showsPhoto(pilgrim, photos) && <Photo src={pictures.get(pilgrim.id)} size={look.photo} label={t("photo")} />;
  const code = phones.length > 0 && (
    <div style={{ flex: "none", textAlign: "center", ...(!large && { width: mm(look.qr) }) }}>
      <QRCodeSVG
        value={`tel:${phones[0].dial}`}
        level="M"
        marginSize={0}
        style={{ display: "block", margin: "0 auto", width: mm(look.qr), height: mm(look.qr) }}
      />
      <p style={{ ...BLOCK, marginTop: "0.6mm", fontSize: `${look.text * 0.8}pt`, color: PALE }}>{t("scan")}</p>
    </div>
  );
  const bus = pilgrim.busNumber && (
    <p
      style={{
        ...BLOCK,
        flex: "none",
        border: `0.4mm solid ${INK}`,
        borderRadius: "1.5mm",
        padding: "0.6mm 2mm",
        fontWeight: "bold",
        fontSize: `${look.agency}pt`,
      }}
    >
      {t("bus", { number: pilgrim.busNumber })}
    </p>
  );
  const guide = (pkg.guideName || phones.length > 0) && (
    <div style={{ minWidth: 0 }}>
      <Line size={look.text} label={t("guide")} value={pkg.guideName} />
      {/* What the badge is for: larger than the rest, each number in one piece. */}
      <p style={{ ...BLOCK, display: "flex", flexWrap: "wrap", columnGap: mm(look.padding / 2), fontWeight: "bold", fontSize: `${phoneSize}pt` }}>
        {phones.map(({ number }) => (
          <Phone key={number} number={number} />
        ))}
      </p>
    </div>
  );
  const hotels = (
    <div style={{ minWidth: 0, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: mm(look.gap * 0.35) }}>
      {badgeHotels(pkg.stays)
        .slice(0, BADGE_HOTELS)
        .map((stay) => (
          <Line key={stay.id} size={look.text} label={t("hotel", { city: city(stay) })} value={stay.hotel} />
        ))}
    </div>
  );

  return (
    <div
      style={{
        boxSizing: "border-box",
        width: mm(width),
        height: mm(height),
        padding: mm(look.padding),
        display: "flex",
        flexDirection: "column",
        gap: mm(look.gap),
        overflow: "hidden",
        // Drawn over the neighbour's line: one cut for two badges.
        outline: "0.2mm dashed #9ca3af",
        color: INK,
        background: "white",
      }}
    >
      <div
        style={{ display: "flex", alignItems: "center", gap: mm(look.gap), borderBottom: `0.5mm solid ${INK}`, paddingBottom: mm(look.gap * 0.6) }}
      >
        {logo && (
          // A data: URL made for this print; next/image has nothing to add.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" style={{ flex: "none", maxHeight: mm(look.logo), maxWidth: mm(look.logo * 1.8), objectFit: "contain" }} />
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ ...BLOCK, fontWeight: "bold", fontSize: `${look.agency * nameScale(settings?.agencyName ?? "")}pt` }}>
            <bdi>{settings?.agencyName}</bdi>
          </p>
          <p style={{ ...ONE_LINE, fontSize: `${look.text * 0.9}pt`, color: PALE }}>
            {settings?.phone && (
              <>
                <strong style={{ color: INK }}>
                  <Phone number={fromAbroad(settings.phone)} />
                </strong>
                {" · "}
              </>
            )}
            {t("country")} · <bdi>{pkg.name}</bdi>
          </p>
        </div>
        {bus}
      </div>
      {large ? (
        <>
          <div style={{ display: "flex", justifyContent: "space-evenly", alignItems: "center" }}>
            {picture}
            {code}
          </div>
          {names}
          {guide}
          {hotels}
        </>
      ) : (
        <>
          <div style={{ display: "flex", gap: "2mm", alignItems: "flex-start" }}>
            {picture}
            <div style={{ flex: 1, minWidth: 0, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: mm(look.gap) }}>
              {names}
              {guide}
            </div>
            {code}
          </div>
          {hotels}
        </>
      )}
      {/* Large badges reach the edges of the paper, where printers leave a few millimetres blank: the band stays inside. */}
      {phones.length > 0 && (
        <div
          style={{
            margin: large ? "auto 0 0" : `auto -${mm(look.padding)} -${mm(look.padding)}`,
            borderRadius: large ? "1.5mm" : 0,
            padding: `${mm(look.gap * 0.6)} ${mm(look.padding)}`,
            background: INK,
            color: "white",
            textAlign: "center",
          }}
        >
          <p lang="ar" dir="rtl" style={{ ...BLOCK, fontSize: `${look.lost}pt`, fontWeight: "bold" }}>
            {LOST.ar}
          </p>
          <p lang="en" dir="ltr" style={{ ...BLOCK, fontSize: `${look.lost * 0.9}pt` }}>
            {LOST.en}
          </p>
        </div>
      )}
    </div>
  );
}

/** The value is cut in its own direction: the end of an Arabic name, not its beginning, in a French line too. */
function Line({ label, value, size }: { label: string; value: string | null; size: number }) {
  return (
    <p style={{ ...BLOCK, display: "flex", gap: "0.35em", fontSize: `${size}pt` }}>
      <span style={{ flex: "none", color: PALE }}>{label}</span>
      <bdi style={{ ...ONE_LINE, minWidth: 0, fontWeight: "bold" }}>{value}</bdi>
    </p>
  );
}

const Phone = ({ number }: { number: string }) => (
  <bdi dir="ltr" style={{ whiteSpace: "nowrap" }}>
    {number}
  </bdi>
);

/** The face, or an empty frame to stick a photo in. */
function Photo({ src, size: [width, height], label }: { src: string | undefined; size: readonly [number, number]; label: string }) {
  const frame: CSSProperties = { flex: "none", boxSizing: "border-box", width: mm(width), height: mm(height), borderRadius: "1.5mm" };
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img src={src} alt="" style={{ ...frame, objectFit: "cover" }} />;
  return (
    <div style={{ ...frame, border: "0.3mm dashed #9ca3af", display: "grid", placeItems: "center", color: "#9ca3af", fontSize: "8pt" }}>{label}</div>
  );
}
