import { renderMessages } from "./view.js";
import { messageActions } from "./actions.js";

export const messagesFeature = {
  id: "messages",
  label: "Messages",
  render: renderMessages,
  actions: messageActions,
};
