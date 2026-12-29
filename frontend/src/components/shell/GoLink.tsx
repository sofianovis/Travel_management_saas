import type { ComponentProps } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { replaceQuery } from "@/lib/list-params";
import { useGoTo } from "@/lib/use-back-button";

/**
 * A link to another page from inside a window (or the phone's menu), which
 * holds the Back button: lets go of it first. A link to the page already on
 * screen leaves nothing, so nothing is asked: it clears the filters, and
 * `onHere` closes the window. `keepFilters`: the page keeps what it shows.
 */
export function GoLink({
  href,
  onHere,
  keepFilters = false,
  ...props
}: Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string; onHere?: () => void; keepFilters?: boolean }) {
  const goTo = useGoTo();
  const here = usePathname() === href;
  return (
    <Link
      {...props}
      href={href}
      // Not called for "open in a new tab", which stays the browser's.
      onNavigate={(event) => {
        event.preventDefault();
        if (!here) return goTo(href);
        if (location.search && !keepFilters) replaceQuery({});
        onHere?.();
      }}
    />
  );
}
