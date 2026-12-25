# Marinara Engine installieren

Marinara läuft auf deinem eigenen Gerät. Wähle unten die Anleitung für dein Gerät.

## Plattform wählen

| Dein Gerät | Anleitung |
| --- | --- |
| Windows, macOS oder Linux | [Desktop-App](installation/desktop-app.md) |
| Android-Handy oder -Tablet | [Android-App](installation/android-app.md) |
| Docker oder Podman | [Installation im Container](installation/containers.md) |
| iPhone oder iPad | [iOS und iPadOS](installation/ios-pwa.md) |

## Welche Anleitung passt zu mir?

- **Windows, macOS oder Linux:** Nimm die Desktop-App. Du lädst eine einzige Datei herunter, und Marinara öffnet sich in einem eigenen Fenster. Nutzt du Marinara schon auf dem Computer, bietet die App an, deine Daten zu kopieren.
- **Android:** Nimm die Android-App. Mit ihr läuft Marinara eigenständig auf dem Handy. Sie kann auch ein Marinara auf einem anderen Gerät öffnen.
- **Ein Heimserver oder ein anderer Computer ohne Bildschirm:** Nimm Docker oder Podman. Der Container braucht kein Node.js und baut nichts, dafür installierst du zuerst Docker.
- **iPhone oder iPad:** Auf diesen Geräten kann Marinara den Server nicht ausführen. Lass Marinara auf einem Computer, einem Heimserver oder einem Android-Gerät laufen und öffne es dann in Safari. Wie das geht, erklärt die iOS-Anleitung.
- **Du willst am Code arbeiten:** Starte aus dem Quellcode. Das heißt, du lädst den Code herunter und baust die App auf deinem Computer. Siehe [Windows ohne Launcher](installation/windows.md#manual-setup-without-the-launcher) oder [macOS und Linux ohne Launcher](installation/macos-linux.md#manual-setup-without-the-launcher).

### Frühere Installationswege

Diese Wege funktionieren in diesem Release noch, ein späteres Release entfernt sie. Nimm für eine neue Installation eine der Apps oben. Wie du mit deinen Daten in eine App umziehst, steht unter [Eine vorhandene Installation in eine App umziehen](UPGRADING.md#move-an-existing-install-into-an-app).

| Früherer Weg | Anleitung |
| --- | --- |
| Windows-Installer oder `start.bat` | [Installation unter Windows](installation/windows.md) |
| `start.sh` unter macOS oder Linux | [Installation unter macOS und Linux](installation/macos-linux.md) |
| Termux unter Android | [Android-Installation mit Termux](installation/android-termux.md) |

## Was du brauchst

- Für die Desktop-App: nichts weiter.
- Für die Android-App: Android 8 oder neuer. Soll Marinara auf dem Handy selbst laufen, braucht sie außerdem ein aktuelles **Android System WebView**. Siehe [Bevor du anfängst](installation/android-app.md#before-you-start).
- Für den Start aus dem Quellcode: **Node.js** 24, 25 oder 26 und **Git**. Node.js führt die App aus. Git lädt den Code herunter und aktualisiert ihn. Die Plattform-Anleitungen verlinken beide Downloads.
- Für Docker oder Podman: kein Node.js. Das empfohlene Compose-Setup nutzt Git einmalig, um die Projektdateien herunterzuladen.

## Marinara öffnen

Die Desktop-App und die Android-App zeigen Marinara in ihrem eigenen Fenster. Bei jeder anderen Installation öffnest du diese Adresse in einem Browser auf demselben Gerät, während Marinara läuft. Nutze sie nicht von einem anderen Gerät aus.

```text
http://127.0.0.1:7860
```

`127.0.0.1` steht für dieses Gerät. `7860` ist der Standard-Port, also die Nummer, auf der die App lauscht. Die Launcher (die Skripte, die Marinara starten) machen es auch für andere Geräte in deinem Netzwerk erreichbar, doch diese bleiben blockiert, bis du eine Anmeldung einrichtest. Die Desktop-App antwortet nur auf diesem Computer, bis du [andere Geräte verbindest](installation/desktop-app.md#let-other-devices-connect). Eine Docker- oder Podman-Installation antwortet nur auf diesem Gerät, bis du ihre Port-Zeile änderst; siehe die [Container-Anleitung](installation/containers.md#open-marinara-from-another-device).

## Marinara auf dem Handy öffnen

Auf einem Android-Handy läuft Marinara mit der [Android-App](installation/android-app.md) ohne ein weiteres Gerät. So öffnest du ein Marinara, das woanders läuft:

1. Installiere und starte Marinara auf einem Computer oder einem Heimserver.
   Folge bei der Desktop-App zuerst [Andere Geräte verbinden](installation/desktop-app.md#let-other-devices-connect). Folge bei Docker oder Podman zuerst [Marinara von einem anderen Gerät öffnen](installation/containers.md#open-marinara-from-another-device).
2. Richte dort eine Anmeldung ein. Siehe [Fernzugriff](REMOTE_ACCESS.md#option-1-login-recommended).
3. Gehe dort in Marinara zu **Settings → Advanced → Access** (Einstellungen → Erweitert → Zugriff). Unter **Open on a phone or tablet** (auf dem Handy oder Tablet öffnen) siehst du die Adresse und einen QR-Code dazu. Werden mehrere Adressen angezeigt, wähle die für das Netzwerk, in dem dein Handy ist. Wird dort keine Adresse angezeigt, folge [Zugriff vom Handy oder Tablet](REMOTE_ACCESS.md#access-from-a-phone-or-tablet).
4. Scanne den QR-Code auf deinem Handy mit der Kamera oder öffne die Adresse im Browser. In der Android-App [verbindest du dich damit](installation/android-app.md#connect-to-marinara-on-another-device).

Für ein iPhone siehe [iOS und iPadOS](installation/ios-pwa.md).

## Nach der Installation

Lies [Erste Schritte mit Marinara Engine](home/welcome.md), um eine Verbindung hinzuzufügen, einen Charakter zu erstellen oder zu importieren und einen Chat zu starten. Wie du später aktualisierst, steht unter [Marinara Engine aktualisieren](UPGRADING.md).

## Verwandte Anleitungen

- [Installation der Desktop-App](installation/desktop-app.md)
- [Installation der Android-App](installation/android-app.md)
- [Installation im Container](installation/containers.md)
- [Installation unter Windows](installation/windows.md)
- [Installation unter macOS und Linux](installation/macos-linux.md)
- [Installation unter Android (Termux)](installation/android-termux.md)
- [iOS und iPadOS](installation/ios-pwa.md)
- [Marinara Engine aktualisieren](UPGRADING.md)
- [Erste Schritte mit Marinara Engine](home/welcome.md)
