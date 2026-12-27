"use client";

import Link from "next/link";
import { useTranslations } from "use-intl";
import { ArrowLeft, Building, Library, MapPin, Plane } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { queryKeys, useAirlines, useAirports, useHotels } from "@/lib/api/queries";
import { airlineSchema, airportSchema, hotelSchema } from "@/lib/forms/lookups";
import { LookupPanel } from "./LookupPanel";

/** The lists every agency picks from in its forms (platform admins only; the app shell guards the page). */
export function LookupsView() {
  const t = useTranslations("platform.lookups");
  const page = useTranslations();
  const airlines = useAirlines();
  const hotels = useHotels();
  const airports = useAirports();

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-800">
            <Library className="text-gray-500" aria-hidden /> {page("common.titles.lookups")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Button asChild variant="outline" className="bg-card">
          <Link href="/system-admin">
            <ArrowLeft aria-hidden className="rtl:rotate-180" /> {page("shell.nav.platform")}
          </Link>
        </Button>
      </div>

      <Tabs defaultValue="airlines">
        <TabsList
          variant="line"
          aria-label={t("lists")}
          className="mb-4 w-full justify-start gap-1 overflow-x-auto overflow-y-hidden pb-1.5 group-data-horizontal/tabs:h-auto"
        >
          <TabsTrigger value="airlines" className="flex-none px-3 py-2">
            <Plane aria-hidden /> {t("airlines")}
          </TabsTrigger>
          <TabsTrigger value="hotels" className="flex-none px-3 py-2">
            <Building aria-hidden /> {t("hotels")}
          </TabsTrigger>
          <TabsTrigger value="airports" className="flex-none px-3 py-2">
            <MapPin aria-hidden /> {t("airports")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="airlines">
          <LookupPanel
            title={t("airlines")}
            addLabel={t("addAirline")}
            endpoint="/lookups/airlines"
            queryKey={queryKeys.airlines}
            schema={airlineSchema}
            detail={{ field: "code", label: t("airlineCode") }}
            entries={airlines.data?.map((a) => ({ id: a.id, name: a.name, detail: a.code }))}
            isError={airlines.isError}
          />
        </TabsContent>
        <TabsContent value="hotels">
          <LookupPanel
            title={t("hotels")}
            addLabel={t("addHotel")}
            endpoint="/lookups/hotels"
            queryKey={queryKeys.hotels}
            schema={hotelSchema}
            detail={{ field: "city", label: t("city"), help: t("cityHelp") }}
            entries={hotels.data?.map((h) => ({ id: h.id, name: h.name, detail: h.city }))}
            isError={hotels.isError}
          />
        </TabsContent>
        <TabsContent value="airports">
          <LookupPanel
            title={t("airports")}
            addLabel={t("addAirport")}
            endpoint="/lookups/airports"
            queryKey={queryKeys.airports}
            schema={airportSchema}
            detail={{ field: "code", label: t("airportCode") }}
            entries={airports.data?.map((a) => ({ id: a.id, name: a.name, detail: a.code }))}
            isError={airports.isError}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
