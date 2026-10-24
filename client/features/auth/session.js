function readLegacyToken() {
  try {
    return localStorage.getItem("BlackFedora.token");
  } catch {
    return null;
  }
}

function removeLegacyToken() {
  try {
    localStorage.removeItem("BlackFedora.token");
  } catch {}
}

export { readLegacyToken, removeLegacyToken };
