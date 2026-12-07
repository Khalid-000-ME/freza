import { Suspense } from "react";
import { FlightSearch } from "@/components/flights/FlightSearch";

export const metadata = { title: "Flights · Freza" };

/** Search results: the form at the top, flights and the freeze panel below. */
export default function FlightsPage() {
  return (
    <main className="pb-28 pt-16">
      <Suspense>
        <FlightSearch variant="results" />
      </Suspense>
    </main>
  );
}
