"use client";

import { useState } from "react";
import { Copy, Plus, RotateCcw, Trash2, WandSparkles } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { Button } from "@/components/ui/button";
import { useAgencySettings } from "@/lib/api/queries";
import type { Pilgrim, UmrahPackageDetail, UmrahRoom, UmrahStay } from "@/lib/api/types";
import { ROOM_TYPES } from "@/lib/api/values";
import { isolated, isolatedDay } from "@/lib/format";
import { useRoomName } from "@/lib/i18n/use-room-name";
import { useStayCity } from "@/lib/i18n/use-stay-city";
import { checkRoom, freeBeds, needsCheck, roomsFor, sleepers, stayNames, type AgeRule } from "@/lib/umrah/rooms";
import { DEFAULT_CHILD_AGE_LIMIT } from "@/lib/umrah/travellers";
import { cn } from "cn";
import { ConfirmDialog, type Confirmation } from "@/components/data/ConfirmDialog";
import { DropBar } from "./DropBar";
import { MoveDialog } from "./MoveDialog";
import type { Handling } from "./PersonRow";
import { RoomCard, type ArrangedRoom } from "./RoomCard";
import { useRooms } from "./use-rooms";
import { WaitingList } from "./WaitingList";

const NOBODY: ReadonlySet<string> = new Set();

/** Who sleeps where, hotel by hotel. `onAddHotels` is left out for those who may not change the programme. */
export function Rooms({ pkg, onAddHotels }: { pkg: UmrahPackageDetail; onAddHotels?: () => void }) {
  const t = useTranslations("umrah");
  const cityOf = useStayCity();
  const [chosen, setChosen] = useState<string | null>(null);
  // The hotel chosen may have been removed since.
  const stay = pkg.stays.find(({ id }) => id === chosen) ?? pkg.stays[0];

  if (!stay)
    return (
      <div className="space-y-4 px-6 py-16 text-center text-sm text-muted-foreground">
        <p>{t("rooms.noHotels")}</p>
        {onAddHotels && <Button onClick={onAddHotels}>{t("rooms.addHotels")}</Button>}
      </div>
    );
  if (pkg.pilgrims.length === 0) return <p className="py-16 text-center text-sm text-muted-foreground">{t("manifest.empty")}</p>;

  const names = stayNames(pkg.stays, cityOf);
  const placed = ({ id }: UmrahStay) => pkg.rooms.filter((room) => room.stayId === id).reduce((sum, room) => sum + room.pilgrimIds.length, 0);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-4">
        <ChoiceButtons
          label={t("rooms.hotel")}
          options={pkg.stays.map((s) => ({
            value: s.id,
            label: t("rooms.stay", { stay: names.get(s.id) ?? "", placed: placed(s), total: pkg.pilgrims.length }),
          }))}
          value={stay.id}
          onChange={setChosen}
        />
        <p className="text-sm text-muted-foreground">
          {[stay.hotel && isolated(stay.hotel), stay.arrival && t("rooms.from", { date: isolatedDay(stay.arrival) })].filter(Boolean).join(" · ")}
        </p>
      </div>
      {/* Ticks and windows belong to one hotel. */}
      <HotelRooms key={stay.id} pkg={pkg} stay={stay} names={names} />
    </div>
  );
}

