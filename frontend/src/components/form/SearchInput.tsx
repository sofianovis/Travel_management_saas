import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "cn";

/** The search box above a list. */
export function SearchInput({
  value,
  onChange,
  label,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
  className?: string;
}) {
  return (
    <div className={cn("relative w-full", className)}>
      <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        // A phone typed with spaces would read backwards in Arabic. What is typed stays where the line starts,
        // with room on both sides: for the icon, and for the browser's own cross.
        dir={value ? "auto" : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="px-9 text-page-start"
      />
    </div>
  );
}
