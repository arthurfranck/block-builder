import { test, expect } from "./helpers";

test.describe("paces", () => {
  test("a recent race time gives paces and a race-time equivalent", async ({ app, page }) => {
    await app.showSetup();
    await expect(page.locator("#paceHint")).toContainText(/Paces: easy \d:\d\d\/km, tempo \d:\d\d\/km/);
    await app.showPlan();
    await expect(page.locator('#plan .summary .stat[data-stat="target"]')).toContainText("Half marathon target");
  });

  test("a faster race time gives faster paces", async ({ app, page }) => {
    await app.showSetup();
    const slow = await page.locator("#paceHint").textContent();
    await app.configure({ recTime: "42:00" });
    await app.showSetup();
    const fast = await page.locator("#paceHint").textContent();
    const easy = (s: string | null) => {
      const m = /easy (\d):(\d\d)/.exec(s!)!;
      return +m[1] * 60 + +m[2];
    };
    expect(easy(fast)).toBeLessThan(easy(slow));
  });

  test("no recent race: effort descriptions and a hint at the field (BB-27: not in the banner)", async ({
    app,
    page,
  }) => {
    await app.configure({ recDist: "0" });
    await expect(app.warnings().filter({ hasText: "Without a recent race time" })).toHaveCount(0);
    await expect(app.setupWarning()).toHaveCount(0);
    await app.showSetup();
    await expect(page.locator("#paceHint")).toHaveText("Add a recent race and time to get paces.");
    await app.showPlan();
    expect((await app.plan())[0].sessions.some((s) => /conversational pace/.test(s.desc))).toBe(true);
  });

  test("an unreadable time says so instead of quietly dropping the paces", async ({ app, page }) => {
    await app.configure({ recTime: "fast" });
    await expect(page.locator("#paceHint")).toContainText("Couldn't read fast as a 10K finish time");
    await expect(app.setupWarning()).toContainText("Some settings need a look: Finish time.");
    await expect(app.warnings()).toHaveCount(0);
    await app.showSetup();
    await expect(page.locator("#paceHint")).toContainText("for example 52:00");
  });

  /* "1:45" for a half means 1 h 45 min, not 1 min 45 s: the reading that fits the distance wins. */
  const paceHint = async (app: import("./helpers").App, page: import("@playwright/test").Page) => {
    await app.showSetup();
    return page.locator("#paceHint").textContent();
  };
  for (const c of [
    { recDist: "21.0975", short: "1:45", full: "1:45:00" },
    { recDist: "42.195", short: "3:30", full: "3:30:00" },
    { recDist: "10", short: "52", full: "52:00" },
  ]) {
    test(`${c.short} for a ${c.recDist} km race reads as ${c.full}`, async ({ app, page }) => {
      await app.configure({ recDist: c.recDist, recTime: c.full });
      const expected = await paceHint(app, page);
      expect(expected).toMatch(/^Paces: easy/);
      await app.configure({ recTime: c.short });
      expect(await paceHint(app, page)).toBe(expected);
      await expect(page.locator("#recTime")).toHaveValue(c.full);
      await expect(app.setupWarning()).toHaveCount(0);
    });
  }

  test("mm:ss stays minutes and seconds when that fits", async ({ app, page }) => {
    await app.configure({ recDist: "5", recTime: "25:00" });
    await app.showSetup();
    await expect(page.locator("#recTime")).toHaveValue("25:00");
    await expect(page.locator("#paceHint")).toContainText(/Paces: easy \d:\d\d\/km/);
  });

  test("picking the race after typing the time applies the right reading", async ({ app, page }) => {
    await app.configure({ recDist: "0", recTime: "1:45" });
    await app.configure({ recDist: "21.0975" });
    await app.showSetup();
    await expect(page.locator("#recTime")).toHaveValue("1:45:00");
    await expect(page.locator("#paceHint")).toContainText(/Paces: easy/);
  });

  test("a time that fits no reading for the distance is flagged", async ({ app, page }) => {
    await app.configure({ recDist: "5", recTime: "1:30" });
    await expect(page.locator("#paceHint")).toContainText("Couldn't read 1:30 as a 5K finish time");
    await expect(app.setupWarning()).toContainText("Finish time");
  });
});

