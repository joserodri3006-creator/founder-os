# A3-01 – Hermes-KI-Aufgabenverarbeitung

**Status:** Technische Spezifikation nach fachlicher Klärung
**Ausführer:** Hermes
**Nicht beteiligt:** Jarvis
**Zweck:** Automatische, planbasierte Bearbeitung freigegebener Founder-OS-Aufgaben mit nachvollziehbarer Dokumentation und kontrollierten externen Aktionen.

---

## 1. Zielbild

Eine Aufgabe kann mit `ai_enabled = true` für die automatische Verarbeitung durch Hermes freigegeben werden. Die Freigabe löst keinen unkontrollierten Einzelschritt aus, sondern macht die Aufgabe für den Hermes-Job aufnahmefähig.

Hermes prüft bei jedem Joblauf:

- freigegebene Hauptaufgaben,
- fällige Plan-Schritte,
- pausierte oder blockierte Vorgänge,
- vorhandene Regeln für den erkannten Aufgabentyp,
- Berechtigungen und aktuelle Datenlage.

Einfache Aufgaben werden direkt bearbeitet. Mehrstufige oder mehrtägige Aufgaben erhalten einen strukturierten Plan. Die Hauptaufgabe bleibt bis zur menschlichen Prüfung in Bearbeitung.

---

## 2. Fachliche Entscheidungen

| Thema | Entscheidung |
|---|---|
| Ausführer | Hermes als System-Agent |
| Start | Automatisch durch Hermes-Job bei `ai_enabled = true` |
| Aufnahmestatus | `open` und `in_progress`; `done` wird nicht aufgenommen |
| Startstatus | Hermes setzt beim Übernehmen auf `in_progress` |
| Abschluss | Hermes setzt nicht automatisch auf `done` |
| Review | Hermes ergänzt `[Review]` im Titel |
| Review-Pause | `[Review]` stoppt weitere automatische Verarbeitung |
| Review-Abschluss | „Aufgabe geprüft“ oder „Review abgeschlossen“ entfernt `[Review]` und setzt die Aufgabe auf `done` |
| Plan | Nur bei mehreren Schritten oder mehreren Tagen |
| Plan-Sichtbarkeit | Eigene Detailansicht, nicht globale Aufgabenübersicht |
| Plan-Scope | Eine Hauptaufgabe kann einen aktiven Plan und historische Pläne besitzen |
| Plan-Freigabe | Hauptaufgabe gibt automatisch den gesamten Plan frei |
| Plan-Fortsetzung | Jeder Job prüft fällige Schritte erneut |
| Verarbeitungslimit | Konfigurierbare maximale Vorgänge pro Joblauf |
| Reihenfolge | Überfällig, hohe Priorität, früheste Fälligkeit |
| Parallelität | Nacheinander |
| Zeitzone | `Europe/Berlin` |
| Wiederholungen | Maximal zwei Versuche pro fehlgeschlagenem Schritt |
| Abbruch | Fortsetzung am letzten dokumentierten Schritt |
| Externe Aktionen | Nur wenn vom Auftrag eindeutig gedeckt und autorisiert |
| Unklare externe Aktion | Vorschlag erstellen und Bestätigung abwarten |
| Gelerntes Verhalten | Separate, venture- und aufgabentypbezogene Regeln |
| Regelbildung | Eine bestätigte Ausführung reicht für einen Regelvorschlag/-stand |
| Regeländerung durch berechtigten Assistenten | Direkt wirksam, mit Audit |
| Regeländerung durch Hermes | Strukturierter Entwurf, danach Bestätigung |
| Regelwiderruf | Deaktivieren, Historie behalten |
| Aufgabenlöschung | Aufgabe und taskbezogene Historie werden gelöscht |
| Regel nach Aufgabenlöschung | Gelernte Regel bleibt erhalten |

---

## 3. Zustandsmodell

### 3.1 Hauptaufgabe

Die vorhandenen Aufgabenstatus bleiben erhalten:

```text
open
in_progress
done
```

Zusätzliche KI-Felder:

```text
ai_enabled          boolean default false
ai_enabled_at       timestamptz nullable
ai_enabled_by       uuid nullable
```

`ai_enabled` ist eine Berechtigung zur Bearbeitung, kein Ausführungsstatus.

### 3.2 Planstatus

