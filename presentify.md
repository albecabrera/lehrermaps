### Kopierbarer Prompt für Lehrermaps

Baue in Lehrermaps ein global verfügbares Präsentationswerkzeug nach dem folgenden Konzept.

Arbeite zuerst die bestehende Anwendung durch: Ermittle Framework, Navigation, Seitenstruktur, Styling-System, Authentifizierung, mobile Navigation und vorhandene Tastenkürzel. Integriere das Werkzeug in die vorhandene Architektur und verwende bestehende Komponenten und Design-Tokens. Ersetze keine bestehenden Funktionen und erfinde keine neue Datenhaltung, wenn die App bereits passende Möglichkeiten hat.

**Ziel:**

Lehrkräfte können jede relevante Ansicht in Lehrermaps live erklären und hervorheben. Eine schwebende Werkzeugleiste lässt sich überall öffnen, verschieben, einklappen und wieder schließen. Eine transparente Zeichenebene liegt über dem aktuellen Inhalt. In einem Bedienmodus bleiben Klicks und Scrollen für die App verfügbar.

**Werkzeuge:**

- Freihandzeichnen, Pfeil, Linie, Rechteck, Kreis und Text
- Radierer und Auswahl/Verschieben von Zeichnungen
- Textmarker mit einstellbarer Stärke und Transparenz
- Fülloption für Formen
- Fünf anpassbare Farben, optionale Zufallsfarbe und optionaler Farbverlauf
- Rückgängig/Wiederholen mit begrenztem Verlauf
- Zeichnungen oder Whiteboard als PNG exportieren
- Cursor hervorheben, Klicks sichtbar markieren und Spotlight zum Abdunkeln des übrigen Bildschirms
- Standbild-Lupe für Bildschirmdetails, sofern der Browser die Bildschirmaufnahme unterstützt
- Whiteboard mit hellem oder dunklem Hintergrund und optionalem Raster
- Einstellungen für Stiftstärke, Farben, Cursor, Spotlight und Lupe

**Bedienung:**

- Präsentationsmodus über die Werkzeugleiste und einen gut erreichbaren App-Schalter starten
- Werkzeugleiste per Ziehgriff bewegen und kompakt einklappen
- Zwischen Zeichnen und „App bedienen“ wechseln
- Leertaste während des Haltens vorübergehend für „App bedienen“ verwenden
- Escape beendet zuerst Texteingabe oder Dialog, danach aktive Lupe und zuletzt den Präsentationsmodus
- Tastenkürzel für Werkzeuge anbieten und in einer eingebauten Hilfe anzeigen
- Tastenkürzel in Eingabefeldern und anderen editierbaren Elementen nicht abfangen
- Vorhandene App-Kürzel, insbesondere Speichern und Navigation, berücksichtigen
- Touch- und Stiftbedienung auf Tablets unterstützen

**Technischer Aufbau:**

- Das Werkzeug als eigenständiges Modul oder Hook kapseln: Werkzeugleiste und Zeichenebene als getrennte UI-Bereiche aufbauen.
- Zeichnungen als strukturierte Objekte speichern: Werkzeugtyp, Start-/Endpunkt oder Punktliste, Farbe, Stärke, Deckkraft, Text, Füllung und Ablaufzeit.
- Zeichenkoordinaten unabhängig von der Bildschirmauflösung abbilden, damit Linien beim Resize und Scrollen an der richtigen Stelle bleiben.
- Zeichnungen nach App-Bereich und geöffneter Ansicht trennen. Beim Wechsel der Ansicht darf die Zuordnung nicht versehentlich auf eine andere Seite übergehen.
- Zeichnungen nur für die Sitzung halten und beim Abmelden beziehungsweise Sitzungsende entfernen. Einstellungen dürfen lokal pro angemeldetem Nutzer gespeichert werden.
- Rückgängig/Wiederholen unveränderlich umsetzen und den Verlauf begrenzen.
- Bildschirmaufnahme nur nach ausdrücklicher Browserfreigabe starten. Aufnahme-Streams bei Abbruch, Seitenwechsel, Sitzungsende und Schließen zuverlässig stoppen. Wenn die Browserfunktion fehlt, sollen Zeichenwerkzeuge und Whiteboard weiter funktionieren.
- Für exportierte Bilder nur die tatsächlich sichtbaren Inhalte und Effekte verwenden; sensible App-Daten nicht an externe Dienste senden.
- Zugängliche Beschriftungen, sichtbare Fokuszustände, ausreichende Kontraste und eine responsive Werkzeugleiste ergänzen.

**Integration:**

- Einen Eintrag „Tools“ oder „Präsentieren“ in Desktop- und Mobilnavigation ergänzen.
- Zusätzlich einen klar erkennbaren Startschalter im App-Kopf anbieten.
- Das Werkzeug global am App-Root einbinden, damit es nicht bei jeder Seite neu erstellt wird.
- Die Darstellung an das bestehende Design von Lehrermaps anpassen, ohne die Lesbarkeit des überlagerten Unterrichtsinhalts zu beeinträchtigen.

**Liefere die Umsetzung in den vorhandenen Dateien und nenne anschließend kurz:**

1. welche Bereiche und Komponenten geändert wurden,
2. welche Funktionen fertig sind,
3. welche Browserfunktionen optionale Einschränkungen haben.

