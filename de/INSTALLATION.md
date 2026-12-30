# Marinara Engine installieren

Marinara läuft auf deinem eigenen Gerät. Wähle unten die Anleitung für dein Gerät.

## Plattform wählen

| Dein Gerät | Anleitung |
| --- | --- |
| Windows, macOS oder Linux | [Desktop-App](installation/desktop-app.md) |
| Android-Handy oder -Tablet | [Android-App](installation/android-app.md) |
| Docker oder Podman | [Installation im Container](installation/containers.md) |
| iPhone oder iPad | [App für iPhone und iPad](installation/iphone-app.md) oder [Safari](installation/ios-pwa.md) |

## Welche Anleitung passt zu mir?

- **Windows, macOS oder Linux:** Nimm die Desktop-App. Du lädst eine einzige Datei herunter, und Marinara öffnet sich in einem eigenen Fenster. Nutzt du Marinara schon auf dem Computer, bietet die App an, deine Daten zu kopieren.
- **Android:** Nimm die Android-App. Mit ihr läuft Marinara eigenständig auf dem Handy. Sie kann auch ein Marinara auf einem anderen Gerät öffnen.
- **Ein Heimserver oder ein anderer Computer ohne Bildschirm:** Nimm Docker oder Podman. Der Container braucht kein Node.js und baut nichts, dafür installierst du zuerst Docker.
- **iPhone oder iPad:** Mit der App läuft Marinara eigenständig auf dem iPhone oder iPad. Sie kann auch ein Marinara auf einem anderen Gerät öffnen. Die App wird noch getestet und kommt in den App Store, sobald Apple sie freigegeben hat. Bis dahin lässt du Marinara auf einem Computer oder Heimserver laufen und [öffnest es in Safari](installation/ios-pwa.md).
- **Du willst am Code arbeiten:** Starte aus dem Quellcode. Das heißt, du lädst den Code herunter und baust die App auf deinem Computer. Siehe [Windows ohne Launcher](installation/windows.md#manual-setup-without-the-launcher) oder [macOS und Linux ohne Launcher](installation/macos-linux.md#manual-setup-without-the-launcher).

### Frühere Installationswege

Für eine neue Installation nimm eine der Apps oben. Diese Wege werden in einer späteren Version entfernt; siehe [Eine bestehende Installation in eine App umziehen](UPGRADING.md#move-an-existing-install-into-an-app). Der Headless-Betrieb von Marinara (ohne Fenster), zum Beispiel auf einem Server, wird mit Docker oder Podman weiter unterstützt.

| Früherer Weg | Anleitung |
| --- | --- |
| Windows-Installer oder `start.bat` | [Installation unter Windows](installation/windows.md) |
| `start.sh` unter macOS oder Linux | [Installation unter macOS und Linux](installation/macos-linux.md) |
| Termux unter Android | [Android-Installation mit Termux](installation/android-termux.md) |

## Was du brauchst

- Für die Desktop-App: nichts weiter.
- Für die Android-App: Android 8 oder neuer. Soll Marinara auf dem Handy selbst laufen, braucht sie außerdem ein aktuelles **Android System WebView**. Siehe [Bevor du anfängst](installation/android-app.md#before-you-start).
- Für die App für iPhone und iPad: iOS 16 oder iPadOS 16 oder neuer. Damit Marinara auf dem Gerät selbst läuft, braucht sie Version 17.4 oder neuer.
- Für den Start aus dem Quellcode: **Node.js** 24, 25 oder 26 und **Git**. Node.js führt die App aus. Git lädt den Code herunter und aktualisiert ihn. Die Plattform-Anleitungen verlinken beide Downloads.
- Für Docker oder Podman: kein Node.js. Das empfohlene Compose-Setup nutzt Git einmalig, um die Projektdateien herunterzuladen.

## Marinara öffnen

Die Desktop-App und die Handy-Apps zeigen Marinara in ihrem eigenen Fenster. Bei jeder anderen Installation öffnest du diese Adresse in einem Browser auf demselben Gerät, während Marinara läuft. Nutze sie nicht von einem anderen Gerät aus.

```text
http://127.0.0.1:7860
```

`127.0.0.1` bedeutet dieses Gerät. `7860` ist der Standardport, also die Nummer, auf der die App auf Verbindungen wartet.

## Marinara auf dem Handy öffnen

Die [Android-App](installation/android-app.md) und die [App für iPhone und iPad](installation/iphone-app.md) führen Marinara ohne ein weiteres Gerät aus. Um mit dem Handy auf Marinara auf einem Computer oder Heimserver zuzugreifen, siehe [Zugriff von einem Handy oder Tablet](REMOTE_ACCESS.md#access-from-a-phone-or-tablet). Um es auf einem iPhone oder iPad in Safari zu öffnen, siehe [iOS und iPadOS](installation/ios-pwa.md).

## Nach der Installation

Lies [Erste Schritte mit Marinara Engine](home/welcome.md), um eine Verbindung hinzuzufügen, einen Charakter zu erstellen oder zu importieren und einen Chat zu starten. Wie du später aktualisierst, steht unter [Marinara Engine aktualisieren](UPGRADING.md). Um eine Vorabversion wie **Staging/UAT** oder **ui/kolacheee** auszuprobieren, siehe [Release-Kanäle](installation/release-channels.md).

## Verwandte Anleitungen

- [Marinara Engine aktualisieren](UPGRADING.md)
- [Fernzugriff: Anmeldung und IP-Allowlist](REMOTE_ACCESS.md)
- [Server-Konfiguration – Referenz](CONFIGURATION.md)
- [Erste Schritte mit Marinara Engine](home/welcome.md)
