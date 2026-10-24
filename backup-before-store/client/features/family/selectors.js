import { playerId, worldState } from "../../core/state.js";

function currentFamilyId() {
  const memberships = Object.values(worldState.roster)
    .filter(
      (membership) =>
        membership.uid === playerId &&
        membership.st === "m" &&
        worldState.fams[membership.fid],
    )
    .sort(
      (firstMembership, secondMembership) =>
        firstMembership.ts - secondMembership.ts,
    );
  return memberships[0] ? memberships[0].fid : "";
}

const currentFamilyTag = () => {
  const familyId = currentFamilyId();
  return familyId ? worldState.fams[familyId].tag : "";
};

export { currentFamilyTag, currentFamilyId };
