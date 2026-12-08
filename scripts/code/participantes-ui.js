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

  function expenseDialog(initial, onSave) {
    const form = el("form", undefined, "sp-expense-form");
    form.id = "sp-expense-form";
    form.noValidate = true;
    const desc = inputField("Descripción", initial?.id, {
      placeholder: "Ej. Pizza", maxLength: 140, multiline: true
    });
    const amount = inputField("Importe ($)", initial?.precio != null
      ? String(initial.precio).replace(".", ",") : "", {
      placeholder: "0,00", inputMode: "decimal", maxLength: 22
    });
    const message = el("p", "", "sp-error");
    message.setAttribute("role", "alert");
    form.append(desc.wrapper, amount.wrapper, message);
    const cancel = button("Cancelar", "sp-button sp-button-secondary");
    const save = button(initial ? "Guardar cambios" : "Guardar gasto", "sp-button sp-button-primary");
    save.type = "submit";
    save.setAttribute("form", form.id);
    const panel = open({
      label: "GASTOS DEL PARTICIPANTE", title: initial ? "Editar gasto" : "Nuevo gasto",
      content: form, actions: [cancel, save], kind: "sp-child-sheet"
    });
    cancel.addEventListener("click", () => panel.close());
    form.addEventListener("input", event => {
      event.target.removeAttribute("aria-invalid");
      message.textContent = "";
    });
    function invalid(input, text) {
      input.setAttribute("aria-invalid", "true");
      message.textContent = text;
      input.focus();
    }
    form.addEventListener("submit", event => {
      event.preventDefault();
      const id = desc.input.value.trim();
      const precio = parseAmount(amount.input.value);
      if (!id) return invalid(desc.input, "Escribí una descripción para este gasto.");
      if (precio === null) return invalid(amount.input, "Ingresá un importe válido. Por ejemplo: 1250,50.");
      onSave({ id, precio });
      panel.close();
    });
  }

  function chooseSaved(onPick) {
    const content = el("div", undefined, "sp-picked-names");
    const search = inputField("Buscar por nombre", "", { placeholder: "Ej. Lucía" });
    search.input.type = "search";
    const list = el("ul", undefined, "sp-suggestion-list");
    content.append(search.wrapper, list);
    const close = button("Cancelar", "sp-button sp-button-secondary");
    const panel = open({
      label: "PARTICIPANTES GUARDADOS", title: "Elegir participante",
      content, actions: [close], kind: "sp-child-sheet sp-picker-sheet"
    });
    function showNames() {
      const saved = Storage_buscarUsuarios();
      search.wrapper.hidden = saved.length <= 6 && !search.input.value;
      const term = search.input.value.trim().toLocaleLowerCase("es");
      const filtered = saved.filter(name => name.toLocaleLowerCase("es").includes(term));
      list.replaceChildren();
      if (!filtered.length) {
        list.append(el("li", saved.length ? "No hay coincidencias." : "Todavía no hay participantes guardados.", "sp-picker-empty"));
        return;
      }
      filtered.forEach(name => {
        const item = el("li");
        const pick = button(name, "sp-suggestion-pick");
        pick.addEventListener("click", () => {
          onPick(name);
          panel.close();
        });
        const remove = button("×", "sp-icon-button");
        remove.setAttribute("aria-label", "Quitar de guardados: " + name);
        remove.addEventListener("click", () => {
          const confirm = button("Confirmar", "sp-button sp-text-danger");
          const undo = button("Volver", "sp-button sp-button-secondary");
          confirm.addEventListener("click", () => {
            Storage_eliminarUsuario(name);
            showNames();
            panel.querySelector(".sp-suggestion-pick, .sp-sheet-footer button")?.focus();
          });
          undo.addEventListener("click", () => {
            item.replaceChildren(pick, remove);
            remove.focus();
          });
          item.replaceChildren(el("span", "¿Quitar a " + name + " de guardados?"), confirm, undo);
          confirm.focus();
        });
        item.append(pick, remove);
        list.append(item);
      });
    }
    close.addEventListener("click", () => panel.close());
    search.input.addEventListener("input", showNames);
    showNames();
  }

  function edit(initial, onSave) {
    const form = el("form", undefined, "sp-participant-form");
    form.id = "sp-participant-form";
    form.noValidate = true;
    const person = inputField("Nombre del participante", initial?.name, { placeholder: "Ej. Lucía", maxLength: 90 });
    person.input.name = "participant";
    const choose = button("Elegir de guardados", "sp-button sp-button-outline sp-picker-trigger");
    choose.addEventListener("click", () => chooseSaved(name => {
      person.input.value = name;
      person.input.removeAttribute("aria-invalid");
      message.textContent = "";
    }));
    const section = el("section", undefined, "sp-expenses");
    const sectionHead = el("div", undefined, "sp-expense-heading");
    const caption = el("span", "Opcional", "sp-muted");
    const rows = el("ul", undefined, "sp-expense-rows");
    const empty = el("p", "Podés agregar un participante aunque no haya pagado nada.", "sp-expense-empty");
    const add = button("+ Agregar gasto", "sp-button sp-button-outline");
    const message = el("p", "", "sp-error");
    message.setAttribute("role", "alert");
    sectionHead.append(el("h3", "Gastos"), caption);
    section.append(sectionHead, empty, rows, add);
    form.append(person.wrapper, choose, section, message);

    const expenses = (initial?.gas || []).map(expense => ({ ...expense }));
    function renderRows() {
      empty.hidden = expenses.length > 0;
      rows.replaceChildren();
      expenses.forEach((expense, index) => {
        const row = el("li", undefined, "sp-expense-row");
        const rowHead = el("div", undefined, "sp-expense-row-head");
        const heading = el("span", "Gasto " + (index + 1), "sp-expense-index");
        const actions = el("div", undefined, "sp-expense-actions");
        const update = button("Editar", "sp-row-edit");
        const remove = button("Quitar", "sp-row-remove");
        update.setAttribute("aria-label", "Editar gasto " + (index + 1));
        remove.setAttribute("aria-label", "Quitar gasto " + (index + 1));
        update.addEventListener("click", () => expenseDialog(expense, next => {
          expenses[index] = next;
          renderRows();
          refocus(index);
        }));
        remove.addEventListener("click", () => {
          expenses.splice(index, 1);
          renderRows();
          refocus(index);
        });
        actions.append(update, remove);
        rowHead.append(heading, actions);
        const data = el("div", undefined, "sp-expense-saved");
        data.append(el("span", expense.id), el("strong", money(expense.precio)));
        row.append(rowHead, data);
        rows.append(row);
      });
    }
    function refocus(index) {
      requestAnimationFrame(() => (rows.children[index]?.querySelector(".sp-row-edit")
        || rows.lastElementChild?.querySelector(".sp-row-edit") || add).focus({ preventScroll: true }));
    }
    add.addEventListener("click", () => expenseDialog(null, expense => {
      expenses.push(expense);
      renderRows();
      requestAnimationFrame(() => add.focus({ preventScroll: true }));
    }));
    renderRows();

    const cancel = button("Cancelar", "sp-button sp-button-secondary");
    const save = button(initial ? "Guardar cambios" : "Agregar participante", "sp-button sp-button-primary");
    save.type = "submit";
    save.setAttribute("form", form.id);
    const panel = open({
      label: "TU CUENTA", title: initial ? "Editar participante" : "Nuevo participante",
      content: form, actions: [cancel, save], kind: "sp-editor-sheet"
    });
    cancel.addEventListener("click", () => panel.close());
    function invalid(text) {
      person.input.setAttribute("aria-invalid", "true");
      message.textContent = text;
      person.input.focus();
    }
    form.addEventListener("input", event => {
      event.target.removeAttribute("aria-invalid");
      message.textContent = "";
    });
    form.addEventListener("submit", event => {
      event.preventDefault();
      const name = person.input.value.trim();
      if (!name) return invalid("Escribí o elegí un nombre.");
      if (onSave({ name, gas: expenses }) === false) return invalid("Ya hay un participante con ese nombre.");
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
