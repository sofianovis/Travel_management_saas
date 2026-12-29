import { useTranslations } from "use-intl";
import { MENU, type MenuItem } from "./menu";

/**
 * The title of a page of the menu: the same name and the same icon as in the menu.
 * On phones the top bar already shows the name, so the title is only read out.
 */
export function PageTitle({ page }: { page: MenuItem["name"] }) {
  const t = useTranslations("shell.nav");
  const Icon = MENU.find((item) => item.name === page)!.icon;
  return (
    <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-800 max-md:sr-only">
      <Icon className="text-gray-500" aria-hidden /> {t(page)}
    </h1>
  );
}