test.describe("week shape", () => {
  test("the long run follows the long-run day", async ({ app }) => {
    await app.configure({ longDay: 5 });
    const weeks = await app.plan();
    for (const w of weeks.slice(0, -1))
      expect.soft(w.sessions.find((s) => s.kind === "long")!.day, `week ${w.n}`).toBe(5);
  });

  test("running days must match runs per week, otherwise a warning", async ({ app, page }) => {
    await app.showSetup();
    await page.locator('#daysSeg [data-day="3"]').click();
    await expect(page.locator("#daysCount")).toHaveText("(4 of 5)");
    await expect(app.fieldWarning("days")).toContainText("You picked 4 running days for 5 runs a week");
    await expect(app.fieldWarning("days")).toBeVisible();
    await app.showPlan();
    await expect(app.setupWarning()).toContainText("Some settings need a look: Running days.");
    await expect(app.warnings().filter({ hasText: "running days for" })).toHaveCount(0);
  });

  test("picking the right days places runs on those days", async ({ app, page }) => {
    await app.runs(3);
    for (const d of [1, 3, 6])
      await expect(page.locator(`#daysSeg [data-day="${d}"]`)).toHaveAttribute("aria-pressed", "true");
    await page.locator('#daysSeg [data-day="3"]').click();
    await page.locator('#daysSeg [data-day="2"]').click();
    await app.showPlan();
    for (const w of (await app.plan()).slice(0, -1))
      expect
        .soft(
          w.sessions.map((s) => s.day),
          `week ${w.n}`,
        )
        .toEqual([1, 2, 6]);
  });
});

