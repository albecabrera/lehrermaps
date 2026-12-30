# Codex-Prompt: Schnellzugriff für LehrerMaps

## Ziel

Erweitere meine bestehende **LehrerMaps-App** um einen neuen zentralen Bereich **„Schnellzugriff“**.

Dieser Bereich soll mir im Schulalltag einen sehr schnellen Zugriff auf wichtige organisatorische Dateien und sensible Zugangsdaten ermöglichen.

Es sollen **nur** folgende vier Bereiche integriert werden:

1. **UCS-Karteikarten**
2. **ANTON-Zugänge**
3. **Aufgangsgruppen Schwimmen**
4. **iPad-Koffer – PIN-Codes der unterschiedlichen Jahrgangsstationen**

Nicht integrieren:

- keine PC-/Bibliotheksverwaltung
- keine allgemeinen Klassenlisten
- keine Geräteausleihe
- keine Anwesenheitsverwaltung

---

# 1. Grundidee

Der neue Bereich soll in LehrerMaps über einen gut sichtbaren Menüpunkt erreichbar sein:

**⚡ Schnellzugriff**

Ziel ist, wichtige Dateien oder Informationen innerhalb weniger Sekunden zu finden.

Der Bereich soll drei zentrale Funktionen besitzen:

- **Suche**
- **Kategorien**
- **Favoriten**

Zusätzlich soll es einen Bereich **„Zuletzt verwendet“** geben.

---

# 2. Dashboard des Schnellzugriffs

Erstelle eine moderne, übersichtliche Startseite.

Oben:

```text
⚡ Schnellzugriff
Alles Wichtige für den Schulalltag an einem Ort.
```

Direkt darunter eine große Suchleiste:

```text
🔎 Suche nach Datei, Klasse, Jahrgang, Station oder Stichwort …
```

Beispiele für Suchbegriffe:

- `6d`
- `6f`
- `UCS`
- `ANTON`
- `Schwimmen`
- `Jahrgang 6`
- `iPad`
- `PIN`
- `Station 5/6`

Die Suche soll Titel, Kategorie, Klasse/Jahrgang, Beschreibung und Tags durchsuchen.

---

# 3. Vier Hauptkategorien

Darunter vier große Karten darstellen.

## 🔐 UCS-Karteikarten

Beschreibung:

> UCS-Zugangsdaten und vorbereitete Karteikarten für Schülerinnen und Schüler.

Mögliche Inhalte:

```text
UCS-Karteikarten 6d
UCS-Karteikarten 6f
UCS-Karteikarten 7a
```

Unterstützte Dateien:

- PDF
- PNG
- JPG/JPEG
- DOCX

Aktionen:

- Öffnen
- Vorschau
- Herunterladen
- Drucken
- Favorisieren
- Bearbeiten der Metadaten
- Datei ersetzen
- Löschen

---

## 🟢 ANTON-Zugänge

Beschreibung:

> Zugangsdaten, QR-Codes und Informationsblätter für ANTON.

Beispiele:

```text
ANTON-Zugänge 6d
ANTON QR-Codes 6f
ANTON Informationsblatt Jahrgang 6
```

Unterstützte Dateien:

- PDF
- PNG
- JPG/JPEG
- DOCX

Aktionen:

- Öffnen
- Vorschau
- Herunterladen
- Drucken
- Favorisieren
- Metadaten bearbeiten
- Datei ersetzen
- Löschen

Da hier personenbezogene Zugangsdaten gespeichert werden können, muss dieser Bereich besonders geschützt werden.

---

## 🏊 Aufgangsgruppen Schwimmen

Beschreibung:

> Organisatorische Dokumente zu den Aufgangsgruppen im Schwimmunterricht.

Beispiele:

```text
Aufgangsgruppen Schwimmen 6d
Schwimmgruppen Jahrgang 6
Aufgangsplan Schwimmhalle
```

Unterstützte Dateien:

- PDF
- PNG
- JPG/JPEG
- DOCX
- XLSX
- CSV

Aktionen:

- Öffnen
- Vorschau
- Herunterladen
- Drucken
- Favorisieren
- Metadaten bearbeiten
- Datei ersetzen
- Löschen

---

## 📱 iPad-Koffer

Wichtig:

