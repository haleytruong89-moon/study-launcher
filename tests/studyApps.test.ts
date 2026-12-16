import { describe, expect, it } from "vitest";
import {
  appOrigin,
  keepLiveAppTasks,
  onTapSlugOf,
  studyAppCsp,
  studyAppHeaders,
  isStudyAppPathOf,
  isValidStudyAppSlug,
  looksLikeHtmlPage,
  slugifyStudyApp,
  studyAppPath,
  studyAppUrl,
} from "@/lib/studyApps";

const FAMILY = "10000000-0000-0000-0000-00000000000a";

describe("slugifyStudyApp", () => {
  it("drops Vietnamese marks and đ", () => {
    expect(slugifyStudyApp("Lập phương trình Toán 9")).toBe("lap-phuong-trinh-toan-9");
    expect(slugifyStudyApp("Hệ thức lượng trong tam giác vuông")).toBe("he-thuc-luong-trong-tam-giac-vuong");
    expect(slugifyStudyApp("Đơn 1 · Số nguyên")).toBe("don-1-so-nguyen");
  });
  it("gives a valid slug or nothing", () => {
    expect(isValidStudyAppSlug(slugifyStudyApp("Ước và bội (Bài 8)"))).toBe(true);
    expect(slugifyStudyApp("!!")).toBe("");
    expect(slugifyStudyApp("a")).toBe("");
    const long = slugifyStudyApp("ôn tập ".repeat(20));
    expect(long.length).toBeLessThanOrEqual(48);
    expect(isValidStudyAppSlug(long)).toBe(true);
  });
});

describe("isValidStudyAppSlug", () => {
  it("matches the SQL rule", () => {
    expect(isValidStudyAppSlug("lap-pt")).toBe(true);
    expect(isValidStudyAppSlug("9a")).toBe(true);
    expect(isValidStudyAppSlug("-lap")).toBe(false);
    expect(isValidStudyAppSlug("Lap")).toBe(false);
    expect(isValidStudyAppSlug("a")).toBe(false);
    expect(isValidStudyAppSlug("a/b")).toBe(false);
    expect(isValidStudyAppSlug("a".repeat(49))).toBe(false);
  });
});

describe("looksLikeHtmlPage", () => {
  it("accepts real pages", () => {
    expect(looksLikeHtmlPage("<!doctype html><html>")).toBe(true);
    expect(looksLikeHtmlPage("﻿\n  <!DOCTYPE html>\n<html lang=vi>")).toBe(true);
    expect(looksLikeHtmlPage("<!-- app -->\n<html>")).toBe(true);
  });
  it("refuses anything else", () => {
    expect(looksLikeHtmlPage("%PDF-1.7")).toBe(false);
    expect(looksLikeHtmlPage("<svg xmlns=...>")).toBe(false);
    expect(looksLikeHtmlPage("hello <html>")).toBe(false);
    expect(looksLikeHtmlPage("")).toBe(false);
  });
});

describe("paths", () => {
  it("builds a fresh path inside the family folder", () => {
    const p = studyAppPath(FAMILY, "lap-pt", "A1b2-C3d4E5f6G7");
    expect(p).toBe(`${FAMILY}/lap-pt-a1b2c3d4e5f6.html`);
    expect(isStudyAppPathOf(p, FAMILY)).toBe(true);
  });
  it("refuses another family or a nested path", () => {
    const p = studyAppPath(FAMILY, "lap-pt", "x1");
    expect(isStudyAppPathOf(p, "10000000-0000-0000-0000-00000000000b")).toBe(false);
    expect(isStudyAppPathOf(`${FAMILY}/a/b.html`, FAMILY)).toBe(false);
    expect(isStudyAppPathOf(`${FAMILY}/b.js`, FAMILY)).toBe(false);
  });
});

describe("headers", () => {
  const LAUNCHER = "https://launcher.example.com";
  it("gives the app no network and no framing when the Launcher address is unknown", () => {
    const csp = studyAppCsp(undefined);
    expect(csp).toContain("connect-src 'none'");
    expect(csp).not.toMatch(/https?:/);
    expect(studyAppCsp("not a url")).toContain("connect-src 'none'");
    expect(studyAppCsp("javascript:alert(1)")).toContain("connect-src 'none'");
  });
  it("lets the app fetch only its progress path (H6a), never the whole origin", () => {
    const csp = studyAppCsp(`${LAUNCHER}/some/path/`);
    expect(csp).toContain(`connect-src ${LAUNCHER}/api/on-tap/tien-do/;`);
    expect(csp.match(/https?:\/\/[^\s;]+/g)).toEqual([`${LAUNCHER}/api/on-tap/tien-do/`]);
    expect(csp).not.toContain("'self'");
  });
  it("keeps every other rule strict", () => {
    const csp = studyAppCsp(LAUNCHER);
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("form-action 'none'");
    expect(csp).toContain("img-src data: blob:");
    expect(csp).not.toContain("unsafe-eval");
    const headers = studyAppHeaders(LAUNCHER);
    expect(headers["Content-Security-Policy"]).toBe(csp);
    expect(headers["Cache-Control"]).toContain("no-store");
    expect(headers["X-Robots-Tag"]).toContain("noindex");
  });
  it("reads the origin of the Launcher address", () => {
    expect(appOrigin("https://x.vercel.app/a?b")).toBe("https://x.vercel.app");
    expect(appOrigin("http://localhost:3100")).toBe("http://localhost:3100");
    expect(appOrigin("")).toBe("");
  });
});

describe("studyAppUrl", () => {
  it("joins the launcher address and the slug", () => {
    expect(studyAppUrl("https://launcher.example.com/", "lap-pt")).toBe("https://launcher.example.com/on-tap/lap-pt");
    expect(studyAppUrl(undefined, "lap-pt")).toBe("/on-tap/lap-pt");
  });
});

describe("keepLiveAppTasks — a task for an app turned off ends (16/12/2026)", () => {
  const t = (deep_link: string | null) => ({ id: deep_link ?? "none", deep_link });
  it("drops tasks whose review app is off, keeps the rest", () => {
    const out = keepLiveAppTasks([t("https://x/on-tap/lsdl-6"), t("https://x/on-tap/toan-6?a=1"), t("https://english.example/app"), t(null)], new Set(["toan-6"]));
    expect(out.map((x) => x.id)).toEqual(["https://x/on-tap/toan-6?a=1", "https://english.example/app", "none"]);
  });
  it("keeps every task when the apps could not be read (fail-closed)", () => {
    expect(keepLiveAppTasks([t("/on-tap/lsdl-6")], null)).toHaveLength(1);
  });
  it("onTapSlugOf reads the slug only from an /on-tap/ link", () => {
    expect([onTapSlugOf("/on-tap/hk1-anh-9/"), onTapSlugOf("https://x/on-tapx/a"), onTapSlugOf(null)]).toEqual(["hk1-anh-9", null, null]);
  });
});
