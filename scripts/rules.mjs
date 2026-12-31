import { readFileSync } from "node:fs";
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from "@firebase/rules-unit-testing";
import { getDoc, doc, setDoc } from "firebase/firestore";
const env = await initializeTestEnvironment({
  projectId: "demo-folio",
  firestore: { rules: readFileSync("firestore.rules", "utf8") },
});
try {
  await env.withSecurityRulesDisabled(async (c) => {
    for (const role of ["Viewer", "Owner"])
      await setDoc(doc(c.firestore(), "companies/a/members/" + role), { role });
  });
  const viewer = env.authenticatedContext("Viewer").firestore(),
    owner = env.authenticatedContext("Owner").firestore();
  await assertSucceeds(getDoc(doc(viewer, "companies/a/records/test")));
  await assertFails(getDoc(doc(viewer, "companies/b/records/test")));
  await assertFails(getDoc(doc(viewer, "companies/a/audit/test")));
  await assertSucceeds(getDoc(doc(owner, "companies/a/audit/test")));
  await assertFails(
    setDoc(doc(owner, "companies/a/records/test"), { Amount: "1" }),
  );
  await assertFails(
    setDoc(doc(viewer, "companies/a/members/Viewer"), { role: "Owner" }),
  );
  await assertFails(
    getDoc(
      doc(env.unauthenticatedContext().firestore(), "companies/a/records/test"),
    ),
  );
  await assertFails(getDoc(doc(viewer, "users/Owner")));
  console.log("8 isolation checks passed");
} finally {
  await env.cleanup();
}