```text
draft
active
completed
completed_with_open_steps
paused
cancelled
```

### 3.3 Plan-Schrittstatus

```text
open
in_progress
done
skipped
paused
```

Ein Schritt wird als `skipped` markiert, wenn er durch neue Daten nicht mehr notwendig ist. Grund und Zeitpunkt sind Pflichtdaten.

### 3.4 Hermes-Runstatus

```text
queued
running
waiting_for_confirmation
waiting_for_input
completed
failed
paused
cancelled
```

### 3.5 Review-Marker

`[Review]` wird am Anfang des Titels ergänzt:

```text
[Review] Black Week auswerten
```

Der Marker wird nur einmal ergänzt und nur durch eine eindeutige Review-Bestätigung entfernt.

---

## 4. Verarbeitung durch den Hermes-Job

### 4.1 Auswahl

Der Job sucht nach:

1. `tasks.ai_enabled = true`
2. `tasks.status IN ('open', 'in_progress')`
3. keiner aktiven Review-Pause
4. fälliger Hauptaufgabe oder fälligem Plan-Schritt
5. ausreichender Berechtigung für Venture und Entity

Erledigte Aufgaben werden nicht aufgenommen. Wird eine erledigte Aufgabe manuell wieder geöffnet, bleibt die KI-Freigabe bestehen und Hermes erstellt einen neuen Plan.

### 4.2 Priorisierung

Die Auswahl erfolgt in dieser Reihenfolge:

1. überfällige Vorgänge
2. hohe Priorität
3. frühestes Fälligkeitsdatum
4. älteste offene Verarbeitung

Die Anzahl wird durch ein konfigurierbares Job-Limit begrenzt. Die ausgewählten Vorgänge werden nacheinander verarbeitet.

### 4.3 Job-Ablauf pro Vorgang

```text
1. Vorgang sperren / aktiven Run ausschließen
2. Aufgabe, Plan und aktuellen Datenstand laden
3. Berechtigungen erneut prüfen
4. Review-Marker und Pausezustand prüfen
5. letzten dokumentierten Checkpoint laden
6. bei Bedarf Plan erstellen oder aktualisieren
7. fälligen Schritt auswählen
8. interne Quellen und externe Quellen laden
9. Schritt ausführen
10. Ergebniszusammenfassung und Quellen speichern
11. Checkpoint speichern
12. Plan-/Aufgabenstatus aktualisieren
13. wichtige Ereignisse für Jobzusammenfassung sammeln
```

Vor jedem fälligen Schritt werden relevante Daten neu geladen. Bereits abgeschlossene Schritte werden nicht wiederholt.

---

## 5. Planerstellung und Planpflege

Hermes erstellt einen Plan, wenn Titel, Beschreibung oder Kontext mehrere Schritte oder mehrere Tage erkennen lassen.

Der Planbeginn richtet sich nach den Vorgaben:

1. explizites Startdatum oder explizite Uhrzeit
2. relative Vorgabe wie „morgen“ oder „in drei Tagen“
3. Fälligkeit der Hauptaufgabe
4. Zeitpunkt der Planerstellung

Ohne explizite Dauer ist ein Schritt sofort ausführbar, sobald er an der Reihe und fällig ist. Hermes legt keine künstlichen Wartezeiten an.

Hermes darf Pläne während der Verarbeitung ändern:

- Schritte hinzufügen
- Schritte ändern
- Schritte neu terminieren
- Schritte überspringen
- erkannte Abhängigkeiten dokumentieren

Bei unklarer Abhängigkeit entscheidet Hermes nach der wahrscheinlichsten fachlichen Reihenfolge und dokumentiert die Annahme.

Wird ein bestehender Plan nach einer Deaktivierung wieder aktiviert, bewertet Hermes zunächst, ob er noch aktuell ist. Ist er gültig, wird er fortgesetzt. Ist er veraltet oder widersprüchlich, wird ein neuer Plan erstellt; der alte bleibt Historie.

---

## 6. Externe Aktionen

Eine externe Aktion darf nur ausgeführt werden, wenn:

- sie in der Aufgabe oder im Plan ausdrücklich beziehungsweise eindeutig enthalten ist,
- die Aufgabe für KI freigegeben ist,
- Hermes für das betreffende Venture und Zielsystem autorisiert ist,
- die Aktion nicht durch `[Review]`, Pause oder fehlende Daten blockiert ist.