test.describe("run types", () => {
  test("turning off every quality type leaves only easy running", async ({ app }) => {
    for (const id of ["tempo", "intervals", "hills", "racepace"]) await app.typeToggle(id);
    await app.showPlan();
    await expect(app.fieldWarning("types")).toContainText("No quality run types are ticked");
    await expect(app.setupWarning()).toContainText("Run types");
    expect((await app.plan()).flatMap((w) => w.sessions).some((s) => s.kind === "hard")).toBe(false);
  });

  test("run types are chips grouped Easy / Quality, with the details folded away", async ({ app, page }) => {
    await app.showSetup();
    const names = (g: string) => page.getByRole("group", { name: g }).locator("label.tchip").allInnerTexts();
    expect(await names("Easy")).toEqual(["Easy run", "Long run", "Recovery run", "Easy + strides"]);
    expect(await names("Quality")).toEqual([
      "Tempo",
      "Intervals",
      "Hill repeats",
      "Fartlek",
      "Progression run",
      "Race pace",
    ]);
    const on = await page.locator("#typeChips input:checked").count();
    await expect(page.locator("#typesCount")).toHaveText(`Tap a session to switch it on or off. ${on} of 10 on.`);
    await expect(page.locator("#types")).toBeHidden();
    await expect(page.locator("#btnAddType")).toBeHidden();
  });

  test("a chip switches its run type with the keyboard and keeps focus", async ({ app, page }) => {
    await app.showSetup();
    const tempo = page.locator("#t-on-tempo");
    const was = await tempo.isChecked();
    const count = async () => +/(\d+) of/.exec((await page.locator("#typesCount").textContent())!)![1];
    const before = await count();
    await tempo.focus();
    await page.keyboard.press("Space");
    await expect(tempo).toBeChecked({ checked: !was });
    await expect(tempo).toBeFocused();
    await expect(page.locator("label.tchip:has(#t-on-tempo)")).toHaveClass(was ? /off/ : /^(?!.*off)/);
    expect(await count()).toBe(before + (was ? -1 : 1));
  });

  test("run type chips are in French when the page is", async ({ app, page }) => {
    await app.setLang("fr");
    await page.keyboard.press("Escape");
    await app.showSetup();
    await expect(page.getByRole("group", { name: "Qualité" })).toBeVisible();
    await expect(page.locator("#typesMore > summary")).toContainText("Personnaliser les séances");
    await expect(page.locator("#typesCount")).toContainText(/\d+ sur \d+ activées/);
  });

  test("easy cannot be turned off, long can", async ({ app, page }) => {
    await app.showSetup();
    await expect(page.locator("#t-on-easy")).toBeDisabled();
    await expect(page.locator("#t-on-long")).toBeEnabled();
  });

  test("with the long run type off, no run is a long run", async ({ app }) => {
    await app.typeToggle("long");
    await app.showPlan();
    const sessions = (await app.plan()).flatMap((w) => w.sessions);
    expect(sessions.some((s) => s.kind === "long")).toBe(false);
    await expect(app.warnings()).toHaveCount(0);
  });

  test("a renamed run type shows on its chip and in the plan", async ({ app, page }) => {
    await app.openCustomise();
    await page.locator("#t-name-tempo").fill("Threshold");
    await page.locator("#t-name-tempo").dispatchEvent("change");
    await expect(page.locator("label.tchip:has(#t-on-tempo)")).toHaveText("Threshold");
    await app.showPlan();
    expect((await app.plan()).flatMap((w) => w.sessions).some((s) => s.name === "Threshold")).toBe(true);
  });

  test("a custom run type can be added and removed", async ({ app, page }) => {
    await app.openCustomise();
    const n = await page.locator("#types .type").count();
    await app.pick("#btnAddType");
    const custom = page.locator("#types .type").last();
    await expect(custom.locator(".tname")).toHaveValue("Custom run");
    const quality = page.getByRole("group", { name: "Quality" });
    await expect(quality.getByRole("checkbox", { name: "Use Custom run" })).toBeChecked();
    await expect(custom.locator("details")).toHaveAttribute("open", "");
    await custom.locator('select[data-f="kind"]').selectOption("easy");
    await expect(
      page.getByRole("group", { name: "Easy" }).getByRole("checkbox", { name: "Use Custom run" }),
    ).toBeVisible();
    await expect(quality.getByRole("checkbox", { name: "Use Custom run" })).toHaveCount(0);
    await custom.getByRole("button", { name: /Remove/ }).click();
    await expect(page.locator("#types .type")).toHaveCount(n);
  });

  test("too many quality types for the week triggers a warning", async ({ app }) => {
    await app.typeToggle("fartlek");
    await app.typeToggle("progression");
    await app.runs(4);
    await app.showPlan();
    await expect(app.fieldWarning("types")).toContainText(/quality run types with 4 runs a week/);
  });
});

test.describe("warnings", () => {
  test("a short marathon block: at Weeks of training, named in the banner (BB-27)", async ({ app, page }) => {
    await app.configure({ dist: "m", weeks: 8 });
    await app.showSetup();
    await expect(app.fieldWarning("weeks")).toBeVisible();
    await expect(app.fieldWarning("weeks")).toContainText(/8 weeks is short for a marathon\. 14 or more/);
    await expect(page.locator("#weeks")).toHaveAttribute("aria-describedby", "fw-weeks");
    await app.showPlan();
    // the example's 30 km and 12 km are also low for a marathon: every setting is named once, in form order
    await expect(app.setupWarning()).toContainText(
      "Some settings need a look: Weeks of training, Weekly volume, Longest recent run.",
    );
    await expect(app.warnings().filter({ hasText: "is short for a" })).toHaveCount(0);
  });

  test("a block over 24 weeks", async ({ app }) => {
    await app.configure({ weeks: 26 });
    await expect(app.fieldWarning("weeks")).toContainText(/Blocks over 24 weeks tend to go stale/);
  });

  test("a low starting volume", async ({ app }) => {
    await app.configure({ curVol: 10 });
    await expect(app.fieldWarning("curVol")).toContainText(/10 km\/week is a low starting point/);
    await expect(app.setupWarning()).toContainText("Weekly volume");
  });

  test("a race date too close for the block length", async ({ app }) => {
    await app.configure({ raceDate: "2026-11-22" });
    await expect(app.fieldWarning("date")).toContainText(/week 1 started on/);
    await expect(app.setupWarning()).toContainText("Race date");
  });

  test("the example banner goes away after the first change", async ({ app, page }) => {
    await expect(page.locator("#plan .banner.info")).toBeVisible();
    await app.configure({ curVol: 35 });
    await expect(page.locator("#plan .banner.info")).toHaveCount(0);
  });
});

