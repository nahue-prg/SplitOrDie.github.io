const SplitParticipant = (() => {
  const { el, button, open } = SplitPanel;
  const money = value => "$ " + new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  }).format(Number(value) || 0);
  function parseAmount(value) {
    let input = String(value).trim().replace(/^\$\s*/, "");
    if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(input)) {
      input = input.replace(/\./g, "").replace(",", ".");
    } else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})$/.test(input)) {
      input = input.replace(/,/g, "");
    } else if (/^\d+([.,]\d{1,2})?$/.test(input)) {
      input = input.replace(",", ".");
    } else {
      return null;
    }
    const number = Number(input);
    return Number.isSafeInteger(Math.round(number * 100)) ? number : null;
  }

  function inputField(title, value, options = {}) {
    const wrapper = el("label", undefined, "sp-field");
    const label = el("span", title);
    const input = el(options.multiline ? "textarea" : "input");
    if (options.multiline) input.rows = 2; else input.type = "text";
    input.value = value ?? "";
    input.placeholder = options.placeholder || "";
    input.autocomplete = "off";
    if (options.maxLength) input.maxLength = options.maxLength;
    if (options.inputMode) input.inputMode = options.inputMode;
    wrapper.append(label, input);
    return { wrapper, input };
  }

  function edit(initial, onSave) {
    const form = el("form", undefined, "sp-participant-form");
    form.id = "sp-participant-form";
    form.noValidate = true;
    const person = inputField("Nombre del participante", initial?.name, { placeholder: "Ej. Lucía", maxLength: 90 });
    person.input.name = "participant";
    const names = el("details", undefined, "sp-suggestions");
    const namesLabel = el("summary", "Elegir de guardados");
    const namesList = el("ul", undefined, "sp-suggestion-list");
    names.append(namesLabel, namesList);
    function showNames() {
      const saved = Storage_buscarUsuarios();
      names.hidden = !saved.length;
      namesList.replaceChildren();
      saved.forEach((name) => {
        const item = el("li");
        const pick = button(name, "sp-suggestion-pick");
        pick.addEventListener("click", () => {
          person.input.value = name;
          names.open = false;
          person.input.removeAttribute("aria-invalid");
          message.textContent = "";
        });
        const remove = button("×", "sp-icon-button");
        remove.setAttribute("aria-label", "Quitar de guardados: " + name);
        remove.addEventListener("click", () => {
          const confirm = button("Confirmar", "sp-button sp-text-danger");
          const undo = button("Cancelar", "sp-button sp-button-secondary");
          confirm.addEventListener("click", () => {
            Storage_eliminarUsuario(name);
            showNames();
            if (names.hidden) person.input.focus(); else namesLabel.focus();
          });
          undo.addEventListener("click", () => { item.replaceChildren(pick, remove); remove.focus(); });
          item.replaceChildren(el("span", "¿Quitar a " + name + "?"), confirm, undo);
          confirm.focus();
        });
        item.append(pick, remove);
        namesList.append(item);
      });
    }

    const section = el("section", undefined, "sp-expenses");
    const sectionHead = el("div", undefined, "sp-expense-heading");
    const caption = el("span", "Opcional", "sp-muted");
    const rows = el("div", undefined, "sp-expense-rows");
    const empty = el("p", "Podés agregar un participante aunque no haya pagado nada.", "sp-expense-empty");
    const add = button("+ Agregar gasto", "sp-button sp-button-outline");
    const message = el("p", "", "sp-error");
    message.setAttribute("role", "alert");
    sectionHead.append(el("h3", "Gastos"), caption);
    section.append(sectionHead, empty, rows, add);
    form.append(person.wrapper, names, section, message);

    const expenses = [];
    function refreshRows() {
      empty.hidden = expenses.length > 0;
      expenses.forEach((item, index) => {
        item.heading.textContent = "Gasto " + (index + 1);
        item.remove.setAttribute("aria-label", "Quitar gasto " + (index + 1));
      });
    }
    function addRow(value, focus) {
      const row = el("div", undefined, "sp-expense-row");
      const heading = el("span", undefined, "sp-expense-index");
      const desc = inputField("Descripción", value?.id, { placeholder: "Ej. Pizza", maxLength: 140, multiline: true });
      const amt = inputField("Importe ($)", value?.precio != null ? String(value.precio).replace(".", ",") : "", {
        placeholder: "0,00", inputMode: "decimal", maxLength: 22
      });
      const remove = button("Quitar", "sp-row-remove");
      const fieldGroup = el("div", undefined, "sp-expense-fields");
      const rowHead = el("div", undefined, "sp-expense-row-head");
      rowHead.append(heading, remove);
      fieldGroup.append(desc.wrapper, amt.wrapper);
      row.append(rowHead, fieldGroup);
      const item = { row, heading, desc: desc.input, amount: amt.input, remove };
      remove.addEventListener("click", () => {
        const i = expenses.indexOf(item);
        expenses.splice(i, 1);
        row.remove();
        refreshRows();
        (expenses[i]?.desc || expenses[i-1]?.desc || add).focus();
      });
      expenses.push(item);
      rows.append(row);
      refreshRows();
      if (focus) desc.input.focus();
    }
    add.addEventListener("click", () => addRow(null, true));
    (initial?.gas || []).forEach(expense => addRow(expense, false));
    refreshRows();
    showNames();

    const cancel = button("Cancelar", "sp-button sp-button-secondary");
    const save = button(initial ? "Guardar cambios" : "Agregar participante", "sp-button sp-button-primary");
    save.type = "submit";
    save.setAttribute("form", form.id);
    const panel = open({ label: "TU CUENTA", title: initial ? "Editar participante" : "Nuevo participante",
      content: form, actions: [cancel, save], kind: "sp-editor-sheet" });
    cancel.addEventListener("click", () => panel.close());
    function invalid(input, text) {
      input.setAttribute("aria-invalid", "true");
      message.textContent = text;
      input.focus();
    }
    form.addEventListener("input", event => {
      event.target.removeAttribute("aria-invalid");
      message.textContent = "";
    });
    form.addEventListener("submit", event => {
      event.preventDefault();
      const name = person.input.value.trim();
      if (!name) return invalid(person.input, "Escribí o elegí un nombre.");
      const gas = [];
      for (const row of expenses) {
        const name = row.desc.value.trim();
        const amount = row.amount.value.trim();
        if (!name && !amount) continue;
        if (!name) return invalid(row.desc, "Escribí una descripción para este gasto.");
        const parsed = parseAmount(amount);
        if (parsed === null) return invalid(row.amount, "Ingresá un importe válido. Por ejemplo: 1250,50.");
        gas.push({ id: name, precio: parsed });
      }
      if (onSave({ name, gas }) === false) return invalid(person.input, "Ya hay un participante con ese nombre.");
      Storage_agregarUsuario(name);
      panel.close();
    });
  }

  function board(root, participants, { onEdit, onRemove }) {
    root.replaceChildren();
    if (!participants.length) return;
    const grid = el("div", undefined, "sp-board");
    const header = el("h2", "Participantes", "sp-board-title");
    participants.forEach(person => {
      const card = el("article", undefined, "sp-board-card");
      const top = el("div", undefined, "sp-board-card-top");
      const identity = el("div");
      const expenses = Array.isArray(person.gas) ? person.gas : [];
      const paid = expenses.reduce((sum, g) => sum + (Number(g.precio) || 0), 0);
      identity.append(el("h3", person.name), el("p", "Pagó " + money(paid)));
      const actions = el("div", undefined, "sp-board-actions");
      const edit = button("Editar", "sp-button sp-button-secondary");
      const remove = button("Quitar", "sp-button sp-button-secondary sp-text-danger");
      edit.setAttribute("aria-label", "Editar a " + person.name);
      remove.setAttribute("aria-label", "Quitar a " + person.name);
      edit.addEventListener("click", () => onEdit(person.name));
      remove.addEventListener("click", () => onRemove(person.name));
      actions.append(edit, remove);
      top.append(identity, actions);
      card.append(top);
      if (expenses.length) {
        const details = el("details", undefined, "sp-board-details");
        const list = el("ul");
        expenses.forEach(g => {
          const li = el("li");
          li.append(el("span", g.id), el("b", money(g.precio)));
          list.append(li);
        });
        details.append(el("summary", expenses.length + (expenses.length === 1 ? " gasto" : " gastos")), list);
        card.append(details);
      }
      grid.append(card);
    });
    root.append(header, grid);
  }
  return { edit, board, parseAmount };
})();
