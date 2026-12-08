const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const jspdf = require("../scripts/vendor/jspdf-4.2.1.umd.min.js");
const source = fs.readFileSync(path.join(__dirname, "../scripts/code/reportes.js"), "utf8");
const fonts = fs.readFileSync(path.join(__dirname, "../scripts/vendor/split-report-fonts.js"), "utf8");
const reports = vm.runInNewContext(fonts + source + "\nSplitReports", { window: { jspdf } });
const plain = value => JSON.parse(JSON.stringify(value));
const person = (name, ...gas) => ({ name, gas: gas.map(([id, precio]) => ({ id, precio })) });
const account = (name, ...participantes) => ({ name, date:"2026-12-08", participantes });

const dinner = account("Cena de José", person("José", ["Pizza", 100.01]), person("Lucía"));
const travel = account("Viaje", person("Lucía", ["Peaje", 30]), person("Ana"));
const single = reports.build([dinner]);
assert.equal(single.title, "Cena de José");
assert.equal(single.total, 10001);
assert.equal(single.entries[0].average, 5001);
assert.deepEqual(plain(single.payments), [{ from: "Lucía", to: "José", cents: 5000 }]);
assert.equal(single.people.reduce((sum, p) => sum + p.balance, 0), 0);

const combined = reports.build([dinner, travel], true);
assert.equal(combined.total, 13001);
assert.deepEqual(plain(combined.payments), [
  { from: "Lucía", to: "José", cents: 3500 },
  { from: "Ana", to: "José", cents: 1500 }
]);
assert.equal(combined.people.reduce((sum, p) => sum + p.balance, 0), 0);
assert.throws(() => reports.build([], true), /seleccionadas/);
assert.throws(() => reports.build([account("Vacía")]), /participantes/);

const long = account("Cuenta extensa", person("José",
  ...Array.from({ length: 75 }, (_,i) => ["Gasto " + (i+1), 50.2])), person("Lucía"));
const doc = reports.makePdf(reports.build([long]));
assert(doc.getNumberOfPages() > 1);
assert.match(doc.output(), /^%PDF-/);
assert.match(doc.output(), /SplitReportSans/);
if (process.env.SPLIT_PDF_TEST_DIR) {
  for (const [file, report] of [["individual",single],["total",combined],["extensa",reports.build([long])]]) {
    fs.writeFileSync(path.join(process.env.SPLIT_PDF_TEST_DIR, file + ".pdf"), Buffer.from(reports.makePdf(report).output("arraybuffer")));
  }
}
console.log("OK: centavos, sumas por cuenta, transferencias y PDF multipágina");