function HotelRooms({ pkg, stay, names }: { pkg: UmrahPackageDetail; stay: UmrahStay; names: ReadonlyMap<string, string> }) {
  const t = useTranslations("umrah.rooms");
  const labels = useTranslations("labels");
  const roomName = useRoomName();
  const actions = useRooms(pkg.id, stay.id);
  const childAgeLimit = useAgencySettings().data?.childAgeLimit ?? DEFAULT_CHILD_AGE_LIMIT;
  const [ticked, setTicked] = useState(NOBODY);
  const [moving, setMoving] = useState<readonly string[]>([]);
  const [dragged, setDragged] = useState(NOBODY);
  const [asked, setAsked] = useState<Confirmation | null>(null);
  const [onlyToCheck, setOnlyToCheck] = useState(false);
  const [busy, setBusy] = useState(false);

  const rule: AgeRule = { trip: pkg, childAgeLimit };
  const rooms = pkg.rooms
    .filter((room) => room.stayId === stay.id)
    .map((room): ArrangedRoom => {
      const people = pkg.pilgrims.filter((p) => room.pilgrimIds.includes(p.id));
      return { room, people, check: checkRoom(room.roomType, people, rule) };
    });
  const inside = new Set(rooms.flatMap(({ room }) => room.pilgrimIds));
  const waiting = pkg.pilgrims.filter((p) => !inside.has(p.id));
  const toCheck = rooms.filter(({ check }) => needsCheck(check));
  const free = rooms.reduce((sum, { room, people }) => sum + freeBeds(room.roomType, people), 0);
  // The last one was put right: back to all of them.
  const filtered = onlyToCheck && toCheck.length > 0;
  const shown = filtered ? toCheck : rooms;
  const others = pkg.stays.filter(({ id }) => id !== stay.id && pkg.rooms.some((room) => room.stayId === id));
  const name = names.get(stay.id) ?? "";
  // Someone may have withdrawn since they were ticked.
  const chosen = pkg.pilgrims.filter((p) => ticked.has(p.id));

  // Those the mouse is moving, and the rooms with a bed for each.
  const movers = pkg.pilgrims.filter((p) => dragged.has(p.id));
  const open = new Map(movers.length > 0 ? roomsFor(rooms, movers, rule).map(({ room, check }) => [room.id, check]) : []);

  const tick = (people: readonly Pilgrim[], on: boolean) => {
    const next = new Set(ticked);
    for (const { id } of people)
      if (on) next.add(id);
      else next.delete(id);
    setTicked(next);
  };
  /** Those who moved are done; the others stay ticked. */
  const untick = (ids: readonly string[]) => setTicked((old) => new Set([...old].filter((id) => !ids.includes(id))));
  const hand: Handling = {
    rule,
    ticked,
    onTick: tick,
    onMove: (p) => setMoving([p.id]),
    dragged,
    // Someone ticked takes the others along.
    onDrag: (p) => setDragged(p === null ? NOBODY : ticked.has(p.id) ? new Set(chosen.map(({ id }) => id)) : new Set([p.id])),
  };
  const dropped = async (send: (ids: string[]) => Promise<boolean>) => {
    const ids = movers.map((p) => p.id);
    setDragged(NOBODY);
    if (await send(ids)) untick(ids);
  };
  const takeOut = movers.some((p) => inside.has(p.id)) ? () => void dropped((ids) => actions.move(ids, null)) : null;

  const whileBusy = async (request: Promise<boolean>) => {
    setBusy(true);
    const done = await request;
    setBusy(false);
    return done;
  };
  const propose = (again: boolean) =>
    whileBusy(
      actions.propose(again, (now: UmrahRoom[]) => {
        const placed = now.reduce((sum, room) => sum + room.pilgrimIds.length, 0);
        const count = again ? placed : placed - inside.size;
        const left = pkg.pilgrims.length - placed;
        if (count === 0) toast.warning(t("proposal.nobody"));
        else toast.success(left === 0 ? t("allPlaced") : t("proposal.done", { count, left }));
      }),
    );
  const copyFrom = (from: UmrahStay) => {
    const source = names.get(from.id) ?? "";
    const run = () => actions.copyFrom(from.id, t("copied", { stay: source }));
    if (rooms.length === 0) return void run();
    setAsked({
      title: t("replace.title", { stay: name }),
      body: t("replace.body", { count: rooms.length, from: source }),
      action: t("replace.action"),
      run,
    });
  };
  const remove = ({ room, people }: ArrangedRoom) => {
    const run = () => actions.remove(room.id);
    if (people.length === 0) return void run();
    setAsked({
      title: t("removing.title", { room: roomName(room) }),
      body: t("removing.body", { count: people.length }),
      action: t("removing.action"),
      run,
    });
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          {waiting.length > 0 && (
            <Button disabled={busy} onClick={() => void propose(false)} className="max-md:h-11 max-md:w-full">
              <WandSparkles aria-hidden /> {t("proposal.start")}
            </Button>
          )}
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("add")}>
            <span className="text-sm text-muted-foreground">{t("add")}</span>
            {ROOM_TYPES.map((type) => (
              <Button
                key={type}
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void whileBusy(actions.add(type))}
                className="max-md:h-11"
              >
                <Plus aria-hidden /> {labels(`roomType.${type}`)}
              </Button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {rooms.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() =>
                setAsked({
                  title: t("proposal.title", { stay: name }),
                  body: t("proposal.body", { count: rooms.length }),
                  action: t("proposal.action"),
                  run: () => propose(true),
                })
              }
              className="max-md:h-11"
            >
              <RotateCcw aria-hidden /> {t("proposal.again")}
            </Button>
          )}
          {others.map((other) => (
            <Button key={other.id} variant="outline" size="sm" onClick={() => copyFrom(other)} className="max-md:h-11">
              <Copy aria-hidden /> {t("copyFrom", { stay: names.get(other.id) ?? "" })}
            </Button>
          ))}
          {rooms.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setAsked({
                  title: t("clearing.title", { stay: name }),
                  body: t("clearing.body", { count: rooms.length }),
                  action: t("clearing.action"),
                  run: actions.clear,
                })
              }
              className="text-red-600 hover:bg-red-50 hover:text-red-700 max-md:h-11"
            >
              <Trash2 aria-hidden /> {t("clear")}
            </Button>
          )}
        </div>
      </div>

      {rooms.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-4 text-sm">
          <p className={waiting.length === 0 ? "font-bold text-green-700" : undefined}>
            {waiting.length === 0 ? t("allPlaced") : t("placed", { placed: inside.size, total: pkg.pilgrims.length })}
          </p>
          <p>{t("freeTotal", { count: free })}</p>
          {toCheck.length > 0 && (
            <button
              type="button"
              aria-pressed={filtered}
              onClick={() => setOnlyToCheck(!filtered)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-bold",
                toCheck.some(({ check }) => check.strangers)
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-orange-200 bg-orange-50 text-orange-700",
                filtered && "ring-2 ring-ring",
              )}
            >
              {t("toCheck", { count: toCheck.length })}
            </button>
          )}
          <p className="hidden text-xs text-muted-foreground pointer-fine:block">{t("dragHint")}</p>
        </div>
      )}

      <div className={cn("grid grid-cols-1 gap-4 px-4 pb-6", waiting.length > 0 && "lg:grid-cols-[20rem_minmax(0,1fr)]")}>
        {waiting.length > 0 && (
          <WaitingList
            waiting={waiting}
            bookings={pkg.bookings}
            hand={hand}
            onDrop={takeOut}
            onSex={(p, gender) => void actions.setSex(p.customerId, gender)}
          />
        )}
        {rooms.length === 0 ? (
          <p className="rounded-xl border border-dashed px-6 py-12 text-center text-sm text-balance text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul
            className={cn(
              "grid grid-cols-1 content-start gap-4 sm:grid-cols-2",
              waiting.length === 0 ? "lg:grid-cols-3" : "lg:grid-cols-1 xl:grid-cols-2",
            )}
          >
            {shown.map((arranged) => {
              const { id } = arranged.room;
              const check = open.get(id);
              const drop = check ? { check, run: () => void dropped((ids) => actions.move(ids, id)) } : "no";
              return (
                <RoomCard
                  key={id}
                  {...arranged}
                  hand={hand}
                  actions={actions}
                  drop={movers.length > 0 ? drop : null}
                  onRemove={() => remove(arranged)}
                />
              );
            })}
          </ul>
        )}
      </div>

      {movers.length > 0 && (
        <DropBar
          count={movers.length}
          beds={sleepers(movers)}
          onNewRoom={(type) => void dropped((ids) => actions.add(type, ids))}
          onTakeOut={takeOut}
        />
      )}
      {movers.length === 0 && chosen.length > 0 && (
        <div className="sticky bottom-(--bottom-bar) z-10 flex flex-wrap items-center justify-between gap-3 border-t border-blue-100 bg-blue-50 px-4 py-3">
          <p role="status" className="text-sm font-bold text-blue-800">
            {t("chosen", { count: chosen.length })}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setMoving(chosen.map((p) => p.id))}>{t("choose")}</Button>
            <Button variant="outline" onClick={() => setTicked(NOBODY)}>
              {t("untick")}
            </Button>
          </div>
        </div>
      )}
      <MoveDialog
        open={moving.length > 0}
        movers={pkg.pilgrims.filter((p) => moving.includes(p.id))}
        rooms={rooms}
        rule={rule}
        actions={actions}
        onMoved={() => {
          untick(moving);
          setMoving([]);
        }}
        onClose={() => setMoving([])}
      />
      <ConfirmDialog asked={asked} onClose={() => setAsked(null)} />
    </div>
  );
}
