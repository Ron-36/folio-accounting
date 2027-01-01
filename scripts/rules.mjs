import { readFileSync } from "node:fs";
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from "@firebase/rules-unit-testing";
import { getDoc, doc, setDoc, writeBatch } from "firebase/firestore";
const env = await initializeTestEnvironment({
  projectId: "demo-folio",
  firestore: { rules: readFileSync("firestore.rules", "utf8") },
});
try {
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, "companies/a/records/company"), {
      Name: "A",
      Email: "a@b.co",
      Address: "Here",
      State: "Gujarat",
    });
    for (const role of ["Viewer", "Owner"])
      await setDoc(doc(db, "companies/a/members/" + role), { role });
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
  const batch = writeBatch(owner);
  const put = (path, data) =>
    batch.set(doc(owner, "companies/a/" + path), data);
  put("records/_revision", { token: "attempt" });
  put("audit/attempt", {
    actor: "Owner",
    action: "Posted",
    record: "bad",
    created: "1",
  });
  put("records/bad", {
    Type: "Expenses",
    id: "bad",
    Amount: "100",
    Date: "2026-01-01",
    created: "1700000000000",
    version: "1",
  });
  put("journal/bad", {
    Type: "Expenses",
    lines: [{ value: 10000 }, { value: -1 }],
  });
  await assertFails(batch.commit());
  console.log("Isolation and forged posting checks passed");
} finally {
  await env.cleanup();
}
