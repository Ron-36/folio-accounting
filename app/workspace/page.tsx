"use client";
import { useState, useEffect } from "react";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import { firebase } from "../firebase";
import { localSession } from "../preview";
import Console from "../console";
export default function Workspace() {
  const [scope, set] = useState("");
  useEffect(() => {
    if (firebase)
      return onAuthStateChanged(getAuth(firebase), (u) => {
        if (u) set(u.uid);
        else {
          set("");
          location.replace("/login");
        }
      });
    function check() {
      const id = localSession();
      if (id) set(id);
      else {
        set("");
        location.replace("/login");
      }
    }
    check();
    window.addEventListener("pageshow", check);
    return () => window.removeEventListener("pageshow", check);
  }, []);
  return scope ? (
    <Console key={scope} app={firebase} prefix={firebase ? "" : scope} />
  ) : (
    <p>Opening your workspace…</p>
  );
}
