import { playerState, viewState, worldState } from "../../core/state.js";
import { currentFamilyId } from "../family/selectors.js";
import { artFigure } from "../../components/art/figure.js";
import { buttonHtml } from "../../components/button.js";

function studio(kind) {
  const isCrest = kind === "crest",
    family = worldState.fams[currentFamilyId()] || {},
    currentArt = isCrest ? family.crest : playerState.art,
    draftArt = viewState.artDrafts[kind],
    isDrawing = viewState.drawingKind === kind;
  return (
    '<div class="row" style="align-items:flex-start;gap:16px">' +
    '<div style="text-align:center">' +
    artFigure(
      kind,
      currentArt,
      isCrest ? family.name : playerState.name,
      isCrest ? "Crest" : "Portrait",
    ) +
    '<div class="sm mut" style="margin-top:4px">Current</div></div>' +
    (draftArt
      ? '<div style="text-align:center">' +
        artFigure(kind, draftArt, "", "Sketch") +
        '<div class="sm mut" style="margin-top:4px">Preview</div></div>'
      : "") +
    (viewState.artEnabled === false
      ? '<p class="sm mut" style="flex:1;min-width:200px;margin:0">The art studio is switched off on this server (it needs an ANTHROPIC_API_KEY), so your ' +
        (isCrest ? "family crest" : "portrait") +
        " shows a default sketch.</p>"
      : '<div style="flex:1;min-width:200px"><label class="sm mut" for="artd-' +
        kind +
        '">Describe it</label><input id="artd-' +
        kind +
        '" maxlength="140" placeholder="' +
        (isCrest
          ? "a black wolf over crossed pistols"
          : "a scarred dock boss in a fedora, cigar in his teeth") +
        '" style="width:100%;margin-top:4px">' +
        '<div class="row" style="margin-top:8px">' +
        buttonHtml(
          "artdraw",
          isDrawing ? "Drawing..." : "Draw it",
          { kind },
          "pri",
          isDrawing,
        ) +
        (draftArt ? buttonHtml("artuse", "Keep it", { kind }) : "") +
        (currentArt ? buttonHtml("artclear", "Remove", { kind }, "sm") : "") +
        '</div><p class="sm mut" style="margin:8px 0 0">Claude sketches it in sepia. Whatever you keep is shown to everyone in town.</p></div>') +
    "</div>"
  );
}

export { studio };
