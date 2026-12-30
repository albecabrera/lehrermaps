# Codex-Auftrag: LehrerMaps – Midnight Glass UI

## Rolle und Ziel
Du bist Senior Frontend Engineer mit Schwerpunkt UX/UI, Accessibility, Performance und sicheren Änderungen an bestehenden Webanwendungen. Gestalte die bestehende **LehrerMaps**-App im Stil **„Midnight Glass“** neu: ein hochwertiger Dark Mode mit **subtilem Glassmorphism**, klarer Informationshierarchie und modularen Bento-Kacheln.

**Wichtig:** Dies ist eine vorsichtige Überarbeitung der bestehenden Benutzeroberfläche, **kein Neuaufbau** der App. Bestehende Funktionen, Daten, Schnittstellen, Authentifizierung, Pfade und Berechtigungen müssen unverändert funktionieren.

## Arbeitsweise – zwingend
1. Untersuche zuerst die vorhandene Projektstruktur, das Framework (ggf. HTML/CSS/JS/PHP), Layouts, Komponenten, Stylesheets, Theme-System und Build-/Test-Kommandos. Nutze vorhandene Konventionen. Installiere **keine** zusätzlichen UI-Frameworks oder umfangreichen Bibliotheken ohne triftigen Grund.
2. Gib vor den Änderungen eine kurze Bestandsaufnahme und den Implementierungsplan aus. Falls ein Theme-System existiert, erweitere es; baue kein konkurrierendes System.
3. Erstelle bzw. erweitere **zuerst Tests** für die zu ändernden Funktionen/Ansichten, soweit Testinfrastruktur vorhanden ist. Halte eine Baseline fest. Führe danach die Änderungen in kleinen, nachvollziehbaren Schritten durch.
4. Verändere ausschließlich Darstellung, Styles und dafür notwendige, kleine UI-Komponenten. Ändere keine fachlichen Abläufe, Datenbanktabellen, API-Routen, Zugangsdaten oder Dateioperationen.
5. Prüfe nach der Implementierung die betroffenen Ansichten, Responsivität, Accessibility und mögliche Regressionen. **Kein Deployment**, bevor Tests und Checks erfolgreich sind. Ist etwas nicht ausführbar, benenne es transparent.
6. Erstelle zum Abschluss eine Liste geänderter Dateien, eine Zusammenfassung der Änderungen, Testergebnisse und Hinweise für Rollback. Keine Behauptung über nicht durchgeführte Tests.

## Visuelles Leitbild
- Stil: **Soft Dark + Subtle Glassmorphism + Bento Grid**, aufgeräumt und hochwertig, keine überladene Neon-/Sci-Fi-Optik.
- Grundfarbe: `#0B1120` (Midnight Blue).
- Primäre Textfarbe: `#F1F5F9`, sekundär: `#B6C4D8`.
- Akzentfarbe: `#60A5FA` (Electric Blue); sparsam verwenden für aktive Navigation, Fokus, wichtige Buttons und Zustände.
- Hintergrundebenen: `#151E30` für Panels, `#202D43` für hervorgehobene Flächen.
- Glasoberflächen: überwiegend **fast opak**, mit nur leichter Transparenz, `backdrop-filter` bei Bedarf; keine dauerhaften, starken Unschärfen unter langen Texten.
- Kanten: feine, helle Konturen; Schatten weich und zurückhaltend; Rundungen konsistent (ca. 12–20 px).
- Typografie: vorhandene Schrift möglichst behalten; klare Abstufungen, keine unnötig kleinen Texte.
- Whitespace und Informationshierarchie vor dekorativen Effekten priorisieren.

## Design-Tokens (an vorhandene Architektur anpassen)
Lege nach Möglichkeit zentrale CSS Custom Properties fest; vorhandene Variablen weiterverwenden bzw. sauber migrieren:

```css
:root[data-theme="midnight-glass"] {
  color-scheme: dark;
  --lm-bg: #0B1120;
  --lm-surface: #151E30;
  --lm-surface-raised: #202D43;
  --lm-text: #F1F5F9;
  --lm-text-muted: #B6C4D8;
  --lm-accent: #60A5FA;
  --lm-glass-bg: rgba(25, 35, 52, 0.88);
  --lm-glass-border: rgba(255, 255, 255, 0.10);
  --lm-shadow: 0 8px 30px rgba(0, 0, 0, 0.18);
  --lm-radius-card: 18px;
  --lm-radius-control: 12px;
}
```

**Hinweis:** Der Selektor `data-theme="midnight-glass"` ist nur ein Vorschlag. Implementiere ihn nur, wenn er zum vorhandenen Theme-System passt. Wenn die App bereits einen Dark-/Light-Mode-Schalter hat, darf er nicht kaputtgehen. Die Umstellung soll möglichst umschaltbar sein und den bisherigen Modus als Fallback erhalten.

## Komponenten und Prioritäten
### Priorität 1: App-Shell
- Seitenleiste: subtile Glasoptik, saubere aktive Zustände, klare Icons und Labels.
- Kopfzeile: leicht transparent nur dort, wo es sinnvoll ist; einheitliche Abstände.
- Navigation: klare Hover-, Active-, Focus-visible- und Keyboard-Zustände.
- Desktop und Tablets: einheitliches Layout, keine abgeschnittenen Menüs oder Überlagerungen.

