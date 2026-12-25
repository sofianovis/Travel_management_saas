import type { CSSProperties } from "react";
import { useLocale, useTranslations } from "use-intl";
import type { Pilgrim } from "@/lib/api/types";
import { DIRECTIONS, toLanguage } from "@/lib/i18n/config";
import { useStayCity } from "@/lib/i18n/use-stay-city";
import { fromAbroad, guidePhones, nameSize } from "@/lib/umrah/badges";
import { LABEL_HOTELS, LABEL_SHEETS, labelHotels, labelPages, type LabelKind, type LabelOptions } from "@/lib/umrah/labels";
import { BLOCK, Bus, CUT_LINE, CardPage, INK, Line, ONE_LINE, PALE, Phone, mm, pt } from "./cards";
import type { SheetProps } from "./parts";

type LabelProps = SheetProps & Pick<LabelOptions, "sheet" | "cutLines"> & { kind: LabelKind };

/** Read at both airports, so in both languages whatever that of the label. */
const ZAMZAM = "ماء زمزم · ZAMZAM";

/**
 * What a label looks like on each sheet; lengths in millimetres, letters in points.
 * `side` and `top` keep the text off the edges of the paper, where printers leave a few
 * millimetres blank. On the `tall` one a phone goes under its name and a hotel may take two
 * lines. The longest names and three hotels just fit: count again before making anything larger.
 */
const LOOKS = {
  four: {
    tall: true,
    side: 7,
    top: 8,
    gap: 5,
    logo: 15,
    bus: 20,
    name: { max: 32, min: 18, lines: 2 },
    latin: { max: 20, min: 12, lines: 2 },
    text: 12,
    phone: 18,
    room: [22, 11],
  },
  eight: {
    tall: false,
    side: 6,
    top: 5.5,
    gap: 2,
    logo: 11,
    bus: 13,
    name: { max: 21, min: 11, lines: 1 },
    latin: { max: 14, min: 7.5, lines: 1 },
    text: 10,
    phone: 13,
    room: [14, 6.5],
  },
  twentyFour: {
    tall: false,
    side: 5,
    top: 3.5,
    gap: 0.6,
    logo: 0,
    bus: 7.5,
    name: { max: 11.5, min: 7, lines: 1 },
    latin: { max: 8.5, min: 5.2, lines: 1 },
    text: 6.5,
    phone: 7.5,
    room: [8, 3],
  },
} as const;

/** A4 pages of labels, for sheets of stickers or to cut along the lines. */
export function LabelSheet({ people, copies, used, ...label }: LabelProps & Pick<LabelOptions, "copies" | "used"> & { people: readonly Pilgrim[] }) {
  return labelPages(people, { sheet: label.sheet, copies, used }).map((page, number) => (
    <CardPage key={number} {...LABEL_SHEETS[label.sheet]} fromLeft>
      {page.map((pilgrim, place) => (pilgrim ? <Label key={place} pilgrim={pilgrim} {...label} /> : <div key={place} />))}
    </CardPage>
  ));
}

