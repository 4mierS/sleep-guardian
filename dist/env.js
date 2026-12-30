"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.envPath = void 0;
exports.unloadEnv = unloadEnv;
exports.envExists = envExists;
exports.createDefaultEnv = createDefaultEnv;
exports.importEnv = importEnv;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const dotenv = __importStar(require("dotenv"));
const electron_1 = require("electron");
/**
 * Lädt die .env, bevor config.ts sie auswertet – muss deshalb in main.ts der
 * allererste Import sein.
 *
 * Installiert liegt sie in %APPDATA%\Sleep Guardian, damit sie Updates
 * übersteht und das Arbeitsverzeichnis egal ist. Aus dem Quellordner
 * gestartet (npm start) gilt weiterhin die .env im Projekt.
 */
exports.envPath = electron_1.app.isPackaged
    ? path.join(electron_1.app.getPath("userData"), ".env")
    : path.resolve(".env");
const inherited = new Set(Object.keys(process.env));
const loaded = Object.keys(dotenv.config({ path: exports.envPath }).parsed ?? {});
/**
 * Vor einem Neustart aufrufen: der neue Prozess erbt unser process.env, und
 * dotenv überschreibt nichts Vorhandenes – geänderte Werte blieben wirkungslos.
 */
function unloadEnv() {
    for (const key of loaded) {
        if (!inherited.has(key))
            delete process.env[key];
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
function envExists() {
    return fs.existsSync(exports.envPath);
}
function createDefaultEnv() {
    fs.mkdirSync(path.dirname(exports.envPath), { recursive: true });
    fs.writeFileSync(exports.envPath, TEMPLATE, { flag: "wx" });
}
/** Übernimmt eine vorhandene .env. Wirft, wenn es offensichtlich keine ist. */
function importEnv(source) {
    const content = fs.readFileSync(source);
    if (Object.keys(dotenv.parse(content)).length === 0) {
        throw new Error("In der Datei stehen keine Einstellungen.");
    }
    fs.mkdirSync(path.dirname(exports.envPath), { recursive: true });
    fs.writeFileSync(exports.envPath, content);
}