test.describe("New plan starts blank", () => {
  test.beforeEach(async ({ app, page, mobile }) => {
    await page.locator("#btnNew").click();
    // phones walk the setup steps (BB-34, tested below); these tests use the full form
    if (mobile) await page.locator('#introNav [data-intro="skip"]').click();
  });

  test("the setup is empty and only Easy is ticked", async ({ app, page }) => {
    await app.showSetup();
    await expect(page.locator('#runsSeg button[aria-pressed="true"]')).toHaveCount(0);
    await expect(page.locator('#runsSeg [data-runs="1"]')).toBeVisible();
    await expect(page.locator('#runsSeg [data-runs="2"]')).toBeVisible();
    await expect(page.locator('#daysSeg button[aria-pressed="true"]')).toHaveCount(0);
    await expect(page.locator("#longDay")).toHaveValue("-1");
    await expect(page.locator('#distSeg button[aria-pressed="true"]')).toHaveCount(0);
    for (const id of ["raceDate", "weeks", "curVol", "curLong", "recTime"])
      await expect(page.locator("#" + id)).toHaveValue("");
    await expect(page.locator("#recDist")).toHaveValue("0");
    const ticked = await page
      .locator("#typeChips input[type=checkbox]:checked")
      .evaluateAll((els) => els.map((e) => e.id));
    expect(ticked).toEqual(["t-on-easy"]);
  });

  test("no plan until distance, race date, weeks, runs per week and weekly volume are set; longest run optional (BB-72)", async ({
    app,
    page,
  }) => {
    await app.showPlan();
    await expect(page.locator("table.grid")).toHaveCount(0);
    await expect(page.locator("#plan .banner.info")).toContainText("Fill in the setup");
    await expect(page.locator("#plan .banner.info li")).toHaveText([
      "Choose a distance.",
      "Pick the race date.",
      "Enter the weeks of training (3 to 30).",
      "Enter your current weekly volume.",
      "Choose how many runs per week.",
    ]);
    await app.configure({ runs: 3, curVol: 25 });
    await app.showPlan();
    await expect(page.locator("table.grid")).toHaveCount(0);
    await expect(page.locator("#plan .banner.info li")).toHaveCount(3);
    await app.configure({ dist: "hm", raceDate: "2027-02-28", weeks: 12 });
    await app.showPlan();
    await expect(page.locator("table.grid")).toBeVisible();
    expect(await app.plan()).toHaveLength(12);
  });

  test("a new plan is not saved while incomplete, then saves itself once it can be built (BB-32)", async ({
    app,
    page,
  }) => {
    await expect(page.locator("#btnSave"), "no Save or Keep button on a new plan").toBeHidden();
    // weekly volume is suggested (BB-71); runs per week is still missing
    await app.configure({ dist: "hm", raceDate: "2027-02-28", weeks: 12 });
    await page.waitForTimeout(1800);
    await expect(page.locator("#saveStatus")).toHaveText("Not saved");
    expect(await page.evaluate(() => localStorage.getItem("bb-plans"))).toBeNull();
    await app.configure({ runs: 4 });
    await expect(page.locator("#saveStatus")).toContainText("Saved in this browser", { timeout: 5000 });
    const saved = Object.values(
      await page.evaluate(() => JSON.parse(localStorage.getItem("bb-plans") || "{}")),
    ) as any[];
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ inputs: { dist: "hm", weeks: 12, curVol: 55, runs: 4 } });
  });

  test("a plan built from the blank setup has only easy runs", async ({ app }) => {
    await app.configure({ dist: "hm", raceDate: "2027-02-28", weeks: 12, runs: 2, curVol: 20, curLong: 8 });
    await app.showPlan();
    const weeks = await app.plan();
    expect(
      weeks
        .flatMap((w) => w.sessions)
        .filter((s) => s.kind !== "race")
        .every((s) => s.kind === "easy" || s.kind === "long"),
    ).toBe(true);
    for (const w of weeks.slice(0, -1)) expect.soft(w.sessions, `week ${w.n}`).toHaveLength(2);
  });
});