export function Label({ kind, pilgrim, pkg, settings, logo, sheet, cutLines }: LabelProps & { pilgrim: Pilgrim }) {
  const badge = useTranslations("print.umrah.badge");
  const direction = DIRECTIONS[toLanguage(useLocale().split("-")[0])];
  const look = LOOKS[sheet];
  const { width, height } = LABEL_SHEETS[sheet];
  const zamzam = kind === "zamzam";
  const guide = zamzam ? undefined : guidePhones(pkg)[0];
  // What the bus leaves to the name: measured with two figures in Arabic, the longer word.
  const room = width - 2 * look.side - (pilgrim.busNumber ? 6.5 + 1.5 * look.bus : 0);
  // Nothing but the name on a Zamzam label: a short one can be a little larger.
  const size = (name: string, { max, min, lines }: { max: number; min: number; lines: number }) =>
    pt(nameSize(name, { max: zamzam ? max * 1.1 : max, min }, room * (lines === 1 ? 1 : lines * 0.9)));

  return (
    <div
      dir={direction}
      style={{
        boxSizing: "border-box",
        width: mm(width),
        height: mm(height),
        padding: `${mm(look.top)} ${mm(look.side)}`,
        display: "flex",
        flexDirection: "column",
        gap: mm(look.gap),
        overflow: "hidden",
        ...(cutLines && CUT_LINE),
        color: INK,
        background: "white",
      }}
    >
      {zamzam && <p style={{ ...ONE_LINE, flex: "none", fontSize: pt(look.phone), fontWeight: "bold", color: PALE }}>{ZAMZAM}</p>}
      <div style={{ display: "flex", alignItems: "flex-start", gap: mm(2) }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ ...BLOCK, fontWeight: "bold", fontSize: size(pilgrim.name, look.name) }}>
            <bdi>{pilgrim.name}</bdi>
          </p>
          {pilgrim.nameLatin && (
            <p style={{ ...BLOCK, fontSize: size(pilgrim.nameLatin, look.latin) }}>
              <bdi dir="ltr">{pilgrim.nameLatin}</bdi>
            </p>
          )}
        </div>
        {pilgrim.busNumber && <Bus size={look.bus}>{badge("bus", { number: pilgrim.busNumber })}</Bus>}
      </div>
      {!zamzam && <Hotels pkg={pkg} pilgrim={pilgrim} look={look} />}
      <div
        style={{
          marginTop: "auto",
          display: "flex",
          alignItems: "center",
          gap: mm(3),
          borderTop: `0.3mm solid ${INK}`,
          paddingTop: mm(look.gap * 0.5),
        }}
      >
        {logo && look.logo > 0 && (
          // A data: URL made for this print; next/image has nothing to add.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" style={{ flex: "none", maxHeight: mm(look.logo), maxWidth: mm(look.logo * 1.8), objectFit: "contain" }} />
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* With its country, unlike on the badge: a suitcase can also be found at home or on the way. */}
          {guide && <Contact name={badge("guide")} phone={fromAbroad(guide.dial)} look={look} />}
          <Contact name={settings?.agencyName ?? ""} phone={settings?.phone ? fromAbroad(settings.phone) : null} look={look} />
          {look.logo > 0 && (
            <p style={{ ...ONE_LINE, fontSize: pt(look.text * 0.9), color: PALE }}>
              {badge("country")} · <bdi>{pkg.name}</bdi>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

const TWO_LINES: CSSProperties = { ...BLOCK, display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflow: "hidden" };

type Look = (typeof LOOKS)[keyof typeof LOOKS];

/** The hotels, each with a box for the room: the porters read it, or staff fill it in on arrival. */
function Hotels({ pkg, pilgrim, look }: Pick<LabelProps, "pkg"> & { pilgrim: Pilgrim; look: Look }) {
  const t = useTranslations("print.umrah.label");
  const badge = useTranslations("print.umrah.badge");
  const city = useStayCity();
  const hotels = labelHotels(pkg, pilgrim.id).slice(0, LABEL_HOTELS);
  // With one hotel less there is more height for each box, easier to write in.
  const height = look.room[1] * (hotels.length < LABEL_HOTELS ? 1.4 : 1);
  const box: CSSProperties = {
    ...BLOCK,
    flex: "none",
    boxSizing: "border-box",
    minWidth: mm(look.room[0]),
    height: mm(height),
    lineHeight: mm(height - 0.6),
    padding: "0 1mm",
    border: `0.3mm solid ${INK}`,
    borderRadius: "0.8mm",
    fontSize: pt(look.text),
    fontWeight: "bold",
    textAlign: "center",
  };
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: mm(look.gap * 0.5) }}>
      {hotels.map(({ stay, room }) => (
        <div key={stay.id} style={{ display: "flex", alignItems: "center", gap: mm(1.5) }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            {look.tall ? (
              <p style={{ ...TWO_LINES, fontSize: pt(look.text) }}>
                <span style={{ color: PALE }}>{badge("hotel", { city: city(stay) })}</span> <bdi style={{ fontWeight: "bold" }}>{stay.hotel}</bdi>
              </p>
            ) : (
              <Line label={badge("hotel", { city: city(stay) })} value={stay.hotel} size={look.text} />
            )}
          </div>
          <span style={{ ...BLOCK, flex: "none", fontSize: pt(look.text), color: PALE }}>{t("room")}</span>
          <span style={box}>
            <bdi>{room}</bdi>
          </span>
        </div>
      ))}
    </div>
  );
}

const BESIDE: CSSProperties = { alignItems: "baseline", gap: "0.5em" };
const UNDER: CSSProperties = { flexDirection: "column", alignItems: "flex-start" };

/** Who to call: a long name is cut, never the number. */
function Contact({ name, phone, look }: { name: string; phone: string | null; look: Look }) {
  return (
    <p style={{ ...BLOCK, display: "flex", ...(look.tall ? UNDER : BESIDE), fontSize: pt(look.text) }}>
      <bdi style={{ ...ONE_LINE, minWidth: 0, maxWidth: "100%", color: PALE }}>{name}</bdi>
      {phone && (
        <strong style={{ flex: "none", fontSize: pt(look.phone) }}>
          <Phone number={phone} />
        </strong>
      )}
    </p>
  );
}
