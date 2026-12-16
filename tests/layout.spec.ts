import { test, expect } from "./helpers";

const overflowing = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    return [...document.querySelectorAll<HTMLElement>("body *")]
      .filter((e) => e.offsetParent && !e.closest(".grid-wrap, svg, .modal-bg"))
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && (r.right > W + 1 || r.left < -1);
      })
      .map((e) => `${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}.${[...e.classList].join(".")}`);
  });

test("nothing sticks out of the page on the plan view", async ({ app, page }) => {
  await app.showPlan();
  expect(await overflowing(page)).toEqual([]);
});

test("nothing sticks out of the page on the settings view", async ({ app, page }) => {
  await app.openCustomise();
  await page
    .locator("#types details")
    .first()
    .evaluate((d: HTMLDetailsElement) => (d.open = true));
  expect(await overflowing(page)).toEqual([]);
});

test("long names wrap instead of breaking the layout", async ({ app, page }) => {
  await app.showSetup();
  await page.locator('#raceBox [data-race="edit"]').click();
  await page.locator("#rName").fill("Semi-marathon international de la ville de Boulogne-Billancourt et des environs");
  await page.locator("#rCity").fill("Boulogne-Billancourt");
  await page.locator('#raceBox [data-race="save"]').click();
  await app.showPlan();
  expect(await overflowing(page)).toEqual([]);
});

const NIGHT = "rgb(11, 15, 16)";
const DAY = "rgb(242, 245, 244)";
const bg = (page: any) => page.locator("body");

test("dark is the default theme, even on a device set to light", async ({ app, page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await expect(bg(page)).toHaveCSS("background-color", NIGHT);
  await expect(page.locator('#themeSeg [data-theme-v="dark"]')).toHaveAttribute("aria-pressed", "true");
});

test("the light theme is kept after a reload", async ({ app, page }) => {
  await app.setTheme("light");
  await expect(bg(page)).toHaveCSS("background-color", DAY);
  await page.reload();
  await expect(bg(page)).toHaveCSS("background-color", DAY);
  await expect(page.locator('#themeSeg [data-theme-v="light"]')).toHaveAttribute("aria-pressed", "true");
});

test("Auto follows the device setting", async ({ app, page }) => {
  await app.setTheme("auto");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(bg(page)).toHaveCSS("background-color", DAY);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(bg(page)).toHaveCSS("background-color", NIGHT);
});

test("the volt accent is only on today and the primary button", async ({ app, page }) => {
  const VOLT = "rgb(212, 255, 58)";
  await expect(page.locator("#btnSave")).toHaveCSS("background-color", VOLT);
  await expect(page.locator(".today")).toHaveCSS("border-top-color", VOLT);
  const others = await page.evaluate(
    (volt) =>
      [...document.querySelectorAll("body *")]
        .filter((el) => !el.closest(".today, .btn.primary"))
        .filter((el) => {
          const c = getComputedStyle(el);
          return [c.color, c.backgroundColor, c.borderTopColor].includes(volt);
        })
        .map((el) => el.tagName + "." + el.className),
    VOLT,
  );
  expect(others).toEqual([]);
});

test("the page loads without script errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/index.html");
  await expect(page.locator("table.grid")).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe("display and language panel", () => {
  test("theme and language stay behind the gear until it is opened", async ({ app, page }) => {
    await expect(page.locator("#btnSave")).toBeVisible();
    await expect(page.locator("#langSel")).toBeHidden();
    await expect(page.locator("#themeSeg")).toBeHidden();
    await expect(page.locator("#btnPrefs")).toHaveAttribute("aria-expanded", "false");
    await app.openPrefs();
    await expect(page.locator("#btnPrefs")).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator('#themeSeg [data-theme-v="dark"]')).toBeFocused();
    expect(await overflowing(page)).toEqual([]);
  });

  test("Escape closes the panel and puts focus back on the gear", async ({ app, page }) => {
    await app.openPrefs();
    await page.keyboard.press("Escape");
    await expect(page.locator("#prefsPanel")).toBeHidden();
    await expect(page.locator("#btnPrefs")).toBeFocused();
  });

  test("a tap outside closes the panel, a tap inside keeps it open", async ({ app, page }) => {
    await app.setTheme("light");
    await expect(page.locator("#prefsPanel")).toBeVisible();
    await page.locator(".brand").click();
    await expect(page.locator("#prefsPanel")).toBeHidden();
  });

  /** The open panel's edges against the viewport. */
  const panelBox = (page: import("@playwright/test").Page) =>
    page.locator("#prefsPanel").evaluate((e) => {
      const r = e.getBoundingClientRect();
      return { left: r.left, right: r.right, vw: document.documentElement.clientWidth };
    });

  /** The panel keeps 8 px from both window edges (0.5 px allowed for sub-pixel layout). */
  const expectInside = async (page: import("@playwright/test").Page, at: string) => {
    await expect.poll(async () => (await panelBox(page)).left, `left edge ${at}`).toBeGreaterThanOrEqual(7.5);
    const b = await panelBox(page);
    expect(b.right, `right edge ${at}`).toBeLessThanOrEqual(b.vw - 7.5);
  };

  /* Where the header wraps the gear to the left (Playwright sweep, 2026-11-26): English 864-1056 px, French 928-1104 px.
     Phones keep their own size. */
  for (const [lang, widths] of [
    ["en", [864, 960, 1024, 1056, 1440]],
    ["fr", [928, 1088, 1104, 1440]],
  ] as const) {
    test(`the panel opens fully on screen in ${lang}, also where the header wraps the gear to the left (BB-92)`, async ({
      app,
      page,
      mobile,
    }) => {
      if (lang === "fr") await app.setLang("fr");
      await app.closePrefs();
      for (const width of mobile ? [page.viewportSize()!.width] : widths) {
        if (!mobile) await page.setViewportSize({ width, height: 800 });
        await app.openPrefs();
        await expectInside(page, `at ${width}px (${lang})`);
        await app.closePrefs();
      }
    });
  }

  test("the panel stays on screen when the window is resized while it is open (BB-92)", async ({
    app,
    page,
    mobile,
  }) => {
    test.skip(mobile, "phones do not resize");
    await app.openPrefs();
    await page.setViewportSize({ width: 960, height: 800 });
    await expectInside(page, "after resizing to 960px");
  });

  test("the panel stays on screen when switching language while it is open moves the gear (BB-92)", async ({
    app,
    page,
    mobile,
  }) => {
    test.skip(mobile, "the gear stays put on phones");
    /* 1088 px: English keeps the gear on the right, French wraps it left; 880 px: the other way round */
    for (const width of [1088, 880]) {
      await page.setViewportSize({ width, height: 800 });
      await app.setLang("en");
      await app.closePrefs();
      await app.setLang("fr"); /* opens the panel, then switches with it open */
      await expectInside(page, `after switching to French at ${width}px`);
      await app.closePrefs();
    }
  });
});

