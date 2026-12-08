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

  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const balanceLabel = cents => cents < 0 ? "Recibe" : cents > 0 ? "Paga" : "Saldado";
  const balanceClass = cents => cents < 0 ? "sp-credit" : cents > 0 ? "sp-debit" : "sp-zero";
  function balancePill(cents) {
    const p = element("span", balanceLabel(cents), "sp-balance " + balanceClass(cents));
    if (cents) p.append(element("b", money(Math.abs(cents))));
    return p;
  }
  function transferSection(payments, title = "Quién le paga a quién") {
    const section = element("section", undefined, "sp-result-section");
    section.append(element("h3", title));
    if (!payments.length) {
      section.append(element("p", "No hay transferencias pendientes.", "sp-settled"));
      return section;
    }
    const list = element("ul", undefined, "sp-transfer-list");
    for (const transfer of payments) {
      const row = element("li", undefined, "sp-transfer");
      const names = element("div", undefined, "sp-transfer-names");
      names.setAttribute("aria-label", transfer.from + " le paga a " + transfer.to);
      names.append(element("b", transfer.from), element("span", " → ", "sp-transfer-arrow"), element("b", transfer.to));
      row.append(names, element("strong", money(transfer.cents), "sp-transfer-amount"));
      list.append(row);
    }
    section.append(list);
    return section;
  }
  function participantSection(people, combine = false) {
    const section = element("section", undefined, "sp-result-section");
    section.append(element("h3", combine ? "Saldos por persona" : "Detalle por participante"));
    for (const p of people) {
      const row = element(combine ? "div" : "details", undefined, "sp-person-card");
      const top = element(combine ? "div" : "summary", undefined, "sp-person-top");
      top.append(element("strong", p.name), balancePill(p.balance));
      row.append(top);
      if (!combine) {
        const content = element("div", undefined, "sp-person-detail");
        content.append(element("p", "Pagó " + money(p.paid)));
        if (p.expenses.length) {
          const list = element("ul", undefined, "sp-money-list");
          for (const expense of p.expenses) {
            const li = element("li");
            li.append(element("span", expense.name), element("b", money(expense.cents)));
            list.append(li);
          }
          content.append(list);
        } else {
          content.append(element("p", "Sin gastos.", "sp-muted"));
        }
        row.append(content);
      }
      section.append(row);
    }
    return section;
  }
  function accountDetails(entry, i) {
    const card = element("details", undefined, "sp-account-card");
    const top = element("summary", undefined, "sp-account-top");
    const label = element("span");
    label.append(element("span", "CUENTA " + String(i + 1).padStart(2,"0"), "sp-eyebrow"), element("strong", entry.name));
    if (entry.date) label.append(element("span", entry.date, "sp-muted"));
    top.append(label, element("b", money(entry.total)));
    const body = element("div", undefined, "sp-account-detail");
    body.append(element("p", "Promedio por persona: " + money(entry.average), "sp-muted"));
    body.append(transferSection(entry.payments), participantSection(entry.people));
    card.append(top, body);
    return card;
  }
  function show(report) {
    const content = element("div", undefined, "sp-result");
    const hero = element("section", undefined, "sp-hero");
    const total = element("strong", money(report.total), "sp-hero-amount");
    hero.append(element("p", "Total gastado", "sp-hero-label"), total);
    if (report.combined) {
      hero.append(element("p", report.entries.length + (report.entries.length === 1 ? " cuenta seleccionada" : " cuentas seleccionadas"), "sp-hero-meta"));
    } else {
      const entry = report.entries[0];
      const parts = [entry.people.length + (entry.people.length === 1 ? " participante" : " participantes")];
      if (entry.date) parts.push(entry.date);
      hero.append(element("p", parts.join(" · "), "sp-hero-meta"));
      hero.append(element("p", "Promedio por persona: " + money(entry.average), "sp-hero-meta"));
    }
    content.append(hero, transferSection(report.payments));
    if (report.combined) {
      content.append(participantSection(report.people, true));
      const included = element("section", undefined, "sp-result-section");
      included.append(element("h3", "Cuentas incluidas"));
      report.entries.forEach((entry, i) => included.append(accountDetails(entry, i)));
      content.append(included);
    } else {
      content.append(participantSection(report.entries[0].people));
    }
    const close = SplitPanel.button("Cerrar", "sp-button sp-button-secondary");
    const pdf = SplitPanel.button("Exportar PDF", "sp-button sp-button-primary");
    pdf.addEventListener("click", () => download(report));
    const panel = SplitPanel.open({
      label: "RESULTADO",
      title: report.combined ? "Resumen de cuentas" : report.title === "Cuenta sin nombre" ? "Resumen de la cuenta" : report.title,
      content, actions: [close, pdf], kind: "sp-result-sheet"
    });
    close.addEventListener("click", () => panel.close());
  }

  function makePdf(report) {
    const doc = new window.jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: "a5", compress: true, putOnlyUsedFonts: true });
    let family = "helvetica";
    if (typeof SplitPdfFonts !== "undefined") {
      doc.addFileToVFS("SplitReportSans-Regular.ttf", SplitPdfFonts.regular);
      doc.addFileToVFS("SplitReportSans-Bold.ttf", SplitPdfFonts.bold);
      doc.addFont("SplitReportSans-Regular.ttf", "SplitReportSans", "normal");
      doc.addFont("SplitReportSans-Bold.ttf", "SplitReportSans", "bold");
      family = "SplitReportSans";
    }
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    const L = 10;
    const CW = W - 2 * L;
    const B = H - 17;
    const palette = {
      ink: "#211633", muted: "#574d62", purple: "#6741b9", dark: "#332259", violet: "#7953d5",
      paper: "#f5f1fa", border: "#e4dcec", white: "#ffffff", green: "#236448", warm: "#82502c"
    };
    const safe = s => String(s).normalize("NFC").replace(/[\u0000-\u001f\u007f]+/g, " ");
    const tone = cents => cents < 0 ? palette.green : cents > 0 ? palette.warm : palette.muted;
    let y = 0;
    let pageContext = "";

    function style(size = 11, bold = false, fill = palette.ink) {
      doc.setFont(family, bold ? "bold" : "normal");
      doc.setFontSize(size);
      doc.setTextColor(fill);
    }
    function shape(x, top, w, h, color, radius = 0) {
      doc.setFillColor(color);
      if (radius) doc.roundedRect(x, top, w, h, radius, radius, "F");
      else doc.rect(x, top, w, h, "F");
    }
    function line(x1, y1, x2, y2, color = palette.border) {
      doc.setDrawColor(color);
      doc.setLineWidth(.23);
      doc.line(x1, y1, x2, y2);
    }
    function wrapped(value, width, size, bold) {
      style(size, bold);
      return doc.splitTextToSize(safe(value), width);
    }
    function textAt(value, x, baseline, options = {}) {
      style(options.size, options.bold, options.color);
      doc.text(typeof value === "string" ? safe(value) : value, x, baseline, options.align ? { align: options.align } : {});
    }
    function startPage({ add = false, continuation = false } = {}) {
      if (add) doc.addPage();
      shape(0, 0, W, 2.4, palette.violet);
      textAt("SPLIT OR DIE", L, 10.7, { bold: true, size: 10, color: palette.dark });
      textAt("RESUMEN DE GASTOS", W - L, 10.7, { bold: true, size: 8, color: palette.muted, align: "right" });
      line(L, 14, W - L, 14);
      y = 19;
      if (continuation) {
        const first = wrapped(pageContext + " · continuación", CW - 10, 10, true)[0];
        shape(L, y, CW, 9, palette.paper, 2);
        textAt(first, L + 4, y + 5.8, { size: 10, bold: true, color: palette.dark });
        y += 14;
      }
    }
    function ensure(h) {
      if (y + h > B) startPage({ add: true, continuation: true });
    }
    function hero(kicker, title, amount, subtitle, compact = false) {
      const titleSize = title.length > 54 ? 17 : compact ? 20 : 23;
      const titleLines = wrapped(title, CW - 14, titleSize, true);
      const visible = titleLines.slice(0, 4);
      if (titleLines.length > visible.length) visible[visible.length - 1] += "…";
      const lead = titleSize * .42;
      const height = (compact ? 35 : 44) + (visible.length - 1) * lead;
      shape(L, y, CW, height, palette.dark, 3.5);
      shape(L + 7, y + (compact ? 4.5 : 7), 10, 1.2, "#bb9cff", .6);
      textAt(kicker, L + 7, y + (compact ? 10 : 14), { size: 9, bold: true, color: "#e0cef9" });
      visible.forEach((t, i) => textAt(t, L + 7, y + (compact ? 17.5 : 23) + i * lead,
        { size: titleSize, bold: true, color: palette.white }));
      const amountSize = money(amount).length > 18 ? 18 : compact ? 21 : 26;
      textAt(money(amount), L + 7, y + height - (compact ? 5.5 : 7), { size: amountSize, bold: true, color: palette.white });
      y += height + 4;
      textAt(subtitle, L, y + 3, { size: 10, color: palette.muted });
      y += 8;
      if (titleLines.length > visible.length) drawRow(title, "", { tint: true });
    }
    function metrics(leftLabel, leftValue, rightLabel, rightValue) {
      const gap = 3;
      const width = (CW - gap) / 2;
      ensure(15);
      [[L,leftLabel,leftValue],[L+width+gap,rightLabel,rightValue]].forEach(([x,label,value]) => {
        shape(x, y, width, 13, palette.paper, 2);
        textAt(label, x + 4, y + 5, { size: 8.5, bold: true, color: palette.purple });
        const valueSize = String(value).length > 19 ? 8.8 : 11.5;
        textAt(value, x + 4, y + 10.5, { size: valueSize, bold: true });
      });
      y += 15;
    }
    function section(index, title) {
      ensure(24);
      y += 1.7;
      shape(L, y, 8.5, 6.4, palette.purple, 1.4);
      textAt(index, L + 4.25, y + 4.45, { size: 8, bold: true, color: palette.white, align: "center" });
      textAt(title, L + 12, y + 4.9, { size: 13.2, bold: true });
      y += 8.7;
    }
    function drawRow(label, amount, options = {}) {
      const pad = 3.4;
      const x = L + pad + (options.indent || 0);
      const size = options.size || 11;
      style(size, true);
      const rightWidth = amount ? doc.getTextWidth(safe(amount)) + 5 : 0;
      const pieces = wrapped(label, Math.max(42, CW - (x - L) - pad - rightWidth), size, options.bold);
      let offset = 0;
      const lh = 4.4;
      do {
        ensure(8);
        const count = Math.max(1, Math.min(pieces.length - offset, Math.floor((B - y - 3.3) / lh)));
        const h = count * lh + 2.9;
        if (options.tint || options.strong) shape(L, y, CW, h, options.strong ? "#eee6f9" : palette.paper, 1.5);
        else line(L, y + h - .3, W - L, y + h - .3);
        pieces.slice(offset, offset + count).forEach((t, i) => textAt(t, x, y + 4.8 + i * lh,
          { size, bold: options.bold, color: options.labelColor }));
        if (!offset && amount) textAt(amount, W - L - pad, y + 4.8,
          { size, bold: true, color: options.amountColor || palette.dark, align: "right" });
        y += h + .6;
        offset += count;
      } while (offset < pieces.length);
    }
    function drawTransfers(payments) {
      if (!payments.length) {
        drawRow("No hay transferencias pendientes.", "", { tint: true, labelColor: palette.green });
        return;
      }
      payments.forEach((p, i) => drawRow(p.from + " paga a " + p.to, money(p.cents), { tint: i % 2 === 0, bold: true }));
    }
    function drawPeople(people) {
      people.forEach(p => {
        // Keep a participant header with its first detail, including at page boundaries.
        ensure(p.expenses.length ? 23 : 8);
        const status = balanceLabel(p.balance) + (p.balance ? " " + money(Math.abs(p.balance)) : "");
        drawRow(p.name + (p.expenses.length ? "" : " · sin gastos"), status,
          { bold: true, strong: true, amountColor: tone(p.balance) });
        if (p.expenses.length) {
          drawRow("Pagó", money(p.paid), { indent: 3, size: 10 });
          p.expenses.forEach(expense => drawRow(expense.name, money(expense.cents), { indent: 3, size: 10 }));
          y += 1.2;
        }
      });
    }
    function renderAccount(entry, index) {
      pageContext = entry.name;
      if (report.combined) startPage({ add: true });
      hero(index === null ? "CUENTA INDIVIDUAL" : "CUENTA " + String(index + 1).padStart(2, "0"),
        entry.name, entry.total, "Total gastado" + (entry.date ? "  ·  " + entry.date : ""), report.combined);
      metrics("PROMEDIO POR PERSONA", money(entry.average), "PARTICIPANTES", String(entry.people.length));
      section("01", "Transferencias de la cuenta");
      drawTransfers(entry.payments);
      section("02", "Detalle por participante");
      drawPeople(entry.people);
    }

    doc.setProperties({ title: safe(report.title), subject: "Resumen de gastos", creator: "Split Or Die" });
    doc.setDisplayMode("fullwidth");
    startPage();
    if (report.combined) {
      pageContext = "Resumen general";
      hero("REPARTO COMBINADO", "Resumen de cuentas", report.total, "Total gastado en las cuentas seleccionadas");
      metrics("CUENTAS SELECCIONADAS", String(report.entries.length), "PERSONAS EN EL REPARTO", String(report.people.length));
      section("01", "Transferencias del total");
      drawTransfers(report.payments);
      section("02", "Saldos por persona");
      report.people.forEach((p, i) => drawRow(p.name,
        balanceLabel(p.balance) + (p.balance ? " " + money(Math.abs(p.balance)) : ""),
        { tint: i % 2 === 0, amountColor: tone(p.balance) }));
      report.entries.forEach(renderAccount);
    } else {
      renderAccount(report.entries[0], null);
    }
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      line(L, H - 13, W - L, H - 13);
      textAt("SPLIT OR DIE  /  REPARTO DE GASTOS", L, H - 7.5, { size: 8, bold: true, color: palette.muted });
      textAt(String(i) + " / " + pages, W - L, H - 7.5, { size: 9, bold: true, color: palette.purple, align: "right" });
    }
    return doc;
  }

  function download(report) {
    try {
      const filename = (report.combined ? "split-or-die-total" : report.title === "Cuenta sin nombre" ? "split-or-die-cuenta" : report.title)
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
