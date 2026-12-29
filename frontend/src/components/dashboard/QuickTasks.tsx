"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { ConfirmDialog, type Confirmation } from "@/components/data/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api/client";
import { queryKeys, useApiAction, useTasks } from "@/lib/api/queries";
import type { UserTask } from "@/lib/api/types";
import { cn } from "cn";
import { Panel, PanelStatus } from "./dashboard-utils";

const INVALIDATE = { invalidate: [queryKeys.tasks] };

/** The signed-in user's own short to-do list, the same on all their devices. */
export function QuickTasks() {
  const t = useTranslations("dashboard.tasks");
  const common = useTranslations("common");
  const tasks = useTasks();
  const run = useApiAction();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState<Confirmation | null>(null);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    const result = await run(() => api.post<UserTask>("/tasks", { text }), INVALIDATE);
    setBusy(false);
    if (result.ok) setText("");
  };

  const setDone = (task: UserTask, done: boolean) => run(() => api.patch(`/tasks/${task.id}`, { done }), INVALIDATE);

  const remove = async (task: UserTask) => {
    const result = await run(() => api.del(`/tasks/${task.id}`), INVALIDATE);
    // Its button goes with the row, so the keyboard continues from the field below.
    if (result.ok) input.current?.focus();
  };

  /** A task still to do is not lost by a slip of the thumb. */
  const askToRemove = (task: UserTask) =>
    task.done ? void remove(task) : setAsked({ title: t("removeTitle"), body: task.text, action: common("delete"), run: () => remove(task) });

  return (
    <Panel title={t("title")} icon={CheckCircle2} tone="text-blue-600">
      <PanelStatus query={tasks} empty={t("empty")} />
      <ul className="mb-3 max-h-64 overflow-y-auto">
        {tasks.data?.map((task) => (
          <li key={task.id} className="flex items-center gap-2 rounded-lg ps-2 hover:bg-gray-50">
            <Checkbox id={`${id}-${task.id}`} checked={task.done} onCheckedChange={(done) => void setDone(task, done === true)} />
            <label
              htmlFor={`${id}-${task.id}`}
              className={cn("min-w-0 flex-1 cursor-pointer py-2 text-sm wrap-break-word", task.done ? "text-gray-500 line-through" : "text-gray-800")}
            >
              {task.text}
            </label>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("remove", { text: task.text })}
              title={common("delete")}
              onClick={() => askToRemove(task)}
            >
              <Trash2 aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="mt-auto flex gap-2">
        <Input
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          placeholder={t("placeholder")}
          aria-label={t("label")}
          autoComplete="off"
        />
        <Button type="submit" variant="outline" size="icon" aria-label={t("add")} disabled={busy || !text.trim()}>
          <Plus aria-hidden />
        </Button>
      </form>
      <ConfirmDialog asked={asked} onClose={() => setAsked(null)} />
    </Panel>
  );
}