Die KI-Freigabe ist keine pauschale Erlaubnis für beliebige externe Handlungen.

### Unklare Aktion

Wenn eine externe Aktion nicht eindeutig ist:

1. Hermes erstellt einen strukturierten Vorschlag.
2. Der Vorschlag ist über mehrere Hermes-Nachrichten bearbeitbar.
3. Hermes nennt Annahmen explizit.
4. Hermes wartet auf ausdrückliche Bestätigung oder Korrektur.
5. Erst die bestätigte Fassung wird ausgeführt.

Eine gelernte und passende Regel darf ohne erneute Vorab-Bestätigung angewendet werden.

### Nachweis

Nach einer externen Aktion werden gespeichert:

- Aktion
- Zeitpunkt
- Ziel/Empfänger
- Ergebnis
- technische Referenz, zum Beispiel Message-ID oder Vorgangs-ID
- verwendete Regelversion
- Hermes-Run-ID

Wenn unklar ist, ob eine Aktion vor einem Abbruch bereits ausgeführt wurde, prüft Hermes zuerst das externe System. Ist kein eindeutiger Nachweis möglich, wird der Schritt pausiert und mit `[Review]` markiert.

---

## 7. Fehler, Wiederaufnahme und Reviews

Ein Schritt darf maximal zweimal automatisch versucht werden.

Nach dem zweiten erfolglosen Versuch:

```text
Schritt = paused
Hauptaufgabe erhält [Review]
Plan bleibt offen
```

Bei einem technischen Job-Abbruch setzt der nächste Job am letzten dokumentierten Checkpoint fort.

Ein aktiver `[Review]`-Marker verhindert weitere automatische Verarbeitung, bis eine eindeutige Hermes-Nachricht eingeht:

```text
Aufgabe geprüft
Review abgeschlossen
```

Die Review-Bestätigung:

- entfernt `[Review]`,
- setzt die Hauptaufgabe auf `done`,
- darf dies auch bei offenen oder pausierten Plan-Schritten tun.

In diesem Fall erhält der Plan den Status `completed_with_open_steps`.

---

## 8. Dokumentation und UI

Die Aufgabendetailansicht erhält eine eigene Sektion **„Hermes-Verarbeitung“** beziehungsweise **„KI-Plan und Chronik“**.

Anzuzeigen sind:

- aktueller Plan
- Planstatus
- Plan-Schritte
- Fälligkeiten
- Schrittstatus
- kurze Ergebniszusammenfassungen
- Annahmen
- externe Aktionen
- Review-Hinweise
- Fehler und Wiederholungsversuche
- Quellenverweise
- Hermes-Run-ID
- verwendete Regelversion

Normale interne Zwischenschritte erzeugen keine Einzelbenachrichtigung. Hermes sendet nur bei wichtigen Ereignissen:

- Plan erstellt oder wesentlich geändert
- Schritt pausiert
- externe Aktion ausgeführt
- Plan abgeschlossen

Pro Joblauf wird eine zusammengefasste Hermes-Nachricht erzeugt.

---

## 9. Empfohlenes Datenmodell

### `task_ai_plans`

```text
id uuid primary key
task_id uuid references tasks(id)
venture venture not null
status text not null
plan_version integer not null
started_at timestamptz
completed_at timestamptz
created_by_type text -- user | hermes | assistant
created_by uuid nullable
created_at timestamptz
updated_at timestamptz
```

### `task_ai_plan_steps`

```text
id uuid primary key
plan_id uuid references task_ai_plans(id)
step_order integer
parent_step_id uuid nullable
title text
instructions text
status text
scheduled_for timestamptz nullable
completed_at timestamptz nullable
attempt_count integer default 0
skip_reason text nullable
blocked_reason text nullable
result_summary text nullable
source_refs jsonb default '[]'
last_checkpoint jsonb nullable
created_at timestamptz
updated_at timestamptz
```

### `task_ai_runs`

```text
id uuid primary key
task_id uuid references tasks(id)
plan_id uuid references task_ai_plans(id)
step_id uuid nullable references task_ai_plan_steps(id)
status text
attempt integer
trigger_source text -- scheduled | resume | manual
agent_name text default 'Hermes'
started_at timestamptz
finished_at timestamptz nullable
error_message text nullable
created_at timestamptz
```

