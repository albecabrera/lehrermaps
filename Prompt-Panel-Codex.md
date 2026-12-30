# Implementierungs-Prompt: RAMEX-Willkommensportal

> Diesen Prompt im Codex-Terminal für das vorhandene Projekt in Plesk verwenden. Die benötigten Bilder, Videos und sonstigen Medien sind bereits dort hochgeladen. Bitte keine Dateien erneut anfordern und kein zusätzliches Medienpaket hochladen.

## Auftrag

Erstelle für die bestehende App ein **einfaches, klares Willkommen-Portal** als Einstieg in die bereits vorhandenen Bereiche. Es ist eine normale, direkt zugängliche Willkommensseite – **keine RAMEX-Intro, keine Splash-Sequenz und kein Video-Intro**.

Das Portal soll den Nutzer freundlich begrüßen und den Einstieg in meine drei gleichwertigen Unterrichtsfächer ermöglichen: **Spanisch, Informatik und Sport**. Verwende die vorhandene Sprache, Markenbezeichnung und Gestaltung des Projekts, soweit sie im Quellcode erkennbar sind. Erfinde keine zusätzlichen Produkte, Inhalte, Funktionen oder Zielseiten.

## Medien und vorhandene Dateien

- Die benötigten Dateien liegen bereits im Plesk-Projekt bzw. in dessen vorhandener Medienablage.
- Prüfe zuerst **lesend und gezielt** die aktuelle Projektstruktur, vorhandene Assets, vorhandene Willkommens-/Dashboard-Seiten und existierende Routen.
- Verwende ausschließlich passende, bereits vorhandene Medien. Wenn kein Bild nötig ist, baue das Portal bewusst ohne Bild.
- Keine neuen Fotos, Videos, Grafiken oder Icons erzeugen, suchen, herunterladen oder nachfordern.
- Keine Medien aus anderen Ordnern oder Domains kopieren, verschieben, umbenennen oder überschreiben. Nutze vorhandene Dateien an ihrem bestehenden Ort und referenziere sie über den im Projekt üblichen Weg.
- Verändere vorhandene Fotos nicht und stelle Gesichter nicht verändert dar. Vermeide Beschneidung oder Verzerrung, sofern Medien verwendet werden.
- Keine externen Bild-, Video-, Schrift- oder Skript-CDNs.

## Gestaltung und Verhalten

- Zeige eine kurze Begrüßung und eine klare Erklärung, dass hier die drei Fächer gewählt werden können.
- Stelle **Spanisch, Informatik und Sport gleichwertig** dar: gleiche visuelle Gewichtung, vergleichbare Größe und gleichrangige Bedienbarkeit.
- Nutze klare, ruhige Gestaltung nach den bereits vorhandenen Projektstilen. Ergänze keine aufwendige Animation.
- Jeder Einstieg führt nur zu einer Route oder Funktion, die im vorhandenen Projekt tatsächlich existiert. Keine toten Links, Platzhalterziele oder erfundenen Module.
- Falls keine fachbezogenen Ziele existieren, stelle die Fächer zunächst als informative Bereiche ohne irreführende Navigation dar und melde die fehlenden Ziele, statt neue Funktionen zu erfinden.
- Die Seite muss mit Tastatur bedienbar, auf Mobilgeräten lesbar und mit sichtbarem Fokus nutzbar sein. Respektiere vorhandene Anmeldung, Berechtigungen und Navigation.
- Die Willkommensseite darf einen vorhandenen App-Einstieg ergänzen, aber weder Login noch bestehenden Produktablauf, Router oder Dashboard ungefragt ersetzen.

## Sicherheits- und Arbeitsgrenzen

1. Prüfe zu Beginn nur lesend: aktuelles Arbeitsverzeichnis, Git-Root und Branch, vorhandene Änderungen, Projektstruktur, Einstiegspunkt, Router und passende Medienordner. Beschränke die Suche auf den tatsächlichen Projektordner; keine breit angelegte Suche im gesamten Server oder in `/tmp`.
2. Erhalte alle bereits vorhandenen und nicht zu dieser Aufgabe gehörenden Änderungen. Sichere und beschreibe bestehende Änderungen, ohne sie zurückzusetzen.
3. Bevor du Dateien änderst, stelle anhand der vorhandenen Hosting-Konfiguration fest, dass du in einer **separaten Staging-Umgebung** arbeitest, nicht im öffentlichen Produktions-Dokumentenstamm.
4. **Wenn sich Staging nicht eindeutig vom Produktivsystem unterscheiden lässt: keine Dateien schreiben.** Beschreibe, welche Information oder welcher sichere Staging-Pfad fehlt, und bitte gezielt darum.
5. Kein Deployment, kein Upload, keine SSH-Zielwechsel, keine Produktionsänderung, kein Commit oder Push. Kein Überschreiben bestehender Dateien, kein Löschen, keine Migration, keine Änderung von Zugangsdaten, Serverkonfiguration, Manifest, Service Worker oder Caches.
6. Keine neuen Abhängigkeiten installieren, keine Paketmanager- oder Konfigurationsänderungen und **keinen Build** ausführen.
7. Arbeite direkt und begrenzt im bestehenden Projekt. Starte keine Subagenten, keine parallelen Agenten oder Hintergrundaufträge; warte nicht auf Agenten.
8. Wenn ein Schritt über diese Grenzen hinausgehen müsste, stoppe vor diesem Schritt und erkläre den konkreten Grund.

## Umsetzung

- Verwende die vorhandene Architektur, Komponenten und Stile. Ändere nur die Dateien, die für das einfache Portal wirklich nötig sind.
- Prüfe vor dem Schreiben, ob die Änderung an einer bestehenden Willkommensseite oder einem eigenen, risikoarmen Portal-Einstieg vorgenommen werden kann.
- Verwende bestehende gemeinsame Navigation und vorhandene Routenziele. Dupliziere keine Authentifizierungs- oder Berechtigungslogik.
- Halte die Änderungen klein und leicht rückgängig zu machen. Verändere keine anderen Bereiche der App.

## Tests und Abnahme

- Lies die vorhandenen Testanweisungen und führe nur passende, bereits verfügbare Tests und statische Prüfungen aus. Keine Installationen und keinen Build.
- Prüfe, dass alle drei Fächer sichtbar und gleichwertig sind, alle verwendeten Links auf existierende Ziele führen und die Seite mobil sowie per Tastatur bedienbar ist.
- Prüfe, dass keine nicht vorhandenen Medien referenziert werden und keine unnötigen externen Anfragen hinzukommen.
- Berichte ehrlich, welche Tests ausgeführt wurden und welche Staging-Prüfungen noch ausstehen. Behaupte nicht, die Seite getestet oder veröffentlicht zu haben, wenn das nicht tatsächlich geschehen ist.

## Rückmeldung

Nenne zum Abschluss kurz:
1. welche Dateien geändert wurden und was das Willkommen-Portal nun zeigt;
2. welche vorhandenen Medien und Routen verwendet wurden;
3. welche Tests erfolgreich, fehlgeschlagen oder nicht verfügbar waren;
4. ob du sicher bestätigen konntest, dass die Änderung ausschließlich Staging betrifft;
5. welche konkrete Entscheidung oder welcher fehlende Pfad die Arbeit gegebenenfalls gestoppt hat.

**Erfolg bedeutet ausschließlich: ein einfaches Willkommen-Portal für die bestehende App. Keine RAMEX-Intro. Keine neuen Medien. Kein Produktions-Deployment.**
