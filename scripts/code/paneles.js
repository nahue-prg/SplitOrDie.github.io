/* Small shared dialog shell; it never inherits Alertify's report or form styling. */
const SplitPanel = (() => {
  const el = (tag, text, className) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (className) n.className = className;
    return n;
  };
  function button(text, className = "sp-button") {
    const n = el("button", text, className);
    n.type = "button";
    return n;
  }
  let nextPanelId = 0;
  function open({ label, title, content, actions = [], kind = "", controls = true }) {
    const panel = el("dialog", undefined, "sp-sheet " + kind);
    const header = el("header", undefined, "sp-sheet-header");
    const titleStack = el("div");
    const heading = el("h2", title);
    heading.id = "sp-dialog-title-" + (++nextPanelId);
    heading.tabIndex = -1;
    panel.setAttribute("aria-labelledby", heading.id);
    titleStack.append(el("p", label, "sp-eyebrow"), heading);
    const close = button("×", "sp-close");
    close.setAttribute("aria-label", "Cerrar");
    close.addEventListener("click", () => panel.close());
    header.append(titleStack, close);
    const body = el("div", undefined, "sp-sheet-body");
    body.append(content);
    panel.append(header, body);
    if (controls) {
      const footer = el("footer", undefined, "sp-sheet-footer");
      footer.append(...actions);
      panel.append(footer);
    }
    panel.addEventListener("close", () => panel.remove(), { once: true });
    document.body.append(panel);
    panel.showModal();
    heading.focus({ preventScroll: true });
    return panel;
  }
  return { el, button, open };
})();
