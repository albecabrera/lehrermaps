# LehrerMaps – Premium-Portal für die Elisabeth-Selbert-Gesamtschule Bonn

## Auftrag

Gestalte und implementiere in der bestehenden LehrerMaps-Anwendung ein hochwertiges, animiertes Willkommensportal für Alberto Cabrera, Lehrer für **Informatik, Spanisch und Sport** an der **Elisabeth-Selbert-Gesamtschule (ESG) in Bonn**.

Die Begrüßung soll sich wie eine maßgeschneiderte, kurze filmische Szene anfühlen: persönlich, warm, modern und visuell hochwertig. Sie muss klar vermitteln, dass Alberto diese drei Fächer an der ESG Bonn unterrichtet. Lass dich bei räumlicher Tiefe, Übergängen und Bewegungsqualität von https://motionsites.ai/3d-websites inspirieren. Nutze die Seite als Bewegungsreferenz, kopiere aber kein konkretes Design.

## Projekt zuerst untersuchen

1. Finde die echte Portal-/Welcome-Komponente, Navigation, Login- und Personalisierungslogik, Styles, Animationswerkzeuge und Medienstruktur.
2. Baue auf der vorhandenen Architektur auf. Keine parallele App und keine unnötigen Dependencies.
3. Prüfe alle mitgelieferten Mediendateien visuell und identifiziere, was tatsächlich Alberto, die Schule, Unterricht oder Sport zeigt. Erfinde keine Bildinhalte anhand von Dateinamen.
4. Verwende reale ESG-Fotos als zentralen visuellen Anker, sofern sie eindeutig unter den bereitgestellten Bildern zu erkennen sind. Verändere die Architektur nicht und ersetze sie nicht durch eine erfundene Schule.
5. Wenn ein Bild nicht eindeutig die ESG zeigt, behaupte das nicht. Verwende es nur in einer passenden persönlichen oder fachlichen Nebenrolle.

## Gestaltung

Entwirf eine eigens für LehrerMaps und die ESG Bonn gestaltete visuelle Identität mit filmischer Tiefe, sorgfältigem Licht, glaubwürdigen Schatten, eleganter Typografie und großzügigem Raum. Es soll wie ein maßgeschneidertes Lehrerportal wirken, nicht wie ein generisches SaaS-Dashboard oder eine Sammlung animierter Sticker.

Nutze Fotos und Video aus `assets/portal/` gezielt, etwa als große Schulaufnahme, kurzen Videomoment oder sorgfältig beschnittenes Porträt. Bewahre natürliche Gesichter und reale Schulansichten. Keine KI-generierten Ersatzfotos für Alberto oder die ESG.

Die drei Fächer sind gleichwertig, sofort verständlich und klar benannt:

- **Informatik**: präzise, intelligente Bewegung; Code- und Datenmotive dezent, ohne Hacker-Klischees.
- **Spanisch**: sprachliche Wärme und Dialog; z. B. typografische Details „ñ“ und „¿“. Nicht auf eine Flagge reduzieren.
- **Sport**: Dynamik, Rhythmus und Energie; wenn passend mit realem Sportmaterial aus den gelieferten Medien verbinden.

Zeige korrekt und gut lesbar: **Alberto Cabrera · Informatik, Spanisch und Sport · Elisabeth-Selbert-Gesamtschule Bonn**. UI-Texte bleiben Deutsch. Begrüßung und Name stammen dynamisch aus den vorhandenen App-Daten und werden nie fest auf einen Namen gesetzt.

## Animationsablauf – etwa 5 Sekunden

Die Begrüßung und der Zugang zur App müssen sofort benutzbar sein; Animation darf die Bedienung nicht blockieren.

1. **0–1 s – Schule und Atmosphäre:** Reales ESG-Bild durch sanfte Lichtöffnung enthüllen, mit sehr leichtem Kameraschub. Foto nicht geometrisch verzerren.
2. **1–2,3 s – Informatik:** Digitales Motiv tritt aus der Tiefe hinzu und setzt sich präzise in die Szene. Bewegung mit Antizipation und weichem Abbremsen.
3. **2–3,4 s – Spanisch:** Dialog- und Typografieelemente kommen mit einem fließenden Übergang hinzu. Lesbarkeit bleibt erhalten.
4. **2,8–4,2 s – Sport:** Passender echter Video- oder Bildmoment bringt Energie in den Vordergrund. Kurze glaubwürdige Bewegung statt Endlosschleife.
5. **4,2–5 s – Begrüßung:** Elemente ordnen sich zu einer klaren Endkomposition. Schule, Alberto und die drei Fächer sind auf einen Blick erkennbar.

