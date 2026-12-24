import { BedDouble, Trash2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import type { Pilgrim, RoomType, UmrahRoom } from "@/lib/api/types";
import { ROOM_TYPES } from "@/lib/api/values";
import { useOptions } from "@/lib/i18n/use-options";
import { useRoomName } from "@/lib/i18n/use-room-name";
import { freeBeds, needsCheck, type AgeRule, type RoomCheck } from "@/lib/umrah/rooms";
import { cn } from "cn";
import { Cell, Choice } from "../PilgrimFields";
import { PersonRow } from "./PersonRow";
import { RoomWarnings } from "./RoomWarnings";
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
  rule,
  actions,
  ticked,
  onTick,
  onMove,
  onRemove,
}: ArrangedRoom & {
  rule: AgeRule;
  actions: RoomActions;
  ticked: ReadonlySet<string>;
  onTick: (pilgrim: Pilgrim) => void;
  onMove: (pilgrim: Pilgrim) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("umrah.rooms");
  const options = useOptions();
  const name = useRoomName()(room);
  const free = freeBeds(room.roomType, people);
  return (
    <li
      className={cn(
        "flex flex-col gap-3 rounded-xl border p-4",
        check.strangers ? "border-red-300 bg-red-50/40" : needsCheck(check) && "border-orange-300 bg-orange-50/40",
      )}
    >
      <div className="flex items-center gap-2">
        <BedDouble aria-hidden className="size-4 shrink-0 text-primary" />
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
        <Cell
          label={t("numberOf", { room: name })}
          placeholder={t("number")}
          value={room.number}
          maxLength={20}
          onSave={(number) => actions.change(room.id, { number })}
          className="flex-1"
        />
      </div>
      {people.length > 0 ? (
        <ul className="divide-y">
          {people.map((p) => (
            <PersonRow key={p.id} pilgrim={p} rule={rule} ticked={ticked.has(p.id)} onTick={() => onTick(p)} onMove={() => onMove(p)} />
          ))}
        </ul>
      ) : (
        <p className="py-2 text-sm text-muted-foreground">{t("nobody")}</p>
      )}
      <RoomWarnings check={check} />
    </li>
  );
}