Beim Bereich **iPad-Koffer** geht es **nicht um Geräteausleihe**.

Hier sollen die **PIN-Codes der unterschiedlichen Jahrgangsstationen** gespeichert und schnell abrufbar sein.

Beispiel:

```text
iPad-Koffer

Station Jahrgang 5   ••••
Station Jahrgang 6   ••••
Station Jahrgang 7   ••••
Station Jahrgang 8   ••••
Station Jahrgang 9   ••••
Station Jahrgang 10  ••••
Oberstufe            ••••
```

Die PIN darf standardmäßig nicht sichtbar sein.

Neben jeder PIN:

```text
👁 Anzeigen
📋 Kopieren
✏️ Bearbeiten
```

Beim Klick auf **„Anzeigen“**:

```text
Station Jahrgang 6

PIN
4826

[📋 PIN kopieren]
```

Nach Möglichkeit soll die PIN nach z. B. 20–30 Sekunden automatisch wieder verborgen werden.

Optional:

```text
Zuletzt geändert: 07.10.2026
```

Keine PIN darf im HTML-Quelltext oder JavaScript fest hinterlegt sein.

Die PINs müssen serverseitig gespeichert und nur nach erfolgreicher Authentifizierung geladen werden.

---

# 4. Globale Suche

Die Suche ist das wichtigste Element.

Beispiel:

```text
Suche: 6d
```

Ergebnis:

```text
🔐 UCS-Karteikarten 6d
🟢 ANTON-Zugänge 6d
🏊 Aufgangsgruppen Schwimmen 6d
```

Suche:

```text
iPad
```

Ergebnis:

```text
📱 iPad-Koffer – Station Jahrgang 5
📱 iPad-Koffer – Station Jahrgang 6
📱 iPad-Koffer – Station Jahrgang 7
...
```

Suche:

```text
Schwimmen
```

Ergebnis:

```text
🏊 Aufgangsgruppen Schwimmen 6d
🏊 Schwimmgruppen Jahrgang 6
```

Implementiere eine Live-Suche ohne kompletten Seitenreload.

Debounce ungefähr:

```text
250–350 ms
```

---

# 5. Filter

Unterhalb der Suche sollen Filter-Chips vorhanden sein:

```text
Alle
UCS
ANTON
Schwimmen
iPad
Favoriten
```

Optional zusätzlich:

```text
Klasse 6d
Klasse 6f
Jahrgang 6
```

Filter und Suchfeld müssen miteinander kombinierbar sein.

---

# 6. Favoriten

Jeder Eintrag kann über:

```text
☆ Favorit
```

markiert werden.

Favorisierte Elemente erscheinen direkt oben im Schnellzugriff.

Beispiel:

```text
⭐ Favoriten

🔐 UCS-Karteikarten 6d
🏊 Aufgangsgruppen Schwimmen 6d
📱 iPad-Koffer Jahrgang 6
```

---

# 7. Zuletzt verwendet

Unterhalb der Favoriten:

```text
🕘 Zuletzt verwendet
```

Maximal beispielsweise sechs Einträge anzeigen.

Beispiel:

```text
UCS-Karteikarten 6f
ANTON-Zugänge 6d
iPad-Koffer Jahrgang 6
Aufgangsgruppen Schwimmen
```

Speichern:

- Zeitpunkt des letzten Öffnens
- Benutzer-ID
- Ressource

---

# 8. Datei-Upload

Es soll einen Button geben:

```text
+ Dokument hinzufügen
```

Dialog:

```text
Titel
Kategorie
Klasse/Jahrgang
Beschreibung
Tags
Datei
Favorit ja/nein
```

Kategorie als Dropdown:

```text
UCS
ANTON
Schwimmen
```

Die iPad-PINs sollen nicht über normalen Datei-Upload gepflegt werden, sondern über eine eigene PIN-Verwaltung.

---

# 9. Metadaten

Jede Datei erhält Metadaten.

Beispiel:

```json
{
  "title": "UCS-Karteikarten 6f",
  "category": "ucs",
  "school_class": "6f",
  "school_year": "2026/27",
  "tags": [
    "UCS",
    "Login",
    "Benutzername",
    "Zugangsdaten"
  ],
  "favorite": true
}
```

Diese Metadaten müssen durchsuchbar sein.

---

