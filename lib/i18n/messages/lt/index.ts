import type { Messages } from "..";

import { app } from "./app";
import { common } from "./common";
import { domain } from "./domain";
import { generated } from "./generated";
import { marketing } from "./marketing";
import { overview } from "./overview";
import { report } from "./report";
import { states } from "./states";

export const lt: Messages = { ...common, ...marketing, ...app, ...domain, ...report, ...overview, ...generated, ...states };
