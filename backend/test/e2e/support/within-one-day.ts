/**
 * Runs before each e2e file (`setupFiles` in vitest.config.e2e.ts).
 *
 * The tests compare the API's "today" with dates chosen a few seconds earlier.
 * When midnight in Algeria fell in between, they failed although the API was
 * right. So a file that would start in the last two minutes of the day starts
 * just after midnight instead. The slowest one measured needed 17 seconds from
 * its start to its last date.
 */
import { addDays, businessDate, businessDayStart } from '../../../src/common/dates.js';

const LONGEST_FILE = 120_000;

const left = businessDayStart(addDays(businessDate(), 1)).getTime() - Date.now();
if (left < LONGEST_FILE) {
  console.log(`Midnight in Algeria is ${Math.ceil(left / 1000)} seconds away: waiting for it to pass.`);
  await new Promise((resolve) => setTimeout(resolve, left + 100));
}
