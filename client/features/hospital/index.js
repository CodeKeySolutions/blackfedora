import { careRoster } from "../../components/care-roster.js";
import { performAction } from "../../core/api.js";

const hospitalFeature = {
  id: "hospital",
  label: "Hospital",
  render: () => careRoster("hospital"),
  actions: {
    "hospital:treat": ({ id }) => performAction("clinic", { tid: id }),
  },
};

export { hospitalFeature };