test.describe("run colours follow effort", () => {
  /** Dot colour of each run type chip in the settings, by type id. */
  const dots = (page: import("@playwright/test").Page) =>
    page.evaluate(() =>
      Object.fromEntries(
        [...document.querySelectorAll<HTMLInputElement>("#typeChips input")].map((i) => [
          i.id.replace("t-on-", ""),
          getComputedStyle(i.parentElement!.querySelector(".kind-dot")!).backgroundColor,
        ]),
      ),
    );

  test("six steps from recovery to race; steady and hard quality sessions differ", async ({ app, page }) => {
    await app.showSetup();
    const c = await dots(page);
    expect(new Set([c.recovery, c.easy, c.long, c.tempo, c.intervals]).size).toBe(5);
    expect([c.progression, c.racepace, c.fartlek]).toEqual([c.tempo, c.tempo, c.tempo]);
    expect(c.hills).toBe(c.intervals);
    expect(c.strides).toBe(c.easy);
    await app.showPlan();
    const race = await page
      .locator("#plan .ses.race")
      .first()
      .evaluate((e) => getComputedStyle(e, "::before").backgroundColor);
    expect(Object.values(c)).not.toContain(race);
  });

  test("a custom quality type takes the hard colour", async ({ app, page }) => {
    await app.openCustomise();
    await page.locator("#btnAddType").click();
    const c = await dots(page);
    const custom = Object.keys(c).find((k) => k.startsWith("c"))!;
    expect(c[custom]).toBe(c.intervals);
  });

  test("runs in the plan use the colour of their run type", async ({ app, page }) => {
    await app.showSetup();
    const c = await dots(page);
    const byName = await page.evaluate(() =>
      Object.fromEntries(
        [...document.querySelectorAll<HTMLInputElement>("#typeChips input")].map((i) => [
          i.parentElement!.textContent!.trim(),
          i.id.replace("t-on-", ""),
        ]),
      ),
    );
    await app.showPlan();
    const bars = await page
      .locator("#plan .ses")
      .evaluateAll((els) =>
        els.map((e) => [e.querySelector(".t")!.textContent!, getComputedStyle(e, "::before").backgroundColor]),
      );
    const checked = bars.filter(([name]) => byName[name]);
    expect(new Set(checked.map(([name]) => name)).size).toBeGreaterThanOrEqual(3);
    for (const [name, colour] of checked) expect.soft(colour, name).toBe(c[byName[name]]);
  });
});

