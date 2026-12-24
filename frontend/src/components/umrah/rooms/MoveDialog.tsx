import { useState } from "react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Pilgrim } from "@/lib/api/types";
import { ROOM_TYPES } from "@/lib/api/values";
import { isolated } from "@/lib/format";
import { useRoomName } from "@/lib/i18n/use-room-name";
import { roomsFor, sleepers, type AgeRule } from "@/lib/umrah/rooms";
import { ROOM_CAPACITY, takesBed } from "@/lib/umrah/travellers";
import type { ArrangedRoom } from "./RoomCard";
import { RoomWarnings } from "./RoomWarnings";
import type { RoomActions } from "./use-rooms";

interface MoveProps {
  movers: readonly Pilgrim[];
  rooms: readonly ArrangedRoom[];
  rule: AgeRule;
  actions: RoomActions;
  /** They are in their new room. */
  onMoved: () => void;
  onClose: () => void;
}

/** Where to put the people chosen: a new room, one with enough beds left, or none. */
export function MoveDialog({ open, ...props }: MoveProps & { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && props.onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">{open && <Move {...props} />}</DialogContent>
    </Dialog>
  );
}

function Move({ movers, rooms, rule, actions, onMoved, onClose }: MoveProps) {
  const t = useTranslations("umrah.rooms");
  const labels = useTranslations("labels");
  const common = useTranslations("common");
  const roomName = useRoomName();
  const [busy, setBusy] = useState(false);
  const ids = movers.map((p) => p.id);
  const beds = sleepers(movers);
  const paid = new Set(movers.filter((p) => takesBed(p.kind)).map((p) => p.roomType));
  const types = ROOM_TYPES.filter((type) => ROOM_CAPACITY[type] >= beds);
  const choices = roomsFor(rooms, movers, rule);
  const names = (people: readonly Pilgrim[]) => people.map((p) => isolated(p.name)).join(common("comma"));

  const go = async (request: Promise<boolean>) => {
    setBusy(true);
    const moved = await request;
    setBusy(false);
    if (moved) onMoved();
  };
  const done = t("moved", { count: movers.length });

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("choose")}</DialogTitle>
        <DialogDescription>{names(movers)}</DialogDescription>
      </DialogHeader>
      <section className="space-y-2">
        <h3 className="text-sm font-bold">{t("newRoom")}</h3>
        {types.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {types.map((type) => (
              // The type they paid for stands out.
              <Button
                key={type}
                variant={paid.has(type) ? "default" : "outline"}
                disabled={busy}
                onClick={() => void go(actions.add(type, ids, done))}
                className="max-md:h-11"
              >
                {labels(`roomType.${type}`)}
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t("tooMany", { beds: ROOM_CAPACITY.quint })}</p>
        )}
      </section>
      <section className="space-y-2">
        <h3 className="text-sm font-bold">{t("withBeds")}</h3>
        {choices.length === 0 && <p className="text-sm text-muted-foreground">{t("noBeds")}</p>}
        <ul className="space-y-2">
          {choices.map(({ room, others, check, free }) => (
            <li key={room.id}>
              <button
                type="button"
                disabled={busy}
                onClick={() => void go(actions.move(ids, room.id, done))}
                className="w-full cursor-pointer space-y-1 rounded-xl border p-3 text-start text-sm transition outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                <span className="flex flex-wrap justify-between gap-x-3">
                  <span className="font-bold">
                    {roomName(room)} · {labels(`roomType.${room.roomType}`)}
                  </span>
                  <span className="text-xs text-muted-foreground">{t("free", { count: free })}</span>
                </span>
                <span className="block text-gray-600">{others.length > 0 ? names(others) : t("nobody")}</span>
                <RoomWarnings check={check} />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <DialogFooter>
        {rooms.some(({ people }) => people.some((p) => ids.includes(p.id))) && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void go(actions.move(ids, null))}
            className="text-red-600 hover:bg-red-50 hover:text-red-700"
          >
            {t("takeOut")}
          </Button>
        )}
        <Button variant="outline" onClick={onClose}>
          {common("cancel")}
        </Button>
      </DialogFooter>
    </>
  );
}
