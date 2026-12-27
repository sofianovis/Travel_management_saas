import { BedDouble, Trash2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import type { Pilgrim, RoomType, UmrahRoom } from "@/lib/api/types";
import { ROOM_TYPES } from "@/lib/api/values";
import { useOptions } from "@/lib/i18n/use-options";
import { useRoomName } from "@/lib/i18n/use-room-name";
import { freeBeds, needsCheck, type RoomCheck } from "@/lib/umrah/rooms";
import { cn } from "cn";
import { Cell } from "@/components/form/Cell";
import { Choice } from "../PilgrimFields";
import { PersonRow, type Handling } from "./PersonRow";
import { RoomWarnings } from "./RoomWarnings";
import { useDrop } from "./use-drag";
import type { RoomActions } from "./use-rooms";

/** A room with the people in it. */
export interface ArrangedRoom {
  room: UmrahRoom;
  people: Pilgrim[];
  check: RoomCheck<Pilgrim>;
}

export function RoomCard({
  room,
  people,
  check,
  hand,
  actions,
  drop,
  onRemove,
}: ArrangedRoom & {
  hand: Handling;
  actions: RoomActions;
  /** While the mouse moves people: puts them here, and what the room would be like; "no" without a bed for each. */
  drop: { run: () => void; check: RoomCheck<Pilgrim> } | "no" | null;
  onRemove: () => void;
}) {
  const t = useTranslations("umrah.rooms");
  const options = useOptions();
  const name = useRoomName()(room);
  const free = freeBeds(room.roomType, people);
  const open = drop === "no" ? null : drop;
  const { over, target } = useDrop(open && open.run);
  return (
    <li
      {...target}
      className={cn(
        "flex flex-col gap-3 rounded-xl border p-4",
        check.strangers ? "border-red-300 bg-red-50/40" : needsCheck(check) && "border-orange-300 bg-orange-50/40",
        drop === "no" && "opacity-50",
        // An outline moves nothing on the page.
        open && "outline-2 outline-offset-2 outline-dashed",
        open && (open.check.strangers ? "outline-red-400" : needsCheck(open.check) ? "outline-orange-400" : "outline-blue-400"),
        over && "bg-blue-50 outline-solid",
      )}
    >
      <div className="flex items-center gap-2">
        <BedDouble aria-hidden className="size-4 shrink-0 text-gray-500" />
        <h3 className="min-w-0 flex-1 text-sm font-bold">{name}</h3>
        <span className={cn("text-xs whitespace-nowrap", free > 0 ? "text-orange-700" : "text-green-700")}>
          {free > 0 ? t("free", { count: free }) : t("full")}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onRemove}
          aria-label={t("remove", { room: name })}
          title={t("remove", { room: name })}
          className="hover:bg-red-50 hover:text-red-600 max-md:size-11"
        >
          <Trash2 aria-hidden />
        </Button>
      </div>
      <div className="flex gap-2">
        <Choice
          label={t("typeOf", { room: name })}
          value={room.roomType}
          options={options("roomType", ROOM_TYPES)}
          onChange={(value) => void actions.change(room.id, { roomType: value as RoomType })}
          className="flex-1 bg-card text-xs"
        />
        <div className="flex-1">
          <Cell
            label={t("numberOf", { room: name })}
            placeholder={t("number")}
            value={room.number}
            maxLength={20}
            onSave={(number) => actions.change(room.id, { number })}
            className="w-full"
          />
        </div>
      </div>
      {people.length > 0 ? (
        <ul className="divide-y">
          {people.map((p) => (
            <PersonRow key={p.id} pilgrim={p} hand={hand} />
          ))}
        </ul>
      ) : (
        <p className="py-2 text-sm text-muted-foreground">{t("nobody")}</p>
      )}
      <RoomWarnings check={check} />
    </li>
  );
}