### `task_ai_results`

```text
id uuid primary key
run_id uuid references task_ai_runs(id)
task_id uuid references tasks(id)
result_type text
summary text
source_refs jsonb default '[]'
external_reference jsonb nullable
rule_version_id uuid nullable
created_at timestamptz
```

### `task_ai_rules`

```text
id uuid primary key
venture venture not null
task_type text not null
status text not null -- active | disabled
current_version integer not null
created_at timestamptz
updated_at timestamptz
```

### `task_ai_rule_versions`

```text
id uuid primary key
rule_id uuid references task_ai_rules(id)
version integer
rule_content jsonb
source_task_id uuid nullable
confirmed_by uuid nullable
confirmed_by_type text -- user | assistant
valid_from timestamptz
valid_until timestamptz nullable
change_reason text
created_at timestamptz
```

Die vorhandene `task_ai_automation_history` bleibt für Aktivierung und Deaktivierung von `ai_enabled` zuständig.

---

## 10. Regelauflösung

Der Aufgabentyp wird aus Titel und Beschreibung abgeleitet.

Bei mehreren passenden Regeln gilt:

1. Venture + genauer Aufgabentyp
2. Venture + allgemeinere Typklasse
3. nur wenn technisch ausdrücklich zugelassen: allgemeinere Regel

Bei gleich spezifischen widersprüchlichen Regeln wird nichts automatisch ausgeführt. Hermes erstellt einen Entscheidungsvorschlag.

Eine bestätigte Regeländerung gilt für:

- neue passende Aufgaben
- noch nicht ausgeführte Schritte bestehender Pläne

Nicht rückwirkend für bereits ausgeführte Schritte.

---

## 11. Berechtigungen

Berechtigungen werden an jeder relevanten Grenze geprüft:

- beim Setzen von `ai_enabled`
- beim Erstellen eines Plans
- beim Start eines Hermes-Runs
- vor dem Zugriff auf Venture-Daten
- vor jeder internen Änderung
- vor jeder externen Aktion
- bei jeder Regeländerung

Ventureübergreifende Quellen dürfen nur genutzt werden, wenn Hermes dafür technisch autorisiert ist. Fehlende Zugriffsrechte werden dokumentiert; Hermes arbeitet mit den verfügbaren Daten weiter.

Regeländerungen dürfen vornehmen:

- der Founder
- ein autorisierter KI-Assistent mit `tasks:write`

Hermes selbst erstellt Regeländerungen zunächst als Entwurf. Ein KI-Assistent mit `tasks:write` darf Regeländerungen direkt wirksam machen. Beide Fälle werden versioniert protokolliert.

---

## 12. Implementierungsreihenfolge

### Phase 1 – Datenmodell

1. `task_ai_plans`
2. `task_ai_plan_steps`
3. `task_ai_runs`
4. `task_ai_results`
5. `task_ai_rules`
6. `task_ai_rule_versions`
7. Constraints, Indizes und Statuswerte

### Phase 2 – Hermes-Job

1. fällige Vorgänge laden
2. Priorisierung und Job-Limit
3. Sperr- und Idempotenzprüfung
4. Planerstellung
5. Checkpointing
6. Wiederaufnahme
7. Fehler- und Review-Pause

### Phase 3 – UI

1. Hermes-Plan-Sektion
2. Plan-Schritte und Status
3. Chronik
4. Run-ID und Quellen
5. Review-Hinweis
6. Regelansicht

### Phase 4 – Externe Aktionen

1. strukturierte Vorschläge
2. Hermes-interne Bearbeitung von Vorschlägen
3. ausdrückliche Bestätigung
4. externe Ausführung
5. Nachweisprüfung
6. Regelbildung aus bestätigten Ausführungen

---

## 13. Nicht Bestandteil dieser Spezifikation

- Jarvis oder Jarvis-Tools
- automatische Änderung von Regeln durch bloße Beobachtung ohne bestätigte Grundlage
- pauschale Freigabe aller externen Aktionen durch `ai_enabled`
- globale Anzeige jedes Plan-Schritts in der Aufgabenübersicht
- automatische Löschung gelernter Regeln bei Löschung einer Aufgabe
- automatisches Setzen einer Aufgabe auf `done` nach KI-Verarbeitung ohne Review
