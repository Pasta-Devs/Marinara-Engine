# Installationsanleitung für die App für iPhone und iPad

Mit der App von Marinara Engine für iPhone und iPad läuft Marinara eigenständig auf dem Gerät. Sie braucht keinen Computer. Sie kann auch ein Marinara öffnen, das auf einem anderen Gerät läuft, etwa auf deinem Computer.

Die App wird noch getestet und kommt in den App Store, sobald Apple sie freigegeben hat. Wie du Marinara bis dahin nutzen kannst, steht unter [Marinara Engine installieren](../INSTALLATION.md).

Wenn in dieser Anleitung iPhone steht, ist auch das iPad gemeint. Die App selbst sagt auf beiden „phone“ (Handy).

## Bevor du anfängst

- Um die App zu installieren, brauchst du iOS 16 oder iPadOS 16 oder neuer.
- Damit Marinara auf dem iPhone selbst läuft, brauchst du iOS 17.4 oder iPadOS 17.4 oder neuer.

Mit einer älteren Version kann die App immer noch ein Marinara auf einem anderen Gerät öffnen.

## App zum ersten Mal öffnen

1. Öffne **Marinara Engine**.
2. Tipp unter **Are you 18 or older?** (Bist du 18 oder älter?) auf **Yes** (Ja). Wenn du auf **No** (Nein) tippst, geht es in der App nicht weiter. Beim nächsten Öffnen fragt sie wieder.
3. Lies die wichtigsten Punkte der Nutzungsbedingungen und tipp auf **Accept** (Annehmen).

Nach deinem Alter fragt die App einmal. Ändern sich die Bedingungen später, zeigt sie sie vielleicht noch einmal.

An manchen Orten bittet dich stattdessen iOS, deine Altersgruppe mit der App zu teilen. Die App merkt sich nur, dass du volljährig bist, nicht die Altersgruppe. Wenn du sie nicht teilst, stellt die App ihre eigene Frage.

## Marinara auf dem iPhone starten

1. Tipp auf **Start Marinara Engine** (Marinara Engine starten).
2. Warte, bis sich der Startbildschirm von Marinara öffnet.
3. Füg ein Konto für einen KI-Dienst hinzu. Siehe [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md).

Öffnest du die App das nächste Mal, startet sie Marinara von selbst.

Deine Chats und Charaktere werden auf dem iPhone gespeichert. Nur die App kann dieses Marinara öffnen. Safari, eine andere App oder ein anderes Gerät kann es nicht.

Wenn es nicht funktioniert hat:

- **Es gibt keine Schaltfläche Start Marinara Engine.** Dein iOS ist zu alt. Aktualisiere es in den Einstellungen des iPhones unter **General → Software Update** (Allgemein → Softwareupdate) und öffne Marinara Engine dann erneut.
- **This is taking longer than usual.** Der Start dauert länger als sonst. Warte weiter oder tipp auf **Try again** (erneut versuchen).

