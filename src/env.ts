import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";
import { app } from "electron";

/**
 * Lädt die .env, bevor config.ts sie auswertet – muss deshalb in main.ts der
 * allererste Import sein.
 *
 * Installiert liegt sie in %APPDATA%\Sleep Guardian, damit sie Updates
 * übersteht und das Arbeitsverzeichnis egal ist. Aus dem Quellordner
 * gestartet (npm start) gilt weiterhin die .env im Projekt.
 */
export const envPath = app.isPackaged
  ? path.join(app.getPath("userData"), ".env")
  : path.resolve(".env");

const inherited = new Set(Object.keys(process.env));
const loaded = Object.keys(dotenv.config({ path: envPath }).parsed ?? {});

/**
 * Vor einem Neustart aufrufen: der neue Prozess erbt unser process.env, und
 * dotenv überschreibt nichts Vorhandenes – geänderte Werte blieben wirkungslos.
 */
export function unloadEnv() {
  for (const key of loaded) {
    if (!inherited.has(key)) delete process.env[key];
  }
}

// Bewusst nur auskommentierte Werte: Platzhalter-URLs würden als "aktiv"
// gelten (Fail-safe) und den PC dauerhaft wach halten.
const TEMPLATE = `# Einstellungen von Sleep Guardian.
# Raute am Zeilenanfang entfernen, um einen Wert zu setzen.
# Nach dem Speichern im Tray-Menü "Neu starten" wählen.

# Wartezeit bis zum Standby in Millisekunden (600000 = 10 Minuten)
#IDLE_THRESHOLD_MS=600000

# sleep = Energiesparmodus, shutdown = herunterfahren
#SLEEP_ACTION=sleep

# Steuerung vom Handy
#CONTROL_PLANE_URL=
#AGENT_NAME=Desktop
#AGENT_TOKEN=
`;

export function envExists(): boolean {
  return fs.existsSync(envPath);
}

export function createDefaultEnv() {
  fs.mkdirSync(path.dirname(envPath), { recursive: true });
  fs.writeFileSync(envPath, TEMPLATE, { flag: "wx" });
}

/** Übernimmt eine vorhandene .env. Wirft, wenn es offensichtlich keine ist. */
export function importEnv(source: string) {
  const content = fs.readFileSync(source);
  if (Object.keys(dotenv.parse(content)).length === 0) {
    throw new Error("In der Datei stehen keine Einstellungen.");
  }
  fs.mkdirSync(path.dirname(envPath), { recursive: true });
  fs.writeFileSync(envPath, content);
}
