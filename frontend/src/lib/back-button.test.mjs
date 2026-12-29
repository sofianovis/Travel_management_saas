import assert from "node:assert/strict";
import { test } from "node:test";
import { createBackButton } from "./back-button.ts";

/** A browser with its list of pages; moves are answered a moment later, as in a real one. */
function browser(start = "https://app/bookings", { alone = false, state = null } = {}) {
  const list = [...(alone ? [] : [{ url: "https://app/", state: null }]), { url: start, state }];
  let at = list.length - 1;
  let listener = () => {};
  const timers = [];
  /** Put off for a real time, not just until the page is idle. */
  const later = [];
  const page = { scrollY: 0 };
  const location = {
    get href() {
      return list[at].url;
    },
    get pathname() {
      return new URL(list[at].url).pathname;
    },
  };
  const go = (steps) => {
    const move = () => {
      if (!list[at + steps]) return;
      list[at].scrollY = page.scrollY;
      at += steps;
      listener();
      // As browsers do, after the event.
      page.scrollY = list[at].scrollY ?? page.scrollY;
    };
    // Later than what the page itself put off with setTimeout(…, 0).
    timers.push(() => timers.push(move));
  };
  const history = {
    get length() {
      return list.length;
    },
    get state() {
      return list[at].state;
    },
    pushState(state, _, url) {
      list[at].scrollY = page.scrollY;
      list.splice(++at, Infinity, { url: new URL(url, list[at - 1].url).href, state });
    },
    replaceState: (state, _, url) => (list[at] = { ...list[at], url: new URL(url, list[at].url).href, state }),
    go,
  };
  return {
    api: {
      history,
      location,
      get scrollY() {
        return page.scrollY;
      },
      scrollTo: ({ top }) => (page.scrollY = top),
      requestAnimationFrame: (run) => timers.push(run),
      addEventListener: (_, run) => (listener = run),
      setTimeout: (run, ms) => (ms > 0 ? later : timers).push(run),
    },
    page,
    urls: () => list.map(({ url }) => url),
    at: () => at,
    press: (steps = -1) => go(steps),
    settle() {
      while (timers.length || later.length) (timers.shift() ?? later.shift())();
    },
  };
}

/** A window that closes on Back, or stays when `asks`. */
function open(back, { asks = false } = {}) {
  const it = { pressed: 0, close: () => {} };
  it.close = back.hold(() => {
    it.pressed++;
    if (!asks) it.close();
  });
  return it;
}

test("Back closes the window and stays on the page", () => {
  const b = browser();
  const back = createBackButton(b.api);
  const it = open(back);
  b.settle();
  assert.equal(b.urls().length, 3);
  b.press();
  b.settle();
  assert.equal(it.pressed, 1);
  assert.equal(b.at(), 1);
  assert.equal(b.urls()[1], "https://app/bookings");
});

test("a window closed another way leaves nothing behind", () => {
  const b = browser();
  const back = createBackButton(b.api);
  const it = open(back);
  b.settle();
  it.close();
  b.settle();
  assert.equal(b.at(), 1);
  // The next press leaves the page, as always.
  b.press();
  b.settle();
  assert.equal(b.at(), 0);
});

test("a window that asks first holds the next press too", () => {
  const b = browser();
  const back = createBackButton(b.api);
  const it = open(back, { asks: true });
  b.settle();
  for (const times of [1, 2, 3]) {
    b.press();
    b.settle();
    assert.equal(it.pressed, times);
    assert.equal(b.at(), 2);
  }
});

test("one press closes one window, the last opened", () => {
  const b = browser();
  const back = createBackButton(b.api);
  const [first, second] = [open(back), open(back)];
  b.settle();
  b.press();
  b.settle();
  assert.deepEqual([first.pressed, second.pressed], [0, 1]);
  b.press();
  b.settle();
  assert.deepEqual([first.pressed, second.pressed], [1, 1]);
  assert.equal(b.at(), 1);
});

test("one window closing as another opens", () => {
  const b = browser();
  const back = createBackButton(b.api);
  const first = open(back);
  b.settle();
  first.close();
  const second = open(back);
  b.settle();
  assert.equal(b.at(), 2);
  b.press();
  b.settle();
  assert.deepEqual([first.pressed, second.pressed], [0, 1]);
  // Also when the entry is already on its way out.
  const third = open(back);
  b.settle();
  third.close();
  b.api.setTimeout(() => {});
  const fourth = open(back);
  b.settle();
  b.press();
  b.settle();
  assert.equal(fourth.pressed, 1);
  assert.equal(b.at(), 1);
});

