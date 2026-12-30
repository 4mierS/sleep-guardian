"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// Muss zuerst kommen: lädt die .env, bevor config.ts sie liest.
const env_1 = require("./env");
const child_process_1 = require("child_process");
const electron_1 = require("electron");
const state_1 = require("./state");
const remote_1 = require("./remote");
const sleepAction_1 = require("./sleepAction");
const pairWindow_1 = require("./pairWindow");
const pairing_1 = require("./pairing");
const icons_1 = require("./icons");
// Läuft ohne Dock-Icon / Fenster, nur Tray
electron_1.app.dock?.hide();
// Muss mit "appId" in package.json übereinstimmen: Windows ordnet darüber
// Benachrichtigungen zu, und der Autostart-Eintrag heißt so.
const APP_ID = "com.sleepguardian.app";
electron_1.app.setAppUserModelId(APP_ID);
let tray = null;
const guardian = new state_1.Guardian();
const remote = new remote_1.RemoteControl();
let lastNotifiedCancelWindow = false;
/** Übersetzt einen vom Handy geschickten Befehl in eine Guardian-Aktion. */
function applyRemoteCommand(cmd) {
    switch (cmd.type) {
        case "sleep-now":
            guardian.sleepNow();
            break;
        case "lock":
            // Am Guardian vorbei: Sperren ändert weder Zustand noch Countdown.
            (0, sleepAction_1.lockWorkstation)();
            break;
        case "cancel":
            guardian.cancelCountdown();
            break;
        case "pause":
            guardian.setPaused(true);
            break;
        case "resume":
            guardian.setPaused(false);
            break;
        case "extend":
            guardian.extendBy(cmd.minutes);
            break;
        case "set-action":
            guardian.setAction(cmd.action);
            break;
    }
    refreshTray();
}
function iconFor(state) {
    switch (state) {
        case "active":
            return electron_1.nativeImage.createFromDataURL(icons_1.ICON_ACTIVE);
        case "idle-counting":
            return electron_1.nativeImage.createFromDataURL(icons_1.ICON_IDLE);
        case "cancel-window":
            return electron_1.nativeImage.createFromDataURL(icons_1.ICON_COUNTDOWN);
        case "sleeping":
            return electron_1.nativeImage.createFromDataURL(icons_1.ICON_SLEEPING);
    }
}
function formatMs(ms) {
    const totalSec = Math.round(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${sec.toString().padStart(2, "0")}`;
}
function buildMenu() {
    const snapshot = lastSnapshot;
    const statusLabel = snapshot
        ? snapshot.reasons.length > 0
            ? `Aktiv: ${snapshot.reasons.join(", ")}`
            : snapshot.msUntilSleep !== null
                ? `Idle – Sleep in ${formatMs(snapshot.msUntilSleep)}`
                : "Aktiv"
        : "Starte...";
    return electron_1.Menu.buildFromTemplate([
        { label: statusLabel, enabled: false },
        { type: "separator" },
        {
            label: guardian.isPaused() ? "Monitoring fortsetzen" : "Monitoring pausieren",
            click: () => {
                guardian.setPaused(!guardian.isPaused());
                refreshTray();
            },
        },
        {
            label: "Countdown abbrechen",
            enabled: snapshot?.state === "idle-counting" || snapshot?.state === "cancel-window",
            click: () => guardian.cancelCountdown(),
        },
        { label: "Bildschirm sperren", click: () => (0, sleepAction_1.lockWorkstation)() },
        { type: "separator" },
        {
            label: "Handy koppeln",
            enabled: remote.enabled,
            click: () => void pairPhone(),
        },
        {
            label: "Alle Handys abmelden",
            enabled: remote.enabled,
            click: () => void revokeAllPhones(),
        },
        { type: "separator" },
        ...(electron_1.app.isPackaged ? settingsItems() : []),
        { label: "Beenden", click: () => electron_1.app.quit() },
    ]);
}
/** Nur in der installierten App: beim Entwickeln regelt das die lokale .env. */
function settingsItems() {
    return [
        {
            label: "Mit Windows starten",
            type: "checkbox",
            checked: electron_1.app.getLoginItemSettings().executableWillLaunchAtLogin,
            click: (item) => electron_1.app.setLoginItemSettings({ openAtLogin: item.checked }),
        },
        {
            label: "Einstellungen",
            submenu: [
                { label: "Bearbeiten", click: openSettings },
                { label: "Aus .env-Datei übernehmen …", click: () => void chooseEnvFile() },
            ],
        },
        { label: "Neu starten", click: restart },
        { type: "separator" },
    ];
}
function restart() {
    (0, env_1.unloadEnv)();
    electron_1.app.relaunch();
    electron_1.app.quit();
}
function openSettings() {
    if (!(0, env_1.envExists)())
        (0, env_1.createDefaultEnv)();
    // Fest Notepad: für ".env" ist unter Windows kein Programm hinterlegt.
    (0, child_process_1.execFile)("notepad.exe", [env_1.envPath], (err) => {
        if (err)
            console.error("[settings] Notepad ließ sich nicht öffnen:", err);
    });
}
/** Übernimmt eine .env und startet neu. false = abgebrochen oder ungültig. */
async function chooseEnvFile() {
    const { canceled, filePaths } = await electron_1.dialog.showOpenDialog({
        title: "Vorhandene .env auswählen",
        properties: ["openFile", "showHiddenFiles"],
        filters: [{ name: "Alle Dateien", extensions: ["*"] }],
    });
    if (canceled)
        return false;
    try {
        (0, env_1.importEnv)(filePaths[0]);
    }
    catch (err) {
        electron_1.dialog.showErrorBox("Einstellungen nicht übernommen", String(err));
        return false;
    }
    restart();
    return true;
}
/** Erster Start nach der Installation. true = App startet gerade neu. */
async function firstRun() {
    electron_1.app.setLoginItemSettings({ openAtLogin: true });
    const { response } = await electron_1.dialog.showMessageBox({
        type: "info",
        buttons: [".env auswählen", "Ohne starten"],
        defaultId: 0,
        cancelId: 1,
        title: "Sleep Guardian",
        message: "Sleep Guardian ist installiert.",
        detail: "Die App läuft unten rechts neben der Uhr und startet ab jetzt mit Windows.\n\n" +
            "Hast du schon eine .env aus dem alten sleep-guardian-Ordner? Dann wähle sie aus, " +
            "damit die Handy-Steuerung weiter funktioniert. Das geht auch später im Tray-Menü.",
    });
    if (response === 0 && (await chooseEnvFile()))
        return true;
    (0, env_1.createDefaultEnv)();
    return false;
}
/** Holt einen Einmal-Code und zeigt ihn als QR. */
async function pairPhone() {
    try {
        await (0, pairWindow_1.showPairingWindow)();
    }
    catch (err) {
        electron_1.dialog.showErrorBox("Koppeln nicht möglich", `Die Control-Plane hat den Pairing-Code nicht geliefert.\n\n${String(err)}`);
    }
}
/**
 * Notaus. Bewusst mit Rückfrage: danach kommt kein Handy mehr an diesen PC,
 * bis wieder jemand physisch davorsitzt und neu koppelt.
 */
async function revokeAllPhones() {
    const { response } = await electron_1.dialog.showMessageBox({
        type: "warning",
        buttons: ["Abbrechen", "Alle abmelden"],
        defaultId: 0,
        cancelId: 0,
        title: "Alle Handys abmelden",
        message: "Alle gekoppelten Handys abmelden?",
        detail: "Danach kann kein Handy diesen PC mehr fernsteuern. Zum Wiederherstellen musst du hier am Rechner neu koppeln.",
    });
    if (response !== 1)
        return;
    try {
        const count = await (0, pairing_1.revokeAllDevices)();
        new electron_1.Notification({
            title: "Handys abgemeldet",
            body: count === 0
                ? "Es war kein Gerät gekoppelt."
                : `${count} Gerät(e) haben den Zugriff verloren.`,
        }).show();
    }
    catch (err) {
        electron_1.dialog.showErrorBox("Abmelden fehlgeschlagen", `Die Control-Plane war nicht erreichbar.\n\n${String(err)}`);
    }
}
let lastSnapshot = null;
function refreshTray() {
    if (!tray)
        return;
    tray.setContextMenu(buildMenu());
}
function handleSnapshot(snapshot) {
    lastSnapshot = snapshot;
    remote.updateSnapshot(snapshot);
    if (!tray)
        return;
    tray.setImage(iconFor(snapshot.state));
    const tooltip = snapshot.reasons.length > 0
        ? `Sleep Guardian – aktiv (${snapshot.reasons.join(", ")})`
        : snapshot.msUntilSleep !== null
            ? `Sleep Guardian – Sleep in ${formatMs(snapshot.msUntilSleep)}`
            : "Sleep Guardian – aktiv";
    tray.setToolTip(tooltip);
    if (snapshot.state === "cancel-window" && !lastNotifiedCancelWindow) {
        lastNotifiedCancelWindow = true;
        const n = new electron_1.Notification({
            title: "PC geht gleich schlafen",
            body: "Keine aktiven Downloads oder Claude-Sessions mehr erkannt. Klicken zum Abbrechen.",
        });
        n.on("click", () => guardian.cancelCountdown());
        n.show();
    }
    if (snapshot.state !== "cancel-window") {
        lastNotifiedCancelWindow = false;
    }
    refreshTray();
}
async function startApp() {
    await electron_1.app.whenReady();
    if (electron_1.app.isPackaged && !(0, env_1.envExists)() && (await firstRun()))
        return;
    tray = new electron_1.Tray(iconFor("active"));
    tray.setToolTip("Sleep Guardian");
    tray.setContextMenu(buildMenu());
    // Unter Windows öffnet sonst nur der Rechtsklick das Menü.
    tray.on("click", () => tray?.popUpContextMenu());
    guardian.onUpdate(handleSnapshot);
    guardian.start();
    // Nach Sleep/Hibernate läuft der Prozess mit veralteten Idle-Zeitstempeln
    // weiter und würde sonst sofort wieder schlafen legen.
    electron_1.powerMonitor.on("resume", () => guardian.notifySystemResume());
    remote.onCommand(applyRemoteCommand);
    remote.start();
}
// Zwei Instanzen würden unabhängig voneinander herunterzählen.
if (electron_1.app.requestSingleInstanceLock()) {
    electron_1.app.on("second-instance", () => {
        new electron_1.Notification({
            title: "Sleep Guardian läuft schon",
            body: "Du findest das Symbol unten rechts neben der Uhr.",
        }).show();
    });
    void startApp();
}
else {
    electron_1.app.quit();
}
electron_1.app.on("before-quit", () => {
    guardian.stop();
    remote.stop();
});
// Tray-Apps sollen nicht beenden, wenn alle Fenster zu sind (es gibt eh keine)
electron_1.app.on("window-all-closed", () => {
    /* Tray-App ohne Fenster soll trotzdem weiterlaufen */
});
