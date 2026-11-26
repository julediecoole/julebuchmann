# Jule Buchmann – Portfolio

Portfolio-Website von Jule Buchmann: Regie und Kamera, Schwerpunkt Dokumentarfilm, Bern.
Live: **https://julebuchmann.ch**

Eine einzige Seite (One-Pager) aus reinem HTML, CSS und JavaScript – ohne Frameworks, ohne Libraries, ohne Build-Schritt.
Keine Cookies, kein Tracking, Schriften lokal eingebettet.

## Aufbau der Seite

Sprache: Umschalter **EN/DE** oben rechts; Texte im HTML als `data-en`, Projekte in `projekte.json`. Parallax-Regel: Bilder schweben, Text steht.

1. **Showreel** im Vollbild, stumm, mit Logo, das die Farben darunter umkehrt
2. **Vorstellung** – grosse Sätze, in deren Schrift das invertierte Showreel läuft
3. **Making-of** – drei Fotos, verteilte Wörter (Kamera, Regie, Doku …), Greenscreen-Easter-Egg
4. **Arbeiten** – 14 Projekte als Bildwolke, Klick öffnet den Video-Player
5. **Über mich** – Porträt, das scharf gezogen wird
6. **Kontakt** – „Was willst du erzählen?“, Mail-Link
7. **Footer** – Impressum und Datenschutz

## Dateien

| Datei / Ordner | Inhalt |
| --- | --- |
| `index.html` | Aufbau aller Abschnitte, Logo als Inline-SVG, Player als `<dialog>` |
| `style.css` | Gestaltung und Responsive Layout |
| `projekte.json` | Alle Projekte mit Texten auf Deutsch und Englisch (wird mit `admin/` bearbeitet) |
| `admin/` | Mini-CMS: Editor für die Projekte, passwortgeschützt |
| `fonts/` | Unbounded und Archivo als WOFF2 (werden vorab geladen) |
| `404.html` | Fehlerseite im Look der Website (DE/EN) |
| `styleguide.html` | Styleguide: Farben, Schriften, Logo, Bausteine, Raster, Bewegung |
| `script.js` | Sprache DE/EN, lädt `projekte.json`, Scroll-Animationen (ein `requestAnimationFrame`-Loop), Bildwolke, Player, Easter Egg |
| `img/` | Vorschau- und Standbilder (`*-thumb.webp`, `*-still.webp`), Making-of, Porträt, Greenscreen-Varianten, `schrift-loop.webp` (animierte Textur für die Video-Schrift) |
| `.htaccess` | Server-Einstellungen: 404-Seite, Dateitypen, Komprimierung, Caching |
| `favicon.svg`, `favicon-32.png`, `apple-touch-icon.png` | Icons |
| `.github/workflows/deploy.yml` | Optionaler Upload zu Infomaniak per Knopfdruck (siehe unten) |

`video/` ist **nicht im Repo** (zu gross).

## Wo was liegt

| Was | Wo |
| --- | --- |
| Website (HTML, CSS, JS, Bilder, `.htaccess`) | Infomaniak Starter-Hosting, Upload per Web FTP |
| Videos (Showreel + Projektvideos) | Cloudflare R2, Bucket `portfoliojulebuchmann`, öffentliche r2.dev-Adresse |
| Domain und DNS | Infomaniak (A-Record julebuchmann.ch und www → Hosting) |
| SSL | Let's Encrypt über Infomaniak |
| Code-Versionen | dieses Repo |

Die Video-Adresse steht an einer einzigen Stelle oben in `script.js`:

```js
const VIDEO_BASE = "https://pub-ef171a0094e444728aa668ad2a0d800e.r2.dev/";
```

Zum lokalen Testen mit eigenen Videos im Ordner `video/` auf `"video/"` setzen. Für eine eigene Adresse (z. B. `videos.julebuchmann.ch`) nur diese Zeile ändern.
Das Showreel ist in `index.html` direkt verlinkt: `showreel-stumm.mp4` (1080p) und `showreel-mobil.mp4` (720p, für Bildschirme bis 900 px).