Nutze hochwertige, abgestimmte Übergänge. Kein permanentes Drehen, Partikelregen, übermäßiges Neon, überladene Glaseffekte oder automatischer Ton.

## Texte und Bedienung

- „Hallo [dynamischer Name]“
- „Alberto Cabrera“
- „Informatik · Spanisch · Sport“
- „Elisabeth-Selbert-Gesamtschule · Bonn“
- Primär: **„Weiter zur App“**
- Sekundär: **„Animation überspringen“**
- Freiwillige Aktion zum erneuten Abspielen anbieten.

Vorhandene Navigationsziele und Login-Verhalten erhalten. Der primäre Button funktioniert ab dem ersten Frame; keine künstliche Wartezeit.

## Barrierefreiheit und Geräte

- `prefers-reduced-motion` respektieren: sofortige statische Endkomposition ohne Kamerafahrt oder große Bewegung.
- Animation einmal pro Sitzung automatisch abspielen; freiwilliges Wiederholen ermöglichen.
- Tastaturbedienung, sichtbarer Fokus, ausreichende Kontraste, Alt-Texte und semantische Buttons sicherstellen.
- Mobile Szene eigenständig komponieren statt Desktop nur zu verkleinern.
- Medien progressiv laden. Bei langsamem/fehlendem Video bleiben Begrüßung und App-Zugang nutzbar.
- Kein Autoplay-Audio.

## Bereitgestellte Medien

Die Dateien sollen unter `assets/portal/` liegen. Prüfe sie vor der Nutzung visuell. Dateinamen zunächst unverändert lassen; bei Umbenennung die Zuordnung dokumentieren. Nicht jede Datei muss im Portal erscheinen.

- `IMG_0877.mov` – Video
- `IMG_2333.webp`
- `IMG_1265.jpeg`
- `IMG_1479.jpeg`
- `fitness.png`
- `fitness2.png`
- `fitness3.png`
- `57641a9e-20fd-418d-a425-aca62214971f.jpeg`
- `Perfil.png`
- `mifoto.jpeg`

Optimiere Web-Kopien in passenden Größen/Formaten und erstelle bei Videos ein Posterbild. Behalte Originaldateien im Medienpaket und dokumentiere verwendete Dateien in `assets/portal/README.md`. Persönliche Porträts nicht an externe Dienste senden.

## Technische Grenzen

- Änderungen nur an Portal, nötigen Styles/Animationen und Medien.
- Authentifizierung, dynamische Personalisierung, Navigation und andere App-Funktionen erhalten.
- Bevorzugt vorhandene CSS-/SVG-/JS-Werkzeuge einsetzen. 3D nur, wenn bereits verfügbar oder der sichtbare Nutzen die Komplexität rechtfertigt.
- Animation flüssig und ressourcenschonend halten; Layoutsprünge vermeiden.
- Fallbacks für nicht ladende Medien vorsehen.
- Keine Produktionsdaten oder Deployments verändern.
- **Keinen Build ausführen.**
- **RAMEX und jegliches RAMEX-Branding dürfen nirgends vorkommen.**

## Abnahme und Ergebnis

Prüfe und berichte konkret: korrekte Begrüßung, dynamischer Name, Schulname und drei Fächer; sofort funktionierender App-Zugang; Überspringen und freiwilliges Wiederholen; reduzierte Bewegung; Tastatur- und Mobilbedienung; Medien-Fallbacks. Behaupte nur tatsächlich vorgenommene Prüfungen. Wenn die Umgebung es erlaubt, zeige eine echte Vorschau der Sequenz und einen Screenshot der Endkomposition.

Implementiere das Portal in der bestehenden App. Liefere eine kurze Übersicht der geänderten Dateien, tatsächlich verwendeten Medien und durchgeführten Prüfungen. Verwende keine erfundenen Schulansichten oder unbelegten Aussagen über Bildinhalte.