# 10. Datenbankstruktur

Falls LehrerMaps bereits eine Datenbank besitzt, bestehende Architektur verwenden.

Keine zweite parallele Datenbankstruktur aufbauen, wenn bereits eine passende vorhanden ist.

Mögliche Tabelle:

## `quick_access_items`

```sql
id
user_id
title
category
description
school_class
school_year
tags
file_path
file_type
is_favorite
created_at
updated_at
last_opened_at
```

Kategorie:

```text
ucs
anton
swimming
```

---

## iPad-PINs

Separate Tabelle:

### `ipad_station_pins`

```sql
id
user_id
station_name
school_year_group
encrypted_pin
notes
created_at
updated_at
```

Beispiel:

```text
station_name: iPad-Koffer Jahrgang 6
school_year_group: 6
```

---

# 11. Sicherheit der PIN-Codes

Die PIN-Codes gehören zu den sensibelsten Daten dieses Bereichs.

Deshalb:

- PINs niemals im Klartext in JavaScript speichern.
- PINs niemals als Bestandteil des HTML ausliefern, bevor sie angefordert werden.
- PINs nicht in `localStorage` oder `sessionStorage` speichern.
- PINs nicht in URLs übertragen.
- PINs nicht in Browser-Logs schreiben.
- PINs nicht in Fehlerlogs schreiben.
- Daten ausschließlich über authentifizierte API-Endpunkte abrufen.
- Schreibzugriffe gegen CSRF schützen.
- Serverseitige Zugriffsprüfung bei jedem Request.
- Prepared Statements verwenden.

Wenn die bestehende Anwendung bereits eine Verschlüsselung für sensible Daten besitzt, diese verwenden.

Falls nicht, eine saubere serverseitige Verschlüsselung implementieren.

Den Verschlüsselungsschlüssel:

- nicht in der Datenbank speichern
- nicht im Repository speichern
- über Server-/Environment-Konfiguration verwalten

---

# 12. Zusätzlicher Schutz sensibler Bereiche

UCS, ANTON und iPad-PINs sollen als:

```text
🔒 Geschützt
```

gekennzeichnet werden.

Optional soll LehrerMaps eine Einstellung besitzen:

```text
Sensible Informationen zusätzlich schützen
```

Mögliche Umsetzung:

- erneute Passwortabfrage
- App-PIN
- bestehende Session erneut bestätigen

Die normale App-Anmeldung bleibt Voraussetzung.

---

# 13. PIN-Anzeige

Für PINs folgende UI verwenden:

```text
┌──────────────────────────────┐
│ 📱 Station Jahrgang 6       │
│                              │
│ PIN   ••••                   │
│                              │
│ 👁 Anzeigen   📋 Kopieren    │
└──────────────────────────────┘
```

Nach Klick auf Anzeigen:

```text
PIN   4826
```

Nach ca. 30 Sekunden:

```text
PIN   ••••
```

Auch beim Wechsel zu einer anderen Seite PIN wieder verbergen.

Clipboard-Funktion:

```text
📋 Kopieren
```

Danach Toast:

```text
✓ PIN kopiert
```

Toast nach kurzer Zeit automatisch ausblenden.

---

# 14. Responsive Design

Der Bereich muss vollständig funktionieren auf:

- MacBook
- Desktop-PC
- iPad
- Smartphone
- Smartboard

Desktop:

```text
4 Kategorien nebeneinander
```

Tablet:

```text
2 × 2
```

Smartphone:

```text
1 Spalte
```

Buttons müssen für Touchscreens ausreichend groß sein.

Mindestens ungefähr:

```text
44 × 44 px
```

---

# 15. Design

Design soll zum bestehenden LehrerMaps-Stil passen.

Keine komplett neue Designsprache einführen.

Wünsche:

- modern
- clean
- übersichtlich
- schnelle Orientierung
- wenig visuelle Unruhe
- deutliche Icons
- gute Kontraste
- Dark Mode unterstützen, falls LehrerMaps bereits Dark Mode besitzt

Empfohlene Icons:

```text
⚡ Schnellzugriff
🔐 UCS
🟢 ANTON
🏊 Schwimmen
📱 iPad-Koffer
⭐ Favoriten
🕘 Zuletzt verwendet
🔎 Suche
```

