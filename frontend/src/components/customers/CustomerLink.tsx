import { GoLink } from "@/components/shell/GoLink";
import { cn } from "cn";

/** A customer's name, with the link to their page when they have a file (a booking may only have a name). */
export function CustomerLink({ id, name, className }: { id: string | null | undefined; name: string; className?: string }) {
  const style = cn("block w-fit max-w-full text-start font-bold text-gray-900", className);
  if (!id) return <span className={style}>{name}</span>;
  return (
    <GoLink href={`/customers/${id}`} className={cn(style, "hover:underline")}>
      {name}
    </GoLink>
  );
}
