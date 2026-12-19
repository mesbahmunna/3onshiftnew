import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "drizzle/migrations/0020_regional_plan_prices.sql",
  "utf8",
);
const accessMigration = readFileSync(
  "drizzle/migrations/0022_restrict_direct_pricing_record_access.sql",
  "utf8",
);

describe("regional pricing migration rules", () => {
  it("restricts the primary key to the six requested regions", () => {
    const regions = migration.match(/region_code IN \(([^)]+)\)/)?.[1];
    expect(regions?.match(/'([^']+)'/g)).toEqual([
      "'au'", "'nz'", "'in'", "'us'", "'uk'", "'ca'",
    ]);
    expect(migration).toContain("region_code text PRIMARY KEY");
  });

  for (const column of ["starter_cents", "growth_cents", "complete_cents"]) {
    it(`requires a positive, non-null ${column}`, () => {
      expect(migration).toContain(
        `${column} integer NOT NULL CHECK (${column} > 0)`,
      );
    });
  }

  it("keeps regional pricing protected with no direct public reads", () => {
    expect(migration).toContain("ENABLE ROW LEVEL SECURITY");
    expect(accessMigration).toContain(
      'DROP POLICY IF EXISTS "Regional plan prices are publicly readable" ON public.regional_plan_prices;',
    );
    expect(accessMigration).toContain(
      "REVOKE ALL PRIVILEGES ON TABLE public.subscription_plan_prices, public.regional_plan_prices FROM PUBLIC, anon, authenticated;",
    );
    expect(accessMigration).toContain(
      "REVOKE SELECT (region_code, currency, starter_cents, growth_cents, complete_cents, tax_label, updated_by, updated_at) ON public.regional_plan_prices FROM PUBLIC, anon, authenticated;",
    );
    expect(accessMigration).not.toMatch(/CREATE POLICY|GRANT SELECT/);
  });

  it("removes both public and column-level subscription pricing access", () => {
    expect(accessMigration).toContain(
      'DROP POLICY IF EXISTS "Anyone can read plan prices" ON public.subscription_plan_prices;',
    );
    expect(accessMigration).toContain(
      "REVOKE SELECT (environment, starter_cents, growth_cents, complete_cents, starter_stripe_price_id, growth_stripe_price_id, complete_stripe_price_id, updated_at, updated_by) ON public.subscription_plan_prices FROM PUBLIC, anon, authenticated;",
    );
    expect(accessMigration).toContain(
      "GRANT ALL ON TABLE public.subscription_plan_prices, public.regional_plan_prices TO service_role;",
    );
  });

  it("reserves writes for the service role", () => {
    expect(migration).toContain(
      "GRANT ALL ON TABLE public.regional_plan_prices TO service_role;",
    );
    expect(migration).toContain(
      "REVOKE INSERT, UPDATE, DELETE ON TABLE public.regional_plan_prices FROM PUBLIC, anon, authenticated;",
    );
    expect(migration.match(/CREATE POLICY/g)).toHaveLength(1);
  });
});