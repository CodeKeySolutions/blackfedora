import { performAction } from "../../core/api.js";
import { getElement, inputValue } from "../../core/dom.js";

const chatSend = (text) => performAction("chat", { text });

const wireActions = {
  reportchat: (actionData) => {
    const why = prompt("What is wrong with this message?");
    if (why === null) return null;
    return performAction("report", { mid: actionData.id, why });
  },
  chat: async () => {
    const message = inputValue("chatin"),
      result = await chatSend(message);
    if (result.ok) {
      getElement("chatin").value = "";
    }
    return result;
  },
};

const handleChatKeyDown = (event) => {
  if (event.key === "Enter" && event.target.id === "chatin") {
    event.preventDefault();
    const button = document.querySelector('[data-a="chat"]');
    if (button) button.click();
  }
};

export { wireActions, handleChatKeyDown };
