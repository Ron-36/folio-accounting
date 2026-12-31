import { initializeApp, getApps, getApp } from "firebase/app";
export const firebase = process.env.NEXT_PUBLIC_FIREBASE_CONFIG
  ? getApps().length
    ? getApp()
    : initializeApp(JSON.parse(process.env.NEXT_PUBLIC_FIREBASE_CONFIG))
  : null;
