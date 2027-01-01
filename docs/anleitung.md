# Bellwerk für Schulen: eine Anleitung

[English version](guide.md)

Diese Anleitung ist für alle, die an einer Schule den Stundenplan machen. Sie brauchen kein technisches Vorwissen, nur einen Browser und Ihre Angaben zum Unterricht.

> **Bitte zuerst lesen:** Bellwerk ist eine erste Version. Noch keine Schule hat damit ein echtes Schuljahr geplant. Planen Sie vorerst parallel zu Ihrem bisherigen Programm, und prüfen Sie jeden Plan, bevor Sie ihn verteilen.

**Inhalt**

1. [Bevor Sie beginnen](#1-bevor-sie-beginnen)
2. [Der erste Plan](#2-der-erste-plan)
3. [Eigene Daten übernehmen](#3-eigene-daten-übernehmen) aus einer Tabelle, aus Untis oder aus FET
4. [Wenn jemand fehlt](#4-wenn-jemand-fehlt)
5. [Den Plan weitergeben](#5-den-plan-weitergeben)
6. [Was Sie verwirren könnte](#6-was-sie-verwirren-könnte)
7. [Was noch nicht geht](#7-was-noch-nicht-geht)

## 1. Bevor Sie beginnen

Öffnen Sie **<https://deepreturn.github.io/bellwerk/>**. Ein Konto brauchen Sie nicht. Die Sprache wählen Sie oben rechts.

![Die Startseite mit den Knöpfen Beispielschule öffnen, Datei öffnen oder importieren und Leer beginnen](guide/de/start.png)

**Ihre Daten bleiben auf Ihrem Computer.** Bellwerk hat keinen Server und merkt sich die Schule nur in diesem einen Browser. Daraus folgt:

- An einem anderen Computer oder in einem anderen Browser ist nichts da.
- Wer die Browserdaten löscht, löscht auch die Schule.
- Auf einem gemeinsam benutzten Computer kann die nächste Person alles sehen.

**Klicken Sie deshalb nach jeder Arbeit oben rechts auf «Datei speichern».** Diese Datei ist Ihre Sicherung. Mit ihr arbeiten Sie auch an einem anderen Computer weiter: **Dateien** → **Dateien wählen**.

Einen Fehlgriff nehmen Sie mit dem Pfeil ↶ oben rechts zurück. Das geht nur, solange die Seite offen ist.

## 2. Der erste Plan

Am schnellsten lernen Sie Bellwerk mit unserer kleinen Übungsschule kennen: 4 Klassen, 10 Lehrpersonen, alle Namen sind erfunden.

1. Öffnen Sie [beispiel-unterricht.csv](guide/beispiel-unterricht.csv) und laden Sie die Datei mit dem Pfeil-Symbol oben rechts («Download raw file») herunter.
2. Klicken Sie in Bellwerk auf **Datei öffnen oder importieren** und wählen Sie die Datei.

Bellwerk meldet: «4 Klassen, 10 Lehrpersonen und 49 Unterrichtseinträge gelesen.» Der Knopf **Beispielschule öffnen** zeigt eine grössere Schule, deren Namen und Fächer aber englisch sind.

### Schritt 1: Tage und Zeiten

Öffnen Sie **Schule** und geben Sie links den Namen der Schule ein. Klicken Sie dann auf **Tage und Zeiten**.

![Tage und Zeiten mit Beginn und Ende jeder Lektion](guide/de/times.png)

- Die Tage heissen nach einem Import aus einer Tabelle «Monday», «Tuesday» und so weiter. Überschreiben Sie sie.
- Tragen Sie Beginn und Ende jeder Lektion ein. Ohne diese Zeiten gibt es später keine Kalender.
- Setzen Sie bei jeder grossen Pause und **vor dem Mittag** das Häkchen **Danach grosse Pause**. Sonst legt Bellwerk Doppellektionen über die Pause.

**Den Mittag nicht als Lektion erfassen.** Im Beispiel endet die 5. Lektion um 11:50 und die 6. beginnt um 13:30. Erfassen Sie den Mittag als eigene, leere Lektion, zählt er als Zwischenstunde. Zwischenstunden sind für Klassen zu Beginn verboten.

### Schritt 2: Wer kann wann nicht?

Unter **Klassen**, **Lehrpersonen** und **Zimmer** öffnet **Details** eine kleine Woche. Klicken Sie die Zeiten an, die nie möglich sind. Sie werden rot. Sie können auch mit gedrückter Maustaste darüberfahren.

![Die Klasse 1a mit gesperrtem Mittwochnachmittag](guide/de/class.png)

Für die Übungsschule:

- Sperren Sie bei allen vier Klassen den Mittwochnachmittag (Lektionen 6 bis 8). Das geht nur einzeln, Klasse für Klasse.
- Sperren Sie bei Claire Rochat den ganzen Freitag.

Sperren Sie nur, was wirklich nie geht. Für «lieber nicht» gibt es Wünsche, siehe Schritt 4.

### Schritt 3: Der Unterricht

Unter **Unterricht** steht, wer was bei wem hat. Mit **Bearbeiten** ändern Sie einen Eintrag, mit **Hinzufügen** kommt einer dazu. Wichtig ist das Feld **Lektionen pro Woche**:

| Sie schreiben | Das bedeutet |
| --- | --- |
| `4` | vier einzelne Lektionen |
| `2+1+1` | eine Doppellektion und zwei einzelne |
| `2+2` | zwei Doppellektionen |
| `2` | **zwei einzelne** Lektionen, keine Doppellektion |

**Nur eine einzige Doppellektion pro Woche** können Sie so nicht eingeben. Ein Umweg: Erfassen Sie zwei Einträge mit je `1` Lektion. Fügen Sie dann unter **Regeln** die Regel **Direkt nacheinander** hinzu, wählen Sie die beiden Einträge aus und setzen Sie das Häkchen **Pflicht**.

**Mehrere Zimmer** bei einem Eintrag heissen «eines davon», nicht «alle».

**Halbklassen** legen Sie bei der Klasse unter **Details** → **Gruppen** an. Gruppen mit derselben **Einteilung** dürfen gleichzeitig Unterricht haben, sie müssen aber nicht. Sollen sie es immer, fügen Sie die Regel **Gleichzeitig** hinzu und wählen die beiden Einträge.

### Schritt 4: Die Regeln

Unter **Regeln** stehen zu Beginn fünf übliche Regeln. Weitere wählen Sie oben rechts unter **Regel hinzufügen**.

![Die Regeln, unten die neue Regel Nachmittage, höchstens](guide/de/rules.png)

- **Pflicht** muss eingehalten sein. Jede Pflicht macht es schwieriger, einen Plan zu finden.
- **Wunsch** wird möglichst erfüllt. Das **Gewicht** sagt, wie wichtig er ist, von 1 bis 10.

Fügen Sie zur Übung bei den Lehrpersonen die Regel **Nachmittage, höchstens** hinzu, mit **Ab Lektion** 6 und **Höchstens** 3.

Unser Rat: Beginnen Sie mit wenigen Pflichtregeln. Steht ein erster Plan, kommen weitere dazu.

### Schritt 5: Berechnen

Klicken Sie auf **Stundenplan berechnen**. Die Übungsschule ist in wenigen Sekunden fertig. Bei grossen Schulen dauert es bis zu zwei Minuten.

![Der fertige Stundenplan der Klasse 1a](guide/de/plan.png)

Oben steht das Ergebnis. Grün heisst: keine Konflikte, alle Pflichtregeln eingehalten. Links wechseln Sie zwischen Klassen, Lehrpersonen und Zimmern. Ihr Plan sieht anders aus als auf unserem Bild, denn jede Berechnung findet einen anderen. Auch die Farben sind andere: Sie ändern sie unter **Schule** → **Fächer**.

Die beiden Knöpfe oben rechts tun nicht dasselbe:

- **Plan verbessern** geht vom jetzigen Plan aus.
- **Stundenplan berechnen** beginnt von vorn. Nur fixierte Lektionen bleiben, wo sie sind.

### Schritt 6: Von Hand anpassen

Klicken Sie eine Lektion an. Jetzt zeigt jede Zeit, ob die Lektion dorthin passt:

![Eine ausgewählte Lektion, die Woche ist grün, gelb und rot gefärbt](guide/de/move.png)

- **Grün:** passt.
- **Gelb:** geht, verletzt aber eine Pflichtregel, oder es ist kein passendes Zimmer frei.
- **Rot:** Jemand ist belegt oder gesperrt.

Fahren Sie mit der Maus über eine Zeit, steht rechts der Grund. Ein Klick verschiebt die Lektion. Auch ein Klick auf Rot verschiebt sie und erzeugt einen Konflikt. Zurück geht es mit ↶.

Was bleiben soll, halten Sie mit **Fixieren** fest.

### Wenn es nicht aufgeht

Manchmal kann kein Plan funktionieren. Dann steht über dem Stundenplan, warum:

![Die Meldung So kann es nicht aufgehen mit vier Gründen](guide/de/impossible.png)

Hier ist Claire Rochat nur noch an zwei Tagen da. Ihre vier Lektionen pro Klasse sollen aber an verschiedenen Tagen sein. Sie können ihr mehr Zeiten geben, zwei Doppellektionen daraus machen (`2+2`) oder die Regel **Über die Woche verteilen** lockern.

Erscheint keine solche Meldung und bleiben trotzdem Lektionen übrig, stehen diese unter dem Plan bei **Noch nicht eingeplant**. Dann hilft oft: **Plan verbessern**, eine Pflicht zum Wunsch machen oder mehr Zimmer zur Wahl geben.

## 3. Eigene Daten übernehmen

Jeder Import **ersetzt** die offene Schule. Speichern Sie diese vorher als Datei, wenn Sie sie noch brauchen. Lesen Sie danach die grüne Meldung: Sie sagt, was Bellwerk geändert oder weggelassen hat. Diese Hinweise sind zurzeit nur englisch.

### Aus einer Tabelle (Excel, LibreOffice, Numbers)

Eine Zeile steht für ein Fach bei einer Klasse oder Gruppe:

| Klasse | Gruppe | Fach | Lehrperson | Lektionen | Zimmer | Woche |
| --- | --- | --- | --- | --- | --- | --- |
| 1a | | Deutsch | Sandra Meier | 2+1+1+1 | 101 | |
| 1a | Gruppe 1 | Textiles Gestalten | Monika Ammann | 1+1 | Handarbeit | |
| 1a | Gruppe 2 | Technisches Gestalten | Peter Hofer | 1+1 | Werkraum | |
| 1a, 1b, 2a, 2b | | Chor | Elena Rossi | 1 | Musikzimmer | A |

- Nötig sind **Klasse**, **Fach**, **Lehrperson** und **Lektionen**. Der Rest ist freiwillig. Die Titel müssen in der ersten Zeile stehen.
- Mehrere Klassen, Lehrpersonen oder Zimmer trennen Sie mit Komma. Auch ein Schrägstrich trennt: Aus der Klasse `1/2` würden zwei Klassen.
- Schreiben Sie Namen immer genau gleich. «S. Meier» und «Sandra Meier» werden zwei Personen.
- **Woche** ist leer, `A` oder `B`.

Speichern Sie die Tabelle als CSV, in Excel unter **Speichern unter** als **CSV UTF-8**. Eine normale Excel-Datei (.xlsx) kann Bellwerk nicht lesen. Es meldet dann auf Englisch «The table needs a column for …».

Als Vorlage dient unsere [Übungsdatei](guide/beispiel-unterricht.csv). Unter **Dateien** gibt es auch **Leere Unterrichtstabelle**, aber mit englischen Titeln und Beispielzeilen, die Sie löschen müssen.

Danach fehlen noch die Tage, Zeiten und Sperrungen: weiter bei [Schritt 1](#schritt-1-tage-und-zeiten).

### Aus Untis

Untis kann seine Daten als Textdateien ausgeben. Sie finden das in Untis unter **Datei** → **Import/Export**. Die genauen Bezeichnungen hängen von Ihrer Version ab, und wir konnten sie nicht selbst in Untis prüfen. Die [Hilfe von Untis](https://webhelp.untis.com/HTML/WebHelp/uk/untis/hid_export.htm) beschreibt die Dateien auf Englisch.

| Datei | Inhalt | |
| --- | --- | --- |
| GPU002.TXT | Unterricht | nötig, um neu zu planen |
| GPU001.TXT | bestehender Stundenplan | wenn Sie ihn weiterverwenden wollen |
| GPU003, 004, 005, 006 | Klassen, Lehrpersonen, Räume, Fächer | empfohlen, sonst sehen Sie nur Kürzel |
| GPU016.TXT | Zeitwünsche | empfohlen |

Ändern Sie die Dateinamen nicht. Wählen Sie in Bellwerk **alle Dateien zusammen** aus. Einzeln nacheinander geht nicht, weil jeder Import den vorherigen ersetzt.

![Meldung nach einem Untis-Import](guide/de/untis.png)

Die Textdateien enthalten nicht alles. Prüfen Sie danach:

- **Gruppen und A/B-Wochen fehlen.** Haben zwei Halbklassen gleichzeitig Unterricht, meldet Bellwerk Konflikte («class with two lessons at once»), wie im Bild. Legen Sie bei der Klasse Gruppen an und weisen Sie diese dem Unterricht zu. Unterricht mit gemeinsamer Nummer in Untis wird automatisch in Gruppen aufgeteilt.
- **Zeitwünsche:** −3 wird zu «gesperrt», −2 und −1 werden zu Wünschen. Positive Werte fallen weg.
- **Planungsregeln** aus Untis fehlen. Sie beginnen mit den fünf üblichen Regeln.
- **Lektionszeiten** fehlen, und die Tage heissen englisch.

### Aus FET

Wählen Sie Ihre normale FET-Datei (`.fet`) aus. Gelesen werden Klassen, Gruppen, Lehrpersonen, Zimmer, Aktivitäten, fixierte Zeiten und viele Regeln. Es fehlen zum Beispiel Regeln zu Gebäuden und zu Activity Tags. Was fehlt, steht nach dem Import unter **Weggelassen**.

Nach jedem Import gilt: Vergleichen Sie unter **Pensen** die Lektionen pro Lehrperson mit Ihren Zahlen. So fällt am schnellsten auf, wenn etwas fehlt.

## 4. Wenn jemand fehlt

Öffnen Sie **Vertretungen** und wählen Sie oben das Datum.

1. Wählen Sie bei **Abwesend** eine Lehrperson, eine Klasse (zum Beispiel auf einem Ausflug) oder ein Zimmer.
2. Wählen Sie den Namen. Fehlt jemand mehrere Tage, setzen Sie **Bis**. Fehlt jemand nur stundenweise, setzen Sie **Ab Lektion** und **Bis Lektion**.
3. Klicken Sie auf **Abwesenheit eintragen**. Unten erscheinen die betroffenen Lektionen, alle **Offen**.
4. Klicken Sie auf **Vorschläge übernehmen**. Bellwerk trägt für jede Lektion jemanden ein, der frei ist. Ist niemand frei, bleibt die Lektion offen.
5. **Prüfen Sie jeden Vorschlag.** Mit **Ändern** sehen Sie, wer sonst noch könnte und warum.

![Vertretungen mit einer Rangliste von Personen, die einspringen können](guide/de/covers.png)

Oben in der Liste steht, wer die Klasse kennt, das Fach unterrichtet und ohnehin in der Schule ist. «0 in 4 Wochen» zeigt, wie oft jemand zuletzt vertreten hat. Es kann auch jemand vorgeschlagen werden, der das Fach nicht unterrichtet. Statt einer Vertretung können Sie **Lektion streichen** oder **Selbststudium** wählen.

Bellwerk **benachrichtigt niemanden**. Rufen Sie an oder schreiben Sie wie bisher. **Liste drucken** öffnet eine Seite für das Anschlagbrett oder als PDF:

![Die gedruckte Vertretungsliste](guide/de/cover-list.png)

**Zum Datenschutz:** Das Feld **Grund** ist freiwillig. Auf der gedruckten Liste steht der Grund nicht, in der gespeicherten Bellwerk-Datei aber schon. Schreiben Sie dort keine Krankheiten hinein.

Ist eine **Klasse** abwesend, fällt ihr Unterricht weg. Ihre Lehrpersonen werden dann bevorzugt als Vertretung vorgeschlagen.

Mehrere Tage müssen Sie Tag für Tag durchgehen: Datum wechseln, Vorschläge übernehmen, prüfen.

**Berechnen Sie den Stundenplan nicht neu, solange Vertretungen eingetragen sind.** Lektionen wechseln sonst die Zeit, und die eingetragenen Vertretungen passen nicht mehr.

Wer **Pausenaufsicht** hat, planen Sie auf der Seite mit diesem Namen: Ort hinzufügen, dann **Offene Aufsichten verteilen**. Fehlt später jemand, erscheint auch die Aufsicht bei den Vertretungen.

## 5. Den Plan weitergeben

Alles dazu steht unter **Dateien** bei **Speichern und weitergeben**.

![Die Seite Dateien mit allen Formaten zum Weitergeben](guide/de/files.png)

| Knopf | Wofür |
| --- | --- |
| **Alle Stundenpläne als Seite zum Drucken** | für das Kollegium, zum Drucken oder als PDF |
| **Kalender für eine Person oder Klasse** | `.ics`-Datei für Outlook, Google oder das Handy |
| **Tabelle für Excel** | zum Weiterverarbeiten, mit englischen Spaltentiteln |
| **Untis-Format GPU001** | für Programme, die den Stundenplan aus Untis lesen |
| **Bellwerk-Datei** | Ihre Sicherung, oder für eine andere Person, die weiterplant |

**Die Seite zum Drucken** ist eine einzige Datei mit allen Klassen, Lehrpersonen und Zimmern. Sie öffnet sich in jedem Browser. Beim Drucken beginnt jeder Plan auf einer neuen Seite.

![Die Seite zum Drucken](guide/de/print.png)

Darin stehen die Pläne und Namen aller Lehrpersonen. Klären Sie, ob Sie das öffentlich zeigen dürfen, bevor Sie die Datei auf die Website stellen. Sonst drucken Sie nur die Seiten der Klassen als PDF.

**Für Kalender** braucht es Beginn und Ende jeder Lektion und unter **Semester** das erste und letzte Datum. Gibt es A- und B-Wochen, tragen Sie auch **Ein Tag in einer A-Woche** ein. Drei Dinge sollten Sie wissen:

- **Ferien und Feiertage kennt Bellwerk nicht.** Im Kalender stehen auch dann Lektionen. Setzen Sie das Semester deshalb nur bis zu den nächsten Ferien und erstellen Sie danach eine neue Datei.
- Die Datei ist eine Momentaufnahme. Bereits eingetragene Vertretungen sind drin, spätere Änderungen kommen nicht von selbst an.
- Es gibt eine Datei pro Person oder Klasse. Alle auf einmal geht im Browser nicht.

## 6. Was Sie verwirren könnte

- **«Hier gibt es nichts zu tun», obwohl oben Rot steht.** Rechts stehen nur die offenen Punkte der gerade gewählten Klasse oder Person. Suchen Sie links nach einer roten Zahl, auch bei den Lehrpersonen und Zimmern.
- **Der Knopf «Zimmer» ist abgeschnitten.** Links neben dem Stundenplan ist er nur halb zu sehen. Er funktioniert trotzdem.
- **Englische Wörter.** Nach einem Tabellen- oder Untis-Import oder mit **Leer beginnen** heissen Schule und Tage englisch. Überschreiben Sie sie unter **Schule**. Bei Gruppen aus einer Tabelle steht als Einteilung «groups». Das können Sie so lassen.
- **«Liste drucken» tut nichts.** Der Browser hat vermutlich das neue Fenster blockiert. Erlauben Sie Pop-ups für diese Seite.
- **«30.5 Lektionen» bei einer Klasse.** Unterricht alle zwei Wochen zählt halb, und Lektionen von Gruppen sind in dieser Zahl nicht dabei.

## 7. Was noch nicht geht

- Zwei Personen können nicht gleichzeitig am selben Plan arbeiten. Wer weiterplant, braucht die aktuelle Datei.
- Es gibt keine App für Lernende oder Eltern und keine Nachrichten.
- Ferien und Feiertage fehlen.
- Bei sehr engen Vorgaben können Lektionen übrig bleiben, auch wenn es vielleicht eine Lösung gäbe.

## Sagen Sie uns, was nicht passt

Sie haben Bellwerk mit den Daten Ihrer Schule ausprobiert? Das hilft uns am meisten. [Schreiben Sie uns](https://github.com/DeepReturn/bellwerk/issues/new), wie viele Lektionen und Lehrpersonen Sie haben, was übrig blieb und was schwer zu finden war. Dafür brauchen Sie ein kostenloses GitHub-Konto. Der Text ist öffentlich: Nennen Sie keine echten Namen von Lernenden oder Lehrpersonen.

---

Die Bilder zeigen Bellwerk Anfang Januar 2027. Die Übungsschule und alle Namen sind erfunden. Untis ist eine Marke der Untis GmbH. Bellwerk hat keine Verbindung zu Untis GmbH oder FET.
