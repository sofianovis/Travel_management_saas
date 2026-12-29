import type { ComponentProps, ReactNode } from "react";
import { EllipsisVertical } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "cn";

/** With its word on cards, where nothing explains an icon under a finger; the icon alone in a table. */
const WORDED = "as-cards:h-10! as-cards:w-auto! as-cards:gap-1.5 as-cards:border-border as-cards:bg-card as-cards:px-3";

type RowActionProps = Omit<ComponentProps<typeof Button>, "variant" | "size" | "children" | "aria-label" | "title" | "asChild" | "onClick"> & {
  icon: ReactNode;
  /** One word, also found in `label`: what is seen is what is read out. */
  word: string;
  /** The whole action with its row, for screen readers. */
  label: string;
  /** Shown under the mouse. */
  title: string;
  onClick?: () => void;
  /** Opens this address: a call, or a page such as WhatsApp in another tab. */
  href?: string;
};

/** One button at the end of a CardTable's row. */
export function RowAction({ icon, word, label, title, href, onClick, className, ...props }: RowActionProps) {
  const inside = (
    <>
      {icon} <span className="as-table:hidden">{word}</span>
    </>
  );
  const shared = { variant: "ghost", size: "icon-sm", title, "aria-label": label, className: cn(WORDED, className) } as const;
  return href ? (
    <Button {...shared} asChild>
      <a href={href} onClick={onClick} {...(!href.startsWith("tel:") && { target: "_blank", rel: "noopener noreferrer" })}>
        {inside}
      </a>
    </Button>
  ) : (
    <Button {...shared} {...props} onClick={onClick}>
      {inside}
    </Button>
  );
}

/** What is hard to undo, last and one press further: cancelling, deleting. Its items are DropdownMenuItem. */
export function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  const t = useTranslations("common.list");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" title={t("more")} aria-label={label} className={WORDED}>
          <EllipsisVertical aria-hidden /> <span className="as-table:hidden">{t("more")}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
