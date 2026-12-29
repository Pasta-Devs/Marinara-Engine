# Installationsanleitung für die Android-App

Mit der Android-App von Marinara Engine läuft Marinara eigenständig auf deinem Handy oder Tablet. Sie braucht weder einen Computer noch Termux. Sie kann auch ein Marinara öffnen, das auf einem anderen Gerät läuft, etwa auf deinem Computer.

<a id="before-you-start"></a>

## Bevor du anfängst

- Du brauchst Android 8 oder neuer.
- Damit Marinara auf dem Handy selbst läuft, brauchst du außerdem Version 124 oder neuer von **Android System WebView**, dem Teil von Android, der Webseiten in Apps anzeigt. Google Play aktualisiert ihn. Auf manchen Handys übernimmt Chrome diese Aufgabe, und die App nennt dir, was du aktualisieren musst.

Mit einer älteren Version kann die App immer noch ein Marinara auf einem anderen Gerät öffnen.

<a id="install-the-app"></a>

## App installieren

1. Tipp auf deinem Handy auf [Android-App herunterladen](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk). Die Datei heißt `marinara-engine-android-app.apk`. Eine APK ist die Installationsdatei einer Android-App.
2. Öffne die heruntergeladene Datei und lass Android die App installieren.
3. Öffne **Marinara Engine**.
4. Tipp unter **Are you 18 or older?** (Bist du 18 oder älter?) auf **Yes** (Ja). **No** (Nein) schließt die App.
5. Lies die wichtigsten Punkte der Nutzungsbedingungen und tipp auf **Accept** (Annehmen).

Nach deinem Alter fragt die App einmal. Ändern sich die Bedingungen später, zeigt sie sie vielleicht noch einmal.

> **Hinweis:** `marinara-engine-android.apk`, ohne `-app` im Namen, ist die Termux-APK. Sie ist der frühere Weg, Marinara unter Android zu betreiben, und eine eigene App. Siehe die [Termux-Anleitung](android-termux.md).

## Marinara auf dem Handy starten

1. Tipp auf **Start Marinara Engine** (Marinara Engine starten).
2. Warte, bis sich der Startbildschirm von Marinara öffnet.
3. Füg ein Konto für einen KI-Dienst hinzu. Siehe [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md).

Öffnest du die App das nächste Mal, startet sie Marinara von selbst.

Deine Chats und Charaktere werden auf dem Handy gespeichert. Nur die App kann dieses Marinara öffnen, ein Browser oder ein anderes Gerät nicht.

Wenn es nicht funktioniert hat:

- **Es gibt keine Schaltfläche Start Marinara Engine.** Android System WebView oder Chrome ist zu alt. Aktualisiere in Google Play die App, die der Bildschirm nennt, und öffne Marinara Engine dann erneut.
- **This is taking longer than usual.** Der Start dauert länger als sonst. Warte weiter oder tipp auf **Try again** (erneut versuchen).

