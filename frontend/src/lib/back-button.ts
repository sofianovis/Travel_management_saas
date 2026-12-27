/**
 * The browser's Back button closes the window on screen, not the page
 * (docs/FORMS.md). While windows are open, one extra entry of the same page
 * stands in the browser's history: Back uses it up, and the window on top is
 * asked to close. Once none is left, the entry is taken away again.
 *
 * One entry whatever the number of windows, written a moment later: a window
 * that closes as another opens changes nothing. The entry carries a mark, so
 * that one left behind (the page was loaded again, or reached by Forward) is
 * recognised and taken away too. Kept free of imports so `npm test` can run
 * it with Node alone.
 */

export interface Browser {
  history: Pick<History, "pushState" | "replaceState" | "go" | "length" | "state">;
  location: Pick<Location, "href" | "pathname">;
  scrollY: number;
  scrollTo(options: { top: number; behavior: "instant" }): void;
  requestAnimationFrame(run: () => void): unknown;
  addEventListener(type: "popstate", listener: () => void): void;
  setTimeout(run: () => void, ms: number): unknown;
}

interface Hold {
  onBack: () => void;
}

const MARK = { heldForWindow: true };
const isMarked = (state: unknown) => (state as Partial<typeof MARK> | null)?.heldForWindow === true;
const pathOf = (address: string) => new URL(address).pathname;

export function createBackButton(browser: Browser) {
  const { history, location } = browser;
  /** What Back asks to close, the last one first. */
  const open: Hold[] = [];
  /** Those of a page being left: they no longer hold anything. */
  const left = new WeakSet<Hold>();
  /** The browser stands on the extra entry. */
  let held = isMarked(history.state);
  /** The page's address, as its filters change; null while there is no extra entry. */
  let address = held ? location.href : null;
  /** The extra entry is being taken away: the browser answers a moment later. */
  let removing = false;
  /** To do once it is away. */
  let next: (() => void) | null = null;
  /** The browser's moves so far. */
  let moves = 0;

  const holding = () => open.filter((hold) => !left.has(hold));
  const elsewhere = () => address !== null && pathOf(address) !== location.pathname;
  const leaveWindows = () => open.forEach((hold) => left.add(hold));
  /** Another address for the entry the browser stands on. Next.js keeps its own state beside ours. */
  const rename = (to: string) => history.replaceState(held ? { ...MARK } : null, "", to);

  const remove = () => {
    removing = true;
    history.go(-1);
  };

  const settle = () => {
    if (removing) return;
    // On another page: our entry is behind it, and is taken away if Back ever comes to it.
    if (elsewhere()) {
      held = false;
      address = null;
    }
    const wanted = holding().length > 0;
    if (wanted && !held) {
      address = location.href;
      history.pushState({ ...MARK }, "", address);
      held = true;
    } else if (!wanted && held) remove();
  };
  const settleSoon = () => void browser.setTimeout(settle, 0);

  const onPopState = () => {
    const removed = removing;
    const wasHeld = held;
    moves++;
    removing = false;
    held = isMarked(history.state);

    if (elsewhere()) {
      // Further back than our entry: the page is leaving, its windows with it.
      address = null;
      leaveWindows();
    } else if (address !== null) {
      // The filters changed meanwhile: the entry underneath still has the old ones.
      if (location.href !== address) rename(address);
      // The browser goes back to where the page was scrolled when the entry was added: stay here.
      const top = browser.scrollY;
      browser.requestAnimationFrame(() => browser.scrollTo({ top, behavior: "instant" }));
      if (!held) address = null;
    }

    const then = next;
    next = null;
    // After Next.js's own answer to this move, which would cancel a change of page.
    if (removed && then) return void browser.setTimeout(then, 0);
    if (!removed && wasHeld && !held) holding().at(-1)?.onBack();
    // What is still open holds the next press.
    settleSoon();
  };

  browser.addEventListener("popstate", onPopState);
  // Left by this page before it was loaded again.
  if (held) settleSoon();

  return {
    /** Back calls `onBack` instead of leaving the page, until the function returned is called. */
    hold(onBack: () => void): () => void {
      const hold = { onBack };
      open.push(hold);
      settleSoon();
      return () => {
        open.splice(open.indexOf(hold), 1);
        settleSoon();
      };
    },
    /** Another address for the same page (its filters), without asking the server for anything. */
    replaceAddress(to: string) {
      rename(to);
      if (address !== null) address = location.href;
    },
    /** Goes to another page with `go`, once the extra entry is away: Back then returns to this page in one press. */
    leave(go: () => void) {
      leaveWindows();
      if (removing) next = go;
      else if (held && !elsewhere()) {
        next = go;
        remove();
      } else go();
    },
    /** Back, for someone who chose to leave although `hold` kept them. False when no page comes before this one. */
    goBack(): boolean {
      // Pushing our entry cut off what came after it: the list is all before us, but for that entry.
      if (history.length <= 2) return false;
      leaveWindows();
      address = null;
      // The question closes in the same moment: nothing more is taken away while the browser moves.
      removing = true;
      const before = moves;
      history.go(held ? -2 : -1);
      // Still here: the page before was another site's, and the person stayed when the browser asked in turn.
      browser.setTimeout(() => {
        if (moves !== before) return;
        removing = false;
        open.forEach((hold) => left.delete(hold));
        if (held) address = location.href;
      }, 1000);
      return true;
    },
  };
}

type BackButton = ReturnType<typeof createBackButton>;
let shared: BackButton | undefined;
/** The one of this browser tab; only called from effects and events, never on the server. */
export const backButton = (): BackButton => (shared ??= createBackButton(window));
