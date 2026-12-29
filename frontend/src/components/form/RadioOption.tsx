import type { ReactNode } from "react";
import { cn } from "cn";

/** One choice of a small list drawn as a card: a title, and what it means under it. */
export function RadioOption<T extends string>({
  group,
  value,
  choice,
  onChoose,
  title,
  hint,
  disabled = false,
}: {
  /** Name shared by the choices of the list. */
  group: string;
  value: T;
  choice: T | null;
  onChoose: (value: T) => void;
  title: string;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label
      className={cn(
        "flex items-start gap-3 rounded-lg border p-3 text-sm has-focus-visible:ring-2 has-focus-visible:ring-ring/50",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        choice === value ? "border-gray-800 bg-gray-100" : !disabled && "hover:bg-muted",
      )}
    >
      <input
        type="radio"
        name={group}
        value={value}
        checked={choice === value}
        disabled={disabled}
        onChange={() => onChoose(value)}
        className="mt-1 accent-gray-800"
      />
      <span>
        <span className="font-bold">{title}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}