Andere Meldungen findest du unter [Probleme mit der Android-App](../TROUBLESHOOTING.md#android-app-problems).

<a id="connect-to-marinara-on-another-device"></a>

## Mit Marinara auf einem anderen Gerät verbinden

Sorg zuerst dafür, dass das andere Gerät dein Handy hereinlässt und eine Anmeldung hat. Siehe [Fernzugriff](../REMOTE_ACCESS.md#option-1-login-recommended). Beide Geräte müssen im selben Netzwerk sein, außer du nutzt [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

1. Tipp auf dem ersten Bildschirm der App auf **Click here to connect to it** (hier klicken, um dich damit zu verbinden). Das Feld **Connect to your Engine** (mit deiner Engine verbinden) öffnet sich.
2. Gib die Adresse des anderen Geräts ein, etwa `192.168.1.50:7860`.
   Oder tipp auf **Scan** (Scannen) und richte das Handy auf den QR-Code, den das andere Gerät unter **Settings → Advanced → Access** (Einstellungen → Erweitert → Zugriff) zeigt. Die App verbindet sich dann von selbst.
3. Tipp auf **Connect** (Verbinden).
4. Melde dich an, wenn Marinara nach der Anmeldung fragt.

Ein [Login-Proxy](../REMOTE_ACCESS.md#login-proxies-forward-auth) vor Marinara kann seine eigene Anmeldeseite in der App zeigen, die Anmeldeseite von Google lässt sich dort aber nicht öffnen.

Tippst du auf **Scan**, bittet die App um Zugriff auf die Kamera. Ab Android 17 fragt Android beim ersten Mal außerdem nach **Nearby devices** (Geräte in der Nähe). Erlaub es, denn sonst erreicht die App dein Netzwerk nicht.

<a id="switch-between-your-phone-and-another-device"></a>

### Zwischen deinem Handy und einem anderen Gerät wechseln

Die App öffnet das Marinara, das du zuletzt genutzt hast. Zum Wechseln gehst du zu **Settings → Advanced → Engine in this app** (Einstellungen → Erweitert → Engine in dieser App). Tipp auf **Connect to another device** (mit einem anderen Gerät verbinden), wenn Marinara auf deinem Handy läuft, oder auf **Switch Engine** (Engine wechseln), wenn es auf einem anderen Gerät läuft. Du kannst auch das App-Symbol gedrückt halten und auf **Change server** (Server wechseln) tippen.

## Was auf dem Handy anders ist

Einiges funktioniert nicht, wenn Marinara auf dem Handy selbst läuft.

| Nicht auf dem Handy | Was du tun kannst |
| --- | --- |
| Das eingebaute Modell, lokales Speech-to-Text und die eingebauten Stimmen | Nutz ein Konto bei einem Dienst. |
| Abos für Claude, ChatGPT und Grok | Nutz einen API-Key. Die Abos brauchen ein Programm auf einem Computer. |
| Agenten ohne Handy-Version, etwa Calls, Noodle und Slurp | Sieh im **Agent organizer** (Agentenverwaltung) nach. Bei diesen Agenten steht **No phone version yet**. |
| Charakterkarten und Lorebooks in Marinara herunterladen | Lade die Datei in deinem Browser herunter und [importier sie dann](../characters/import-export.md#importing-a-character). |
| Sprites erstellen, Hintergründe entfernen und Bilder bearbeiten | Mach das auf einem Computer. |
| Einen ganzen SillyTavern-Ordner importieren | Importier Charaktere, Chats, Presets und Lorebooks einzeln. |
| Professor Maris Arbeit an Programmdateien | Dafür gibt es keinen Ersatz. Charaktere, Personas, Lorebooks und Presets erstellt und bearbeitet sie weiterhin. |
| Erweiterungen von anderen Leuten | Nutz ein Marinara auf einem Computer. Erweiterungen, die Professor Mari auf dem Handy für dich schreibt, laufen. |
| Mehrspielermodus, GIF-Suche, separate Fenster und die `.env`-Datei mit den Server-Einstellungen | Nutz ein Marinara auf einem Computer. |

Eigene Tools, die ein Skript ausführen, funktionieren auf dem Handy, sind aber zuerst aus. Schalte **Run custom script tools** (eigene Skript-Tools ausführen) unter **Settings → Advanced → Custom script tools** (Einstellungen → Erweitert → Eigene Skript-Tools) ein.

Zeigt die App ein Marinara auf einem anderen Gerät, erledigt dieses Gerät die Arbeit. Dann fehlen nur die separaten Fenster.

Wenn Marinara auf dem Handy selbst läuft, kannst du unter **Settings → Advanced → Background requests** (Einstellungen → Erweitert → Anfragen im Hintergrund) zwei Downloads im Hintergrund abschalten. **Marinara notices** (Marinara-Hinweise) ist der stündliche Download von [Warnungen der Maintainer](../CONFIGURATION.md#marinara-notices), etwa zu einem Sicherheitsproblem. **Background model list refresh** (Modelllisten im Hintergrund aktualisieren) ist der tägliche Download der [Modelllisten deiner Onlinedienste](../CONFIGURATION.md#background-model-list-refresh). Wenn du den zweiten ein- oder ausgeschaltet hast, schließ die App und öffne sie wieder.

Wenn Marinara auf dem Handy selbst läuft, fragt es für jeden KI-Dienst einmal nach, bevor deine Chats dorthin gehen. Die Frage lautet zum Beispiel **Send your chats to …?** (Deine Chats an … senden?) mit dem Namen des Dienstes. Tipp auf **Allow** (Zulassen), wenn du einverstanden bist. Wenn du auf **Not now** (Jetzt nicht) tippst, wird nichts dorthin gesendet. Um deine Antwort zu ändern, öffne **Connections** (Verbindungen), tipp beim Konto auf **⋯**, wähl **Edit account** (Konto bearbeiten) und sieh unter **What this phone sends** (Was dieses Handy sendet) nach. Für ein Modell auf deinem Handy oder in deinem Heimnetz kommt keine Frage. Vor deiner ersten Übersetzung mit Google Translate oder DeepL kommt dieselbe Frage. Diese Antwort änderst du in **Chat settings** (Chat-Einstellungen) unter **Translation** (Übersetzung). Für andere Dienste, die du selbst einrichtest, etwa die [Discord-Spiegelung](../integrations/discord-mirror.md) oder den Webhook eines eigenen Tools, kommt keine Frage.

### Das App-Symbol ändern

Öffne **Settings → Appearance → App style** und wähl unter **App icon** (App-Symbol) eines aus. Der Startbildschirm zeigt es ein paar Sekunden, nachdem du die App verlassen hast. Der Wechsel schließt die App, sie startet also beim nächsten Öffnen neu. Siehe [App icon](../appearance/appearance-settings.md#app-icon).

<a id="leave-the-app-during-a-reply"></a>

### App während einer Antwort verlassen

Du kannst eine andere App nutzen oder das Handy sperren, während Marinara eine Antwort schreibt. Marinara schreibt sie im Hintergrund zu Ende. Android kann währenddessen die Benachrichtigung **Finishing your reply** anzeigen.

So bekommst du eine Benachrichtigung, wenn die Antwort fertig ist:

1. Öffne **Settings → General → Notifications**.
2. Schalte unter **System notifications** (Systembenachrichtigungen) den Punkt **Generation completions** (abgeschlossene Generierungen) ein. Android fragt, ob die App dir Benachrichtigungen senden darf.
3. Tipp auf **Allow** (Zulassen).

In der Benachrichtigung steht, wer geschrieben hat, dazu der Satz „Open Marinara to read it.“ (Öffne Marinara, um sie zu lesen). Tipp darauf, um die App zu öffnen. Hast du Benachrichtigungen nicht erlaubt, kannst du sie für Marinara Engine in den Android-Einstellungen immer noch erlauben.

Zeigt die App ein Marinara auf einem anderen Gerät, bekommst du diese Benachrichtigung nur, wenn die Antwort innerhalb weniger Sekunden nach dem Verlassen der App fertig ist. Nutz für längere Antworten die [Push-Benachrichtigungen](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed).

Wisch die App nicht aus der Liste der zuletzt genutzten Apps, und tipp in Androids Liste der aktiven Apps nicht auf **Stop** (Stoppen). Die unfertige Antwort ginge verloren. Eine Antwort kann auch abbrechen, wenn die Akkunutzung der App in den Android-Einstellungen auf **Restricted** (Eingeschränkt) steht.

<a id="update-the-app"></a>

## App aktualisieren

Die App sucht nicht von selbst nach neuen Versionen. Welche Version du hast, siehst du unter **Settings → Advanced → App version** (Einstellungen → Erweitert → App-Version).

Wenn du die App aus Google Play installiert hast, aktualisiert Google Play sie. Wenn du die Datei von GitHub installiert hast:

1. Tipp noch einmal auf [Android-App herunterladen](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk). Der Link führt immer zum neuesten Release.
2. Öffne die heruntergeladene Datei und lass Android sie über die vorhandene App installieren.

Deine Chats und Einstellungen bleiben erhalten.

> **Warnung:** Entfern die App nicht, um sie zu aktualisieren. Android löscht deine Chats und Charaktere zusammen mit der App.

Zeigt die App ein Marinara auf einem anderen Gerät, aktualisiere Marinara auch dort. Siehe [Marinara Engine aktualisieren](../UPGRADING.md).

<a id="switch-to-a-pre-release-channel"></a>

## Zu einem Vorabkanal wechseln

Ein Release-Kanal ist die Version von Marinara, die die App ausführt. **Latest Stable** kommt mit der App. Die anderen Kanäle, zum Beispiel **Staging/UAT**, sind Versionen, die noch getestet werden: Sie bekommen neue Funktionen zuerst und können Fehler haben.

Release-Kanäle gibt es nur in der App von GitHub. Eine Kopie aus Google Play bekommt ihre Versionen von Google Play und hat keinen **Release Channel**.

1. Öffne **Settings → Advanced → App Version** (Einstellungen → Erweitert → Server und Updates) und such **Release Channel** (Release-Kanal).
2. Wähle einen Kanal. Die Zeile darunter sagt, was das für ein Kanal ist.
3. Tipp auf **Switch channel** (Kanal wechseln). Die App lädt den Kanal herunter und zeigt, wie weit sie ist.
4. Tipp auf **Restart now** (Jetzt neu starten). Marinara startet auf dem neuen Kanal neu.

Der Download braucht eine Internetverbindung und etwas freien Speicher. Die App prüft jeden Download, bevor sie ihn verwendet. Hält ein Kanal beim Start zweimal an, kehrt die App zu **Latest Stable** zurück und sagt unter **Release Channel**, warum. Sind deine Daten schon in einem Format, das **Latest Stable** nicht öffnen kann, bleibt die App stattdessen auf dem Kanal.

Speichert ein Kanal deine Daten in einem neueren Speicherformat, als deine Daten haben, kopiert die App deine Daten zuerst in eine Sicherung in ihrem privaten Speicher. **Latest Stable** in deiner App kann Daten im neueren Format möglicherweise nicht öffnen. Für eine Kopie, die du überall wiederherstellen kannst, [lade vor dem Wechsel eine Sicherung herunter](#keep-a-copy-of-your-data).

<a id="update-a-pre-release-channel"></a>

### Einen Vorabkanal aktualisieren

Hat der Kanal eine neuere Version, fragt Marinara beim Start. Tipp auf **Download update** (Update herunterladen) und dann auf **Restart now**, sobald es bereit ist. Mit **Later** (Später) fragt Marinara beim nächsten Mal wieder.

Manche Versionen eines Kanals brauchen eine neuere Version der App selbst. **Release Channel** sagt dann, dass du zuerst die App aktualisieren sollst: siehe [Die App aktualisieren](#update-the-app).

<a id="go-back-to-latest-stable"></a>

### Zurück zu Latest Stable

Wähle unter **Release Channel** den Kanal **Latest Stable**, tipp auf **Switch channel** und dann auf **Restart now**. Sind deine Daten in einem Speicherformat, das neuer ist, als das **Latest Stable** der App öffnen kann, verweigert die App den Wechsel zurück. Bleib auf dem Kanal, bis ein Update der App ein **Latest Stable** bringt, das sie öffnet, oder stelle eine Sicherung von vor dem Wechsel wieder her.

<a id="keep-a-copy-of-your-data"></a>

## Eine Kopie deiner Daten aufbewahren

Deine Daten liegen im privaten Speicher der App, den keine andere App lesen kann. Android löscht sie, wenn du die App entfernst oder **Clear storage** (Speicherinhalt löschen) nutzt. Automatische Backups liegen im selben Speicher und werden deshalb mit gelöscht.

1. Öffne **Settings → Data → Backup & restore** (Einstellungen → Daten → Backup und Wiederherstellung).
2. Tipp auf **Download backup** (Backup herunterladen). Die App speichert eine ZIP-Datei unter „Downloads“.
3. Kopiere die Datei auf ein anderes Gerät.

> **Warnung:** Ein Backup enthält deine gespeicherten API-Keys und die Datei, mit der sie entschlüsselt werden können. Gib es niemals weiter.

### Auf ein neues Handy umziehen

Ab Android 12 nimmt Androids eigene Übertragung von Handy zu Handy deine Daten mit, bis zu einer Größe von 2 GB. Sind es mehr, überträgt sie nichts und sagt es dir nicht. In Googles Cloud-Sicherung sind deine Daten nie enthalten. Leg zuerst ein Backup an und behalte das alte Handy, bis du deine Chats auf dem neuen siehst.

Die Adresse einer Marinara-Installation auf einem anderen Gerät und ihre Anmeldedaten werden nicht übertragen. Verbinde dich auf dem neuen Handy neu.

<a id="move-your-data-over-from-termux"></a>

## Daten aus Termux übernehmen

Du überträgst deine Daten aus Termux mit einer Backup-Datei in die App. Beide Apps können gleichzeitig auf dem Handy sein, es geht also nichts verloren, falls du noch einmal von vorn anfangen musst.

Bevor du anfängst, [installier die App](#install-the-app). Gib Speicherplatz frei: Der Import braucht etwa doppelt so viel Platz, wie die Backup-Datei groß ist, und dazu den Platz für die Datei selbst.

1. Starte Marinara in Termux und öffne auf demselben Handy `http://127.0.0.1:7860` in Chrome. Hast du `PORT` oder `HOST` geändert oder ein Zertifikat gesetzt (`SSL_CERT`), öffne stattdessen die Adresse, die Termux hinter `Local browser URL` ausgibt. Fehlt diese Zeile, öffne die Adresse hinter `Starting Marinara Engine on`.
   Nutzt du die Termux-APK, tipp in ihrem Launcher auf **Open in browser** (im Browser öffnen) und dann auf **Retry connection** (Verbindung erneut versuchen). Nimm nicht das eigene Fenster der APK, denn es kann das Backup nicht speichern.
2. Warte, bis Marinara mit seinen Antworten und Bildern fertig ist. Öffne dann **Settings → Data → Backup & restore** und tipp auf **Download backup**. Chrome speichert unter „Downloads“ eine Datei, deren Name aus `marinara-backup-` und dem Datum besteht.
3. Öffne die Android-App und tipp auf **Start Marinara Engine**. Geh zu **Einstellungen → Daten → Backup und Wiederherstellung**, tipp auf **Profil importieren (JSON/ZIP)** und wähl die Datei. Die App listet auf, was sie gefunden hat. Tipp auf **Importieren** und warte auf **Profilimport mit Warnungen abgeschlossen**. Die Warnungen listen auf, was importiert wurde, aber ausgeschaltet ist.
4. Gib deine API-Keys neu ein, schalte ein, was du nutzen willst, und installier deine Agenten neu.
5. Bevor du Termux entfernst, prüf, ob alles importiert wurde, denn beim Entfernen von Termux werden auch seine Daten gelöscht. Sieh dir deine Chats und Bilder an. Öffne dann die Backup-Datei in einer Datei-App und lies darin `RESTORE.txt`. Konnte Marinara eine Datei oder einen Ordner nicht lesen, endet der Text mit einer Warnung, die den Namen nennt, und dieser Teil wurde nicht importiert. Fehlt nichts, lösch die Backup-Datei aus „Downloads“ oder verschieb sie an einen sicheren Ort. Sie enthält jeden Chat und deine gespeicherten API-Keys.

Wenn es nicht funktioniert hat:

- **Die App meldet, dass in der ZIP-Datei eine Asset-Datei fehlt.** Tipp auf **Abbrechen** und leg ein neues Backup an. Nennt die App dieselbe Datei noch einmal, kann Marinara in Termux diese Datei nicht lesen. Importier dann trotzdem. Alles andere wird importiert.
- **`Import failed: ENOSPC: no space left on device`.** Das Handy ist voll. Deine Daten in der App sind wie vorher. Gib Speicherplatz frei und importier dann erneut.
- **Die JSON-Datei ist zu groß.** Du hast eine Datei aus **Export profile** (Profil exportieren) gewählt. Nimm stattdessen **Download backup**.

### Was importiert wird

- Charaktere, Personas und Gruppen.
- Jeder Chat mit seinen Nachrichten, Swipes und Verzweigungen sowie seinen Zusammenfassungen und Erinnerungen.
- Lorebooks, Presets, Einstellungsprofile, Regex-Skripte, Agenten und Spiele.
- Galerien, Hintergründe, Sprites, Avatare, Schriften, Emojis, Sticker, Töne und Wissensquellen.
- Deine Einstellungen, bis auf die wenigen, die zu einer bestimmten Installation gehören, etwa Push-Benachrichtigungen und die Adresse deines Sprachservers. Siehe [die Liste](../data/backup-and-restore.md#enter-your-keys-again).

### Was ausgeschaltet importiert wird

Eine Datei kann von jemand anderem stammen, deshalb schaltet jeder Import Folgendes aus. Prüf es und schalte dann ein, was du nutzen willst.

- Deine Konten unter **Verbindungen**. Jedes Konto bleibt ausgeschaltet, bis du es öffnest, prüfst und speicherst, und keines davon ist der Standard.
- Eigene Tools, die ein Skript ausführen oder einen Webhook aufrufen. Ein Tool, das ein Skript ausführt, braucht außerdem **Run custom script tools** unter **Settings → Advanced → Custom script tools**. Siehe [Script](../extending/custom-tools.md#script).
- Die Anweisungen von Professor Mari.
- Erweiterungen. Du kannst sie nicht einschalten, solange Marinara auf dem Handy läuft, auch wenn Professor Mari sie für dich geschrieben hat. Marinara behandelt jede importierte Erweiterung wie eine von jemand anderem.
- Das Theme, das du genutzt hast.

### Was nicht importiert wird

- API-Keys, die Werte der eigenen Header eines Kontos, Webhook-Adressen und die Keys von Agenten.
- Die Verknüpfung zwischen einer Verzweigung und dem Chat, aus dem sie stammt. Die Verzweigungen selbst sind da, mit ihren Namen.
- Installierte Agenten. Die meisten ihrer Daten werden importiert und sind wieder sichtbar, wenn du den Agenten installierst. Die Daten von Slurp werden nicht importiert.
- Heruntergeladene Modelle, ältere Backups und Logs.

<a id="report-a-problem"></a>

## Ein Problem melden

Die App hat ein Formular für Fehler. Du brauchst dafür kein Konto bei GitHub oder Discord.

1. Öffne **Settings** (Einstellungen) und tippe ganz unten auf **Report a problem** (Problem melden). Auf Home steht der Eintrag auch in den Lesezeichen, neben **FAQ**.
2. Wähl die Art des Problems und schreib, was passiert ist. Gib keine Passwörter, Keys oder persönlichen Daten an. Bilder kannst du nicht senden. Beschreib deshalb, was darauf zu sehen ist.
3. Bei **Offensive AI reply** (anstößige KI-Antwort) kannst du auch die Antwort einfügen. Die App trägt den KI-Dienst und das Modell des offenen Chats ein.
4. Tippe auf **Check before sending** (vor dem Senden prüfen). Die App zeigt alles, was die Meldung enthält. Wenn du etwas ändern oder entfernen willst, tippe auf **Go back** (zurück).
5. Tippe auf **Send** (Senden).

Wenn es nicht geklappt hat, nennt die App den Grund und behält, was du geschrieben hast. Tippe dann auf **Try again** (erneut versuchen).

Die Meldung geht an das Marinara-Team auf Discord und wird nach 90 Tagen gelöscht. Niemand kann dir darauf antworten, weil sie keine Kontaktdaten enthält. Wenn du eine Antwort möchtest, schreib an marinara_spaghetti@proton.me.

Wie bei jeder Website, die du öffnest, zeigt die Anfrage auch deine Internetadresse. Zeigt die App ein Marinara auf einem anderen Gerät, ist auch dessen Adresse zu sehen.

## Verwandte Anleitungen

- [Marinara Engine installieren](../INSTALLATION.md)
- [Marinara Engine aktualisieren](../UPGRADING.md)
- [Marinara sichern und wiederherstellen](../data/backup-and-restore.md)
- [Fernzugriff: Anmeldung und IP-Allowlist](../REMOTE_ACCESS.md)
