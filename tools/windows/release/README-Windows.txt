Livyafin for Windows, version {{VERSION}}
==========================================

Livyafin is a web client for the Jellyfin media server. This download runs a small web server on your
Windows PC; you open Livyafin in a browser, and the browser talks to your Jellyfin server. It changes
nothing on the Jellyfin server.

Livyafin is based on Wholphin (https://github.com/damontecres/Wholphin), the Android TV client for
Jellyfin by damontecres and its contributors. It is unofficial: it is not made or endorsed by the
author of Wholphin or by the Jellyfin project, so please do not report its problems to them.


WHAT YOU NEED

- Windows 10 or 11, 64-bit. Nothing else to install: Node.js comes with it (app\bin\node.exe).
- A Jellyfin server that your browsers can reach.


INSTALL AND START

1. Unpack the zip into a folder of your own, for example C:\Users\<you>\AppData\Local\Livyafin.
   Not under C:\Program Files: Livyafin writes its settings and logs inside its own folder.
2. Double-click Livyafin.exe. Windows may warn that the publisher is unknown, because the file is
   not signed: choose "More info", then "Run anyway".
3. On the first start Livyafin writes its settings file, server.env, and opens it in Notepad.
   After JELLYFIN_URL= write the address your browsers use for Jellyfin, for example
   http://192.0.2.20:8096. Save the file, then right-click the Livyafin icon by the clock and
   choose Restart server.
4. Double-click the icon (or open http://127.0.0.1:8090/) and sign in with your Jellyfin account.


THE ICON BY THE CLOCK

Right-click it for: Open Livyafin, Open admin (for Jellyfin administrators), Show status, Open log
folder, Edit settings, Restart server, Stop server or Start server, Start at sign-in, Quit Livyafin.

- Stop server stops the server and keeps it stopped, also after a restart of the PC, until you
  choose Start server.
- Quit Livyafin stops the server and removes the icon. Start Livyafin.exe again to bring it back.
- Start at sign-in starts Livyafin when you sign in to Windows. Task Manager lists it under
  Startup apps.


SETTINGS (server.env)

- JELLYFIN_URL: your Jellyfin server's address, as browsers reach it. Empty: the app asks for it.
- PORT (8090): change it if another program uses 8090. After changing PORT, Quit Livyafin and start
  Livyafin.exe again.
- HOST (127.0.0.1): only this PC can open Livyafin. To open it on other devices of your home network
  (a phone, a TV), set HOST=0.0.0.0, keep TRUST_PROXY=false, and open
  http://<this PC's address>:8090/ on them. When Windows asks whether Node.js may use the network,
  allow private networks only, never public ones. JELLYFIN_URL must then be an address those
  devices reach, not localhost.
  Over plain http, your Jellyfin password crosses the network unencrypted when you sign in: keep
  that to a home network you trust, or use HTTPS through a reverse proxy (below). Some browser
  features (voice search, for example) also need HTTPS.
- From outside your home: put Livyafin behind a reverse proxy with HTTPS on this PC (Caddy, for
  example), keep HOST=127.0.0.1 and set TRUST_PROXY=true. Livyafin refuses to start the server with
  TRUST_PROXY=true and any other HOST.
- SEERR_URL: optional, for requesting titles through Seerr (the Discover pages).

After a change, choose Restart server. Keep the folder in your own user folder: server.env holds a
secret that other accounts of this PC should not read, and they must not be able to replace its
programs. Livyafin warns by the clock (and in Show status) when they can.


IF IT DOES NOT WORK

- When Livyafin does not start the server, a message by the clock says why.
- Show status tells what runs, on which address, and whether it answers.
- Open log folder: server.log names a wrong setting (an address without http://, for example).
- If sign-in cannot reach Jellyfin, open the JELLYFIN_URL address in the same browser. If that fails
  too, the address is wrong for that device.


UPDATE

Quit Livyafin. Unpack the new zip into a new folder, copy server.env from the old folder into it,
start the new Livyafin.exe, then delete the old folder. If Start at sign-in was on, turn it on again
in the new one.


REMOVE

1. Right-click the icon: turn off Start at sign-in, then choose Quit Livyafin.
2. Delete the folder. Livyafin keeps nothing anywhere else on the PC; each browser keeps its own
   sign-in and settings.


FILES

Livyafin.exe          the icon by the clock; it starts the server and watches it
server.env            your settings (written on the first start)
server.example.env    the settings as shipped
app\releases\         the web app and its server
app\bin\              Node.js (node.exe) and the scripts that start and watch the server
app\logs\, app\run\   logs and state, written while it runs
LICENSE.txt, LICENSE-EXCEPTION.md, THIRD-PARTY-NOTICES.md, NODE-LICENSE.txt   licences


LICENCE AND SOURCE

Livyafin is free software under the GNU General Public License, version 2 only (LICENSE.txt), with
the added permission in LICENSE-EXCEPTION.md. THIRD-PARTY-NOTICES.md lists the components of the web
app and its server. Node.js (app\bin\node.exe) comes under its own licence, NODE-LICENSE.txt.
The source code of this version, and the place to report problems:
https://github.com/NadavM-Eng/livyafin
