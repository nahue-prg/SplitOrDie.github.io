/* Shared report model, on-screen results and client-side PDF export. */
const SplitReports = (() => {
  "use strict";
  const formatAmount = new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  });
  const money = cents => "$ " + formatAmount.format(cents / 100);
  const checked = cents => {
    if (!Number.isSafeInteger(cents)) throw new Error("Importe fuera de rango");
    return cents;
  };
  const add = (a, b) => checked(a + b);
  const toCents = value => {
    const amount = Number(value);
    return checked(Math.sign(amount) * Math.round((Math.abs(amount) + Number.EPSILON) * 100));
  };
  const shortDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || "")
    ? value.split("-").reverse().join("/") : String(value || "");

  function transfers(people) {
    const debtors = people.filter(p => p.balance > 0).map(p => ({ ...p, left: p.balance }));
    const creditors = people.filter(p => p.balance < 0).map(p => ({ ...p, left: -p.balance }));
    const result = [];
    let i = 0;
    let j = 0;
    while (i < debtors.length && j < creditors.length) {
      const d = debtors[i];
      const c = creditors[j];
      const cents = Math.min(d.left, c.left);
      result.push({ from: d.name, to: c.name, cents });
      d.left -= cents;
      c.left -= cents;
      if (!d.left) i++;
      if (!c.left) j++;
    }
    return result;
  }

  function accountModel(account, index) {
    if (!Array.isArray(account.participantes) || !account.participantes.length) {
      throw new Error("Cuenta sin participantes");
    }
    const people = account.participantes.map((p, i) => {
      const name = String(p.name || "").trim();
      const expenses = (Array.isArray(p.gas) ? p.gas : []).map(g => ({
        name: String(g.id || "Gasto"),
        cents: toCents(g.precio)
      }));
      return {
        key: name ? "name:" + name : "unnamed:" + index + ":" + i,
        name: name || "Participante sin nombre " + (i + 1),
        expenses,
        paid: expenses.reduce((sum, e) => add(sum, e.cents), 0)
      };
    });
    const total = people.reduce((sum, p) => add(sum, p.paid), 0);
    const base = Math.floor(total / people.length);
    const remainder = total - base * people.length;
    people.forEach((p, i) => {
      // Allocate fractional cents in the saved participant order so every account settles exactly.
      p.balance = checked(base + (i < remainder ? 1 : 0) - p.paid);
    });
    return {
      name: String(account.name || "Cuenta sin nombre"),
      date: shortDate(account.date),
      total,
      average: Math.round(total / people.length),
      people,
      payments: transfers(people)
    };
  }

  function build(accounts, combined = false) {
    if (!accounts.length) throw new Error("No hay cuentas seleccionadas");
    const entries = accounts.map(accountModel);
    const totals = new Map();
    entries.forEach(entry => entry.people.forEach(person => {
      const p = totals.get(person.key) || { name: person.name, paid: 0, balance: 0 };
      p.balance = add(p.balance, person.balance);
      p.paid = add(p.paid, person.paid);
      totals.set(person.key, p);
    }));
    const people = [...totals.values()];
    return {
      combined, entries, people,
      total: entries.reduce((sum, entry) => add(sum, entry.total), 0),
      title: combined ? "Total de cuentas seleccionadas" : entries[0].name,
      payments: transfers(people)
    };
  }

  const transferText = p => p.from + " paga " + money(p.cents) + " a " + p.to + ".";
  const balanceText = cents => cents ? (cents < 0 ? "Recibe " : "Paga ") + money(Math.abs(cents)) : "Saldado";
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  function list(items, emptyText) {
    const ul = element("ul", undefined, "split-report-list");
    (items.length ? items : [emptyText]).forEach(item => ul.append(element("li", item)));
    return ul;
  }
  function renderAccount(entry, heading) {
    const section = element("section", undefined, "split-report-account");
    if (heading) section.append(element("h3", entry.name));
    if (entry.date) section.append(element("p", "Fecha: " + entry.date));
    section.append(element("p", "Total gastado: " + money(entry.total), "split-report-total"));
    section.append(element("p", "Promedio por participante: " + money(entry.average)));
    section.append(element("h4", "Pasos para saldar la cuenta"));
    section.append(list(entry.payments.map(transferText), "No hay transferencias pendientes."));
    section.append(element("h4", "Detalle por participante"));
    entry.people.forEach(p => {
      const details = element("details");
      details.append(element("summary", p.name + " · " + balanceText(p.balance)));
      details.append(element("p", "Pagó: " + money(p.paid)));
      details.append(list(p.expenses.map(e => e.name + " · " + money(e.cents)), "Sin gastos."));
      section.append(details);
    });
    return section;
  }
  function downloadButton(report) {
    const button = element("button", "Exportar PDF", "button blue split-report-export");
    button.type = "button";
    button.addEventListener("click", () => download(report));
    return button;
  }
  function show(report) {
    const content = element("div", undefined, "container-detail split-report");
    content.append(element("h2", report.title), downloadButton(report));
    if (report.combined) {
      content.append(element("p", report.entries.length + (report.entries.length === 1 ? " cuenta seleccionada" : " cuentas seleccionadas")));
      content.append(element("p", "Total gastado: " + money(report.total), "split-report-total"));
      content.append(element("h3", "Transferencias del total"));
      content.append(list(report.payments.map(transferText), "No hay transferencias pendientes."));
      content.append(element("h3", "Saldo por participante"));
      content.append(list(report.people.map(p => p.name + " · " + balanceText(p.balance)), ""));
      content.append(element("h3", "Cuentas incluidas"));
    }
    report.entries.forEach(entry => content.append(renderAccount(entry, report.combined)));
    alertify.alert().destroy();
    alertify.alert().set({ startMaximized: true, transition: "fade", message: content, title: "Resultado" }).show();
  }

  function makePdf(report) {
    const doc = new window.jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: "a5", compress: true });
    const width = doc.internal.pageSize.getWidth();
    const height = doc.internal.pageSize.getHeight();
    const margin = 12;
    const bottom = height - 17;
    let y = 16;
    const clean = value => String(value).replace(/[\r\n\t]+/g, " ").replace(/[\u0000-\u001F\u007F]/g, "");
    const space = mm => { y += mm; };
    function page() {
      doc.addPage();
      y = 16;
    }
    function write(value, { size = 12, bold = false, color = "#263547", indent = 0, keep = 0 } = {}) {
      const lh = size * 0.46;
      const style = bold ? "bold" : "normal";
      doc.setFont("helvetica", style);
      doc.setFontSize(size);
      doc.setTextColor(color);
      const lines = doc.splitTextToSize(clean(value), width - margin * 2 - indent);
      if (y + Math.min(lines.length, 2) * lh + keep > bottom) page();
      lines.forEach(line => {
        if (y + lh > bottom) page();
        doc.text(line, margin + indent, y);
        y += lh;
      });
    }
    const heading = (value, size = 13) => {
      space(3);
      write(value, { size, bold: true, color: "#303584", keep: 6 });
    };
    const paymentLines = entries => {
      (entries.length ? entries.map(transferText) : ["No hay transferencias pendientes."]).forEach(line => write(line));
    };
    doc.setProperties({ title: clean(report.title), subject: "Resumen de gastos", creator: "Split Or Die" });
    write("SPLIT OR DIE", { size: 11, bold: true, color: "#303584" });
    space(4);
    write(report.title, { size: 19, bold: true, keep: 6 });
    space(3);
    if (report.combined) {
      write(report.entries.length + (report.entries.length === 1 ? " cuenta seleccionada" : " cuentas seleccionadas"));
      write("Total gastado: " + money(report.total), { size: 14, bold: true });
      heading("Transferencias del total");
      paymentLines(report.payments);
      heading("Saldo por participante");
      report.people.forEach(p => write(p.name + " - " + balanceText(p.balance)));
      heading("Cuentas incluidas", 15);
    }
    report.entries.forEach(e => {
      if (report.combined) heading(e.name, 15);
      if (e.date) write("Fecha: " + e.date);
      write("Total gastado: " + money(e.total), { bold: true });
      write("Promedio por participante: " + money(e.average));
      heading("Pasos para saldar la cuenta");
      paymentLines(e.payments);
      heading("Detalle por participante");
      e.people.forEach(p => {
        space(2);
        write(p.name + " - " + balanceText(p.balance), { bold: true, keep: 6 });
        write("Pagó: " + money(p.paid), { indent: 3 });
        if (!p.expenses.length) write("Sin gastos.", { indent: 3 });
        p.expenses.forEach(e => write(e.name + " - " + money(e.cents), { indent: 3 }));
      });
      space(4);
    });
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor("#536379");
      doc.text("Split Or Die  ·  " + i + " / " + pages, width - margin, height - 8, { align: "right" });
    }
    return doc;
  }
  function download(report) {
    try {
      const filename = (report.combined ? "split-or-die-total" : report.title)
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "-")
        .replace(/^-+|-+$/g, "").toLowerCase().slice(0, 60) || "split-or-die-cuenta";
      makePdf(report).save(filename + ".pdf");
    } catch (error) {
      console.error(error);
      generarAlerta("No se pudo exportar el PDF. Volvé a intentarlo.");
    }
  }
  function safeBuild(accounts, combined) {
    try { return build(accounts, combined); }
    catch {
      generarAlerta("No se pudo calcular: revisá los participantes y los importes.");
      return null;
    }
  }
  return { build, safeBuild, show, download, makePdf, element };
})();