test.describe("suggested weekly volume (BB-71)", () => {
  test.beforeEach(async ({ app, page, mobile }) => {
    await page.locator("#btnNew").click();
    if (mobile) await page.locator('#introNav [data-intro="skip"]').click();
  });
  const vol = (page: import("@playwright/test").Page) => page.locator("#curVol");
  const hint = (page: import("@playwright/test").Page) => page.locator("#volHint");

  test("the distance and the level fill the weekly volume, with a hint, until a number is typed", async ({
    app,
    page,
  }) => {
    await app.showSetup();
    await expect(vol(page)).toHaveValue("");
    await expect(hint(page)).toBeHidden();
    await app.pick('#distSeg [data-dist="hm"]');
    await expect(vol(page)).toHaveValue("55");
    await expect(hint(page)).toHaveText("Suggested for your experience and distance. Change it to what you run now.");
    await expect(hint(page)).toBeVisible();
    const h = (id: string) => page.locator("#" + id).evaluate((e) => e.getBoundingClientRect().height);
    expect(await h("curLong"), "the hint does not stretch the longest-run box beside it").toBe(await h("curVol"));
    await app.pick('#levelSeg [data-level="new"]');
    await expect(vol(page)).toHaveValue("30");
    await app.pick('#distSeg [data-dist="m"]');
    await expect(vol(page)).toHaveValue("40");
    await app.pick('#levelSeg [data-level="experienced"]');
    await expect(vol(page)).toHaveValue("100");

    await app.setField("curVol", 42);
    await expect(hint(page)).toBeHidden();
    await app.pick('#levelSeg [data-level="regular"]');
    await app.pick('#distSeg [data-dist="5k"]');
    await expect(vol(page), "a typed volume is never replaced").toHaveValue("42");
  });

  test("a custom distance gets a suggestion between the nearest two", async ({ app, page }) => {
    await app.showSetup();
    await app.pick('#distSeg [data-dist="custom"]');
    await app.setField("customKm", 15);
    await expect(vol(page)).toHaveValue("47");
    await app.setField("customKm", 30);
    await expect(vol(page)).toHaveValue("61");
  });

  test("a cleared field takes the suggestion again on the next change", async ({ app, page }) => {
    await app.showSetup();
    await app.pick('#distSeg [data-dist="10k"]');
    await app.setField("curVol", 33);
    await app.setField("curVol", "");
    await app.pick('#levelSeg [data-level="experienced"]');
    await expect(vol(page)).toHaveValue("65");
    await expect(hint(page)).toBeVisible();
  });

  test("the hint is in French too", async ({ app, page }) => {
    await app.showSetup();
    await app.pick('#distSeg [data-dist="hm"]');
    await app.setLang("fr");
    await app.closePrefs();
    await app.showSetup();
    await expect(hint(page)).toHaveText(
      "Suggestion selon votre expérience et votre distance. Remplacez-la par ce que vous courez aujourd'hui.",
    );
  });
});

test("the example plan and a loaded plan keep their weekly volume when the distance or level changes (BB-71)", async ({
  app,
  page,
}) => {
  await app.showSetup();
  await expect(page.locator("#curVol")).toHaveValue("30");
  await app.pick('#distSeg [data-dist="m"]');
  await app.pick('#levelSeg [data-level="experienced"]');
  await expect(page.locator("#curVol")).toHaveValue("30");
  await expect(page.locator("#volHint")).toBeHidden();
});

