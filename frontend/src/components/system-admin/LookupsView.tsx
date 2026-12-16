"use client";

import Link from "next/link";
import { ArrowLeft, Building, Library, MapPin, Plane } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { queryKeys, useAirlines, useAirports, useHotels } from "@/lib/api/queries";
import { airlineSchema, airportSchema, hotelSchema } from "@/lib/forms/lookups";
import { LookupPanel } from "./LookupPanel";

/** The lists every agency picks from in its forms (platform admins only; the app shell guards the page). */
export function LookupsView() {
  const airlines = useAirlines();
  const hotels = useHotels();
  const airports = useAirports();

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-800">
            <Library className="text-primary" aria-hidden /> البيانات المرجعية
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">شركات الطيران والفنادق والمطارات المقترحة لكل الوكالات.</p>
        </div>
        <Button asChild variant="outline" className="bg-card">
          <Link href="/system-admin">
            <ArrowLeft aria-hidden className="rtl:rotate-180" /> إدارة المنصة
          </Link>
        </Button>
      </div>

      <Tabs defaultValue="airlines">
        <TabsList
          variant="line"
          aria-label="القوائم المرجعية"
          className="mb-4 w-full justify-start gap-1 overflow-x-auto overflow-y-hidden pb-1.5 group-data-horizontal/tabs:h-auto"
        >
          <TabsTrigger value="airlines" className="flex-none px-3 py-2">
            <Plane aria-hidden /> شركات الطيران
          </TabsTrigger>
          <TabsTrigger value="hotels" className="flex-none px-3 py-2">
            <Building aria-hidden /> الفنادق
          </TabsTrigger>
          <TabsTrigger value="airports" className="flex-none px-3 py-2">
            <MapPin aria-hidden /> المطارات
          </TabsTrigger>
        </TabsList>
        <TabsContent value="airlines">
          <LookupPanel
            title="شركات الطيران"
            addLabel="إضافة شركة طيران"
            endpoint="/lookups/airlines"
            queryKey={queryKeys.airlines}
            schema={airlineSchema}
            detail={{ field: "code", label: "الرمز (مثل AH)" }}
            entries={airlines.data?.map((a) => ({ id: a.id, name: a.name, detail: a.code }))}
            isError={airlines.isError}
          />
        </TabsContent>
        <TabsContent value="hotels">
          <LookupPanel
            title="الفنادق"
            addLabel="إضافة فندق"
            endpoint="/lookups/hotels"
            queryKey={queryKeys.hotels}
            schema={hotelSchema}
            detail={{ field: "city", label: "المدينة" }}
            entries={hotels.data?.map((h) => ({ id: h.id, name: h.name, detail: h.city }))}
            isError={hotels.isError}
          />
        </TabsContent>
        <TabsContent value="airports">
          <LookupPanel
            title="المطارات"
            addLabel="إضافة مطار"
            endpoint="/lookups/airports"
            queryKey={queryKeys.airports}
            schema={airportSchema}
            detail={{ field: "code", label: "الرمز (مثل ALG)" }}
            entries={airports.data?.map((a) => ({ id: a.id, name: a.name, detail: a.code }))}
            isError={airports.isError}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