Andere Meldungen findest du unter [Probleme mit der App für iPhone und iPad](../TROUBLESHOOTING.md#iphone-and-ipad-app-problems).

<a id="connect-to-marinara-on-another-device"></a>

## Mit Marinara auf einem anderen Gerät verbinden

Sorg zuerst dafür, dass das andere Gerät dein iPhone hereinlässt und eine Anmeldung hat. Siehe [Fernzugriff](../REMOTE_ACCESS.md#option-1-login-recommended). Beide Geräte müssen im selben Netzwerk sein, außer du nutzt [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

1. Tipp auf dem ersten Bildschirm der App auf **Click here to connect to it** (hier klicken, um dich damit zu verbinden). Das Feld **Connect to your Engine** (mit deiner Engine verbinden) öffnet sich.
2. Gib die Adresse des anderen Geräts ein, etwa `192.168.1.50:7860`.
   Oder tipp auf **Scan** (Scannen) und richte das iPhone auf den QR-Code, den das andere Gerät unter **Settings → Advanced → Access** (Einstellungen → Erweitert → Zugriff) zeigt. Die App verbindet sich dann von selbst.
3. Tipp auf **Connect** (Verbinden).
4. Beim ersten Mal fragt iOS, ob die App Geräte in deinem lokalen Netzwerk erreichen darf. Erlaub es.
5. Melde dich an, wenn die App nach der Anmeldung fragt.

Eine Adresse mit `http://` muss eine IP-Adresse, ein Name ohne Punkte oder ein Name mit der Endung `.local` sein. Jede andere Adresse braucht `https://`.

Ein [Login-Proxy](../REMOTE_ACCESS.md#login-proxies-forward-auth) vor Marinara kann seine eigene Anmeldeseite in der App zeigen, die Anmeldeseite von Google lässt sich dort aber nicht öffnen.

Wenn es nicht funktioniert hat:

- **This phone does not let the app reach your network.** Das iPhone lässt die App nicht in dein Netzwerk. Öffne in den Einstellungen des iPhones **Privacy & Security → Local Network** (Datenschutz & Sicherheit → Lokales Netzwerk) und schalte Marinara Engine ein. Tipp dann in der App auf **Try again** (erneut versuchen). Auch Marinara auf dem iPhone selbst braucht diese Erlaubnis, um ein Modell in deinem Heimnetz zu nutzen.
- **This phone keeps the app off the camera.** Die App darf die Kamera nicht nutzen. Tipp auf **Open the app's settings** (Einstellungen der App öffnen) und schalte die Kamera ein, oder gib die Adresse ein. Die App fragt nur nach der Kamera, wenn du auf **Scan** tippst.

<a id="switch-between-your-iphone-and-another-device"></a>

### Zwischen deinem iPhone und einem anderen Gerät wechseln

Die App öffnet das Marinara, das du zuletzt genutzt hast. Zum Wechseln gehst du zu **Settings → Advanced → Engine in this app** (Einstellungen → Erweitert → Engine in dieser App). Tipp auf **Connect to another device** (mit einem anderen Gerät verbinden), wenn Marinara auf deinem iPhone läuft, oder auf **Switch Engine** (Engine wechseln), wenn es auf einem anderen Gerät läuft. Du kannst auch das App-Symbol gedrückt halten und auf **Change server** (Server wechseln) tippen.

Die Chats auf deinem iPhone bleiben dort, während du ein anderes Gerät nutzt. Die beiden teilen ihre Chats nicht.

## Was auf dem iPhone anders ist

Einiges funktioniert nicht, wenn Marinara auf dem iPhone selbst läuft.

| Nicht auf dem iPhone | Was du tun kannst |
| --- | --- |
| Das eingebaute Modell, lokales Speech-to-Text und die eingebauten Stimmen | Nutz ein Konto bei einem Dienst. |
| Abos für Claude, ChatGPT und Grok | Nutz einen API-Key. Die Abos brauchen ein Programm auf einem Computer. |
| Agenten ohne Handy-Version, etwa Calls, Noodle und Slurp | Sieh im **Agent organizer** (Agentenverwaltung) nach. Bei diesen Agenten steht **No phone version yet**. |
| Charakterkarten und Lorebooks in Marinara herunterladen | Lade die Datei in Safari herunter und [importier sie dann](../characters/import-export.md#importing-a-character). |
| Sprites erstellen, Hintergründe entfernen und Bilder bearbeiten | Mach das auf einem Computer. |
| Einen ganzen SillyTavern-Ordner importieren | Importier Charaktere, Chats, Presets und Lorebooks einzeln. |
| Professor Maris Arbeit an Programmdateien | Dafür gibt es keinen Ersatz. Charaktere, Personas, Lorebooks und Presets erstellt und bearbeitet sie weiterhin. |
| Erweiterungen von anderen Leuten | Nutz ein Marinara auf einem Computer. Erweiterungen, die Professor Mari auf dem iPhone für dich schreibt, laufen. |
| Mehrspielermodus, GIF-Suche, separate Fenster und die `.env`-Datei mit den Server-Einstellungen | Nutz ein Marinara auf einem Computer. |

Eigene Tools, die ein Skript ausführen, funktionieren auf dem iPhone, sind aber zuerst aus. Schalte **Run custom script tools** (eigene Skript-Tools ausführen) unter **Settings → Advanced → Custom script tools** (Einstellungen → Erweitert → Eigene Skript-Tools) ein.

Zeigt die App ein Marinara auf einem anderen Gerät, erledigt dieses Gerät die Arbeit. Dann fehlen nur die separaten Fenster.

Wenn Marinara auf dem iPhone selbst läuft, kannst du unter **Settings → Advanced → Background requests** (Einstellungen → Erweitert → Anfragen im Hintergrund) zwei Downloads im Hintergrund abschalten. **Marinara notices** (Marinara-Hinweise) ist der stündliche Download von [Warnungen der Maintainer](../CONFIGURATION.md#marinara-notices), etwa zu einem Sicherheitsproblem. **Background model list refresh** (Modelllisten im Hintergrund aktualisieren) ist der tägliche Download der [Modelllisten deiner Onlinedienste](../CONFIGURATION.md#background-model-list-refresh). Wenn du den zweiten ein- oder ausgeschaltet hast, schließ die App und öffne sie wieder.

Wenn Marinara auf dem iPhone selbst läuft, fragt es für jeden KI-Dienst einmal nach, bevor deine Chats dorthin gehen. Die Frage lautet zum Beispiel **Send your chats to …?** (Deine Chats an … senden?) mit dem Namen des Dienstes. Tipp auf **Allow** (Zulassen), wenn du einverstanden bist. Wenn du auf **Not now** (Jetzt nicht) tippst, wird nichts dorthin gesendet. Um deine Antwort zu ändern, öffne **Connections** (Verbindungen), tipp beim Konto auf **⋯**, wähl **Edit account** (Konto bearbeiten) und sieh unter **What this phone sends** (Was dieses Handy sendet) nach. Für ein Modell in deinem Heimnetz kommt keine Frage. Vor deiner ersten Übersetzung mit Google Translate oder DeepL kommt dieselbe Frage. Diese Antwort änderst du in **Chat settings** (Chat-Einstellungen) unter **Translation** (Übersetzung). Für andere Dienste, die du selbst einrichtest, etwa die [Discord-Spiegelung](../integrations/discord-mirror.md) oder den Webhook eines eigenen Tools, kommt keine Frage.

### Musik von YouTube abspielen

Wenn Marinara auf dem iPhone selbst läuft, spielt YouTube nur, solange du den Player siehst. Der Player öffnet sich mit dem ersten Song unter der oberen Leiste. Er pausiert, wenn etwas ihn verdeckt, wenn du die App verlässt oder wenn du auf **Pause and hide video** (Video pausieren und ausblenden) tippst, und spielt weiter, sobald du ihn wieder siehst. Nutz die Lautstärketasten des iPhones, denn der Player hat keinen Lautstärkeregler.

Die Cookies von YouTube werden nicht auf dem iPhone gespeichert. Sie sind weg, wenn du die Musik stoppst, eine andere Musikquelle wählst oder die App schließt. YouTube braucht einen kostenlosen API-Key. Siehe [YouTube einrichten](../media/music.md#set-up-youtube).

### Das App-Symbol ändern

Diese Einstellung braucht iOS 16.4 oder iPadOS 16.4 oder neuer. Öffne **Settings → Appearance → App style** und wähl unter **App icon** (App-Symbol) eines aus. Der Home-Bildschirm zeigt es sofort, und iOS weist dich in einer Meldung auf den Wechsel hin. Siehe [App icon](../appearance/appearance-settings.md#app-icon).

<a id="leave-the-app-during-a-reply"></a>

### App während einer Antwort verlassen

Du kannst eine andere App nutzen oder das iPhone sperren, während Marinara eine Antwort schreibt. Wie lange es weiterschreiben kann, hängt von iOS ab:

- **iOS 26 und neuer:** Marinara schreibt weiter, solange iOS es zulässt. iOS zeigt währenddessen eine Live-Aktivität mit dem Titel „Finishing what you started“ (Was du begonnen hast, wird fertiggestellt). Dort kannst du es auch stoppen. Ist **Background App Refresh** (Hintergrundaktualisierung) in den Einstellungen des iPhones aus, bleibt dir etwa eine halbe Minute.
- **Ältere Versionen:** etwa eine halbe Minute.

Wenn iOS oder du das stoppst, stoppt auch die Antwort. Was schon gespeichert war, bleibt. Wenn du zurückkommst, kann der Rest noch eintreffen, oder Marinara meldet, dass die Antwort abgebrochen ist, und bietet **Retry** (Wiederholen) an.

So bekommst du eine Benachrichtigung, wenn die Antwort fertig ist:

1. Öffne **Settings → General → Notifications**.
2. Schalte unter **System notifications** (Systembenachrichtigungen) in der Spalte **This app** (Diese App) den Punkt **Generation completions** (abgeschlossene Generierungen) ein. iOS fragt, ob die App dir Mitteilungen senden darf.
3. Tipp auf **Allow** (Zulassen).

In der Benachrichtigung steht, wer geschrieben hat, dazu der Satz „Open Marinara to read it.“ (Öffne Marinara, um sie zu lesen). Tipp darauf, um die App zu öffnen. Hast du Benachrichtigungen nicht erlaubt, kannst du sie für Marinara Engine in den Einstellungen des iPhones unter **Notifications** (Mitteilungen) immer noch erlauben.

Zeigt die App ein Marinara auf einem anderen Gerät, schreibt dieses Gerät die Antwort zu Ende, egal was das iPhone macht. Diese Benachrichtigung bekommst du dann nur, wenn die Antwort innerhalb weniger Sekunden nach dem Verlassen der App fertig ist. Nutz für längere Antworten die [Push-Benachrichtigungen](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed).

<a id="update-the-app"></a>

## App aktualisieren

Die App sucht nicht von selbst nach neuen Versionen. Sobald sie im App Store ist, kommen Updates von dort. Welche Version du hast, siehst du unter **Settings → Advanced → App version** (Einstellungen → Erweitert → App-Version).

> **Warnung:** Entfern die App nicht, um sie zu aktualisieren. iOS löscht deine Chats und Charaktere zusammen mit der App.

Zeigt die App ein Marinara auf einem anderen Gerät, aktualisiere Marinara auch dort. Siehe [Marinara Engine aktualisieren](../UPGRADING.md).

<a id="try-a-pre-release-version"></a>

## Eine Vorabversion ausprobieren

Ein Release-Kanal ist die Version von Marinara, die die App ausführt. Die App aus dem App Store folgt, sobald Apple sie freigegeben hat, **Latest Stable**. Auf dem iPhone kommen die anderen Kanäle als TestFlight-Builds, weil eine App aus dem App Store keine neue Version von sich selbst herunterladen darf. TestFlight ist Apples App zum Testen von Apps, bevor sie im App Store sind.

| Kanal | Was er ist | Beitreten |
| --- | --- | --- |
| **Staging/UAT** | Das nächste Release, während es getestet wird | [Staging/UAT in TestFlight](https://testflight.apple.com/join/j5NWcw7e) |
| **ui/kolacheee** | Eine Version mit anderem Layout und Design. Sie bekommt jeden Tag die Änderungen von **Staging/UAT** und dazu eigene Änderungen. | [ui/kolacheee in TestFlight](https://testflight.apple.com/join/dQFpkG5g) |

1. Installiere **TestFlight** aus dem App Store.
2. Öffne auf deinem iPhone den Link des gewünschten Kanals und tipp auf **Accept** (Akzeptieren).
3. Tipp in TestFlight auf **Install** (Installieren). Der TestFlight-Build ersetzt die App, die du hast, und deine Daten bleiben.

Tritt nur einem Kanal bei. Bei zwei installiert TestFlight jeweils den neuesten Build. Um zu sehen, welchen Kanal du nutzt, öffne **Settings → Advanced → App Version** (Einstellungen → Erweitert → Server und Updates) und such **Release Channel** (Release-Kanal). Um zu **Latest Stable** zurückzukehren, installiere Marinara Engine aus dem App Store, sobald es dort ist.

> **Warnung:** Ein Kanal kann deine Daten in einem neueren Speicherformat speichern, das die App-Store-Version nicht öffnen kann. [Bewahre vor dem Beitritt eine Kopie deiner Daten auf](#keep-a-copy-of-your-data).

<a id="keep-a-copy-of-your-data"></a>

## Eine Kopie deiner Daten aufbewahren

Deine Daten liegen im eigenen Speicher der App. Die App „Dateien“ zeigt sie nicht, und iOS löscht sie, wenn du die App löschst. Automatische Backups liegen im selben Speicher und werden deshalb mit gelöscht.

Das Backup, das das iPhone selbst macht, in iCloud oder auf einem Computer, enthält deine Daten. So bekommst du eine Kopie, die du selbst öffnen und verschieben kannst:

1. Öffne **Settings → Data → Backup & restore** (Einstellungen → Daten → Backup und Wiederherstellung).
2. Tipp auf **Download backup** (Backup herunterladen). Wenn die ZIP-Datei fertig ist, fragt iOS, wo sie gespeichert werden soll.
3. Wähl einen Ordner in „Dateien“, etwa in iCloud Drive, und speichere die Datei. Wenn du abbrichst, wird nichts gespeichert.

> **Warnung:** Ein Backup enthält jeden Chat und alle deine Charaktere. Gib es niemals weiter.

Das Backup enthält auch deine API-Keys, aber verschlüsselt und ohne den Schlüssel, der sie entschlüsselt. Gib deine API-Keys nach einem Import neu ein.

### Auf ein neues iPhone umziehen

Auch die Übertragung von iPhone zu iPhone und ein Backup des ganzen iPhones nehmen deine Daten mit. Leg zuerst mit **Download backup** ein Backup an und behalte das alte iPhone, bis du deine Chats auf dem neuen siehst. Um zwei Dinge musst du dich auf dem neuen iPhone vielleicht kümmern:

- **API-Keys.** Sie ziehen bei der Übertragung von iPhone zu iPhone und mit einem verschlüsselten Backup auf einem Computer um. Ein iCloud-Backup bringt sie nur auf das iPhone zurück, auf dem es entstanden ist. Auf einem anderen zeigt Marinara **Some API keys are needed again** (Einige API-Keys werden wieder gebraucht) mit den Namen der Konten.
- **Agenten.** Der **Agent organizer** (Agentenverwaltung) zeigt „Not downloaded on this device. Get it again to use it.“ (Nicht auf diesem Gerät heruntergeladen. Hol ihn dir noch einmal, um ihn zu nutzen). Lade die Agenten noch einmal herunter. Ihre Daten sind noch da.

<a id="move-your-data-over-from-another-marinara"></a>

## Daten aus einem anderen Marinara übernehmen

Du überträgst deine Daten mit einer Backup-Datei in die App. Das andere Marinara behält seine Daten, es geht also nichts verloren, falls du noch einmal von vorn anfangen musst.

Wenn du das Marinara auf deinem Computer oder Heimserver weiter nutzen willst, musst du nichts übertragen. [Verbinde die App damit](#connect-to-marinara-on-another-device), und du siehst auf beiden dieselben Chats. Das gilt auch, wenn du Marinara bisher in Safari oder über ein Symbol auf dem Home-Bildschirm genutzt hast: Deine Chats liegen auf dem Gerät, auf dem Marinara läuft.

Gib vorher auf dem iPhone Speicherplatz frei. Der Import braucht mehr Platz als die Backup-Datei selbst.

1. Warte auf dem Gerät, auf dem Marinara läuft, bis es mit seinen Antworten und Bildern fertig ist. Öffne dann **Settings → Data → Backup & restore** und klick auf **Download backup**. Du bekommst eine Datei, deren Name aus `marinara-backup-` und dem Datum besteht. Auf jedem anderen Gerät fragt Marinara zuerst nach dem Admin-Secret. Siehe [Marinara sichern und wiederherstellen](../data/backup-and-restore.md).
2. Leg die Datei dort ab, wo die App „Dateien“ auf deinem iPhone sie zeigt, etwa in iCloud Drive.
3. Öffne die App und tipp auf **Start Marinara Engine**. Geh zu **Settings → Data → Backup & restore**, tipp auf **Import profile (JSON/ZIP)** (Profil importieren (JSON/ZIP)) und wähl die Datei. Die App listet auf, was sie gefunden hat. Tipp auf **Import** (Importieren) und warte auf **Profile import complete with warnings** (Profilimport mit Warnungen abgeschlossen). Die Warnungen listen auf, was importiert wurde, aber ausgeschaltet ist.
4. Gib deine API-Keys neu ein, schalte ein, was du nutzen willst, und installier deine Agenten neu.
5. Bevor du das andere Marinara löschst, prüf, ob alles importiert wurde. Sieh dir deine Chats und Bilder an. Öffne dann die Backup-Datei auf dem Computer und lies darin `RESTORE.txt`. Konnte Marinara eine Datei oder einen Ordner nicht lesen, endet der Text mit einer Warnung, die den Namen nennt, und dieser Teil wurde nicht importiert. Fehlt nichts, lösch die Backup-Datei oder verschieb sie an einen sicheren Ort. Sie kann deine gespeicherten API-Keys und die Datei enthalten, mit der sie entschlüsselt werden können.

Wenn es nicht funktioniert hat:

- **Die App meldet, dass in der ZIP-Datei eine Asset-Datei fehlt.** Tipp auf **Cancel** (Abbrechen) und leg ein neues Backup an. Nennt die App dieselbe Datei noch einmal, kann das andere Marinara diese Datei nicht lesen. Importier dann trotzdem. Alles andere wird importiert.
- **`Import failed: ENOSPC: no space left on device`.** Das iPhone ist voll. Gib Speicherplatz frei und importier dann erneut.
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
- Erweiterungen. Du kannst sie nicht einschalten, solange Marinara auf dem iPhone läuft, auch wenn Professor Mari sie für dich geschrieben hat. Marinara behandelt jede importierte Erweiterung wie eine von jemand anderem.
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
4. Unter **Phone system** (System des Handys) trägt die App iOS ohne die Version ein. Ergänz die Version, wenn du sie kennst.
5. Tippe auf **Check before sending** (vor dem Senden prüfen). Die App zeigt alles, was die Meldung enthält. Wenn du etwas ändern oder entfernen willst, tippe auf **Go back** (zurück).
6. Tippe auf **Send** (Senden).

Wenn es nicht geklappt hat, nennt die App den Grund und behält, was du geschrieben hast. Tippe dann auf **Try again** (erneut versuchen).

Die Meldung geht an das Marinara-Team auf Discord und wird nach 90 Tagen gelöscht. Niemand kann dir darauf antworten, weil sie keine Kontaktdaten enthält. Wenn du eine Antwort möchtest, schreib an marinara_spaghetti@proton.me.

Wie bei jeder Website, die du öffnest, zeigt die Anfrage auch deine Internetadresse. Zeigt die App ein Marinara auf einem anderen Gerät, ist auch dessen Adresse zu sehen.

## Verwandte Anleitungen

- [Marinara Engine installieren](../INSTALLATION.md)
- [Marinara Engine aktualisieren](../UPGRADING.md)
- [Marinara sichern und wiederherstellen](../data/backup-and-restore.md)
- [Fernzugriff: Anmeldung und IP-Allowlist](../REMOTE_ACCESS.md)
