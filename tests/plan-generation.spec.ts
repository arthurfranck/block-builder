import { test, expect } from "./helpers";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (f: string) => readFileSync(path.join(__dirname, "..", f), "utf8");
const VERSION = read("src/app.js").match(/const VERSION = "([^"]+)"/)![1];

test.describe("default example plan", () => {
  test("opens on a 12-week half marathon plan ending on race day", async ({ app, page }) => {
    const weeks = await app.plan();
    expect(weeks).toHaveLength(12);
    expect(weeks[0].dates).toBe("9 Nov – 15 Nov");
    expect(weeks[11].dates).toBe("25 Jan – 31 Jan");
    const race = weeks[11].sessions.filter((s) => s.kind === "race");
    expect(race).toHaveLength(1);
    expect(race[0]).toMatchObject({ day: 6, km: 21.1 });
    await expect(page.locator("#planName")).toHaveValue("Half marathon block");
    await expect(page.locator("#plan .banner.info")).toBeVisible();
    await expect(page.locator("#saveStatus")).toHaveText("Not saved");
  });

  test("the footer shows the version", async ({ app, page }) => {
    await expect(page.locator("#appVersion")).toHaveText(`Block Builder v${VERSION}`);
  });

  test("index.html loads every script and stylesheet of its own with ?v= set to the page version (BB-74)", () => {
    const srcs = [...read("index.html").matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
    // BB-86: the engine is bundled into app.js, so two scripts.
    expect(srcs).toEqual([`theme.js?v=${VERSION}`, `app.js?v=${VERSION}`]);
    // BB-82: one stylesheet, versioned the same way
    const css = [...read("index.html").matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
    expect(css).toEqual([`styles.css?v=${VERSION}`]);
  });

  test("the latest CHANGELOG.md entry is the page version", () => {
    const top = read("CHANGELOG.md").match(/^## \[([^\]]+)\]/m)![1];
    expect(top).toBe(VERSION);
  });

  test("summary numbers match the grid", async ({ app, page }) => {
    const weeks = await app.plan();
    const totals = weeks.map((w) => w.sessions.reduce((a, s) => a + s.km, 0));
    // the plan starts after today and ends on race day: every week is still to go
    expect(await app.stat(0)).toBe(weeks.length);
    expect(await app.stat(1)).toBe(Math.round(Math.max(...totals)));
    const longest = Math.max(...weeks.flatMap((w) => w.sessions.filter((s) => s.kind === "long").map((s) => s.km)));
    expect(await app.stat(2)).toBe(longest);
    weeks.forEach((w, i) => expect(w.km).toBeCloseTo(totals[i], 1));
  });

  test("summary: weeks to go, peak week, longest run and target with units, no total km (BB-26)", async ({
    app,
    page,
  }) => {
    const stats = page.locator("#plan .summary .stat");
    await expect(stats.locator("span")).toHaveText(["weeks to go", "peak week", "longest run", "Half marathon target"]);
    await expect(stats.nth(1).locator("b small")).toHaveText("km");
    await expect(stats.nth(2).locator("b small")).toHaveText("km");
    await expect(stats.nth(3).locator("b")).toHaveText(/^\dh\d\d$/);
    await expect(stats.nth(3)).toHaveAttribute("title", /^\d:\d\d:\d\d$/);
    await expect(page.locator("#plan .summary")).not.toContainText("total");
    // a 13-week plan starts Mon 2 Nov: today (Fri 6 Nov) is in week 1, which still counts
    await app.configure({ weeks: 13 });
    expect(await app.stat(0)).toBe(13);
    await app.setLang("fr");
    await expect(stats.locator("span")).toHaveText([
      "semaines restantes",
      "semaine max",
      "sortie la plus longue",
      "Objectif semi-marathon",
    ]);
  });

  test("load profile draws one bar per week", async ({ app, page }) => {
    await expect(page.locator("#profileChart svg g")).toHaveCount((await app.plan()).length);
  });

  test("load profile: phase bands instead of a phase legend, race flag on the race week (BB-25)", async ({
    app,
    page,
  }) => {
    const chart = page.locator("#profileChart svg");
    await expect(chart.locator("rect.band")).toHaveCount(4);
    expect(await chart.locator("rect.band").evaluateAll((r) => r.map((e) => e.getAttribute("data-phase")))).toEqual([
      "base",
      "build",
      "peak",
      "taper",
    ]);
    await expect(chart.locator("text.band-lbl")).toHaveText(["base", "build", "peak", "taper"]);
    await expect(page.locator(".profile .legend")).toHaveText("long run");
    const weeks = await app.plan();
    const raceWeek = weeks.findIndex((w) => w.sessions.some((s) => s.kind === "race"));
    await expect(chart.locator("g.race")).toHaveCount(1);
    await expect(chart.locator("g").nth(raceWeek)).toHaveClass("race");
    await expect(chart.locator("g.race path.flag")).toHaveCount(1);
    await expect(chart.locator("g.race title")).toContainText("(race week)");
    // the plan starts after today (Fri 6 Nov): no current-week marker
    await expect(chart.locator(".today-mark")).toHaveCount(0);
    await expect(chart.locator("g.now")).toHaveCount(0);
  });

  test("load profile marks the current week and today (BB-25)", async ({ app, page }) => {
    await app.configure({ weeks: 13 }); // week 1 now starts Mon 2 Nov, so today (Fri 6 Nov) falls in it
    const chart = page.locator("#profileChart svg");
    await expect(chart.locator("g.now")).toHaveCount(1);
    await expect(chart.locator("g").first()).toHaveClass("now");
    await expect(chart.locator("g.now title")).toContainText("(this week)");
    const mark = chart.locator("line.today-mark");
    await expect(mark).toHaveCount(1);
    // Friday sits in the 5th seventh of week 1's slot
    const [x, bar] = await Promise.all([
      mark.getAttribute("x1"),
      chart
        .locator("g.now rect")
        .first()
        .evaluate((r) => ({ x: +r.getAttribute("x")!, w: +r.getAttribute("width")! })),
    ]);
    const slot = bar.w / 0.72;
    expect(+x!).toBeCloseTo(bar.x - slot * 0.14 + (slot * 4.5) / 7, 0);
  });
});

test.describe("race distances", () => {
  const cases = [
    { dist: "5k", km: 5, name: "5K block" },
    { dist: "10k", km: 10, name: "10K block" },
    { dist: "m", km: 42.2, name: "Marathon block" },
  ] as const;
  for (const c of cases) {
    test(`${c.dist}: race of ${c.km} km on the last Sunday`, async ({ app, page }) => {
      await app.configure({ dist: c.dist });
      const last = (await app.plan()).at(-1)!;
      expect(last.sessions.find((s) => s.kind === "race")).toMatchObject({ day: 6, km: c.km });
      await expect(page.locator("#planName")).toHaveValue(c.name);
    });
  }

  test("custom distance uses the km entered", async ({ app, page }) => {
    await app.configure({ dist: "custom", customKm: 15 });
    const last = (await app.plan()).at(-1)!;
    expect(last.sessions.find((s) => s.kind === "race")!.km).toBe(15);
    await expect(page.locator("#planName")).toHaveValue("15 km block");
  });
});

test.describe("plan length and dates", () => {
  test("weeks of training sets the number of weeks", async ({ app }) => {
    await app.configure({ weeks: 16 });
    expect(await app.plan()).toHaveLength(16);
  });

  test("weeks are clamped between 3 and 30", async ({ app }) => {
    await app.configure({ weeks: 1 });
    expect(await app.plan()).toHaveLength(3);
    await app.configure({ weeks: 45 });
    expect(await app.plan()).toHaveLength(30);
  });

  test("moving the race date moves the whole block", async ({ app }) => {
    await app.configure({ raceDate: "2027-04-11" });
    const weeks = await app.plan();
    expect(weeks.at(-1)!.dates).toBe("5 Apr – 11 Apr");
    expect(weeks[0].dates).toBe("18 Jan – 24 Jan");
  });

  test("a race on a Saturday puts race day on Saturday", async ({ app }) => {
    await app.configure({ raceDate: "2027-01-30" });
    const last = (await app.plan()).at(-1)!;
    expect(last.sessions.find((s) => s.kind === "race")!.day).toBe(5);
  });
});

test.describe("runs per week", () => {
  for (const runs of [1, 2, 3, 4, 5, 6, 7]) {
    test(`${runs} runs a week`, async ({ app }) => {
      await app.configure({ runs });
      for (const w of await app.plan()) {
        expect.soft(w.sessions, `week ${w.n}`).toHaveLength(runs);
        expect.soft(new Set(w.sessions.map((s) => s.day)).size, `week ${w.n} one run per day`).toBe(runs);
      }
    });
  }
});

test.describe("fitness goal", () => {
  test("builds from the start date with no race and no taper", async ({ app, page }) => {
    await app.configure({ goal: "fitness", startDate: "2026-11-16", weeks: 10 });
    const weeks = await app.plan();
    expect(weeks).toHaveLength(10);
    expect(weeks[0].dates).toBe("16 Nov – 22 Nov");
    expect(weeks.flatMap((w) => w.sessions).some((s) => s.kind === "race")).toBe(false);
    expect(weeks.some((w) => w.phase === "taper")).toBe(false);
    await expect(page.locator("#planName")).toHaveValue("10-week personal plan");
    await expect(page.locator("#hello")).toContainText("Your 10-week plan starts Monday 16 Nov");
  });

  test("a start date mid-week snaps to the next Monday", async ({ app }) => {
    await app.configure({ goal: "fitness", startDate: "2026-11-18" });
    expect((await app.plan())[0].dates).toBe("23 Nov – 29 Nov");
  });

  test("race fields are hidden", async ({ app, page }) => {
    await app.goal("fitness");
    await expect(page.locator("#raceDateF")).toBeHidden();
    await expect(page.locator("#raceBox")).toBeHidden();
    await expect(page.locator("#startDateF")).toBeVisible();
  });
});

test.describe("recovery after the race (BB-42)", () => {
  test("off by default; 2 weeks adds easy weeks after race day without moving the race", async ({ app, page }) => {
    await app.showSetup();
    await expect(page.locator('#recSeg [data-rec="0"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#recHint")).toHaveText("The plan ends on race day.");
    await app.showPlan();
    const before = await app.plan();
    const toGo = await page.locator('.summary .stat[data-stat="togo"] b').textContent();

    await app.pick('#recSeg [data-rec="2"]');
    await expect(page.locator("#recHint")).toContainText("Easy weeks after race day");
    await app.showPlan();
    const weeks = await app.plan();
    expect(weeks).toHaveLength(before.length + 2);
    expect(weeks[before.length - 1].sessions.some((s) => s.kind === "race")).toBe(true);
    for (const w of weeks.slice(-2)) {
      expect(w.phase).toBe("recovery");
      expect(w.sessions.every((s) => ["easy", "recovery"].includes(s.kind))).toBe(true);
    }
    await expect(page.locator('.summary .stat[data-stat="togo"] b')).toHaveText(toGo!);
    await expect(page.locator('.band[data-phase="recovery"]')).toHaveCount(1);
  });

  test("not offered for a personal plan", async ({ app, page }) => {
    await app.goal("fitness");
    await expect(page.locator("#recWeeksF")).toBeHidden();
  });
});
