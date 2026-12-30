# Tastenkürzel-Studio

**Cmd/Ctrl+K** öffnet das bildschirmfüllende Studio im Workspace. Auch der feste Hilfe-Alias **?** öffnet es, solange kein Textfeld aktiv ist. Das Studio nutzt den ganzen sichtbaren Browserbereich, nicht den nativen Browser-Vollbildmodus.

- Suche nach Funktion oder Tastenkombination; filtere nach **App & Navigation**, **Dateien & Vorschau** oder **Presentify**.
- **Bearbeiten** öffnet die Aufnahme. Fokussiere das Aufnahmefeld und drücke die gewünschte Kombination. Bei App-Kürzeln wird Cmd oder Ctrl als plattformübergreifendes **⌘/Ctrl** gespeichert. Presentify behält konkrete Modifikatoren bei.
- **Speichern** übernimmt die Belegung sofort. **Abbrechen** verwirft sie. **Esc** bricht zuerst die Aufnahme ab; ein weiteres Esc schließt das Studio und stellt den vorherigen Fokus wieder her.
- **Zurücksetzen** stellt die Standardbelegung eines Eintrags wieder her. Auch dabei werden Konflikte geprüft; bestehende Belegungen werden nie automatisch verdrängt.
- **Original-Shortcuts wiederherstellen** in den Presentify-Einstellungen prüft zuerst die gesamte Standardbelegung gegen die App-Kürzel. Bei einem Konflikt bleibt alles unverändert; sonst werden alle Presentify-Kürzel gemeinsam zurückgesetzt. Andere Einstellungen bleiben erhalten. Historische Standards wie Ctrl+L bleiben bei diesem Gesamt-Reset bewusst zulässig.
- Presentify-Belegungen lassen sich während der Bearbeitung mit **Belegung entfernen** aufheben. App-Kürzel benötigen eine Modifikatortaste und können nicht leer sein.

Bei einer Doppelbelegung nennt die Warnung die bereits belegte Aktion. Bekannte Browser-/Betriebssystemkombinationen (z. B. Cmd/Ctrl+W) und feste Navigationstasten werden abgelehnt. Eine Warnung oder ein Speicherfehler lässt die bisherige Belegung unverändert und die Aufnahme geöffnet. Wähle eine andere Kombination. Benutzerdefinierte OS-/Browser-Kürzel können Webanwendungen nicht vollständig erkennen.

App-Kürzel mit Alt/Option und Cmd/Ctrl verwenden bei Buchstabentasten die physische Taste: etwa Cmd+Option+T auch dann, wenn macOS „†“ meldet. Aufnahme und Ausführung nutzen dieselbe Zuordnung; die bekannte Option+T-Doppelbelegung wird auch beim direkten Speichern erkannt. Presentify behält seine zeichen- und layoutabhängigen Kürzel. App-Kürzel einschließlich angepasster Seitenleisten-Kürzel greifen nicht in Textfeldern, Auswahllisten oder editierbaren Bereichen ein.

Feste Hilfe-, Navigations- und Gruppierungsaktionen sind gekennzeichnet und nicht editierbar. Die Dateinavigation bietet **↑/↓** zur Ordnerauswahl, **Leertaste** für Vorschau/Ordner, **Enter** für die Dateivorschau im Vollbild, **Delete** für die geöffnete Datei und **Esc** zum Schließen. J/K-Dateinavigation ist nicht implementiert. Presentifys **Verbinden** ist eine reine Werkzeugleisten-Aktion.

## Speicherung und Bedienung

Änderungen werden ausschließlich lokal in diesem Browser für das angemeldete Konto gespeichert. Andere Konten und Browser übernehmen sie nicht; gelöschte Browserdaten entfernen die Anpassungen. Presentify-Einstellungen wie Farben, Raster und Linienstärke bleiben erhalten. Während das Studio geöffnet ist, lösen aufgenommene Tasten keine Hintergrundaktionen aus. Tab/Shift+Tab bleiben im Dialog; der Hintergrund scrollt nicht mit. Helles und dunkles Design folgen dem Workspace.

## Isolierte Prüfung

`node scripts/lehrermaps-keyboard-shortcuts-e2e.mjs` startet einen eigenen lokalen Vite-Server mit temporärem Cache und beendet Server und Browser im `finally`-Block. Sämtliche API-Anfragen werden mit synthetischen Daten beantwortet; echte Konten und Backend-Schreibzugriffe werden nicht verwendet. Die Ausgabe nennt das System-Temp-Verzeichnis für Screenshots und Cache; diese Sitzungsartefakte können nach Sichtprüfung entfernt werden.
