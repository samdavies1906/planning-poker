"use client";

const PID_KEY = "pp:pid";
const NAME_KEY = "pp:name";
const ROLE_KEY = "pp:role";

export function getPlayerId(): string {
  let pid = localStorage.getItem(PID_KEY);
  if (!pid) {
    pid = crypto.randomUUID().replaceAll("-", "");
    localStorage.setItem(PID_KEY, pid);
  }
  return pid;
}

export function getSavedName(): string {
  return localStorage.getItem(NAME_KEY) ?? "";
}

/** A role id. Rooms that don't have this role fall back to their first role. */
export function getSavedRole(): string {
  return localStorage.getItem(ROLE_KEY) ?? "dev";
}

export function saveIdentity(name: string, role: string) {
  localStorage.setItem(NAME_KEY, name);
  localStorage.setItem(ROLE_KEY, role);
}
