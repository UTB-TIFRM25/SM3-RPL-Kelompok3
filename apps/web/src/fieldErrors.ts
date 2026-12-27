type Field = HTMLInputElement | HTMLTextAreaElement;

function messageFor(field: Field) {
  const { validity } = field;
  if (validity.valueMissing) return "Bagian ini wajib diisi.";
  if (validity.badInput) return "Isi dengan angka.";
  if (validity.typeMismatch) return "Tulis alamat email yang lengkap, misalnya nama@email.com.";
  if (validity.tooShort) return `Minimal ${field.minLength} karakter.`;
  if (validity.rangeUnderflow) return `Nilainya tidak boleh kurang dari ${(field as HTMLInputElement).min}.`;
  if (validity.stepMismatch) return "Isi dengan angka bulat.";
  return field.dataset.error ?? field.validationMessage;
}

/** Replaces the browser's validation bubble, which uses the browser's own look and language. */
export function installFieldErrors() {
  const tip = document.createElement("div");
  tip.className = "field-error";
  tip.popover = "manual"; // Top layer, so it also shows above an open dialog.
  tip.setAttribute("role", "alert");
  let field: Field | null = null;
  let handled = false;

  function place() {
    if (!field) return;
    const box = field.getBoundingClientRect();
    const below = box.bottom + 8 + tip.offsetHeight < window.innerHeight;
    tip.style.top = `${below ? box.bottom + 8 : box.top - 8 - tip.offsetHeight}px`;
    tip.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - tip.offsetWidth - 8))}px`;
  }

  function hide() {
    field?.removeAttribute("aria-invalid");
    field = null;
    tip.remove();
  }

  function onInvalid(event: Event) {
    event.preventDefault();
    if (handled) return; // One submit reports every invalid field; show the first, like browsers do.
    handled = true;
    setTimeout(() => { handled = false; });
    const target = event.target as Field;
    target.focus();
    hide();
    field = target;
    field.setAttribute("aria-invalid", "true");
    (field.closest("dialog") ?? document.body).append(tip);
    tip.textContent = messageFor(field);
    tip.showPopover?.();
    place();
  }

  function onLeave(event: Event) {
    if (event.target === field) hide();
  }

  document.addEventListener("invalid", onInvalid, true);
  document.addEventListener("input", onLeave);
  document.addEventListener("focusout", onLeave);
  window.addEventListener("scroll", place, true);
  window.addEventListener("resize", place);
  return () => {
    hide();
    document.removeEventListener("invalid", onInvalid, true);
    document.removeEventListener("input", onLeave);
    document.removeEventListener("focusout", onLeave);
    window.removeEventListener("scroll", place, true);
    window.removeEventListener("resize", place);
  };
}
