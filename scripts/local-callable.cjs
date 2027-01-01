// Local TCP adapter for test hosts without Unix domain sockets. Exercise the
// real callable HTTP handler, including its Firebase ID-token verification.
if (
  process.env.GCLOUD_PROJECT !== "demo-folio" ||
  !process.env.FIRESTORE_EMULATOR_HOST ||
  !process.env.FIREBASE_AUTH_EMULATOR_HOST
)
  throw Error("Local emulators only");
const express = require("node:module").createRequire(
  require.resolve("../functions/package.json"),
)("express");
const { booksWrite } = require("../functions/lib/functions/src/trusted.js");
const app = express();
app.use(express.json({ limit: "1mb" }));
app.all("/demo-folio/us-central1/booksWrite", booksWrite);
app.listen(5001, "127.0.0.1");