test.describe("optional longest recent run (BB-72)", () => {
  test.beforeEach(async ({ app, page, mobile }) => {
    await page.locator("#btnNew").click();
    if (mobile) await page.locator('#introNav [data-intro="skip"]').click();
  });

  test("the field says it is optional and shows the estimate from the weekly volume", async ({ app, page }) => {
    await app.showSetup();
    await expect(page.locator('label[for="curLong"]')).toHaveText("Longest recent run (km, optional)");
    await expect(page.locator("#curLong")).toHaveAttribute("placeholder", "");
    await app.setField("curVol", 30);
    await expect(page.locator("#curLong")).toHaveAttribute("placeholder", "≈ 10.5");
    await app.setField("curVol", 60);
    await expect(page.locator("#curLong")).toHaveAttribute("placeholder", "≈ 21");
  });

  test("a marathon plan builds without it and does not warn about a longest run never entered", async ({
    app,
    page,
  }) => {
    await app.configure({ dist: "m", raceDate: "2027-03-14", weeks: 16, runs: 4, curVol: 30 });
    await app.showPlan();
    await expect(page.locator("table.grid")).toBeVisible();
    await expect(app.fieldWarning("curLong")).toBeHidden();
    await app.setField("curLong", 12);
    await app.showPlan();
    await expect(app.fieldWarning("curLong")).toContainText("A longest recent run under 14 km");
  });

  test("the label is in French too", async ({ app, page }) => {
    await app.setLang("fr");
    await app.closePrefs();
    await app.showSetup();
    await expect(page.locator('label[for="curLong"]')).toHaveText("Plus longue sortie récente (km, facultatif)");
  });
});

