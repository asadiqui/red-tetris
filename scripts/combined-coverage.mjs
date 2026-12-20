import { readFile } from "node:fs/promises";

const threshold = { statements: 70, functions: 70, lines: 70, branches: 50 };
const packages = ["client", "server"];
const totals = Object.fromEntries(
  Object.keys(threshold).map((metric) => [metric, { covered: 0, total: 0 }]),
);

for (const packageName of packages) {
  const reportPath = new URL(
    `../${packageName}/coverage/coverage-summary.json`,
    import.meta.url,
  );
  const report = JSON.parse(await readFile(reportPath, "utf8"));
  for (const metric of Object.keys(threshold)) {
    totals[metric].covered += report.total[metric].covered;
    totals[metric].total += report.total[metric].total;
  }
}

let failed = false;
process.stdout.write("Combined client/server coverage\n");
for (const [metric, count] of Object.entries(totals)) {
  const percent = count.total === 0 ? 100 : (count.covered / count.total) * 100;
  const result = `${percent.toFixed(2)}% (${count.covered}/${count.total}), required ${threshold[metric]}%`;
  process.stdout.write(`${metric}: ${result}\n`);
  if (percent < threshold[metric]) failed = true;
}

if (failed) process.exitCode = 1;
