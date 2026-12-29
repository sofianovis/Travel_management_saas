import { cn } from "cn";

export interface Choice<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

/**
 * A row of buttons of which one is on: quick filters, or a direction in a
 * form. (Tabs are for switching between panels: screen readers announce a
 * panel that these do not have.)
 */
export function ChoiceButtons<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: ReadonlyArray<Choice<T>>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("flex w-fit max-w-full flex-wrap gap-1 rounded-xl border border-gray-200 bg-card p-1", className)}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex-auto rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
              on ? "bg-gray-800 text-white" : "text-gray-600 hover:bg-gray-100",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
