import { worldState } from "../../core/state.js";

function lowestAskingPrice(itemKind) {
  let lowestPrice = 0;
  Object.values(worldState.market).forEach((listing) => {
    if (listing.k === itemKind && (!lowestPrice || listing.p < lowestPrice))
      lowestPrice = listing.p;
  });
  return lowestPrice;
}

export { lowestAskingPrice };
