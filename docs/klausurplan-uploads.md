# Klausurplan: Dokumente hochladen

Unter **Klausurpläne hinzufügen** sind alle Dateitypen und Mehrfachauswahl möglich. Pro Datei sind einschließlich **900 MiB (943.718.400 Bytes)** erlaubt. Größere Dateien werden abgelehnt. Nach einem einzelnen Upload lässt sich direkt ein eigener Dokumenttitel speichern; Dateiname und Titel bleiben unabhängig.

Diese Grenze gilt nur für neue Uploads in den internen Klausurplan-Ordner. Andere Ordner und Versionsuploads behalten einschließlich 300 MiB (314.572.800 Bytes); deren bestehende Fehlermeldung bezeichnet diese Grenze als „300 MB“. Die API verarbeitet Multipart-Dateien über temporäre Dateien statt über einen vollständigen Speicherpuffer. Da Multipart-Felder in beliebiger Reihenfolge eintreffen können, wird bei neuen Uploads zunächst bis zur globalen 900-MiB-Grenze zwischengespeichert und anschließend die ordnerspezifische Grenze vor dem Speichern durchgesetzt. Auch bei Überschreitung der globalen Grenze bleibt die Fehlermeldung für gewöhnliche Zielordner „Datei zu groß — max. 300 MB“. Nur wenn eine bereits eingelesene, einzelne Ordner-ID auf einen aktiven internen Klausurplan-Ordner verweist, nennt die Fehlermeldung 900 MiB. Ist die ID beim Parserabbruch noch nicht verfügbar (z. B. nach dem Dateifeld), fehlt sie oder ist sie ungültig, bleibt konservativ die bisherige 300-MB-Fehlermeldung; daraus wird kein vertrauenswürdiger Zielordner abgeleitet. Erfolgreich vollständig geparste Uploads unterstützen beide Feldreihenfolgen.

Authentifizierung und Lehrerberechtigung bleiben erforderlich. Die Inhalts- und MIME-Prüfungen anderer Ordner sowie die Download-only-Kennzeichnung der Klausurplan-Dateien bleiben erhalten. Sichere Vorschauen sind für PDF, DOCX, PNG und JPEG verfügbar; für andere bzw. nicht sicher darstellbare Dateien bleibt der Download. Bestehende Desktop-/Mobil-Layoutkorrekturen werden beibehalten.

## Betriebsvoraussetzungen

Die aktive Reverse-Proxy-Konfiguration muss einen **Multipart-Request größer als 900 MiB** zulassen (Datei plus Formularfelder und Multipart-Header). Ein Request-Limit von exakt 900 MiB reicht nicht. Alle vorgeschalteten Proxys und der Anwendungsserver brauchen außerdem ausreichend lange Zeitlimits für langsame große Übertragungen. Temporärer Speicher und Zielspeicher müssen ausreichend freien Platz haben; gleichzeitige Uploads erhöhen den Bedarf. Diese Änderung verändert keine Proxy-, Laufzeit- oder Sicherheitseinstellungen und führt keinen Neustart aus.

## Verifikation und offene Live-Störung

Isolierte Prüfungen aus dem Repository-Stamm:

- `node --test server/lib/__tests__/klausurplanUpload.test.js`: echte gestreamte Multipart-Requests an isolierte API und temporäre Datenbank/Dateiablage; inklusive 900-MiB-Grenze, Überschreitung und unveränderter 300-MiB-Grenze außerhalb neuer Klausurplan-Uploads.
- `node scripts/lehrermaps-klausurplan-ui.mjs`: Browserprüfung mit gemockter API; synthetische Dateigrößen für die clientseitigen Grenzen, Dokumentfunktionen und Desktop-/Mobil-Layout. Kein Nachweis eines echten 900-MiB-Browseruploads durch den Live-Proxy.

Die gemeldete Live-Störung ist damit **nicht als behoben nachgewiesen**. Laut bisheriger Diagnose scheiterte bereits ein authentifizierter Upload von etwa 205 KB; öffentliche und direkte nicht authentifizierte POST-/PUT-Anfragen mit Origin lieferten 401, Health 200, ohne beobachteten Neustart oder Logfehler. Ein Größenlimit von 300 MiB erklärt einen Fehler bei 205 KB nicht. Für die offene 502-Störung bleibt eine gesonderte autorisierte Diagnose des authentifizierten Live-Requests und des aktiven Proxy-Pfads erforderlich. Es wurden hier keine Live-Daten verändert und weder Deployment noch Neustart vorgenommen.
