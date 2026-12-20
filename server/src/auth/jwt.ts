import jwt, { Secret, SignOptions } from "jsonwebtoken";

function requireSecret(): Secret {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret.trim()) < 32) {
    throw new Error("Defina JWT_SECRET com pelo menos 32 bytes em uma configuração privada.");
  }
  return secret;
}

const secret = requireSecret();

const adminExp = (process.env.JWT_EXPIRES_IN || "8h") as SignOptions["expiresIn"];
const urnaExp  = (process.env.URNA_TOKEN_EXPIRES_IN || "4h") as SignOptions["expiresIn"];
const alunoExp = "12h" as SignOptions["expiresIn"];

export type AdminTokenPayload = { type: "admin"; adminId: number; username: string };
export type UrnaTokenPayload  = { type: "urna";  turmaId: number };
export type AlunoTokenPayload = { type: "aluno"; turmaId: number };

export function signAdminToken(payload: AdminTokenPayload) {
  return jwt.sign(payload, secret, { expiresIn: adminExp });
}

export function signUrnaToken(payload: UrnaTokenPayload) {
  return jwt.sign(payload, secret, { expiresIn: urnaExp });
}

export function signAlunoToken(payload: AlunoTokenPayload) {
  return jwt.sign(payload, secret, { expiresIn: alunoExp });
}

export function verifyToken<T>(token: string): T {
  return jwt.verify(token, secret) as T;
}
