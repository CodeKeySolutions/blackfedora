import { getElement } from "../core/dom.js";

const showToast = (message, kind) => {
  const toastElement = document.createElement("div");
  toastElement.className = "toast " + (kind === "bad" ? "bad" : "");
  toastElement.textContent = message;
  const toastContainer = getElement("toasts");
  toastContainer.appendChild(toastElement);
  while (toastContainer.children.length > 4)
    toastContainer.removeChild(toastContainer.firstChild);
  setTimeout(() => toastElement.remove(), 5200);
};

export { showToast };