### Priorität 2: Dashboard
- Bestehende Schnellzugriffe, Unterrichtstools und Widgets in ein ruhiges, responsives **Bento-Grid** integrieren, sofern die vorhandene Struktur das ohne Funktionsverlust erlaubt.
- Kacheln: konsistente Abstände, Ikonografie und Titel; nur sehr dezente Bewegung beim Hover.
- Kein Neuordnen oder Entfernen von Funktionen ohne zwingenden technischen Grund.

### Priorität 3: Schnellzugriff und Suche
- Vorhandene Suchfelder, Dialoge und Schnellzugriffs-Panels im Glasstil gestalten.
- Die bestehende Suche und Dateiverwaltung vollständig erhalten.
- Keine neuen Speicherorte, Upload-Mechanismen oder Zugriffsrechte erfinden.
- Optional: vorhandene globale Suche optisch als Command-Palette präsentieren, **nur wenn diese Funktion bereits vorhanden ist**.

### Priorität 4: Detailinhalte
- Tabellen, Datei- und Dokumentenansichten, Unterrichtsmaterialien sowie längere Texte auf **soliden, kontrastreichen Flächen** belassen; hier keine störende Transparenz.
- Formulare, Dropdowns, Warnungen, Buttons und Feedback-Meldungen konsistent gestalten.
- Positive, warnende und fehlerhafte Zustände nicht nur durch Farbe kennzeichnen.

## Wiederverwendbare Glasklasse
Wenn sinnvoll, implementiere eine wiederverwendbare CSS-Klasse statt individueller Inline-Styles:

```css
.lm-glass {
  background: var(--lm-glass-bg, rgba(25, 35, 52, 0.88));
  border: 1px solid var(--lm-glass-border, rgba(255, 255, 255, 0.10));
  border-radius: var(--lm-radius-card, 18px);
  box-shadow: var(--lm-shadow, 0 8px 30px rgba(0, 0, 0, 0.18));
  -webkit-backdrop-filter: blur(12px) saturate(125%);
  backdrop-filter: blur(12px) saturate(125%);
}

@supports not (backdrop-filter: blur(1px)) {
  .lm-glass { background: #192334; }
}

@media (prefers-reduced-transparency: reduce) {
  .lm-glass {
    background: #192334;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    scroll-behavior: auto !important;
  }
}
```

Verwende keine pauschalen globalen Animations-Deaktivierungen, wenn gezieltere Komponentenregeln genügen. Halte Blur-Flächen klein und prüfe die Performance auf iPad und bei schwächerer Hardware.

## Barrierefreiheit und Geräte
- WCAG 2.2 AA anstreben: mindestens 4,5:1 für normalen Text, 3:1 für großen Text und relevante UI-Konturen.
- Tastaturbedienbarkeit und sichtbare `:focus-visible`-Markierungen erhalten.
- `prefers-reduced-motion` und – sofern verfügbar – `prefers-reduced-transparency` berücksichtigen.
- Touch-Ziele möglichst mindestens 44 × 44 CSS-Pixel, ohne bestehende Layouts zu sprengen.
- Responsiv prüfen: Smartphone, iPad hoch/quer, Mac/Desktop, großes Smartboard.
- Smartboard-/Unterrichtsansichten: maximale Lesbarkeit, dezente bzw. deaktivierte Transparenz.
- Auch bei deaktiviertem `backdrop-filter` muss die Oberfläche nutzbar bleiben.

## Test- und Abnahmecheckliste
- [ ] Vorheriger visueller Zustand/Fallback weiterhin erreichbar (falls Theme-Switch vorhanden).
- [ ] Navigation, Links, Suche, Schnellzugriffe und Dialoge funktionieren.
- [ ] Login/Logout und Berechtigungen unverändert.
- [ ] Datei-Uploads, Dateiöffnen und Bearbeitung unverändert.
- [ ] Keine horizontalen Überläufe auf Smartphone/iPad/Desktop.
- [ ] Kontraste, Fokusindikatoren und Touchbedienung geprüft.
- [ ] Keine auffällige Verlangsamung durch Blur/Animationen.
- [ ] Bestehende Unit-/Integration-/Build-Checks erfolgreich; zusätzlich relevante manuelle Tests dokumentiert.
- [ ] Keine Geheimnisse, Token oder personenbezogenen Daten in Logs/Commits.
- [ ] Kein Deployment ohne bestandene Tests und explizite Freigabe.

## Erwartetes Ergebnis
Setze die Gestaltung **direkt in der bestehenden Codebasis** um, ohne eine isolierte Demo zu erstellen. Bewahre die vollständige Funktionalität von LehrerMaps. Falls Bereiche technisch schwer zu ändern sind, priorisiere App-Shell, Dashboard und Navigation; dokumentiere offene Punkte statt riskanter Umbauten.

**Start jetzt:** Analysiere das Projekt, stelle deine Bestandsaufnahme und deinen kleinen Implementierungsplan vor, erstelle die passenden Tests und beginne anschließend mit der Umsetzung. Frage nur bei wirklich sicherheitskritischen oder irreversiblen Entscheidungen nach.