test("type: Archivo expanded for the brand and big numbers, Inter elsewhere, uppercase only on small labels (BB-22)", async ({
  app,
  page,
}) => {
  // BB-89: both typefaces come from fonts/ in the repo, and are really loaded, not just named in the CSS
  await page.evaluate(() => document.fonts.ready);
  const faces = await page.evaluate(() =>
    [...document.fonts].map((f) => ({
      family: f.family.replace(/"/g, ""),
      weight: f.weight,
      stretch: f.stretch,
      status: f.status,
    })),
  );
  expect(faces.map((f) => f.family).sort()).toEqual(["Archivo", "Archivo", "Inter", "Inter"]);
  expect(faces.filter((f) => f.family === "Archivo").every((f) => f.weight === "700 800" && f.stretch === "125%")).toBe(
    true,
  );
  expect(faces.filter((f) => f.family === "Inter").every((f) => f.weight === "400 700")).toBe(true);
  expect(
    faces.filter((f) => f.status === "loaded").map((f) => f.family),
    "the latin files load",
  ).toEqual(expect.arrayContaining(["Archivo", "Inter"]));
  expect(await page.locator('link[href*="fonts.g"]').count()).toBe(0);
  const style = (sel: string) =>
    page
      .locator(sel)
      .first()
      .evaluate((e) => {
        const c = getComputedStyle(e);
        return {
          family: c.fontFamily.split(",")[0].replace(/"/g, ""),
          stretch: c.fontStretch,
          transform: c.textTransform,
          size: parseFloat(c.fontSize),
        };
      });
  for (const sel of [".brand", ".stat b", ".wkcell .n"])
    expect(await style(sel)).toMatchObject({ family: "Archivo", stretch: "125%", transform: "none" });
  for (const sel of ["body", ".ses .k", ".wkcell .km", ".plan-name"]) expect((await style(sel)).family).toBe("Inter");
  expect(await page.evaluate(() => getComputedStyle(document.body).fontVariantNumeric)).toBe("tabular-nums");
  // every uppercase text on the plan view is a small label (13px or less)
  const big = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("body *")]
      .filter(
        (e) =>
          e.offsetParent &&
          getComputedStyle(e).textTransform === "uppercase" &&
          parseFloat(getComputedStyle(e).fontSize) > 13,
      )
      .map((e) => e.className || e.tagName),
  );
  expect(big).toEqual([]);
});

test("cards separate by surface, not borders; only Today is lifted; controls keep their borders (BB-31)", async ({
  app,
  page,
}) => {
  for (const theme of ["dark", "light"] as const) {
    if (theme === "light") await app.setTheme("light");
    const css = (sel: string) =>
      page
        .locator(sel)
        .first()
        .evaluate((e) => {
          const c = getComputedStyle(e);
          return {
            border: parseFloat(c.borderTopWidth) + parseFloat(c.borderLeftWidth),
            shadow: c.boxShadow,
            bg: c.backgroundColor,
          };
        });
    const pageBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    for (const sel of [".profile", ".grid-wrap"]) {
      const c = await css(sel);
      expect(c.border, `${sel} (${theme})`).toBe(0);
      expect(c.bg, `${sel} stands out from the page by its surface (${theme})`).not.toBe(pageBg);
      expect(c.shadow, `${sel} has no lift (${theme})`).toBe("none");
    }
    expect(
      await page
        .locator("table.grid td.day")
        .first()
        .evaluate((e) => parseFloat(getComputedStyle(e).borderLeftWidth)),
    ).toBe(0);
    expect((await css(".today")).shadow).toMatch(/rgba\(.*\d+px \d+px/);
    for (const sel of [".btn", "#curVol"])
      expect((await css(sel)).border, `${sel} keeps its border (${theme})`).toBeGreaterThan(0);
  }
});
