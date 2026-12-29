import { z } from "zod";
import * as sdk from "./dist/index.js";
import { writeFileSync } from "node:fs";
for (const key of ["config", "suite", "publicReport", "reportSchema"])
  if (sdk[key])
    writeFileSync(
      "schemas/" + key + ".json",
      JSON.stringify(z.toJSONSchema(sdk[key]), null, 2) + "\n",
    );
