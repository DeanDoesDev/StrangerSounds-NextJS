import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { join } from "node:path";
export const sql = new DatabaseSync(
  join(
    process.cwd(),
    "data",
    process.env.SS_TEST_DB === "1"
      ? process.env.SS_DEMO_DB === "1"
        ? "demo36.sqlite"
        : "temporary-test.sqlite"
      : "studio.sqlite",
  ),
);
sql.exec("PRAGMA busy_timeout=5000;PRAGMA journal_mode=WAL;");
export const db = {
  prepare(query: string) {
    return {
      bind(...args: unknown[]) {
        const s = sql.prepare(query),
          v = args as SQLInputValue[];
        return {
          first: <T>() => s.get(...v) as T | undefined,
          all: <T>() => ({ results: s.all(...v) as T[] }),
          run: () => ({ meta: s.run(...v) }),
        };
      },
    };
  },
  batch<T>(statements: { all: () => { results: unknown[] } }[]) {
    sql.exec("BEGIN IMMEDIATE");
    try {
      const r = statements.map((s) => s.all());
      sql.exec("COMMIT");
      return r as { results: T[] }[];
    } catch (e) {
      sql.exec("ROLLBACK");
      throw e;
    }
  },
};
