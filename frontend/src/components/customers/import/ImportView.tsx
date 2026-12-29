"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, FileSpreadsheet, FileUp, ScanLine } from "lucide-react";
import { useTranslations } from "use-intl";
import { useCan } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ImportSource } from "@/lib/api/types";
import { oneOf, replaceQuery } from "@/lib/list-params";
import { LeaveGuard } from "@/components/form/LeaveGuard";
import { CustomerFormDialog, type CustomerFormTarget } from "../CustomerFormDialog";
import { CustomerProfileDialog } from "../CustomerProfileDialog";
import { ExcelImport } from "./ExcelImport";
import { LoseLinesDialog } from "./LoseLinesDialog";
import { PassportImport } from "./PassportImport";
import { useExcelList } from "./use-excel-list";
import { useImportLines } from "./use-import-lines";
import { PHOTO_REQUIRED, usePassportBatch, type PhotoLine } from "./use-passport-batch";

const SOURCES: readonly ImportSource[] = ["passports", "excel"];

/** Many customers at once (phase 2, piece 1): passport photos or an Excel list. Needs the "list.import" right. */
export function ImportView() {
  const t = useTranslations("imports");
  const can = useCan();

  return (
    <div>
      <div className="mb-6">
        <Button asChild variant="link" size="xs" className="mb-2 px-0">
          <Link href="/customers">
            <ArrowRight aria-hidden className="ltr:rotate-180" /> {t("back")}
          </Link>
        </Button>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-800">
          <FileUp className="text-gray-500" aria-hidden /> {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>
      {can("list.import") ? <Imports /> : <p className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800">{t("noRight")}</p>}
    </div>
  );
}

function Imports() {
  const t = useTranslations("imports");
  const source = oneOf(useSearchParams().get("from"), SOURCES, "passports");
  // Both live here, so going from one tab to the other loses nothing.
  const passports = usePassportBatch(useImportLines<PhotoLine>("passports", PHOTO_REQUIRED));
  const excel = useExcelList();
  const [viewing, setViewing] = useState<string | null>(null);
  const [form, setForm] = useState<CustomerFormTarget | null>(null);

  return (
    <>
      <Tabs value={source} onValueChange={(next) => replaceQuery({ from: next })}>
        <TabsList className="mb-4 max-w-full group-data-horizontal/tabs:h-11">
          <TabsTrigger value="passports" className="px-4">
            <ScanLine aria-hidden /> {t("tabs.passports")}
          </TabsTrigger>
          <TabsTrigger value="excel" className="px-4">
            <FileSpreadsheet aria-hidden /> {t("tabs.excel")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="passports">
          <PassportImport batch={passports} onOpenCustomer={setViewing} />
        </TabsContent>
        <TabsContent value="excel">
          <ExcelImport list={excel} onOpenCustomer={setViewing} />
        </TabsContent>
      </Tabs>

      <LeaveGuard active={passports.unsaved || excel.unsaved} Question={LoseLinesDialog} />
      <CustomerProfileDialog
        customerId={viewing}
        onClose={() => setViewing(null)}
        onEdit={(customer) => {
          setViewing(null);
          setForm({ kind: "edit", customer });
        }}
      />
      <CustomerFormDialog
        target={form}
        onClose={() => {
          setForm(null);
          // Their passport may be the one of a line now.
          passports.askAgain();
          excel.askAgain();
        }}
        onOpenCustomer={(id) => {
          setForm(null);
          setViewing(id);
        }}
      />
    </>
  );
}
