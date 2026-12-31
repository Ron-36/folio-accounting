import { execFileSync } from "node:child_process";
const config = JSON.parse(process.env.NEXT_PUBLIC_FIREBASE_CONFIG || "{}");
if (
  config.projectId !== "folio-development-cbfca" ||
  !config.apiKey ||
  !config.appId ||
  !config.authDomain
)
  throw Error("Provide the development Firebase web configuration");
execFileSync("npm", ["run", "build"], {
  stdio: "inherit",
  env: { ...process.env, FOLIO_STATIC: "1" },
});