Wenn die App bereits eine Icon-Bibliothek wie Lucide, Font Awesome oder Material Icons verwendet, diese statt Emoji einsetzen.

---

# 16. Mögliche PHP/API-Struktur

An bestehende Architektur anpassen.

Beispielsweise:

```text
/api/quick-access/list.php
/api/quick-access/search.php
/api/quick-access/upload.php
/api/quick-access/update.php
/api/quick-access/delete.php
/api/quick-access/favorite.php
/api/quick-access/open.php

/api/ipad-pins/list.php
/api/ipad-pins/reveal.php
/api/ipad-pins/create.php
/api/ipad-pins/update.php
/api/ipad-pins/delete.php
```

Keine PIN im normalen `list`-Request zurückgeben.

Beispiel:

```json
{
  "id": 4,
  "station_name": "Jahrgang 6",
  "has_pin": true
}
```

Erst:

```text
POST /api/ipad-pins/reveal.php
```

liefert nach Authentifizierung temporär die PIN.

---

# 17. Dateispeicherung

Dateien nicht ungeprüft öffentlich in einem Web-Verzeichnis ablegen.

Bevorzugt:

```text
/storage/private/quick-access/
```

Dateizugriff über PHP-Controller durchführen.

Controller prüft:

```text
Ist Nutzer angemeldet?
Hat Nutzer Zugriff?
Existiert Datei?
```

Erst danach Datei ausliefern.

Keine sensiblen Dateien über erratbare öffentliche URLs bereitstellen.

---

# 18. Upload-Sicherheit

Beim Upload:

- Dateityp serverseitig prüfen
- Dateigröße begrenzen
- MIME-Type prüfen
- zufälligen internen Dateinamen verwenden
- Originalname nur als Metadatum speichern
- keine PHP-/Script-Dateien zulassen

Erlaubte Dateitypen:

```text
pdf
png
jpg
jpeg
docx
xlsx
csv
```

---

# 19. Detailansicht einer Datei

Beim Öffnen beispielsweise:

```text
UCS-Karteikarten 6f

Kategorie
UCS

Klasse
6f

Schuljahr
2026/27

Tags
UCS · Login · Zugangsdaten

--------------------------------

[Öffnen]
[Drucken]
[Herunterladen]

⭐ Favorit

--------------------------------

✏️ Bearbeiten
🗑 Löschen
```

---

# 20. Schneller Zugriff vom LehrerMaps-Dashboard

Auf dem normalen LehrerMaps-Dashboard eine kompakte Schnellzugriff-Kachel einbauen:

```text
⚡ Schnellzugriff
```

Darunter optional direkt die drei zuletzt verwendeten Inhalte:

```text
UCS 6f
Schwimmen 6d
iPad Jahrgang 6
```

Damit muss ich nicht erst in mehrere Menüs wechseln.

---

# 21. Tastatur und Smartboard

Suche muss auch mit physischer Tastatur gut funktionieren.

Optional:

```text
CMD/CTRL + K
```

öffnet die Schnellzugriff-Suche.

Beispiel:

```text
⌘ K

Suche LehrerMaps …
```

Treffer können mit Tastatur ausgewählt werden.

Auf Smartboard:

- große Trefferflächen
- große Buttons
- kein Hover als Voraussetzung
- alles per Touch bedienbar

---

# 22. Berechtigungen

Falls LehrerMaps bereits ein Rollensystem besitzt, dieses verwenden.

Mindestens unterscheiden:

```text
Ansehen
Bearbeiten
Löschen
PIN anzeigen
PIN bearbeiten
```

PIN-Anzeige benötigt eine eigene Berechtigung.

Beispiel:

```text
quick_access.view
quick_access.manage
ipad_pin.view
ipad_pin.manage
```

---

# 23. Datenschutz

Da UCS- und ANTON-Unterlagen personenbezogene Zugangsdaten enthalten können:

- Dateien ausschließlich authentifiziert zugänglich machen.
- Keine öffentlichen Freigabelinks erzeugen.
- Keine Inhalte sensibler Dokumente in Browsercache oder öffentlichen Suchindizes hinterlegen.
- `Cache-Control: no-store` bei sensiblen Endpunkten verwenden.
- Keine sensiblen Daten in Analytics übertragen.
- Keine PINs in Telemetrie erfassen.

