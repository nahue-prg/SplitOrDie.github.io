const savedRoot = document.querySelector("#gestion-cuentas");
const savedEl = SplitReports.element;
const accountKey = cuenta => JSON.stringify([cuenta.name, cuenta.date]);
let selectedKeys;

function savedButton(text, onClick, color = "blue") {
  const button = savedEl("button", text, "button " + color);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

function cargarCuentas() {
  const cuentas = Storage_obtenerCuentas() || [];
  savedRoot.replaceChildren();
  if (!cuentas.length) {
    savedRoot.append(savedEl("p", "No hay cuentas guardadas.", "saved-empty"));
    return;
  }
  if (!selectedKeys) selectedKeys = new Set(cuentas.map(accountKey));
  const toolbar = savedEl("div", undefined, "saved-toolbar");
  const status = savedEl("p", undefined, "saved-status");
  status.setAttribute("role", "status");
  const selectLabel = savedEl("label", undefined, "saved-select-all");
  const selectAll = savedEl("input");
  selectAll.type = "checkbox";
  selectLabel.append(selectAll, savedEl("span", "Seleccionar todas"));
  const calculate = savedButton("Calcular seleccionadas", () => {
    const selection = cuentas.filter(cuenta => selectedKeys.has(accountKey(cuenta)));
    const report = SplitReports.safeBuild(selection, true);
    if (report) SplitReports.show(report);
  });
  toolbar.append(selectLabel, status, calculate);
  const list = savedEl("ul", undefined, "saved-list");
  const inputs = [];

  function refreshSelection() {
    const count = inputs.filter(({ input }) => input.checked).length;
    status.textContent = count + " de " + cuentas.length + " seleccionadas";
    selectAll.checked = count === cuentas.length;
    selectAll.indeterminate = count > 0 && count < cuentas.length;
    calculate.disabled = count === 0;
  }

  cuentas.forEach(cuenta => {
    const key = accountKey(cuenta);
    const li = savedEl("li", undefined, "saved-row");
    const label = savedEl("label", undefined, "saved-account-selector");
    const input = savedEl("input");
    input.type = "checkbox";
    input.checked = selectedKeys.has(key);
    const meta = savedEl("span", undefined, "saved-account-meta");
    meta.append(savedEl("strong", cuenta.name || "Cuenta sin nombre"));
    if (cuenta.date) meta.append(savedEl("span", cuenta.date));
    label.append(input, meta);
    inputs.push({ input, key });
    input.addEventListener("change", () => {
      if (input.checked) selectedKeys.add(key); else selectedKeys.delete(key);
      refreshSelection();
    });
    const actions = savedEl("div", undefined, "saved-actions");
    actions.append(
      savedButton("PDF", () => {
        const report = SplitReports.safeBuild([cuenta], false);
        if (report) SplitReports.download(report);
      }),
      savedButton("Abrir", () => Storage_modificarCuenta(cuenta.name, cuenta.date)),
      savedButton("Eliminar", () => {
        alertify.confirm("Eliminar cuenta", "¿Querés eliminar esta cuenta guardada?", () => {
          Storage_eliminarCuentaPorID(cuenta.name, cuenta.date);
          selectedKeys.delete(key);
          cargarCuentas();
        }, () => {});
      }, "red")
    );
    const title = cuenta.name || "cuenta sin nombre";
    [...actions.children].forEach((button, i) => {
      button.setAttribute("aria-label", ["Exportar PDF de ", "Abrir ", "Eliminar "][i] + title);
    });
    li.append(label, actions);
    list.append(li);
  });
  selectAll.addEventListener("change", () => {
    inputs.forEach(({ input, key }) => {
      input.checked = selectAll.checked;
      if (input.checked) selectedKeys.add(key); else selectedKeys.delete(key);
    });
    refreshSelection();
  });
  savedRoot.append(toolbar, list);
  refreshSelection();
}
window.addEventListener("storage", event => {
  if (event.key === CUENTAS_NOMBRE || event.key === null) cargarCuentas();
});
cargarCuentas();
