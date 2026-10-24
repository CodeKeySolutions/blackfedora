const escapeHtml = (value) =>
  String(value == null ? "" : value).replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );

const getElement = (id) => document.getElementById(id);

const inputValue = (id) => {
  const element = getElement(id);
  return element ? element.value : "";
};

const inputNumber = (id) => {
  const element = getElement(id);
  return element ? Math.floor(+element.value || 0) : 0;
};

const dataAttributes = (attributes) =>
  Object.entries(attributes || {})
    .map(
      ([attributeName, attributeValue]) =>
        "data-" + attributeName + '="' + escapeHtml(attributeValue) + '"',
    )
    .join(" ");

export { getElement, escapeHtml, dataAttributes, inputValue, inputNumber };
