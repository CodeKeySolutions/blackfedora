import { escapeHtml, inputValue } from "../core/dom.js";
import { playerId, worldState } from "../core/state.js";

export const playerChoices = (includeSelf = false) =>
  Object.entries(worldState.players)
    .filter(([id]) => includeSelf || id !== playerId)
    .map(([id, player]) => [id, player.name]);

export const familyChoices = () =>
  Object.entries(worldState.fams).map(([id, family]) => [
    id,
    family.name + " [" + family.tag + "]",
    [family.name, family.tag],
  ]);

export function entityPicker(id, label, choices, selectedId = "", value) {
  const selected = choices.find(([key]) => key === selectedId);
  return (
    '<input type="text" id="' + escapeHtml(id) + '" list="' + escapeHtml(id) +
    '-suggestions" aria-label="' + escapeHtml(label) + '" placeholder="' +
    escapeHtml(label) + '…" autocomplete="off" value="' +
    escapeHtml(value ?? selected?.[1] ?? "") + '" style="flex:1;min-width:0"><datalist id="' +
    escapeHtml(id) + '-suggestions">' +
    [...choices].sort((a, b) => a[1].localeCompare(b[1]))
      .map(([, name]) => '<option value="' + escapeHtml(name) + '"></option>')
      .join("") + '</datalist>'
  );
}

export function selectedEntity(id, choices) {
  const value = inputValue(id).trim().toLowerCase();
  if (!value) return "";
  const matches = choices.filter(([key, name, aliases = []]) =>
    [key, name, ...aliases].some((candidate) => candidate.toLowerCase() === value),
  );
  return matches.length === 1 ? matches[0][0] : "";
}
