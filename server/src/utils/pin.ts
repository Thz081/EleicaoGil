import { randomInt } from "node:crypto";
import { hashPassword, verifyPassword } from "../auth/password.js";

export function generatePin6() {
  return String(randomInt(100000, 1000000));
}

export async function hashPin(pin: string) {
  return hashPassword(pin);
}

export async function verifyPin(pin: string, hash: string) {
  return verifyPassword(pin, hash);
}
