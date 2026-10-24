import * as sharedRules from "../shared/index.js";

let serverClockOffset = 0;

const clock = () => Date.now() + serverClockOffset;

const ago = (timestamp) => sharedRules.ago(clock(), timestamp);

function synchronizeClock(serverTime) {
  serverClockOffset = Number(serverTime) - Date.now();
}

export { clock, ago, synchronizeClock };
