const successResult = (message) => ({ ok: true, msg: message || "" });

const failureResult = (message) => ({ ok: false, msg: message });

export { failureResult, successResult };