test.describe("experience level (BB-49)", () => {
  const hardRuns = (w: import("./helpers").Week) => w.sessions.filter((s) => ["hard", "tempo"].includes(s.kind)).length;

  test("Regular by default, and New builds a gentler plan", async ({ app, page }) => {
    await app.showSetup();
    await expect(page.locator('#levelSeg [data-level="regular"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#levelHint")).toHaveText(
      "Up to 2 hard runs a week from 5 runs a week. A lighter week every 4th week.",
    );
    expect((await app.plan())[0].sessions.some((s) => ["hard", "tempo"].includes(s.kind))).toBe(true);

    await app.pick('#levelSeg [data-level="new"]');
    await expect(page.locator('#levelSeg [data-level="new"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#levelHint")).toContainText("No hard runs in the first phase");
    await app.showPlan();
    const weeks = await app.plan();
    for (const w of weeks)
      expect(hardRuns(w), `week ${w.n} (${w.phase})`).toBeLessThanOrEqual(/base/i.test(w.phase) ? 0 : 1);
    expect(weeks.filter((w) => w.cutback).map((w) => w.n)).toEqual([3, 6, 9]);
  });

  test("the choice is in French too", async ({ app, page }) => {
    await app.pick('#levelSeg [data-level="experienced"]');
    await app.showPlan();
    await app.setLang("fr");
    await app.closePrefs();
    await app.showSetup();
    await expect(page.locator('#levelSeg [data-level="experienced"]')).toHaveText("Confirmé");
    await expect(page.locator("#levelHint")).toContainText("à partir de 4 sorties");
  });
});

test.describe("setup steps on phones (BB-34)", () => {
  test.beforeEach(async ({ app, page, mobile }) => {
    test.skip(!mobile, "phone-only behaviour");
    await page.locator("#btnNew").click();
  });
  const nav = (page: import("@playwright/test").Page) => page.locator("#introNav");
  const next = (page: import("@playwright/test").Page) => nav(page).locator('[data-intro="next"]');

  test("a new plan opens on step 1 with three choices, and a goal card moves on to step 2", async ({ app, page }) => {
    await expect(page.locator("#setup")).toBeVisible();
    await expect(nav(page).locator(".intro-step")).toHaveText("Step 1 of 4 · Goal");
    await expect(page.locator("#introCards .icard")).toHaveText([
      /^Train for a race/,
      /^Personal plan/,
      /^Quick workout/,
    ]);
    await expect(page.locator('#setup .sec[data-step="2"]')).toBeHidden();
    await page.locator('#introCards [data-goal="race"]').tap();
    await expect(nav(page).locator(".intro-step")).toHaveText("Step 2 of 4 · Race");
    await expect(page.locator('#setup .sec[data-step="2"]')).toBeVisible();
    await expect(page.locator('#setup .sec[data-step="1"]')).toBeHidden();
  });

  test("each step checks its own fields before Next, then the plan is built", async ({ app, page }) => {
    await page.locator('#introCards [data-goal="race"]').tap();
    await next(page).tap();
    await expect(page.locator("#introErr")).toHaveText(
      "Before going on: Choose a distance. Pick the race date. Enter the weeks of training (3 to 30).",
    );
    await page.locator('#distSeg [data-dist="10k"]').tap();
    await app.setField("raceDate", "2027-02-28");
    await app.setField("weeks", 10);
    await next(page).tap();
    await expect(nav(page).locator(".intro-step")).toHaveText("Step 3 of 4 · Your running now");
    await expect(page.locator("#introErr")).toBeHidden();
    // BB-71: the weekly volume is already suggested for a regular 10K runner; BB-72: the longest run is optional,
    // so step 3 needs no typing and shows the estimate it will use
    await expect(page.locator("#curVol")).toHaveValue("40");
    await expect(page.locator("#curLong")).toHaveValue("");
    await expect(page.locator("#curLong")).toHaveAttribute("placeholder", "≈ 14");
    await next(page).tap();
    await expect(nav(page).locator(".intro-step")).toHaveText("Step 4 of 4 · Your week");
    await expect(nav(page).locator('[data-intro="next"]')).toHaveText("Build my plan");
    await next(page).tap();
    await expect(page.locator("#introErr")).toHaveText("Before going on: Choose how many runs per week.");
    await page.locator('#runsSeg [data-runs="4"]').tap();
    await expect(nav(page).locator(".intro-prev svg")).toBeVisible();
    await next(page).tap();
    await expect(page.locator("#plan")).toBeVisible();
    await expect(page.locator("#introNav")).toBeHidden();
    expect(await app.plan()).toHaveLength(10);
    await expect(page.locator("#planName")).toHaveValue("10K block");
  });

  test("Back returns to the previous step, and Show all settings leaves the steps", async ({ app, page }) => {
    await page.locator('#introCards [data-goal="fitness"]').tap();
    await expect(nav(page).locator(".intro-step")).toHaveText("Step 2 of 4 · Focus and dates");
    await nav(page).locator('[data-intro="back"]').tap();
    await expect(nav(page).locator(".intro-step")).toHaveText("Step 1 of 4 · Goal");
    await nav(page).locator('[data-intro="skip"]').tap();
    await expect(nav(page)).toBeHidden();
    for (const n of ["1", "2", "3", "4"])
      await expect(page.locator(`#setup .sec[data-step="${n}"]`).first()).toBeVisible();
  });

  test("the Quick workout card opens the quick workout", async ({ app, page }) => {
    await page.locator('#introCards [data-intro="quick"]').tap();
    await expect(page.locator("#modalRoot .modal").getByRole("heading")).toHaveText("Quick workout");
  });
});

test("on desktop a new plan shows the whole form, grouped in four sections (BB-34)", async ({ app, page, mobile }) => {
  test.skip(mobile, "desktop-only behaviour");
  await page.locator("#btnNew").click();
  await expect(page.locator("#introNav")).toBeHidden();
  await expect(page.locator("#setup .sec h3")).toHaveText([
    "Goal",
    "Race",
    "Your running now",
    "Week shape",
    "Run types",
  ]);
  await page.locator('#goalSeg [data-goal="fitness"]').click();
  await expect(page.locator("#secRaceH")).toHaveText("Focus and dates");
});
