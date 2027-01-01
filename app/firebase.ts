import { connectFunctionsEmulator, getFunctions } from "firebase/functions";
import { initializeApp, getApps, getApp } from "firebase/app";
export const firebase = process.env.NEXT_PUBLIC_FIREBASE_CONFIG
  ? getApps().length
    ? getApp()
    : initializeApp(JSON.parse(process.env.NEXT_PUBLIC_FIREBASE_CONFIG))
  : null;

import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
if (
  typeof window !== "undefined" &&
  firebase?.options.projectId === "demo-folio"
) {
  connectFunctionsEmulator(getFunctions(firebase), "127.0.0.1", 5001);
  connectAuthEmulator(getAuth(firebase), "http://127.0.0.1:9099");
  connectFirestoreEmulator(getFirestore(firebase), "127.0.0.1", 8787);
}