---

# 24. Tests

Arbeite nach dem Prinzip:

```text
Tests vor Deploy
```

Mindestens folgende Tests durchführen.

## Suche

- Suche nach `6d`
- Suche nach `UCS`
- Suche nach `ANTON`
- Suche nach `Schwimmen`
- Suche nach `iPad`
- Suche nach Jahrgang
- Suche nach Tag

## Dateien

- Upload PDF
- Upload PNG
- ungültigen Dateityp ablehnen
- Datei öffnen
- Datei herunterladen
- Datei ersetzen
- Datei löschen
- Favorit setzen
- Favorit entfernen

## PIN

- PIN bleibt initial verborgen
- Benutzer ohne Rechte kann PIN nicht abrufen
- berechtigter Nutzer kann PIN anzeigen
- PIN kann kopiert werden
- PIN wird automatisch wieder verborgen
- PIN taucht nicht im initialen HTML auf
- PIN taucht nicht im normalen List-API-Response auf
- PIN taucht nicht im Browserlog auf

## Responsive

Testen auf:

```text
375 px
768 px
1024 px
1440 px
```

---

# 25. Akzeptanzkriterien

Die Implementierung gilt als erfolgreich, wenn:

1. Im LehrerMaps-Menü existiert ein Bereich **„Schnellzugriff“**.
2. Die vier Bereiche UCS, ANTON, Schwimmen und iPad-Koffer sind vorhanden.
3. PC/Bibliothek wurde nicht integriert.
4. Allgemeine Klassenlisten wurden nicht integriert.
5. Dateien lassen sich hochladen und verwalten.
6. Die globale Suche findet Einträge anhand von Titel, Klasse, Jahrgang und Tags.
7. Favoriten funktionieren.
8. „Zuletzt verwendet“ funktioniert.
9. iPad-PINs werden standardmäßig verdeckt angezeigt.
10. PINs werden ausschließlich über geschützte serverseitige Requests geladen.
11. PINs können komfortabel kopiert werden.
12. PINs werden automatisch wieder verborgen.
13. Sensible Dateien sind nicht über öffentliche Direktlinks erreichbar.
14. Der Bereich funktioniert auf Desktop, iPad, Smartphone und Smartboard.
15. Bestehende LehrerMaps-Funktionen werden nicht beschädigt.
16. Bestehendes Design und bestehende Komponenten werden möglichst wiederverwendet.
17. Vorhandene Datenbank-, Authentifizierungs- und Routing-Strukturen werden genutzt, statt unnötig neue Systeme parallel zu erstellen.

---

# 26. Vorgehensweise für Codex

Bevor du Code änderst:

1. Analysiere die bestehende LehrerMaps-Projektstruktur.
2. Ermittle:
   - verwendetes Frontend
   - PHP-Struktur
   - Datenbankzugriff
   - bestehende Authentifizierung
   - vorhandene Upload-Funktionen
   - vorhandene Modal-/Toast-Komponenten
   - vorhandene Suchkomponenten
   - Dark-Mode-System
   - Rollen-/Rechtesystem
3. Wiederverwende vorhandene Komponenten.
4. Vermeide doppelte Logik.
5. Erstelle zunächst die notwendigen Tests.
6. Implementiere danach die Funktionalität.
7. Führe die Tests aus.
8. Prüfe bestehende Funktionen auf Regressionen.
9. Dokumentiere Datenbankmigrationen.
10. Deploye nichts automatisch, wenn bestehende Tests fehlschlagen.

---

# Gewünschtes Endergebnis

Ich möchte innerhalb meiner LehrerMaps einen zentralen Bereich haben, den ich täglich öffnen kann und über den ich innerhalb weniger Sekunden Folgendes finde:

```text
UCS-Karteikarten
ANTON-Zugänge
Aufgangsgruppen Schwimmen
iPad-Koffer-PINs
```

Der Schwerpunkt liegt auf:

```text
SCHNELL
ÜBERSICHTLICH
DURCHSUCHBAR
SICHER
TOUCH-FREUNDLICH
```

Die Funktion soll sich wie ein natürlicher Bestandteil meiner bestehenden LehrerMaps-App anfühlen und nicht wie eine separat angebaute Anwendung.