test("filters changed while the entry is held are kept", () => {
  const b = browser();
  const back = createBackButton(b.api);
  const it = open(back, { asks: true });
  b.settle();
  back.replaceAddress("/bookings?type=Hotel");
  b.press();
  b.settle();
  assert.equal(b.api.location.href, "https://app/bookings?type=Hotel");
  back.replaceAddress("/bookings?type=Visa");
  it.close();
  b.settle();
  assert.equal(b.at(), 1);
  assert.equal(b.api.location.href, "https://app/bookings?type=Visa");
});

test("going to another page takes the entry away first", () => {
  const b = browser();
  const back = createBackButton(b.api);
  const it = open(back, { asks: true });
  b.settle();
  back.leave(() => b.api.history.pushState(null, "", "/customers"));
  b.settle();
  assert.deepEqual(b.urls(), ["https://app/", "https://app/bookings", "https://app/customers"]);
  assert.equal(it.pressed, 0);
  // The new page opens a window before the old one's is gone.
  const other = open(back);
  b.settle();
  it.close();
  b.press();
  b.settle();
  assert.deepEqual([it.pressed, other.pressed], [0, 1]);
  assert.equal(b.api.location.pathname, "/customers");
  b.press();
  b.settle();
  assert.equal(b.api.location.pathname, "/bookings");
});

test("the last of two pages asked for is the one reached", () => {
  const b = browser();
  const back = createBackButton(b.api);
  open(back, { asks: true });
  b.settle();
  const reached = [];
  back.leave(() => reached.push("first"));
  back.leave(() => reached.push("second"));
  b.settle();
  assert.deepEqual(reached, ["second"]);
  back.leave(() => reached.push("at once"));
  assert.equal(reached.at(-1), "at once");
});

test("an entry left behind is taken away", () => {
  // The page was loaded again while a window was open.
  const b = browser();
  open(createBackButton(b.api), { asks: true });
  b.settle();
  createBackButton(b.api);
  b.settle();
  assert.equal(b.at(), 1);
  // Forward comes to it: back again.
  b.press(1);
  b.settle();
  assert.equal(b.at(), 1);
});

test("a page left by an ordinary link is found again in one press", () => {
  const b = browser();
  const back = createBackButton(b.api);
  const it = open(back);
  b.settle();
  b.api.history.pushState(null, "", "/customers");
  it.close();
  b.settle();
  b.press();
  b.settle();
  assert.equal(b.at(), 1);
  assert.equal(b.api.location.pathname, "/bookings");
});

test("the page stays where it is scrolled", () => {
  const b = browser();
  const back = createBackButton(b.api);
  const page = open(back, { asks: true });
  b.settle();
  b.page.scrollY = 900;
  b.press();
  b.settle();
  assert.equal(b.page.scrollY, 900);
  page.close();
  b.settle();
  assert.equal(b.page.scrollY, 900);
});

test("a page that changed by itself is not undone", () => {
  const b = browser();
  const back = createBackButton(b.api);
  const it = open(back);
  b.settle();
  b.api.history.replaceState(null, "", "/login");
  it.close();
  b.settle();
  assert.equal(b.api.location.pathname, "/login");
});

test("leaving after the question goes to the page before", () => {
  const b = browser();
  const back = createBackButton(b.api);
  const page = open(back, { asks: true });
  b.settle();
  b.press();
  b.settle();
  assert.equal(page.pressed, 1);
  assert.equal(back.goBack(), true);
  b.settle();
  assert.equal(b.at(), 0);
  page.close();
  b.settle();
  assert.equal(b.at(), 0);
});

test("the question closing as one leaves takes nothing more away", () => {
  const b = browser();
  // Two pages before this one: one step too many would show.
  b.api.history.pushState(null, "", "/settings");
  const back = createBackButton(b.api);
  open(back, { asks: true });
  b.settle();
  b.press();
  b.settle();
  const question = open(back);
  b.settle();
  const at = b.at();
  assert.equal(back.goBack(), true);
  question.close();
  b.settle();
  assert.equal(b.at(), at - 2);
  assert.equal(b.api.location.pathname, "/bookings");
});

test("staying when the browser asks in turn: the page is held again", () => {
  const b = browser();
  const back = createBackButton(b.api);
  const page = open(back, { asks: true });
  b.settle();
  const { go } = b.api.history;
  b.api.history.go = () => {}; // Another site before this one, and "stay" answered.
  assert.equal(back.goBack(), true);
  b.settle();
  b.api.history.go = go;
  b.press();
  b.settle();
  assert.equal(page.pressed, 1);
});

test("no page to go back to, in a tab of its own", () => {
  const b = browser("https://app/settings", { alone: true });
  const back = createBackButton(b.api);
  open(back, { asks: true });
  b.settle();
  b.press();
  b.settle();
  assert.equal(back.goBack(), false);
  back.leave(() => b.api.history.replaceState(null, "", "/"));
  b.settle();
  assert.equal(b.api.location.pathname, "/");
  assert.equal(b.at(), 0);
});
