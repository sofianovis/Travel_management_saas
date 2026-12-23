import assert from "node:assert/strict";
import { test } from "node:test";
import {
  airportCode,
  completeLegs,
  emptyLeg,
  freeOnFlight,
  groupLanding,
  legProblems,
  legsOfTrip,
  proposedArrivalDays,
  routeOf,
  tripOf,
  wayBack,
  withStop,
  withoutLeg,
} from "./flight.ts";

const leg = (over) => ({ ...emptyLeg, ...over });
const ALG = "مطار هواري بومدين (ALG)";
const JED = "مطار الملك عبد العزيز (JED)";
const direct = leg({
  airline: "AH",
  number: "AH 5480",
  origin: ALG,
  destination: JED,
  date: "2027-02-20",
  departureTime: "21:30",
  arrivalTime: "04:10",
});
const back = leg({ origin: JED, destination: ALG, date: "2027-03-06", departureTime: "09:00" });
const problems = (over) =>
  legProblems({ outbound: [direct], return: [back], ...over }).map((p) => `${p.direction}.${p.index}.${p.field}: ${p.problem}`);

test("airports are shown by their code when they have one", () => {
  assert.equal(airportCode(ALG), "ALG");
  assert.equal(airportCode("Oran"), "Oran");
  assert.deepEqual(routeOf([direct]), ["ALG", "JED"]);
  assert.deepEqual(routeOf([]), []);
});

test("landing earlier than leaving means the day after", () => {
  assert.equal(proposedArrivalDays(direct), 1);
  assert.equal(proposedArrivalDays({ departureTime: "10:00", arrivalTime: "16:00" }), 0);
  assert.equal(proposedArrivalDays({ departureTime: "", arrivalTime: "04:10" }), 0);
  assert.equal(completeLegs([direct])[0].arrivalDays, 1);
  assert.equal(completeLegs([{ ...direct, arrivalDays: "2" }])[0].arrivalDays, 2);
  assert.equal(groupLanding({ outbound: completeLegs([direct]), return: [] }), "2027-02-21");
  assert.equal(groupLanding(null), "");
});

test("a stop splits the last plane, and removing it joins them again", () => {
  const legs = withStop([direct]);
  assert.equal(legs.length, 2);
  assert.deepEqual([legs[0].destination, legs[0].arrivalTime, legs[0].number], ["", "", "AH 5480"]);
  assert.deepEqual([legs[1].destination, legs[1].arrivalTime, legs[1].date, legs[1].number], [JED, "04:10", "2027-02-20", ""]);
  legs[0].destination = "Istanbul (IST)";
  // The second plane leaves from the stop.
  assert.equal(completeLegs(legs)[1].origin, "Istanbul (IST)");
  assert.deepEqual(routeOf(completeLegs(legs)), ["ALG", "IST", "JED"]);
  assert.deepEqual(withoutLeg(legs, 1), [direct]);
  assert.deepEqual(withoutLeg(legs, 0), [legs[1]]);

  const home = wayBack(legs);
  assert.deepEqual(routeOf(completeLegs(home)), ["JED", "IST", "ALG"]);
  assert.deepEqual([home[0].date, home[0].number, home[0].airline], ["", "", "AH"]);
});

test("points at the field that contradicts the flight", () => {
  assert.deepEqual(problems({}), []);
  assert.deepEqual(problems({ outbound: [{ ...direct, arrivalDays: "0" }] }), ["outbound.0.arrivalTime: landsBefore"]);
  assert.deepEqual(problems({ return: [{ ...back, destination: JED }] }), ["return.0.destination: sameAirport"]);
  assert.deepEqual(problems({ return: [{ ...back, date: "2027-02-20" }] }), ["return.0.date: leavesBefore"]); // still in the air
  assert.deepEqual(problems({ return: [{ ...back, date: "2027-02-21", departureTime: "02:00" }] }), ["return.0.date: leavesBefore"]);
  assert.deepEqual(problems({ return: [{ ...back, date: "2027-02-21", departureTime: "" }] }), []);
  assert.deepEqual(problems({ outbound: [emptyLeg], return: [emptyLeg] }), []);
});

test("a programme takes its trip from the first and last planes", () => {
  const flight = { outbound: completeLegs([direct]), return: completeLegs([back]) };
  assert.deepEqual(tripOf(flight), {
    airline: "AH",
    departure: "2027-02-20",
    departureTime: "21:30",
    departurePort: ALG,
    arrivalPort: JED,
    returnDate: "2027-03-06",
    returnTime: "09:00",
  });
  // And the other way: a typed trip starts the flight's form.
  const typed = legsOfTrip(tripOf(flight));
  assert.deepEqual(typed.outbound, [{ ...direct, number: "", arrivalTime: "" }]);
  assert.deepEqual(typed.return, [leg({ airline: "AH", date: "2027-03-06", departureTime: "09:00" })]);
});

test("seats left on the plane", () => {
  assert.equal(freeOnFlight({ seats: 100, taken: 88 }), 12);
  assert.equal(freeOnFlight({ seats: 10, taken: 12 }), 0);
  assert.equal(freeOnFlight({ seats: null, taken: 12 }), null);
});
