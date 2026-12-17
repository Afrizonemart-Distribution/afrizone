// The reference catalogues, and the slugs code looks up by hand.
//
// This file exists because of a specific failure: production had every table
// migration 0018 creates and NONE of the catalogue rows, so `CredentialType`
// was empty. Nothing errored. A worker simply could not submit a document,
// because there was no document type to pick.
//
// The tests below are the cheap half of preventing that. The other half is
// scripts/reference-data.sql actually being applied.
import { describe, it, expect } from "vitest";
import {
  CATEGORIES,
  CREDENTIAL_TYPES,
  SKILLS,
  TAX_RATES,
} from "../prisma/reference";

describe("the catalogue is internally consistent", () => {
  it("has no duplicate slugs", () => {
    const skillSlugs = SKILLS.map((s) => s.slug);
    const credSlugs = CREDENTIAL_TYPES.map((c) => c.slug);
    expect(new Set(skillSlugs).size).toBe(skillSlugs.length);
    expect(new Set(credSlugs).size).toBe(credSlugs.length);
  });

  it("has no duplicate category names", () => {
    // The production insert is keyed on name, because Category has no unique
    // constraint. Two rows with the same name would make that key ambiguous.
    const names = CATEGORIES.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("has no duplicate jurisdiction+category tax rates", () => {
    const keys = TAX_RATES.map((t) => `${t.jurisdiction}|${t.category}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

