"use client";

import { DEFAULT_ROLES, type RoleId } from "./roles";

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

/** Rooms that don't have this role fall back to their first role. */
export function getSavedRole(): RoleId {
  return localStorage.getItem(ROLE_KEY) ?? DEFAULT_ROLES[0].id;
}

export function saveIdentity(name: string, role: RoleId) {
  localStorage.setItem(NAME_KEY, name);
  localStorage.setItem(ROLE_KEY, role);
}
