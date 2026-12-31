# Remote Access: Login and IP Allowlist

This guide explains how to reach Marinara Engine from another device, such as your phone, a laptop, or a Docker container. To open it on a phone on your home Wi-Fi, the steps right below are all you need. The rest covers the main option, a login, then the IP allowlist, HTTPS and the admin secret. Reverse proxies, login proxies and the "save blocked" CSRF message are in the [Reference](#reference) at the end.

A quick word list used throughout this guide:

- `.env` file: a plain text settings file the server reads. Where it is depends on how you installed Marinara; see [Where the .env file lives](#where-the-env-file-lives).
- Loopback: the machine that is actually running the server. Its address is `127.0.0.1` or `localhost`.
- Remote access: opening Marinara from any device that is NOT the machine running the server.

<a id="open-marinara-on-your-phone-same-wi-fi"></a>

## Access from a phone or tablet

Use these steps to open Marinara from a phone, tablet or another computer on the same network. For a device on another network, use [Tailscale](#connect-from-anywhere-with-tailscale) instead.

Before you start, let other devices reach the server:

- **Launchers** (`start.bat`, `start.sh`, `start-termux.sh`, the Windows installer): nothing to do. They listen on every network interface.
- **Desktop app:** follow [Let other devices connect](installation/desktop-app.md#let-other-devices-connect).
- **Docker or Podman:** follow [Open Marinara from another device](installation/containers.md#open-marinara-from-another-device).
- **`pnpm start`:** set `HOST=0.0.0.0` in `.env` and restart.
- **Android app, iPhone and iPad app:** a Marinara that runs in the app answers only that app, so other devices cannot open it.

1. Set a login (see [Option 1](#option-1-login-recommended)). From the other device, you can do it on the page that blocks you, with the one-time setup code from the server log.
2. On the computer that runs Marinara, go to **Settings → Advanced → Access**. Under **Open on a phone or tablet**, you see the address and a QR code of it, for example `http://192.168.1.50:7860`. If there are several addresses, pick the one for the network your other device uses.
3. On the other device, scan the QR code with the camera, or open the address in a browser. In the [Android app](installation/android-app.md#connect-to-marinara-on-another-device) or the [iPhone and iPad app](installation/iphone-app.md#connect-to-marinara-on-another-device), connect to it instead.
4. Sign in with your username and password. To add more devices without typing the password, use **Add a device** in **Settings → Advanced → Access**.

Do not use `127.0.0.1` or `localhost` on the other device. That address means the device itself. In Safari on an iPhone or iPad, you can then save Marinara to the Home Screen: see [Add to Home Screen](installation/ios-pwa.md#add-to-home-screen).

### Find the address yourself

**Access** shows no address in Docker, because Marinara cannot see the computer's own address there. If it says **Marinara answers only this computer**, set `HOST` as above first. To find the address:

- Windows (Command Prompt): run `ipconfig` and read the **IPv4 Address**.
- Linux: run `hostname -I`.
- macOS: run `ipconfig getifaddr en0`.
- Termux: the launcher prints the whole address after `LAN access:`.

On the other device, open `http://<address>:7860`, with your own `PORT` if you changed it. In Docker, use the port you published.

If the page does not load at all, the server may not be reachable. Check the `HOST` setting, the `PORT` value and your firewall. If you get a 403 instead, your device is reachable but not yet allowed in. Recheck your login or allowlist. For more causes, see [App not loading on mobile / another device](TROUBLESHOOTING.md#app-not-loading-on-mobile--another-device).

## Connect from anywhere with Tailscale

[Tailscale](https://tailscale.com) is a private network for your own devices. Use it to open Marinara on your phone or laptop, at home or away, without opening ports on your router or putting Marinara on the public internet. Marinara trusts devices that connect straight over Tailscale, so you do not need to set a login.

1. Install Tailscale on the computer that runs Marinara and on your other device. Get it from [tailscale.com/download](https://tailscale.com/download).
2. Sign in to Tailscale with the same account on both devices.
3. Start Marinara with `start.sh`, `start.bat`, `start-termux.sh`, or the Windows installer. These let other devices connect. If you run `pnpm start` instead, first add `HOST=0.0.0.0` to your `.env` file (see [Where the .env file lives](#where-the-env-file-lives)). For the desktop app, follow [Let other devices connect](installation/desktop-app.md#let-other-devices-connect).
4. Find the Tailscale address of the Marinara computer. Open the Tailscale app on it, or run `tailscale ip -4`. The address starts with `100.`, for example `100.101.102.103`.
5. On your other device, turn Tailscale on and open `http://100.101.102.103:7860` in a browser. Use your own address, and your `PORT` if you changed it. Marinara opens without a sign-in page.

If the page does not load, check that Tailscale is on for both devices and that the server listens on `HOST=0.0.0.0`.

> **Note:** This does not work for Docker installs. Tailscale traffic reaches the container through the Docker gateway, so Marinara cannot see that it came from Tailscale. Set a login first ([Option 1](#option-1-login-recommended)), then publish the port beyond `127.0.0.1`.

Backups, imports, updates, and other risky actions still need the admin secret from a remote device. See [The admin secret and privileged actions](#the-admin-secret-and-privileged-actions).

## What Marinara blocks by default

To protect your data, a fresh Marinara install refuses connections from other devices until you set up access control. By default, only three kinds of client are trusted:

1. Loopback (`127.0.0.1` or `::1`), the machine running the server itself. Visitors that a reverse proxy or tunnel on the same machine forwards do not count; see [Reverse proxies and tunnels on the same computer](#reverse-proxies-and-tunnels-on-the-same-computer).
2. Tailscale devices in your tailnet. Tailscale is a private network tool, and its addresses use the `100.64.0.0/10` range.
3. Docker clients on the same host. Marinara recognizes the container's own networks and its exact default gateway, which also covers Docker Desktop and custom address pools, and only while no login, `IP_ALLOWLIST` or `TRUSTED_AUTH_PROXY` is set. With `BYPASS_AUTH_DOCKER=true` it also trusts the whole `172.16.0.0/12` bridge range, even after a login is set; see [Access Control](CONFIGURATION.md#access-control).

Everything else, such as your phone on the same Wi-Fi or a public-internet client, is blocked until you set a login. A blocked device that opens Marinara in a browser sees a setup page. Its title reads **This Marinara Engine install needs a login before remote devices can connect.** The page has a form for the one-time setup code from the server log, so you can set the login from that device.

If you do nothing and never set a password, Marinara accepts only those three trusted sources. That is the safe default.

## Where the .env file lives

Where `.env` is depends on how you installed Marinara: the desktop app keeps it in its data folder, Docker in `/app/data/.env`, and other installs in the project folder. Marinara creates an empty one the first time it starts. See [Edit the .env file](CONFIGURATION.md#edit-the-env-file) for the table and how to add a line.

Open `.env` with any text editor. Most access settings, including Basic Auth, the IP allowlist, the admin secret, and CSRF origins, apply within a couple of seconds without a restart. A few low-level settings still need a restart, including `PORT`, `HOST`, and the HTTPS certificate paths.

Other devices may fail to reach the server at all, with a timeout rather than a 403. In that case, the server may only be listening on the local machine. Set the server to listen on every network interface:

```env
HOST=0.0.0.0
```

The launchers (`start.bat`, `start.sh`, `start-termux.sh`) set `HOST=0.0.0.0` for you. Running `pnpm start` directly or the desktop app does not.

Default bind address by how you start Marinara:

| Start method                                                  | `HOST` default                         |
| ------------------------------------------------------------- | -------------------------------------- |
| `pnpm start`, `start-local.bat`                               | `127.0.0.1`                            |
| Desktop app                                                   | `127.0.0.1`, unless its `.env` sets `HOST` |
| `start.sh`, `start.bat`, Windows installer, `start-termux.sh` | `0.0.0.0`                              |
| Docker image                                                  | `0.0.0.0` inside the container         |
| `docker-compose.yml`                                          | Publishes the port on `127.0.0.1` only |

## Which option should you pick

Read these in order and stop at the first one that matches you.

1. You only connect directly over Tailscale, or only from Docker containers on the same host. With `pnpm start`, direct Tailscale clients skip the login; set `HOST=0.0.0.0` so they can reach the server. The default Compose file publishes on `127.0.0.1` only. If you publish the port beyond loopback so a Tailscale device can reach it, set a login first. Docker then asks every device for that login, Tailscale devices included, because Docker sees them at the gateway address. See [Tailscale and Docker bypass](#tailscale-and-docker-bypass).
2. You want to reach Marinara from a phone, tablet, or laptop on your home Wi-Fi. Set a login (Option 1 below).
3. You are exposing Marinara to the public internet. Set a login and use HTTPS.
4. A login proxy on your network, such as tinyauth, Authelia, or Authentik, already asks every visitor to log in. Read [Login proxies (forward auth)](#login-proxies-forward-auth).

A login is the most flexible choice. It works from any IP, needs no per-device setup, and each browser stays signed in.

## Option 1: Login (recommended)

A login is a username and password that every remote device needs. You can set it in three ways:

- **In Settings.** In a browser that is already signed in, or on the computer that runs Marinara (open `http://localhost:7860`), go to **Settings → Advanced → Access**. Set a username and password under **Remote login**. While no login exists, a device that Marinara refuses, such as the browser on a Docker host, can type the setup code from the server log in the same place.
- **With the setup code, from any device.** While no login is set and the server listens beyond loopback, it prints a one-time setup code in its log. The log line starts with `[login] One-time setup code:`. Find it in the terminal that runs Marinara. In Docker, run `docker logs <container> 2>&1 | grep "setup code"`. The refusal warning in the log repeats the code while no login exists. Then open Marinara on any device. The page that blocks the device has a form for the setup code, a username, and a password. The code looks like `XXXX-XXXX-XXXX-XXXX`. Capital letters, spaces, and dashes do not matter. Each code works once; a restart or a reset prints a new one. In Docker, the page also shows how to set the login in the `.env` file in the data folder (`/app/data/.env`) or in the `environment:` list of your compose file (then run `docker compose up -d`). Use this way for Docker and NAS installs with no browser on the host. When Marinara turns a device away, the banner **A device tried to connect** shows at the top of the app on the computer that runs Marinara and in signed-in browsers.
- **In `.env`.** Add two lines:

```env
BASIC_AUTH_USER=alice
BASIC_AUTH_PASS=correct-horse-battery-staple
```

A login in `.env` takes priority over a login set in the app, and you change it only in `.env`. Save `.env`; the change applies within a couple of seconds, with no restart.

Pick a strong, unique password. The app asks for at least 10 characters. You can generate a random one:

```bash
openssl rand -base64 24
```

Then follow these steps from the remote device.

1. Open Marinara in your browser using the server's address, for example `http://192.168.1.50:7860`.
2. Sign in on the sign-in page with your username and password.
3. You should see the app load. The browser stays signed in for up to a year, until you sign it out. Scripts and API clients send the username and password with every request (Basic Auth).

To sign in another device without typing the password, use a pairing code. On a device that is signed in, open **Settings → Advanced → Access** and choose **Add a device**. Then type the code on the sign-in page of the new device. The code works once, for a few minutes. If the code has expired, you see a message that says so. Make a new code. Under **Signed-in devices**, you see each device with its sign-in method and the date it first signed in. You can sign out any device, including the one you use. You can also change or remove the password. For that, Marinara asks for the current password, unless you work on the computer that runs Marinara or use a browser with saved [admin access](#admin-access-and-privileged-actions).

If you forget the password, run `node scripts/reset-login.mjs` in the Marinara folder on the computer that runs Marinara. In Docker, run `docker exec <container> node scripts/reset-login.mjs`. It removes the login set in the app and signs out every browser. If the server listens beyond loopback, it then prints a new setup code. Only if that command does not work, delete `.remote-login.json` and `.remote-sessions.json` from the data folder instead. With the default `/app/data`, run `docker exec <container> rm -f /app/data/.remote-login.json /app/data/.remote-sessions.json`; if you changed `DATA_DIR`, use that folder. To change a login set in `.env`, edit `.env`.

**Headless server with no browser?** It depends on how you start Marinara (see **Default bind address by how you start Marinara** above). Started with `start.sh` (or another launcher that sets `HOST=0.0.0.0`), it listens on every interface and prints a setup code in its log: open `http://<server-address>:7860` from another device and type that code. Started with `pnpm start`, it listens on loopback only and prints no setup code. Then, on your own computer, run `ssh -L 7860:127.0.0.1:7860 user@server`, open `http://localhost:7860` there and use **Settings**.

After 10 different wrong passwords or codes within 15 minutes, Marinara refuses sign-ins from that address with **429 Too Many Requests** until the 15 minutes are up. A correct password before then clears the count. Behind a reverse proxy or tunnel on the host, each browser has its own count, and all visitors together are refused after 50 wrong tries. A sign-in does not clear that shared count. Restarting the server also clears it. A browser that is still signed in keeps working, so other people's wrong passwords cannot lock you out of a device you already use. The sign-in page tells you how many minutes to wait. If you forget the password, the sign-in page has a **Forgot the password?** hint.

Browsers sign in on the `/login` page. `BASIC_AUTH_REALM` changes the realm in the Basic Auth challenge for scripts and API clients; it does not change the sign-in page.

Some clients skip the password even when Basic Auth is on:

- Loopback (`127.0.0.1`, `::1`), so you never need a password on the host machine itself. Visitors that a reverse proxy or tunnel on that machine forwards still need it.
- Any address in `IP_ALLOWLIST`. Careful: setting an allowlist also blocks every unlisted address (see Option 2).
- Direct Tailscale traffic (`100.64.0.0/10`), unless you turn its bypass off.
- Docker bridge/gateway traffic, only while no login, allowlist, or `TRUSTED_AUTH_PROXY` is set (see [Tailscale and Docker bypass](#tailscale-and-docker-bypass)).
- The `/api/health` address, so uptime monitors keep working. Visitors who could not open the app get only `{"status": "ok"}`; version, system and model details stay with this machine, trusted networks and signed-in browsers.

Important: Basic Auth only encodes the password. It does not encrypt it. Anyone watching an unencrypted connection can read it. If you expose Marinara to the public internet, pair Basic Auth with HTTPS (see below).

## Option 2: IP allowlist

The IP allowlist lets specific addresses in without a password. It is a good fit when your devices have stable IP addresses. Set a comma-separated list of addresses or ranges:

```env
IP_ALLOWLIST=192.168.1.0/24,203.0.113.42
```

The `/24` in the example is CIDR notation. CIDR is a short way to write a whole range of addresses in one entry. For example, `192.168.1.0/24` covers every address from `192.168.1.0` to `192.168.1.255`. A bare address with no slash, like `203.0.113.42`, matches only that one device.

A broad public range, such as `0.0.0.0/0`, can let internet clients in without a login. List only addresses you trust.

How the IP allowlist behaves:

- Any address not in the list is rejected with **403 Forbidden**. Trusted Tailscale and Docker peers and a `TRUSTED_AUTH_PROXY` still pass, like loopback.
- A listed device skips the password only when it opens Marinara by an IP address, `localhost`, this computer's own name (such as `mypc` or `mypc.local`), or a name in `TRUSTED_HOSTS`. Any device on the network can answer for other `.local`, `.home.arpa` and single-label names, so with one of those the device signs in. In Docker, the container's name is not your computer's name, so add the LAN name you use to `TRUSTED_HOSTS`.
- Loopback is always allowed, so you cannot lock yourself out of local access. Visitors that a reverse proxy or tunnel on the same machine forwards are not loopback, so the allowlist blocks them. Use Basic Auth behind a proxy.
- On Docker Desktop, OrbStack, and rootless Docker, every device reaches the container from the same gateway address, so the allowlist cannot tell them apart. Use Basic Auth there.
- Direct Tailscale traffic also skips the list. Docker bridge/gateway traffic skips it only while no login, allowlist or valid `TRUSTED_AUTH_PROXY` is set (see [Tailscale and Docker bypass](#tailscale-and-docker-bypass)).
- Invalid entries are ignored and logged. They do not crash the server.
- The allowlist stays strict even with Basic Auth on. Listed addresses skip the password prompt. Every other address is still blocked with **403 Forbidden** and never gets a login prompt.

The allowlist cannot create a mixed setup where listed devices skip the password and everyone else logs in. If you want other devices to log in with a password, leave `IP_ALLOWLIST` unset and use Basic Auth alone.

You can turn enforcement off for a while without deleting your list. This is handy when troubleshooting from a new IP. Set the enable flag to false:

```env
IP_ALLOWLIST_ENABLED=false
```

## Serving over HTTPS

HTTPS encrypts the connection using TLS. TLS is the encryption that turns a plain `http` address into a secure `https` one. Always use HTTPS for any install reachable outside a fully trusted private network, especially with Basic Auth.

You have two ways to add it.

1. Built-in TLS. Point the server at a certificate and private key file:

```env
SSL_CERT=/path/to/cert.pem
SSL_KEY=/path/to/key.pem
```

2. Reverse proxy. Put Marinara behind nginx, Caddy, Traefik, or a Cloudflare Tunnel. The proxy handles the HTTPS part and forwards to Marinara over plain HTTP on the same machine. Read [Reverse proxies and tunnels on the same computer](#reverse-proxies-and-tunnels-on-the-same-computer) first.

You need a certificate and key before setting `SSL_CERT` and `SSL_KEY`. You can create one with a tool like `mkcert` for local use, or `certbot` for a public domain. If the files are missing or unreadable, the server stops on startup and names the exact paths it tried.

## The admin secret and privileged actions

Some actions are extra sensitive: clearing data, creating or downloading backups, importing and exporting profiles, installing themes and agents, and installing the local model runtime. These need a separate shared secret called the admin secret, on top of whichever access option you chose above.

On the loopback machine, these actions usually work with no admin secret. From a remote device, you need to set the secret up. You can make it in the app or set it in `.env`.

Installed agents, such as the ones on the Home screen, do not need the admin secret. A device that signed in with the login can use them. Installing, updating and removing an agent still need it.

### Make the admin secret in the app

1. On the computer that runs Marinara, open **Settings**, then the **Advanced** tab, then the **Security** section.
2. Click **Make admin secret**. Marinara shows the new secret once and saves it in this browser.
3. On each remote device, open **Settings** → **Advanced** → **Security**, type the secret into the box, then click **Save**. Case, spaces and dashes do not matter.

A device that already has the secret can also make it. A device that is only signed in with the login cannot. This stops a stolen sign-in from taking over the risky actions.

With Docker, your browser reaches Marinara through the Docker network, so Marinara does not treat it as the same computer. Set the first secret in `.env` instead (see below).

To change the secret, click **Replace admin secret**. The old secret stops working on every device. To turn it off, click **Remove admin secret**. Marinara keeps only a fingerprint of the secret, in `.admin-secret.json` in the data folder. Deleting that file also removes the secret.

### Set the admin secret in .env

1. In `.env`, set a strong random value and save. It applies within a couple of seconds, no restart.

```env
ADMIN_SECRET=some-long-random-string
```

2. On the remote device, open **Settings** → **Advanced** → **Security**.
3. Paste the same value into the box (its placeholder reads **ADMIN_SECRET**), then click **Save**.
4. You should see the message **Admin secret saved for this browser**.

`ADMIN_SECRET` in `.env` wins over a secret made in the app. While it is set, **Security** says so and you change the secret in `.env` only.

### Good to know

- Each browser keeps its own copy. It does not sync across devices.
- Clicking **Save** with the box empty clears it and shows **Admin secret cleared**.
- If the server operator sets `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true`, even the loopback machine needs the secret. Then you need the current secret to make, replace or remove it in the app, so set the first one in `.env`.
- After 10 different wrong admin secrets within 15 minutes, Marinara refuses admin access from that address with **429 Too Many Requests** until the 15 minutes are up, even with the right secret. Restarting the server also clears it.
- This is separate from Basic Auth. You can use both. Basic Auth gates the whole app, and the admin secret gates the dangerous actions.

If a privileged action fails on a remote device, Marinara shows an error message with two fixes. One fix is to open the app through localhost. The other is to set up the admin secret as described above.

## A note on blocked local providers

Say you connect Marinara to a local AI provider, for example one running on another computer in your network. The request may be refused with a message about a "private, loopback, metadata, or reserved IP range". That is a different safety check called SSRF protection. SSRF stands for server-side request forgery. It stops the server from calling private addresses unless you allow it. Addresses on the computer that runs Marinara (`localhost`, `127.0.0.1`) and `.local` names are always allowed; other addresses on your local network are refused until you set `PROVIDER_LOCAL_URLS_ENABLED=true` (image services: `IMAGE_LOCAL_URLS_ENABLED`). The error, and the address check in the connection editor, name the variable. See [Connecting a Local or Self-Hosted Model](connections/local-self-hosted.md#reach-a-server-on-another-computer) and the [Server Configuration Reference](CONFIGURATION.md) for the full list.

## Locked out after updating

Newer versions ask for a login when a visit comes through a reverse proxy, a tunnel, Tailscale Serve, or Tailscale Funnel. Older versions let these visits in without a password. If you now see a login page, a setup page, or a **403**, this is why.

**Upgrade note:** if you use Tailscale Serve, or another proxy on the same computer, and never set a password, your other devices are locked out after the update. A proxy on the same computer usually talks to a server that listens on loopback only, so the server prints no setup code. Set the login on the computer that runs Marinara instead.

To get back in:

1. Open Marinara on the computer that runs it, at `http://localhost:7860` (or your own `PORT`). Local use needs no password. On a headless server, first run `ssh -L 7860:127.0.0.1:7860 user@server` on your own computer, then open `http://localhost:7860` there. In Docker, this works only while no login and no `IP_ALLOWLIST` are set. Otherwise type the setup code from the server log (`docker logs <container> 2>&1 | grep "setup code"`) on the page that blocks you or in **Settings → Advanced → Access**, or use a browser that is still signed in.
2. Go to **Settings → Advanced → Access** and set a username and password under **Remote login**. Or open the `.env` file on that computer and set `BASIC_AUTH_USER` and `BASIC_AUTH_PASS`. If `IP_ALLOWLIST` is set, add your other device's address to it or remove it, because a device that is not on the list gets a **403** even with a login.
3. Sign in from your other device with that username and password.

## Search engines

Marinara asks search engines not to index its pages (`X-Robots-Tag: noindex, nofollow`). This does not protect your installation and does not remove pages that are already indexed. Use the access controls above to keep your installation private.

## Reference

The details below are for setups beyond a home network: trusted networks, a reverse proxy or tunnel, a login proxy, and the save-blocked (CSRF) message.

### Private-network bypass (reference)

A few flags remove these access restrictions for a trusted private network. They are for special setups. A login is the better choice. Like the IP allowlist, they need an IP address, `localhost`, this computer's own name or a name in `TRUSTED_HOSTS` in the address bar (see [Option 2](#option-2-ip-allowlist)). See [Access Control](CONFIGURATION.md#access-control) for the flags and their risks.

### Tailscale and Docker bypass

By default, Marinara trusts a device that connects straight over your Tailscale network. It also trusts a Docker container's own host. Like the IP allowlist, this trust needs an IP address, `localhost`, this computer's own name or a name in `TRUSTED_HOSTS` in the address bar (see [Option 2](#option-2-ip-allowlist)). A login, an IP allowlist, or `TRUSTED_AUTH_PROXY` stops the automatic Docker trust, so every device then needs its login or its place on the allowlist. For the flags that change this, see [Access Control](CONFIGURATION.md#access-control).

Docker Desktop, OrbStack and rootless Docker show every device that uses a published port at the Docker gateway address. If you publish the port on all interfaces (`-p 7860:7860`) and set no login, anyone on your network gets in. Keep the port on `127.0.0.1` or set a login first. The server log warns about this at startup.

### Reverse proxies and tunnels on the same computer

A reverse proxy or tunnel on the machine running Marinara, such as nginx, Caddy, Traefik, HAProxy, Cloudflare Tunnel, Tailscale Serve or Funnel, or ngrok, connects to Marinara from loopback. Marinara uses the forwarding header the proxy adds to tell the proxy's visitors apart from you: `Forwarded`, `X-Forwarded-For`, `X-Real-IP`, `X-Forwarded-Host`, `X-Forwarded-Proto`, `CF-Connecting-IP`, `True-Client-IP`, the Tailscale identity headers, or `Via`. It then treats each request as the remote visitor it is:

- The login applies (see [Option 1](#option-1-login-recommended)). Without one, visitors see the setup page. Set the login in **Settings** on this computer or in `.env`.
- `IP_ALLOWLIST` blocks the forwarded visitors, because the proxy hides their real addresses.
- Privileged actions need the admin secret, and loopback-only features stay unavailable.

Your own browser on that machine, opened at `http://127.0.0.1:7860` or `http://localhost:7860`, stays passwordless.

#### Add a forwarding header

The proxy must add a forwarding header. Caddy, Traefik, Cloudflare Tunnel, Tailscale, and ngrok add one by default. nginx and HAProxy do not.

For nginx, add this line to the `location` block:

```nginx
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
```

For HAProxy, add this line to the `defaults` or `backend` section:

```text
option forwardfor
```

Without a forwarding header, Marinara can tell a visitor apart from you only by a Host that names another computer (a domain or a LAN address), by a browser page on another address, or by HTTP/1.0, which nginx before 1.29.7 speaks by default. Everything else counts as this computer and skips the login. nginx 1.29.7 and later speak HTTP/1.1 and send `Host: 127.0.0.1:7860`, so a script that calls the proxy looks like your own browser. A proxy that passes the visitor's Host on lets the visitor send `Host: localhost`. When Marinara sees a visitor that a proxy forwarded without a forwarding header, the server log warns about it, and **Settings → Advanced → Access** lists the proxy's visitors under **These can open Marinara without a password:**.

Tools that forward raw connections, such as `socat` or `ssh -R`, cannot add headers, so their traffic looks local. Do not use them to publish Marinara.

When other people can reach the proxy, also keep these two settings in `.env`:

```env
REQUIRE_AUTH_FOR_LOOPBACK_PROXY=true
MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true
```

`REQUIRE_AUTH_FOR_LOOPBACK_PROXY=true` is the default: the proxy's visitors need the login. `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true` makes risky actions ask for the admin secret on this computer too, so a request that slips through without a header still cannot use them. Set the admin secret in `.env` first (see [Set the admin secret in .env](#set-the-admin-secret-in-env)).

If your proxy already makes every visitor log in before it forwards anything, see [Login proxies (forward auth)](#login-proxies-forward-auth).

### Login proxies (forward auth)

A forward-auth proxy, such as [tinyauth](https://tinyauth.app), [Authelia](https://www.authelia.com), [Authentik](https://goauthentik.io), or oauth2-proxy, asks every visitor to log in before it forwards the request. If such a proxy is the only way to reach Marinara, you can skip the second Marinara login. Do not set this without such a proxy.

Put the address of the proxy in `.env`:

```env
TRUSTED_AUTH_PROXY=192.168.1.5
```

Marinara then lets in every request whose connection comes from that address. Marinara does not ask for its own login for them, and it prints no setup code. Marinara checks the address of the connection itself. It ignores forwarding headers such as `X-Forwarded-For` for this decision. Requests from the proxy also pass `IP_ALLOWLIST`, because the proxy decides who gets in. They do not count as local, so privileged actions still need the admin secret. **Settings → Advanced → Access** shows **Trusted login proxy: Set** while the setting is active.

Before you set it:

- **The proxy must ask for a login on every path.** That includes `/api/`, WebSocket connections, and static files. A path that the proxy lets through without a login is open to everyone.
- **Marinara must not be reachable around the proxy.** Bind Marinara to an address that only the proxy can reach, or block its port with a firewall. In Docker, put the proxy and Marinara on the same Docker network, give the proxy a fixed address on it, and do not publish Marinara's port. If the proxy runs on the Docker host instead, publish the port only on loopback (`127.0.0.1:7860:7860`): Docker Desktop and OrbStack show every LAN client of a published port at the Docker gateway address, the same address as the proxy. If another device can connect to Marinara directly, it skips the proxy's login.
- **List only the proxy's own address.** A range must stay inside private address space; Marinara ignores other ranges. It logs a warning for every range, because every device in a range skips the login.
- **Add the public name like for any other proxy.** Put the hostname in `TRUSTED_HOSTS` and the origin in `CSRF_TRUSTED_ORIGINS` (see [Why is my save blocked (CSRF)](#why-is-my-save-blocked-csrf)).

When `TRUSTED_AUTH_PROXY` is set, Marinara also stops the automatic Docker trust. Direct visitors who are not the proxy need the Marinara login or the IP allowlist.

If the proxy runs on the same computer as Marinara, use `TRUSTED_AUTH_PROXY=127.0.0.1` and point the proxy at `127.0.0.1:7860`, not `localhost:7860`. A proxy that dials `localhost` can connect from `::1`, which does not match `127.0.0.1`. Then every other proxy or tunnel on that computer is trusted too, so use it only when the login proxy is the only one. This does not give proxied visitors the local machine's access.

A Caddy example, with Marinara at `192.168.1.20:7860`:

```caddy
marinara.example.com {
  forward_auth tinyauth:3000 {
    uri /api/auth/caddy
  }
  reverse_proxy 192.168.1.20:7860
}
```

For Authelia, use `forward_auth authelia:9091` with `uri /api/authz/forward-auth`. Authentik also serves its own sign-in pages through the proxy. Put its lines in a `route` block so that Caddy keeps their order and the outpost path does not go through forward auth itself:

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

For Traefik and nginx, follow the forward-auth guide of your proxy. Marinara needs nothing more than the address of the proxy.

### Why is my save blocked (CSRF)

CSRF stands for cross-site request forgery. It is a protection that stops another website you have open from quietly making changes in Marinara without your permission. It runs automatically. There is no setting to turn it on.

Sometimes CSRF blocks your own saves. This usually happens when you reach Marinara through a public domain name or an unusual port that the server does not yet trust. Two things tell you when this happens.

- A red banner at the top of the app warns that **Saves will silently fail** because this origin is not trusted. The banner shows the exact `.env` line to add and has a **Copy** button.
- If a save is actually rejected, a small pop-up message appears. Its title is **Save blocked: missing CSRF header**, **Save blocked: cross-site request rejected**, or **Save blocked: origin not trusted**.

To fix it, add your address to the trusted list in `.env`:

```env
CSRF_TRUSTED_ORIGINS=https://chat.example.com,http://203.0.113.10:7831
```

When you use a public or reverse-proxy domain, also allow the hostname:

```env
TRUSTED_HOSTS=chat.example.com
```

Direct LAN, Tailscale, IPv4, and IPv6 addresses do not need `TRUSTED_HOSTS`. Local `.local`/`.home.arpa` names and single-label machine names are accepted automatically. An exact hostname already listed in `CSRF_TRUSTED_ORIGINS` is accepted too. A device that skips the password because of its address or a [private-network bypass](#private-network-bypass-reference) flag needs `TRUSTED_HOSTS` for a local name that is not this computer's own (see [Option 2](#option-2-ip-allowlist)).

Loopback, normal LAN addresses, Tailscale (`100.64.0.0/10`), and Docker bridge (`172.16.0.0/12`) origins are trusted automatically. You only need to list public IP addresses and domain names. The change takes effect within a couple of seconds, no restart needed.

## Related guides

- [Server Configuration Reference](CONFIGURATION.md) for the full list of `.env` settings and edge cases.
- [Troubleshooting Marinara Engine](TROUBLESHOOTING.md) for connection errors, mobile access, and more.
- [Frequently Asked Questions](FAQ.md) for short answers to common questions.
