# Fernzugriff: Anmeldung und IP-Allowlist

In dieser Anleitung erfährst du, wie du Marinara Engine von einem anderen Gerät erreichst, etwa deinem Handy oder einem Laptop, und wie du Fremde fernhältst. Sie beschreibt die Hauptoption, eine Anmeldung, sowie die IP-Freigabeliste, Anmelde-Proxys, HTTPS, den Admin-Zugriff und die CSRF-Meldung „Speichern blockiert“. Die meisten Einstellungen hier stehen in der `.env`-Datei des Servers. Die Anmeldung kannst du auch in der App einrichten.

Ein paar Begriffe, die durchgehend vorkommen:

- `.env`-Datei: eine einfache Textdatei mit Einstellungen, die der Server liest. Wo sie liegt, hängt davon ab, wie du Marinara installiert hast; siehe [Wo die .env-Datei liegt](#where-the-env-file-lives).
- Loopback: der Rechner, auf dem der Server tatsächlich läuft. Seine Adresse lautet `127.0.0.1` oder `localhost`.
- Fernzugriff: Marinara von einem Gerät aus öffnen, das NICHT der Rechner mit dem Server ist.

<a id="access-from-a-phone-or-tablet"></a>

## Zugriff vom Handy oder Tablet

Mit diesen Schritten öffnest du Marinara von einem Handy, Tablet oder anderen Computer im selben Netzwerk. Für ein Gerät in einem anderen Netzwerk nutze stattdessen [Tailscale](#connect-from-anywhere-with-tailscale).

Bevor du anfängst, mach den Server für andere Geräte erreichbar:

- **Launcher** (`start.bat`, `start.sh`, `start-termux.sh`, der Windows-Installer): nichts zu tun. Sie lauschen an allen Netzwerkschnittstellen.
- **Desktop-App:** Folge [Andere Geräte verbinden lassen](installation/desktop-app.md#let-other-devices-connect).
- **Docker oder Podman:** Folge [Marinara von einem anderen Gerät öffnen](installation/containers.md#open-marinara-from-another-device).
- **`pnpm start`:** Setze `HOST=0.0.0.0` in `.env` und starte neu.
- **Android-App, App für iPhone und iPad:** Ein Marinara, das in der App läuft, antwortet nur dieser App. Andere Geräte können es deshalb nicht öffnen.

1. Richte eine Anmeldung ein (siehe [Option 1](#option-1-login-recommended)). Vom anderen Gerät aus geht das auf der Seite, die dich blockiert, mit dem einmaligen Einrichtungscode aus dem Serverprotokoll.
2. Geh auf dem Computer, auf dem Marinara läuft, zu **Einstellungen → Erweitert → Zugriff**. Unter **Auf einem Handy oder Tablet öffnen** siehst du die Adresse und einen QR-Code dafür, etwa `http://192.168.1.50:7860`. Gibt es mehrere Adressen, wähle die des Netzwerks, das dein anderes Gerät nutzt.
3. Scanne auf dem anderen Gerät den QR-Code mit der Kamera oder öffne die Adresse in einem Browser. In der [Android-App](installation/android-app.md#connect-to-marinara-on-another-device) oder der [App für iPhone und iPad](installation/iphone-app.md#connect-to-marinara-on-another-device) stellst du stattdessen eine Verbindung her.
4. Melde dich mit deinem Benutzernamen und Passwort an. Um weitere Geräte hinzuzufügen, ohne das Passwort einzutippen, nutze **Gerät hinzufügen** unter **Einstellungen → Erweitert → Zugriff**.

Verwende auf dem anderen Gerät weder `127.0.0.1` noch `localhost`. Diese Adresse meint das Gerät selbst. In Safari auf einem iPhone oder iPad kannst du Marinara anschließend auf dem Home-Bildschirm speichern: siehe [Zum Home-Bildschirm hinzufügen](installation/ios-pwa.md#add-to-home-screen).

<a id="find-the-address-yourself"></a>

### Die Adresse selbst herausfinden

Unter Docker zeigt **Zugriff** keine Adresse, weil Marinara dort die eigene Adresse des Computers nicht sehen kann. Steht dort **Marinara answers only this computer**, setze zuerst `HOST` wie oben beschrieben. So findest du die Adresse:

- Windows (Eingabeaufforderung): Führe `ipconfig` aus und lies die **IPv4-Adresse** ab.
- Linux: Führe `hostname -I` aus.
- macOS: Führe `ipconfig getifaddr en0` aus.
- Termux: Der Launcher gibt die vollständige Adresse nach `LAN access:` aus.

Öffne auf dem anderen Gerät `http://<address>:7860`, mit deinem eigenen `PORT`, falls du ihn geändert hast. Verwende bei Docker den veröffentlichten Port.

Wenn die Seite überhaupt nicht lädt, ist der Server möglicherweise nicht erreichbar. Prüfe die Einstellung `HOST`, den Wert von `PORT` und deine Firewall. Erhältst du stattdessen einen 403, ist dein Gerät erreichbar, aber noch nicht zugelassen. Prüfe deine Anmeldung oder Freigabeliste erneut. Weitere Ursachen findest du unter [App lädt nicht auf dem Handy oder einem anderen Gerät](TROUBLESHOOTING.md#app-not-loading-on-mobile--another-device).

<a id="connect-from-anywhere-with-tailscale"></a>

## Mit Tailscale von überall aus verbinden

[Tailscale](https://tailscale.com) ist ein privates Netzwerk für deine eigenen Geräte. Damit öffnest du Marinara auf dem Handy oder Laptop, zu Hause oder unterwegs, ohne Ports in deinem Router zu öffnen oder Marinara ins öffentliche Internet zu stellen. Marinara vertraut Geräten, die sich direkt über Tailscale verbinden, du musst also keine Anmeldung festlegen.

1. Installiere Tailscale auf dem Computer, auf dem Marinara läuft, und auf deinem anderen Gerät. Du bekommst es unter [tailscale.com/download](https://tailscale.com/download).
2. Melde dich auf beiden Geräten mit demselben Konto bei Tailscale an.
3. Starte Marinara mit `start.sh`, `start.bat`, `start-termux.sh` oder dem Windows-Installer. Damit können sich andere Geräte verbinden. Startest du stattdessen mit `pnpm start`, füge zuerst `HOST=0.0.0.0` in deine `.env`-Datei ein (siehe [Wo die .env-Datei liegt](#where-the-env-file-lives)). Für die Desktop-App folge [Andere Geräte verbinden lassen](installation/desktop-app.md#let-other-devices-connect).
4. Ermittle die Tailscale-Adresse des Marinara-Computers. Öffne dort die Tailscale-App oder führe `tailscale ip -4` aus. Die Adresse beginnt mit `100.`, zum Beispiel `100.101.102.103`.
5. Schalte auf deinem anderen Gerät Tailscale ein und öffne `http://100.101.102.103:7860` im Browser. Nimm deine eigene Adresse und deinen `PORT`, falls du ihn geändert hast. Marinara öffnet sich ohne Anmeldeseite.

Lädt die Seite nicht, prüfe, ob Tailscale auf beiden Geräten eingeschaltet ist und ob der Server auf `HOST=0.0.0.0` lauscht.

> **Hinweis:** Bei Docker-Installationen funktioniert das nicht. Tailscale-Verkehr erreicht den Container über das Docker-Gateway, deshalb kann Marinara nicht erkennen, dass er über Tailscale kam. Lege zuerst eine Anmeldung fest ([Option 1](#option-1-login-recommended)) und veröffentliche den Port erst dann über `127.0.0.1` hinaus.

Backups, Importe, Updates und andere heikle Aktionen brauchen von einem entfernten Gerät aus weiterhin das Admin-Secret. Siehe [Admin access und heikle Aktionen](#admin-access-and-privileged-actions).

## Was Marinara standardmäßig blockiert

Zum Schutz der Daten lehnt eine frische Marinara-Installation Verbindungen von anderen Geräten ab, solange keine Zugriffskontrolle eingerichtet ist. Standardmäßig gelten nur drei Arten von Clients als vertrauenswürdig:

1. Loopback (`127.0.0.1` oder `::1`), also der Rechner mit dem Server selbst. Besucher, die ein Reverse-Proxy oder Tunnel auf demselben Rechner weiterreicht, zählen nicht dazu; siehe [Reverse-Proxys und Tunnel auf demselben Rechner](#reverse-proxies-and-tunnels-on-the-same-computer).
2. Tailscale-Geräte im eigenen Tailnet. Tailscale ist ein Werkzeug für private Netzwerke, seine Adressen liegen im Bereich `100.64.0.0/10`.
3. Docker-Clients auf demselben Host. Marinara erkennt die eigenen Netzwerke des Containers sowie das exakte Standard-Gateway des Containers – damit sind auch Docker Desktop und eigene Adresspools abgedeckt, und nur solange weder eine Anmeldung noch `IP_ALLOWLIST` oder `TRUSTED_AUTH_PROXY` eingerichtet ist. Mit `BYPASS_AUTH_DOCKER=true` vertraut Marinara außerdem dem gesamten Bridge-Bereich `172.16.0.0/12`, auch nachdem eine Anmeldung eingerichtet wurde; siehe [Zugriffskontrolle](CONFIGURATION.md#access-control).

Alles andere, etwa dein Handy im selben WLAN oder ein Client aus dem öffentlichen Internet, ist blockiert, bis du eine Anmeldung einrichtest. Öffnet ein blockiertes Gerät Marinara im Browser, erscheint eine Einrichtungsseite. Ihr Titel lautet **This Marinara Engine install needs a login before remote devices can connect.** Die Seite hat ein Formular für den einmaligen Einrichtungscode aus dem Server-Log, sodass du die Anmeldung von diesem Gerät aus einrichten kannst.

Wenn du nichts tust und nie ein Passwort setzt, bleibt Marinara auf diese drei vertrauenswürdigen Quellen beschränkt. Das ist der sichere Standard.

<a id="where-the-env-file-lives"></a>

## Wo die .env-Datei liegt

Wo `.env` liegt, hängt davon ab, wie du Marinara installiert hast: Die Desktop-App speichert sie in ihrem Datenordner, Docker unter `/app/data/.env` und andere Installationen im Projektordner. Marinara erstellt beim ersten Start eine leere Datei. Die Tabelle und die Schritte zum Hinzufügen einer Zeile findest du unter [Die .env-Datei bearbeiten](CONFIGURATION.md#edit-the-env-file).

Öffne `.env` mit einem beliebigen Texteditor. Die meisten Zugriffseinstellungen greifen innerhalb weniger Sekunden ohne Neustart – dazu zählen Basic Auth, die IP-Allowlist, das Admin-Secret und die CSRF-Herkünfte. Ein paar hardwarenahe Einstellungen brauchen weiterhin einen Neustart, darunter `PORT`, `HOST` und die Pfade zum HTTPS-Zertifikat.

Manchmal erreichen andere Geräte den Server überhaupt nicht: Statt eines 403 läuft die Verbindung in ein Zeitlimit. Dann lauscht der Server womöglich nur auf dem lokalen Rechner. Lass ihn auf allen Netzwerkschnittstellen lauschen:

```env
HOST=0.0.0.0
```

Die Launcher (`start.bat`, `start.sh`, `start-termux.sh`) setzen `HOST=0.0.0.0` für dich. Ein direkter Start mit `pnpm start` und die Desktop-App tun das nicht.

Standard-Bind-Adresse je nach Startweg:

| Startweg | `HOST`-Standard |
| --- | --- |
| `pnpm start`, `start-local.bat` | `127.0.0.1` |
| Desktop-App | `127.0.0.1`, sofern ihre `.env` nicht `HOST` setzt |
| `start.sh`, `start.bat`, Windows-Installer, `start-termux.sh` | `0.0.0.0` |
| Docker-Image | `0.0.0.0` im Container |
| `docker-compose.yml` | Veröffentlicht den Port nur auf `127.0.0.1` |

## Welche Option passt zu dir

Lies die Liste der Reihe nach und halte beim ersten Punkt an, der auf dich zutrifft.

1. Du verbindest dich nur direkt über Tailscale oder nur aus Docker-Containern auf demselben Host. Mit `pnpm start` überspringen direkte Tailscale-Clients die Anmeldung; setze `HOST=0.0.0.0`, damit sie den Server erreichen. Die Standard-Compose-Datei veröffentlicht nur auf `127.0.0.1`. Wenn du den Port über Loopback hinaus veröffentlichst, damit ein Tailscale-Gerät ihn erreicht, lege zuerst eine Anmeldung fest. Docker fragt dann jedes Gerät danach, auch Tailscale-Geräte, weil Docker sie an der Gateway-Adresse sieht. Siehe [Ausnahme für Tailscale und Docker](#tailscale-and-docker-bypass).
2. Du willst Marinara vom Handy, Tablet oder Laptop im heimischen WLAN erreichen. Richte eine Anmeldung ein (Option 1 unten).
3. Du stellst Marinara ins öffentliche Internet. Richte eine Anmeldung ein und nutze HTTPS.
4. Ein Login-Proxy in deinem Netzwerk, etwa tinyauth, Authelia oder Authentik, lässt bereits jeden Besucher sich anmelden. Lies [Login-Proxys (Forward-Auth)](#login-proxies-forward-auth).

Eine Anmeldung ist die flexibelste Wahl. Sie funktioniert von jeder IP-Adresse aus, braucht keine Einrichtung pro Gerät, und jeder Browser bleibt angemeldet.

<a id="option-1-login-recommended"></a>

## Option 1: Anmeldung (empfohlen)

Eine Anmeldung besteht aus Benutzername und Passwort, die jedes entfernte Gerät braucht. Du kannst sie auf drei Wegen einrichten:

- **In Settings.** Gehe in einem Browser, der schon angemeldet ist oder auf dem Computer läuft, auf dem Marinara läuft (öffne `http://localhost:7860`), zu **Settings → Advanced → Access**. Lege unter **Remote login** Benutzername und Passwort fest. Solange noch keine Anmeldung existiert, kann ein Gerät, das Marinara abweist, etwa der Browser auf einem Docker-Host, den Einrichtungscode aus dem Server-Log am selben Ort eingeben.
- **Mit dem Einrichtungscode, von jedem Gerät aus.** Solange keine Anmeldung gesetzt ist und der Server über Loopback hinaus lauscht, gibt er einen einmaligen Einrichtungscode in sein Log aus. Die Log-Zeile beginnt mit `[login] One-time setup code:`. Du findest sie im Terminal, in dem Marinara läuft. Unter Docker führst du `docker logs <container> 2>&1 | grep "setup code"` aus. Die Warnung zur Zugriffsverweigerung im Log wiederholt den Code, solange keine Anmeldung existiert. Öffne dann Marinara auf einem beliebigen Gerät. Die Seite, die das Gerät blockiert, hat ein Formular für den Einrichtungscode, einen Benutzernamen und ein Passwort. Der Code sieht aus wie `XXXX-XXXX-XXXX-XXXX`. Großbuchstaben, Leerzeichen und Bindestriche spielen keine Rolle. Jeder Code funktioniert nur einmal; ein Neustart oder Reset gibt einen neuen aus. Unter Docker zeigt die Seite außerdem, wie du die Anmeldung in der `.env`-Datei im Datenordner (`/app/data/.env`) oder in der Liste `environment:` deiner Compose-Datei festlegst (danach `docker compose up -d` ausführen). Nutze diesen Weg für Docker- und NAS-Installationen ohne Browser auf dem Host. Weist Marinara ein Gerät ab, zeigt die App oben das Banner **A device tried to connect** (Ein Gerät hat versucht, sich zu verbinden), und zwar auf dem Computer, auf dem Marinara läuft, und in angemeldeten Browsern.
- **In `.env`.** Füge zwei Zeilen hinzu:

```env
BASIC_AUTH_USER=alice
BASIC_AUTH_PASS=correct-horse-battery-staple
```

Eine Anmeldung in `.env` hat Vorrang vor einer in der App eingerichteten, und du änderst sie nur in `.env`. Speichere `.env`; die Änderung greift innerhalb weniger Sekunden, ganz ohne Neustart.

Wähle ein starkes, einmaliges Passwort. Die App verlangt mindestens 10 Zeichen. Ein zufälliges lässt sich so erzeugen:

```bash
openssl rand -base64 24
```

Folge dann diesen Schritten vom entfernten Gerät aus.

1. Öffne Marinara in deinem Browser über die Adresse des Servers, zum Beispiel `http://192.168.1.50:7860`.
2. Melde dich auf der Anmeldeseite mit Benutzername und Passwort an.
3. Die App sollte nun laden. Der Browser bleibt bis zu einem Jahr angemeldet, bis du dich abmeldest. Skripte und API-Clients senden Benutzername und Passwort bei jeder Anfrage mit (Basic Auth).

Um ein weiteres Gerät ohne Passworteingabe anzumelden, nutze einen Kopplungscode. Öffne auf einem angemeldeten Gerät **Einstellungen → Erweitert → Zugriff** und wähle **Gerät hinzufügen**. Gib den Code dann auf der Anmeldeseite des neuen Geräts ein. Der Code gilt einmal und nur wenige Minuten. Ist der Code abgelaufen, zeigt eine Meldung das an. Erzeuge dann einen neuen Code. Unter **Angemeldete Geräte** siehst du jedes Gerät mit seiner Anmeldeart und dem Datum der ersten Anmeldung. Du kannst jedes Gerät abmelden, auch das, an dem du gerade sitzt. Du kannst auch das Passwort ändern oder entfernen. Dafür fragt Marinara nach dem aktuellen Passwort, außer du arbeitest auf dem Computer, auf dem Marinara läuft, oder nutzt einen Browser mit gespeichertem [Admin-Zugriff](#admin-access-and-privileged-actions).

Wenn du das Passwort vergisst, führe `node scripts/reset-login.mjs` im Marinara-Ordner auf dem Computer aus, auf dem Marinara läuft. Unter Docker führst du `docker exec <container> node scripts/reset-login.mjs` aus. Das entfernt die in der App eingerichtete Anmeldung und meldet jeden Browser ab. Lauscht der Server über Loopback hinaus, gibt er danach einen neuen Einrichtungscode aus. Nur wenn dieser Befehl nicht funktioniert, lösche stattdessen `.remote-login.json` und `.remote-sessions.json` aus dem Datenordner. Mit dem Standardordner `/app/data` führst du `docker exec <container> rm -f /app/data/.remote-login.json /app/data/.remote-sessions.json` aus; hast du `DATA_DIR` geändert, nutze diesen Ordner. Eine Anmeldung in `.env` änderst du in `.env`.

**Headless-Server ohne Browser?** Mit `pnpm start` lauscht ein Server nur auf Loopback und gibt keinen Einrichtungscode aus, außer du setzt `HOST`. Führe auf deinem eigenen Computer `ssh -L 7860:127.0.0.1:7860 user@server` aus. Öffne dann dort `http://localhost:7860` und nutze **Settings**.

Nach 10 verschiedenen falschen Passwörtern oder Codes innerhalb von 15 Minuten lehnt Marinara Anmeldungen von dieser Adresse mit **429 Too Many Requests** ab, bis die 15 Minuten vorbei sind. Ein richtiges Passwort vor Ablauf dieser Zeit setzt den Zähler zurück. Hinter einem Reverse-Proxy oder Tunnel auf dem Host hat jeder Browser seinen eigenen Zähler, und nach 50 falschen Versuchen werden alle Besucher zusammen abgewiesen. Eine Anmeldung setzt diesen gemeinsamen Zähler nicht zurück. Auch ein Neustart des Servers setzt ihn zurück. Ein Browser, der noch angemeldet ist, funktioniert weiter, falsche Passwörter anderer Leute können dich also nicht von einem Gerät aussperren, das du bereits nutzt. Die Anmeldeseite zeigt dir, wie viele Minuten du warten musst. Wenn du das Passwort vergisst, hat die Anmeldeseite einen Hinweis **Passwort vergessen?**.

Browser melden sich auf der Seite `/login` an. `BASIC_AUTH_REALM` ändert den Realm in der Basic-Auth-Abfrage für Skripte und API-Clients; die Anmeldeseite ändert sich dadurch nicht.

Manche Clients umgehen das Passwort auch bei aktiviertem Basic Auth:

- Loopback (`127.0.0.1`, `::1`) – auf dem Rechner mit dem Server brauchst du also nie ein Passwort. Besucher, die ein Reverse-Proxy oder Tunnel auf diesem Rechner weiterreicht, brauchen es trotzdem.
- Jede Adresse in `IP_ALLOWLIST`. Achtung: Eine gesetzte Allowlist blockiert zugleich jede nicht gelistete Adresse (siehe Option 2).
- Direkter Tailscale-Verkehr (`100.64.0.0/10`), solange du dessen Ausnahme nicht abschaltest.
- Docker-Bridge- und Gateway-Verkehr, aber nur, solange weder Anmeldung noch Allowlist noch `TRUSTED_AUTH_PROXY` gesetzt ist (siehe [Ausnahme für Tailscale und Docker](#tailscale-and-docker-bypass)).
- Die Adresse `/api/health`, damit Verfügbarkeitsprüfungen weiterlaufen. Wer die App nicht öffnen darf, erhält nur `{"status": "ok"}`; Versions-, System- und Modelldetails bleiben diesem Rechner, vertrauenswürdigen Netzwerken und angemeldeten Browsern vorbehalten.

Wichtig: Basic Auth kodiert das Passwort nur, verschlüsselt wird es nicht. Wer eine unverschlüsselte Verbindung mitliest, kann es lesen. Wenn Marinara aus dem öffentlichen Internet erreichbar ist, kombiniere Basic Auth mit HTTPS (siehe unten).

## Option 2: IP-Allowlist

Die IP-Allowlist lässt bestimmte Adressen ohne Passwort durch. Das passt gut, wenn deine Geräte stabile IP-Adressen haben. Trage eine kommagetrennte Liste aus Adressen oder Bereichen ein:

```env
IP_ALLOWLIST=192.168.1.0/24,203.0.113.42
```

Das `/24` im Beispiel ist CIDR-Schreibweise. CIDR ist eine Kurzform, um einen ganzen Adressbereich in einem einzigen Eintrag zu notieren. `192.168.1.0/24` umfasst etwa jede Adresse von `192.168.1.0` bis `192.168.1.255`. Eine nackte Adresse ohne Schrägstrich wie `203.0.113.42` trifft dagegen nur genau dieses eine Gerät.

Ein breiter öffentlicher Bereich wie `0.0.0.0/0` kann Internet-Clients ohne Anmeldung hereinlassen. Trage nur Adressen ein, denen du vertraust.

So verhält sich die IP-Allowlist:

- Jede Adresse außerhalb der Liste wird mit **403 Forbidden** abgewiesen. Vertrauenswürdige Tailscale- und Docker-Peers sowie ein `TRUSTED_AUTH_PROXY` kommen wie Loopback weiterhin durch.
- Ein gelistetes Gerät überspringt das Passwort nur, wenn es Marinara über eine IP-Adresse, `localhost`, den eigenen Namen dieses Computers (etwa `mypc` oder `mypc.local`) oder einen Namen aus `TRUSTED_HOSTS` öffnet. Für andere `.local`-, `.home.arpa`- und einteilige Namen kann jedes Gerät im Netzwerk antworten, mit einem solchen Namen meldet sich das Gerät also an. Unter Docker ist der Name des Containers nicht der Name deines Computers, trag deshalb den LAN-Namen, den du verwendest, in `TRUSTED_HOSTS` ein.
- Loopback ist immer erlaubt, du kannst dich also nicht vom lokalen Zugriff aussperren. Besucher, die ein Reverse-Proxy oder Tunnel auf demselben Rechner weiterreicht, sind kein Loopback, die Allowlist blockiert sie also. Nutze hinter einem Proxy Basic Auth.
- Unter Docker Desktop, OrbStack und rootless Docker erreicht jedes Gerät den Container über dieselbe Gateway-Adresse, die Allowlist kann die Geräte also nicht unterscheiden. Nutze dort Basic Auth.
- Auch direkter Tailscale-Verkehr überspringt die Liste. Docker-Bridge- und Gateway-Verkehr überspringt sie nur, solange weder Anmeldung noch Allowlist noch ein gültiger `TRUSTED_AUTH_PROXY` gesetzt ist (siehe [Ausnahme für Tailscale und Docker](#tailscale-and-docker-bypass)).
- Ungültige Einträge werden ignoriert und protokolliert. Der Server stürzt deswegen nicht ab.
- Die Allowlist bleibt auch mit aktivem Basic Auth strikt. Gelistete Adressen überspringen die Passwortabfrage. Jede andere Adresse bleibt mit **403 Forbidden** blockiert und bekommt nie einen Anmeldedialog zu sehen.

Ein gemischter Aufbau ist damit nicht möglich, bei dem gelistete Geräte das Passwort überspringen und alle anderen sich anmelden. Sollen sich andere Geräte per Passwort anmelden, lass `IP_ALLOWLIST` leer und nutze allein Basic Auth.

Du kannst die Prüfung vorübergehend abschalten, ohne die Liste zu löschen. Praktisch, wenn du von einer neuen IP-Adresse aus Fehler suchst. Setze den Schalter auf false:

```env
IP_ALLOWLIST_ENABLED=false
```

<a id="private-network-bypass-reference"></a>

## Ausnahme für private Netzwerke (Referenz)

Einige Schalter heben diese Zugriffsbeschränkungen für ein vertrauenswürdiges privates Netzwerk auf. Sie sind für Sonderfälle gedacht. Eine Anmeldung ist die bessere Wahl. Wie die IP-Allowlist brauchen sie in der Adressleiste eine IP-Adresse, `localhost`, den eigenen Namen dieses Computers oder einen Namen aus `TRUSTED_HOSTS` (siehe [Option 2](#option-2-ip-allowlist)). Die Schalter und ihre Risiken findest du unter [Zugriffskontrolle](CONFIGURATION.md#access-control).

<a id="tailscale-and-docker-bypass"></a>

## Ausnahme für Tailscale und Docker

Standardmäßig vertraut Marinara einem Gerät, das sich direkt über dein Tailscale-Netzwerk verbindet. Es vertraut außerdem dem eigenen Host eines Docker-Containers. Wie bei der IP-Allowlist braucht dieses Vertrauen in der Adressleiste eine IP-Adresse, `localhost`, den eigenen Namen dieses Computers oder einen Namen aus `TRUSTED_HOSTS` (siehe [Option 2](#option-2-ip-allowlist)). Eine Anmeldung, eine IP-Allowlist oder `TRUSTED_AUTH_PROXY` beendet das automatische Docker-Vertrauen, sodass dann jedes Gerät seine Anmeldung oder seinen Platz auf der Allowlist braucht. Die Schalter, die das ändern, stehen unter [Zugriffskontrolle](CONFIGURATION.md#access-control).

Docker Desktop, OrbStack und rootless Docker zeigen jedes Gerät, das einen veröffentlichten Port nutzt, unter der Adresse des Docker-Gateways. Wenn du den Port auf allen Schnittstellen veröffentlichst (`-p 7860:7860`) und keine Anmeldung setzt, kommt jeder in deinem Netzwerk hinein. Lass den Port auf `127.0.0.1` oder richte zuerst eine Anmeldung ein. Das Serverprotokoll warnt beim Start davor.

<a id="reverse-proxies-and-tunnels-on-the-same-computer"></a>

## Reverse-Proxys und Tunnel auf demselben Rechner

Ein Reverse-Proxy oder Tunnel auf dem Rechner, auf dem Marinara läuft – etwa nginx, Caddy, Traefik, HAProxy, Cloudflare Tunnel, Tailscale Serve oder Funnel oder ngrok –, verbindet sich über Loopback mit Marinara. Marinara unterscheidet die Besucher des Proxys von dir anhand des Weiterleitungs-Headers, den der Proxy hinzufügt: `Forwarded`, `X-Forwarded-For`, `X-Real-IP`, `X-Forwarded-Host`, `X-Forwarded-Proto`, `CF-Connecting-IP`, `True-Client-IP`, die Identitäts-Header von Tailscale oder `Via`. Marinara behandelt diese Anfragen dann als Anfragen entfernter Besucher:

- Die Anmeldung greift (siehe [Option 1](#option-1-login-recommended)). Ohne sie sehen Besucher die Einrichtungsseite. Richte die Anmeldung in **Settings** auf diesem Computer oder in `.env` ein.
- `IP_ALLOWLIST` blockiert die weitergeleiteten Besucher, weil der Proxy ihre echten Adressen verbirgt.
- Privilegierte Aktionen brauchen das Admin-Secret, und Funktionen, die nur über Loopback gehen, bleiben gesperrt.

Dein eigener Browser auf diesem Rechner, geöffnet unter `http://127.0.0.1:7860` oder `http://localhost:7860`, bleibt ohne Passwort.

<a id="add-a-forwarding-header"></a>

### Einen Weiterleitungs-Header hinzufügen

Der Proxy muss einen Weiterleitungs-Header hinzufügen. Caddy, Traefik, Cloudflare Tunnel, Tailscale und ngrok fügen von sich aus einen hinzu. nginx und HAProxy tun das nicht.

Bei nginx fügst du diese Zeile in den `location`-Block ein:

```nginx
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
```

Bei HAProxy fügst du diese Zeile in den Abschnitt `defaults` oder `backend` ein:

```text
option forwardfor
```

Ohne Weiterleitungs-Header kann Marinara einen Besucher nur an drei Dingen von dir unterscheiden: an einem Host, der einen anderen Rechner angibt (eine Domain oder eine LAN-Adresse), an einer Browserseite auf einer anderen Adresse oder an HTTP/1.0, das nginx vor Version 1.29.7 standardmäßig spricht. Alles andere zählt als dieser Computer und überspringt die Anmeldung. nginx ab Version 1.29.7 spricht HTTP/1.1 und sendet `Host: 127.0.0.1:7860`, ein Skript, das den Proxy aufruft, sieht also aus wie dein eigener Browser. Ein Proxy, der den Host des Besuchers weiterreicht, lässt den Besucher `Host: localhost` senden. Sieht Marinara einen Besucher, den ein Proxy ohne Weiterleitungs-Header weitergereicht hat, warnt das Serverprotokoll davor, und **Einstellungen → Erweitert → Zugriff** führt die Besucher des Proxys unter **Diese können Marinara ohne Passwort öffnen:** auf.

Werkzeuge, die rohe Verbindungen weiterleiten, etwa `socat` oder `ssh -R`, können keine Header hinzufügen, ihr Verkehr sieht also lokal aus. Veröffentliche Marinara nicht damit.

Wenn andere Leute den Proxy erreichen können, behalte außerdem diese zwei Einstellungen in der `.env`:

```env
REQUIRE_AUTH_FOR_LOOPBACK_PROXY=true
MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true
```

`REQUIRE_AUTH_FOR_LOOPBACK_PROXY=true` ist der Standard: Die Besucher des Proxys brauchen die Anmeldung. `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true` lässt heikle Aktionen auch auf diesem Computer nach dem Admin-Secret fragen, sodass eine Anfrage, die ohne Header durchrutscht, sie trotzdem nicht nutzen kann. Setz das Admin-Secret zuerst in der `.env` (siehe [Das Admin-Secret in der .env setzen](#set-the-admin-secret-in-env)).

Wenn dein Proxy schon jeden Besucher sich anmelden lässt, bevor er etwas weiterleitet, siehe [Login-Proxys (Forward-Auth)](#login-proxies-forward-auth).

<a id="login-proxies-forward-auth"></a>

## Login-Proxys (Forward-Auth)

Ein Forward-Auth-Proxy, etwa [tinyauth](https://tinyauth.app), [Authelia](https://www.authelia.com), [Authentik](https://goauthentik.io) oder oauth2-proxy, lässt jeden Besucher sich anmelden, bevor er die Anfrage weiterleitet. Ist ein solcher Proxy der einzige Weg zu Marinara, kannst du die zweite Marinara-Anmeldung überspringen. Setze das nicht ohne einen solchen Proxy.

Trage die Adresse des Proxys in `.env` ein:

```env
TRUSTED_AUTH_PROXY=192.168.1.5
```

Marinara lässt dann jede Anfrage durch, deren Verbindung von dieser Adresse kommt. Marinara fragt dafür nicht nach einer eigenen Anmeldung und gibt keinen Einrichtungscode aus. Marinara prüft die Adresse der Verbindung selbst. Weiterleitungs-Header wie `X-Forwarded-For` ignoriert es dafür. Anfragen vom Proxy überspringen auch `IP_ALLOWLIST`, weil der Proxy entscheidet, wer hineinkommt. Sie zählen nicht als lokal, privilegierte Aktionen brauchen also weiterhin das Admin-Secret. **Settings → Advanced → Access** zeigt **Trusted login proxy: Set**, solange die Einstellung aktiv ist.

Bevor du sie setzt:

- **Der Proxy muss auf jedem Pfad nach einer Anmeldung fragen.** Dazu gehören `/api/`, WebSocket-Verbindungen und statische Dateien. Ein Pfad, den der Proxy ohne Anmeldung durchlässt, steht jedem offen.
- **Marinara darf nicht am Proxy vorbei erreichbar sein.** Binde Marinara an eine Adresse, die nur der Proxy erreicht, oder sperre den Port per Firewall. Unter Docker stellst du Proxy und Marinara in dasselbe Docker-Netzwerk, gibst dem Proxy eine feste Adresse darin und veröffentlichst den Port von Marinara nicht. Läuft der Proxy stattdessen auf dem Docker-Host, veröffentliche den Port nur auf Loopback (`127.0.0.1:7860:7860`): Docker Desktop und OrbStack zeigen jeden LAN-Client eines veröffentlichten Ports an der Docker-Gateway-Adresse, derselben Adresse wie der Proxy. Kann ein anderes Gerät Marinara direkt erreichen, überspringt es die Anmeldung des Proxys.
- **Trage nur die eigene Adresse des Proxys ein.** Ein Bereich muss innerhalb privater Adressen liegen; Marinara ignoriert andere Bereiche. Es protokolliert für jeden Bereich eine Warnung, weil jedes Gerät in einem Bereich die Anmeldung überspringt.
- **Füge den öffentlichen Namen hinzu wie bei jedem anderen Proxy.** Trage den Hostnamen in `TRUSTED_HOSTS` und den Origin in `CSRF_TRUSTED_ORIGINS` ein (siehe [Warum wird mein Speichern blockiert (CSRF)](#why-is-my-save-blocked-csrf)).

Ist `TRUSTED_AUTH_PROXY` gesetzt, beendet Marinara auch das automatische Docker-Vertrauen. Direkte Besucher, die nicht der Proxy sind, brauchen die Marinara-Anmeldung oder die IP-Allowlist.

Läuft der Proxy auf demselben Rechner wie Marinara, nutze `TRUSTED_AUTH_PROXY=127.0.0.1` und richte den Proxy auf `127.0.0.1:7860`, nicht auf `localhost:7860`. Ein Proxy, der `localhost` anwählt, kann sich von `::1` aus verbinden, was nicht zu `127.0.0.1` passt. Dann wird jeder andere Proxy oder Tunnel auf diesem Computer ebenfalls vertraut, nutze es also nur, wenn der Login-Proxy der einzige ist. Das gibt weitergeleiteten Besuchern nicht den Zugriff des lokalen Rechners.

Ein Caddy-Beispiel mit Marinara unter `192.168.1.20:7860`:

```caddy
marinara.example.com {
  forward_auth tinyauth:3000 {
    uri /api/auth/caddy
  }
  reverse_proxy 192.168.1.20:7860
}
```

Für Authelia nutzt du `forward_auth authelia:9091` mit `uri /api/authz/forward-auth`. Authentik liefert außerdem eigene Anmeldeseiten über den Proxy aus. Lege seine Zeilen in einen `route`-Block, damit Caddy ihre Reihenfolge einhält und der Outpost-Pfad nicht selbst durch Forward-Auth läuft:

```caddy
marinara.example.com {
  route {
    reverse_proxy /outpost.goauthentik.io/* authentik-server:9000
    forward_auth authentik-server:9000 {
      uri /outpost.goauthentik.io/auth/caddy
    }
    reverse_proxy 192.168.1.20:7860
  }
}
```

Für Traefik und nginx folge der Forward-Auth-Anleitung deines Proxys. Marinara braucht nicht mehr als die Adresse des Proxys.

<a id="serving-over-https"></a>

## Betrieb über HTTPS

HTTPS verschlüsselt die Verbindung mit TLS. TLS ist die Verschlüsselung, die aus einer einfachen `http`-Adresse eine sichere `https`-Adresse macht. Nutze HTTPS immer dann, wenn die Installation außerhalb eines vollständig vertrauenswürdigen privaten Netzwerks erreichbar ist – erst recht zusammen mit Basic Auth.

Dafür gibt es zwei Wege.

1. Eingebautes TLS. Verweise den Server auf eine Zertifikats- und eine Schlüsseldatei:

```env
SSL_CERT=/path/to/cert.pem
SSL_KEY=/path/to/key.pem
```

2. Reverse-Proxy. Stelle Marinara hinter nginx, Caddy, Traefik oder einen Cloudflare Tunnel. Der Proxy übernimmt HTTPS und leitet auf demselben Rechner per einfachem HTTP an Marinara weiter. Lies vorher [Reverse-Proxys und Tunnel auf demselben Rechner](#reverse-proxies-and-tunnels-on-the-same-computer).

Zertifikat und Schlüssel müssen vorliegen, bevor du `SSL_CERT` und `SSL_KEY` setzt. Erzeugen lassen sie sich für den lokalen Einsatz etwa mit `mkcert`, für eine öffentliche Domain mit `certbot`. Fehlen die Dateien oder sind sie nicht lesbar, bricht der Server beim Start ab und nennt die genauen Pfade, die er versucht hat.

<a id="admin-access-and-privileged-actions"></a>

## Admin access und heikle Aktionen

Manche Aktionen sind besonders heikel: Daten löschen, Backups erstellen oder herunterladen, Profile importieren und exportieren, Themes und Agenten installieren und die Laufzeitumgebung für das **Integrierte Modell** installieren. Sie brauchen zusätzlich zur gewählten Zugriffsoption ein eigenes gemeinsames Geheimnis, das Admin-Secret.

Auf dem Loopback-Rechner funktionieren diese Aktionen meist ohne Admin-Secret. Von einem entfernten Gerät aus musst du es einrichten. Du kannst es in der App erstellen oder in der `.env` setzen.

Installierte Agenten, etwa die auf dem Home-Bildschirm, brauchen das Admin-Secret nicht. Jedes Gerät, das mit der Anmeldung angemeldet ist, kann sie nutzen. Zum Installieren, Aktualisieren und Entfernen eines Agenten brauchst du es weiterhin.

### Das Admin-Secret in der App erstellen

1. Öffne auf dem Computer, auf dem Marinara läuft, **Settings** (Einstellungen), dann den Tab **Advanced** (Erweitert), das Thema **Server & updates** (Server und Updates) und dort den Abschnitt **Admin access**.
2. Klick auf **Make admin secret** (Admin-Secret erstellen). Marinara zeigt das neue Geheimnis einmal an und merkt sich den Admin-Zugriff in diesem Browser.
3. Öffne auf jedem entfernten Gerät **Settings** → **Advanced** → **Server & updates** → **Admin access**, tipp das Geheimnis in das Feld und klick auf **Save** (Speichern). Großbuchstaben, Leerzeichen und Bindestriche spielen keine Rolle.

Auch ein Browser mit gespeichertem Admin-Zugriff kann ein Geheimnis erstellen. Ein Browser, der nur mit der Anmeldung angemeldet ist, kann das nicht. Um den Admin-Zugriff in einem einzelnen Browser zu löschen, leere das Feld für das Geheimnis und klick auf **Save**.

Unter Docker erreicht dein Browser Marinara über das Docker-Netzwerk, deshalb behandelt Marinara ihn nicht als denselben Computer. Setz das erste Geheimnis stattdessen in der `.env` (siehe unten).

Um das Geheimnis zu ändern, klick auf **Replace admin secret** (Admin-Secret ersetzen). Das alte Geheimnis funktioniert dann auf keinem Gerät mehr. Zum Abschalten klick auf **Remove admin secret** (Admin-Secret entfernen). Marinara bewahrt nur einen Fingerabdruck des Geheimnisses auf, in `.admin-secret.json` im Datenordner. Löschst du diese Datei, ist das Geheimnis ebenfalls entfernt.

<a id="set-the-admin-secret-in-env"></a>

### Das Admin-Secret in der .env setzen

1. Setze in der `.env` einen starken Zufallswert und speichere. Er greift innerhalb weniger Sekunden, ohne Neustart.

```env
ADMIN_SECRET=some-long-random-string
```

2. Öffne auf dem entfernten Gerät **Settings** → **Advanced** → **Server & updates** → **Admin access**.
3. Füge denselben Wert in das Feld ein (sein Platzhalter lautet **ADMIN_SECRET**) und klick auf **Save**.
4. Es sollte die Meldung **Admin access saved for this browser** erscheinen.

`ADMIN_SECRET` in der `.env` hat Vorrang vor einem in der App erstellten Geheimnis. Solange es gesetzt ist, weist **Admin-Zugriff** darauf hin, und du änderst das Geheimnis nur in der `.env`.

### Gut zu wissen

- Jeder Browser hat seinen eigenen Admin-Zugriff. Er wird nicht zwischen Geräten synchronisiert.
- Ein Klick auf **Save** bei leerem Feld löscht den Wert und zeigt **Admin access cleared for this browser**.
- Setzt der Serverbetreiber `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true`, braucht sogar der Loopback-Rechner das Geheimnis. Dann brauchst du das aktuelle Geheimnis, um es in der App zu erstellen, zu ersetzen oder zu entfernen. Setz das erste deshalb in der `.env`.
- Nach 10 verschiedenen falschen Admin-Secrets innerhalb von 15 Minuten verweigert Marinara den Admin-Zugriff von dieser Adresse mit **429 Too Many Requests**, bis die 15 Minuten vorbei sind, selbst mit dem richtigen Geheimnis. Auch ein Neustart des Servers hebt die Sperre auf.
- Das Admin-Secret ist unabhängig von Basic Auth, beides lässt sich kombinieren. Basic Auth sichert die gesamte App ab, das Admin-Secret die gefährlichen Aktionen.

Schlägt eine heikle Aktion auf einem entfernten Gerät fehl, zeigt Marinara eine Fehlermeldung mit zwei Lösungswegen. Entweder du öffnest die App über localhost. Oder du richtest das Admin-Secret wie oben beschrieben ein.

<a id="why-is-my-save-blocked-csrf"></a>

## Warum wird mein Speichern blockiert (CSRF)

CSRF steht für Cross-Site Request Forgery. Es ist ein Schutz, der verhindert, dass eine andere geöffnete Website unbemerkt Änderungen in Marinara vornimmt. Er läuft automatisch, eine Einstellung zum Einschalten gibt es nicht.

Manchmal blockiert CSRF auch dein eigenes Speichern. Das passiert meist, wenn du Marinara über einen öffentlichen Domainnamen oder einen ungewöhnlichen Port erreichst, dem der Server noch nicht vertraut. Zwei Hinweise machen darauf aufmerksam.

- Ein rotes Banner am oberen Rand warnt mit **Saves will silently fail**, weil diese Herkunft nicht vertrauenswürdig ist. Das Banner zeigt die genaue `.env`-Zeile, die fehlt, und hat eine Schaltfläche **Copy** (Kopieren).
- Wird ein Speichern tatsächlich abgelehnt, erscheint ein kleines Einblendfenster. Sein Titel lautet **Save blocked: missing CSRF header**, **Save blocked: cross-site request rejected** oder **Save blocked: origin not trusted**.

Zur Abhilfe trägst du die eigene Adresse in der `.env` als vertrauenswürdig ein:

```env
CSRF_TRUSTED_ORIGINS=https://chat.example.com,http://203.0.113.10:7831
```

Bei einer öffentlichen Domain oder einer Reverse-Proxy-Domain erlaube zusätzlich den Hostnamen:

```env
TRUSTED_HOSTS=chat.example.com
```

Direkte LAN-, Tailscale-, IPv4- und IPv6-Adressen brauchen kein `TRUSTED_HOSTS`. Lokale `.local`-/`.home.arpa`-Namen und einteilige Rechnernamen werden automatisch akzeptiert. Ein exakter Hostname, der bereits in `CSRF_TRUSTED_ORIGINS` steht, wird ebenfalls akzeptiert. Ein Gerät, das wegen seiner Adresse oder eines Schalters aus der [Ausnahme für private Netzwerke](#private-network-bypass-reference) das Passwort überspringt, braucht `TRUSTED_HOSTS` für einen lokalen Namen, der nicht der eigene Name dieses Computers ist (siehe [Option 2](#option-2-ip-allowlist)).

Loopback, normale LAN-Adressen, Tailscale (`100.64.0.0/10`) und die Docker-Bridge (`172.16.0.0/12`) gelten automatisch als vertrauenswürdige Herkunft. Eintragen musst du nur öffentliche IP-Adressen und Domainnamen. Die Änderung greift innerhalb weniger Sekunden, ein Neustart ist nicht nötig.

## Hinweis zu blockierten lokalen Anbietern

Angenommen, du verbindest Marinara mit einem lokalen KI-Anbieter, der etwa auf einem anderen Computer in deinem Netzwerk läuft. Dann wird die Anfrage womöglich abgelehnt, mit einem Hinweis auf einen „private, loopback, metadata, or reserved IP range“. Dahinter steckt eine andere Sicherheitsprüfung namens SSRF-Schutz. SSRF steht für Server-Side Request Forgery und verhindert, dass der Server private Adressen aufruft, solange du es nicht erlaubst. Die Fehlermeldung nennt die genaue `.env`-Variable, die du setzen musst, zum Beispiel `PROVIDER_LOCAL_URLS_ENABLED`. Die vollständige Liste findest du in der [Referenz zur Server-Konfiguration](CONFIGURATION.md).

<a id="locked-out-after-updating"></a>

## Ausgesperrt nach dem Update

Marinara verlangt eine Anmeldung, wenn ein Besuch über einen Reverse Proxy, einen Tunnel, Tailscale Serve oder Tailscale Funnel kommt. Versionen bis 2.5.0 ließen diese Besuche ohne Passwort zu. Deshalb siehst du nach einem Update möglicherweise eine Anmeldeseite, eine Einrichtungsseite oder einen **403**.

Wenn du nie ein Passwort festgelegt hast, sind deine anderen Geräte ausgesperrt. Ein Proxy auf demselben Computer spricht normalerweise mit einem Server, der nur auf Loopback lauscht. Deshalb gibt der Server keinen Einrichtungscode aus. Richte die Anmeldung stattdessen auf dem Computer ein, auf dem Marinara läuft.

So kommst du wieder hinein:

1. Öffne Marinara auf dem Computer, auf dem es läuft, unter `http://localhost:7860` (oder deinem eigenen `PORT`). Lokal brauchst du kein Passwort. Auf einem Headless-Server führst du zuerst `ssh -L 7860:127.0.0.1:7860 user@server` auf deinem eigenen Computer aus und öffnest dort `http://localhost:7860`. Unter Docker gilt das nur, solange weder eine Anmeldung noch `IP_ALLOWLIST` gesetzt ist. Sonst gib den Einrichtungscode aus dem Server-Log (`docker logs <container> 2>&1 | grep "setup code"`) auf der Seite ein, die dich blockiert, oder in **Settings → Advanced → Access**, oder nutze einen Browser, der noch angemeldet ist.
2. Gehe zu **Settings → Advanced → Access** und lege unter **Remote login** Benutzername und Passwort fest. Oder öffne die `.env`-Datei auf diesem Computer und setze `BASIC_AUTH_USER` und `BASIC_AUTH_PASS`. Ist `IP_ALLOWLIST` gesetzt, trage die Adresse deines anderen Geräts dort ein oder entferne die Einstellung, denn ein Gerät, das nicht auf der Liste steht, bekommt auch mit Anmeldung einen **403**.
3. Melde dich von deinem anderen Gerät aus mit diesem Benutzernamen und Passwort an.

## Suchmaschinen

Marinara bittet Suchmaschinen, seine Seiten nicht zu indexieren (`X-Robots-Tag: noindex, nofollow`). Das schützt deine Installation nicht und entfernt Seiten, die bereits indexiert sind, nicht aus den Suchergebnissen. Nutze die Zugriffskontrollen oben, um deine Installation privat zu halten.

## Verwandte Anleitungen

- [Referenz zur Server-Konfiguration](CONFIGURATION.md) für die vollständige Liste der `.env`-Einstellungen und Sonderfälle.
- [Fehlerbehebung in Marinara Engine](TROUBLESHOOTING.md) für Verbindungsfehler, mobilen Zugriff und mehr.
- [Häufig gestellte Fragen](FAQ.md) für kurze Antworten auf häufige Fragen.