## Projekte bearbeiten (Mini-CMS)

Die Projekte stehen nicht im Code, sondern in `projekte.json` (Deutsch und Englisch). Bearbeitet werden sie im Editor unter **julebuchmann.ch/admin/**:

1. Projekt auswählen oder „+ Neues Projekt“, Texte auf Deutsch und Englisch ausfüllen.
2. Standbild in das Feld ziehen: Der Editor verkleinert es im Browser und lädt `<name>-still.webp` (1920 px) und `<name>-thumb.webp` (960 px) herunter.
3. Video fürs Web exportieren (H.264, 1080p, 4–6 Mbit/s) und in den Cloudflare-Bucket hochladen; den Dateinamen im Feld „Video“ eintragen.
4. „projekte.json speichern“ → per Web FTP `projekte.json` in den Hauptordner und die Bilder nach `img/` hochladen.

Reihenfolge per Pfeilen ändern; Kachel-Format (normal, quer, hoch), Grösse und Ausrichtung sind einstellbar. Ungespeicherte Änderungen bleiben als Entwurf im Browser.
Der Editor speichert nichts direkt auf dem Server (kein PHP, keine Datenbank). Der Ordner `admin/` ist im Infomaniak-Manager unter **Sicherheit → Ordnerschutz** mit Passwort geschützt und in `robots.txt` für Suchmaschinen gesperrt.

## Lokal ansehen

Weil die Projekte aus `projekte.json` geladen werden, braucht es einen kleinen lokalen Server (Doppelklick auf `index.html` zeigt keine Projekte):

```bash
python3 -m http.server 8000
# dann http://localhost:8000 öffnen
```

## Veröffentlichen

**Von Hand (aktuell):** im Infomaniak-Manager → Web FTP → geänderte Dateien in den Hauptordner ziehen und ersetzen.
Nach dem Hochladen auf Laptop und iPhone prüfen, bei Bedarf im privaten Fenster (Browser-Cache).

**Per GitHub Action (optional):** Actions → „Deploy zu Infomaniak“ → „Run workflow“.
Braucht die Repository-Secrets `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD`, `FTP_DIR`. Der Ordner `video/` wird dabei nie hochgeladen oder gelöscht.

## Projekt-Links

Jedes Projekt hat eine eigene Adresse: `julebuchmann.ch/?projekt=<titel-klein-mit-bindestrichen>`, z. B. `?projekt=oakley`. Im Player gibt es „Link kopieren“ (Handy: „Teilen“).

## Branches

| Branch | Stand |
| --- | --- |
| `main` | aktuelle Website |
| `version-1` | Stand vom 21.10.2026 vor den Gestaltungs-Experimenten |
| `experiment-chrome` | verworfene Experimente (Liquid Chrome, Wolkenhimmel, Neon) |

## Browser-Hinweise

- **Safari / iPhone:** Mischmodi über Videos funktionieren nicht; die Video-Schrift ist deshalb ein animiertes WebP mit `background-clip: text`.
- **Hover** der Projektbilder wird per JavaScript berechnet (Safari-Flackern mit `:hover` auf bewegten Ebenen).
- **WebP** braucht den Dateityp `image/webp` vom Server, sonst zeigt das iPhone die Bilder nicht an → `.htaccess`.
- `prefers-reduced-motion` schaltet die Animationen ab.

## Schriften

[Unbounded](https://github.com/googlefonts/unbounded) und [Archivo](https://github.com/Omnibus-Type/Archivo), beide unter der SIL Open Font License, als WOFF2 im Ordner `fonts/`.

## Entstehung

Gestaltung, Inhalte und Entscheidungen: Jule Buchmann. Code in Zusammenarbeit mit Claude (Anthropic) entstanden.
Ausführliche Arbeitsdokumentation: separates Dokument.

© 2026 Jule Buchmann
