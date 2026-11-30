# Founder OS — CLAUDE.md

> Dieses Dokument ist die Single Source of Truth für das Founder OS Projekt.
> Bei jedem Session-Start hier beginnen: aktuellen Status lesen, dann handeln.

---

## Was ist Founder OS?

Ein KI-gestütztes Betriebssystem für einen Multi-Venture Founder.
Ziel: Alle 5 Ventures laufen durch eine zentrale Infrastruktur — automatisiert,
skalierbar, founder-geführt via Telegram.

**Einordnung:** Founder OS ist selbst kein Venture. Es ist die übergeordnete Betriebs-, Verwaltungs- und Übersichtsschicht für eigene Ventures. Systemweite, portfolioübergreifende, persönliche und gemeinsame Infrastruktur-Prozesse erhalten keinen künstlichen Venture-Bezug zu Online First.

**Agenten-Scope:** Agenten und Automationen werden nach `scope_type` geführt: `founder_os`, `portfolio`, `venture`, `personal`, `shared_service` oder `client_project`. `venture` ist optional. Kundenprojekte wie Sentinel bleiben fachlich und datenbankseitig getrennt; Founder OS darf sie nur als externes Kundenprojekt mit Metadaten referenzieren.

---

## Die 5 Ventures

| Venture | Kategorie | Phase | Status |
|---|---|---|---|
| Online First | Webdesign | Phase 1 — Cashflow | Aktiv, Fokus-Venture |
| Blazed Outfitters | Fashion | Phase 2 — Growth | Aufbau |
| Droplane | Creator-Plattform | Phase 2 — Growth | Aufbau |
| Brandary | Print Studio | Phase 3 — Engine | Skalierung |
| Worknest | B2B SaaS | Phase 3 — Engine | Skalierung |

**Strategie:** Phase 1 finanziert Phase 2, Phase 2 finanziert Phase 3.
Online First generiert jetzt Cashflow — alles andere wird parallel aufgebaut.

---

## Tech-Stack

| Schicht | Tool | Zweck |
|---|---|---|
| Datenbank | Supabase + pgvector | Single Source of Truth, alle Ventures |
| Orchestrator | Supabase Edge Functions | Automationen, Workflows, Webhooks |
| KI | Claude API | Sonnet (komplex), Haiku (Routinen) |
| Founder-Interface | Next.js Dashboard (Vercel) | Live unter Vercel-URL |
| E-Commerce | WooCommerce REST API | Blazed Outfitters, Brandary Shop |
| E-Mail | Resend.com | Transaktional + Campaigns (Domain onlinefirst.eu verifiziert) |
| Payment | Stripe Checkout | Online-First B2B-Anzahlung im oeffentlichen Funnel |
| Bot-Schutz | Cloudflare Turnstile | Oeffentliche Formular-Submissions |
| Lead-Recherche | Serper Google Search API | Manuelle regionale Kandidatensuche fuer Online First; Google Custom Search nur Legacy-Fallback |
| Social Media | Buffer API | Content-Scheduling |
| Dokumente | Google Drive | Reports, Vorlagen, Ablage |

**KI-Modell-Regel:**
- `claude-sonnet-4-6` — Lead-Analyse, Content-Generierung, komplexe Entscheidungen
- `claude-haiku-4-5-20251001` — Klassifizierung, Tagging, Routing, Polling

---

## Repositories & Deployment

| | |
|---|---|
| **GitHub** | github.com/joserodri3006-creator/founder-os (privat) |
| **Vercel** | Root Directory: `dashboard` — deployt bei jedem `git push main` |
| **Supabase** | Projekt-ID: `bshuqljbanmphmjyicdc` |

**Deployment-Workflow:** Änderungen lokal → `git add` → `git commit` → `git push` → Vercel deployt automatisch.

---

## Supabase DB — Aktuelles Schema (Stand 2026-04-09)

**Tabellen:**
- `leads` — Lead-Pipeline (alle Ventures)
- `customers` — Kundenstamm (alle Ventures), inkl. `notes`, `archived_at`
- `lead_activities` — Aktivitäten pro Lead
- `mail_templates` — E-Mail-Vorlagen
- `orders` — Aufträge (alle Ventures), inkl. `notes`, `archived_at`
- `order_activities` — Aktivitäten/Audit Trail pro Auftrag
- `payment_models` — Zahlungsmodelle pro Venture (flexibel, JSON-Steps)
- `system_config` — Zentrale Konfiguration (KI-Suche, Venture-Infos, etc.)
- `attachments` — Anhänge für orders/customers/products (Supabase Storage)
- `products` — Produkte (alle Ventures), inkl. `notes`, `images` JSONB
- `product_types` — Produkttypen pro Venture
- `product_brands` — Marken pro Venture
- `product_categories` — Kategorie-Hierarchie
- `product_tags` — Tags pro Venture
- `product_variants` — Varianten-Kombinationen
- `product_variant_options` — Varianten-Optionen
- `inventory_movements` — Lagerbewegungshistorie
- `product_category_map` — Produkt ↔ Kategorie (n:m)
- `product_tag_map` — Produkt ↔ Tag (n:m)
- `user_venture_roles` — User-Permissions pro Venture
- `user_invites` — Offene Team-Einladungen
- `lead_tags` / `lead_tag_map` — Stichwörter für Leads (spiegelt `product_tags`-Muster)
- `customer_tags` / `customer_tag_map` — Stichwörter für Kunden (spiegelt `product_tags`-Muster)
- `outreach_templates` — frei benennbare E-Mail-Vorlagen für manuellen Versand aus Lead-/Kunden-Detail (getrennt von `email_templates`, das feste System-Events bedient)
- `tasks` — Aufgabenverwaltung pro Lead/Kunde (polymorph `entity_type`/`entity_id` analog `attachments`), 3-stufiger Status (offen/in Bearbeitung/erledigt, Pipeline-Ansicht)/Priorität/Fälligkeit/Zuweisung an Teammitglied, optionale KI-Automatisierungsfreigabe mit Audit-Historie
- `jarvis_conversations` / `jarvis_messages` — Chat-Verlauf des KI-Assistenten Jarvis (founder-only, RLS)
- `jarvis_pending_actions` — pausierte Jarvis-Tool-Aufrufe, die auf Bestätigung im Chat warten (kundenwirksame Aktionen, z.B. Auftragsstatus-Änderung)
- `jarvis_memory` — persistentes semantisches Gedächtnis (pgvector, Voyage-Embeddings 1024 dim), Typen `personal`/`venture`/`knowledge`, Quelle `explicit`/`extracted`/`research`; Suche via SQL-Funktion `match_jarvis_memory`, Dedup-Suche via `find_similar_jarvis_memory`
- `sop_definitions` — Standard-Fälle pro Venture+Aktionstyp, die Jarvis im Autonomie-Modus `live` eigenständig ausführen darf (SOP-Konformität = Kernbedingung für automatische Ausführung)
- `jarvis_autonomous_actions` — Warteschlange für Vorschläge/Ausführungen des täglichen autonomen Cron-Checks (`jarvis-autonomous-check`), unabhängig vom Chat — NICHT zu verwechseln mit `jarvis_pending_actions` (anderer Mechanismus: Chat-Turn-Pause vs. Cron-Vorschlagsliste)

**orders-Spalten:**
`invoice_number`, `invoice_generated_at`, `invoice_html`, `invoice_data` (JSONB),
`payment_model_id`, `payment_steps` (JSONB), `invoice_sent`, `anzahlung_erhalten`, `restzahlung_erhalten`,
`stripe_checkout_session_id`, `stripe_payment_intent_id`, `checkout_source`,
`briefing_token`, `briefing_completed_at`

**Online-First Sales-Funnel (Migration `sales_funnel.sql`):**
- `sales_submissions` — Fit-Check-Antworten, Routing, Attribution und Consent-Verknuepfung
- `sales_checkout_sessions` — Stripe-Checkout und idempotente Zahlungsuebergabe
- `consent_events` — versionierte Datenschutz-, Marketing-, AGB- und B2B-Nachweise
- `project_briefings` — strukturierte Projektangaben nach erfolgreicher Anzahlung
- `public_request_limits` — Rate-Limit-Ereignisse oeffentlicher Formularrouten
- `leads` ergaenzt um `funnel_stage`, `fit_status`, `fit_score`, Consent und Attribution

**Views:** `v_lead_pipeline`, `v_due_follow_ups`, `v_daily_new_leads`, `v_reactivation_today`

**Enums:** `venture` (online_first, blazed_outfitters, droplane, brandary — worknest noch nicht), `lead_status`, `lead_source`, `order_status`

**Noch offen:** pgvector Embedding-Spalte in `leads` (für Phase 2 KI-Features)

### DB-Verbindung (für Claude Code)

```
Host:     aws-1-eu-west-1.pooler.supabase.com
Port:     6543
DB:       postgres
User:     postgres.bshuqljbanmphmjyicdc
Password: [in .env.local / Vercel env vars]
```

MCP-Config: `~/.claude/settings.json` → `@modelcontextprotocol/server-postgres`
Credentials duerfen ausschliesslich in lokalen Umgebungsvariablen bzw. dem
Deployment-Secret-Store liegen und niemals in diesem Repository dokumentiert werden.

---

## Edge Functions (alle deployed)

| Function | Trigger | Zweck |
|---|---|---|
| `lead-intake` | HTTP POST | Lead-Eingang aus Webformular |
| `lead-qualify` | HTTP POST | KI-Qualifizierung (Haiku + Sonnet), per-venture Kontext |
| `status-workflow` | DB Webhook (leads UPDATE) | KI-Draft generieren bei Status-Änderung |
| `order-workflow` | DB Webhook (orders INSERT/UPDATE) | Mails + Aktivitäten + Payment-Model auto-assign |
| `ki-lead-search` | pg_cron 08:00 UTC | Täglich neue Leads via Claude suchen (4 Ventures) |
| `daily-summary` | pg_cron 18:00 UTC | Tages-Zusammenfassung per Mail an Founder |
| `sale-price-scheduler` | pg_cron 00:01 UTC | Aktionspreise aktivieren/deaktivieren (sync_status=pending) |
| `product-sync` | DB Webhook (products UPDATE sync_status=pending) | Produkt zu WooCommerce REST API synchronisieren |
| `reporting-query` | HTTP POST (nur Founder) | NL→SQL „Selektion": generiert Read-Only-SQL per Claude, führt sie über `execute_report_query`/`report_reader`-Rolle aus |
| `jarvis-autonomous-check` | pg_cron (noch nicht angelegt, siehe Offene Punkte) | Täglicher unbeaufsichtigter Check pro Venture: schlägt fällige Standard-Follow-up-Mails vor (`jarvis_autonomous_actions`, Status `pending`), führt SOP-konforme Fälle nur im Modus `live` automatisch aus. Standardmäßig komplett deaktiviert (`system_config.jarvis_autonomy_enabled` muss explizit `true` sein), pro Venture defaultet der Modus auf `shadow` (nur vorschlagen). |

---

## Dashboard (Next.js) — Feature-Stand

### Seiten
- `/dashboard` — KPI-Kacheln pro Venture, neueste Leads
- `/jarvis` — KI-Chat-Assistent (Claude, `claude-opus-5`, direkt via Anthropic SDK, kein Orchestrator-Layer), founder-only, ventureübergreifender Lesezugriff auf Leads/Kunden/Aufträge + Schreibzugriff (Notiz hinzufügen, Lead-Status ändern, Google-Lead-Suche selbst ausführen, Lead importieren, Auftrag anlegen, Auftragsstatus ändern, E-Mail-Entwurf erstellen, dauerhaft etwas merken via `remember`, Websuche via serverseitigem `web_search`-Tool), Streaming-Antworten, interaktive Tool-Call-Visualisierung, Spracheingabe (Web Speech API), Sprachausgabe (ElevenLabs TTS, per Toggle im Header aktivierbar, spielt nach jeder fertigen Antwort automatisch ab via `/api/jarvis/speak`), Konversationsverlauf. Kundenwirksame Aktionen (aktuell: Auftragsstatus ändern, da das automatisierte Kunden-E-Mails auslösen kann) pausieren den Tool-Aufruf und verlangen eine explizite Bestätigung im Chat (`jarvis_pending_actions`, `/api/jarvis/confirm`), bevor sie ausgeführt werden. Die Google-Lead-Suche liefert nie Kontaktperson/E-Mail — Jarvis muss diese vor `import_lead` aktiv beim Nutzer erfragen. Vor jedem Turn wird eine semantische Suche über `jarvis_memory` (Voyage-Embeddings) durchgeführt und relevante Treffer in den System-Prompt injiziert; nach jedem abgeschlossenen Turn extrahiert eine Haiku-Klassifizierung dauerhaft merkenswerte Fakten automatisch (`source='extracted'`/`'research'`) — zusätzlich zum expliziten `remember`-Tool (`source='explicit'`).
- `/jarvis/memory` — Verwaltung des Jarvis-Gedächtnisses: Liste aller `jarvis_memory`-Einträge, Filter nach Typ (`personal`/`venture`/`knowledge`) + Volltextsuche, editierbar (re-embedded bei Änderung) und löschbar, Herkunft sichtbar (explizit/automatisch/Recherche). Founder-only.
- `/jarvis/aktionen` — Inbox für Vorschläge aus dem täglichen autonomen Cron-Check (`jarvis_autonomous_actions`), unabhängig von einer offenen Chat-Konversation. Zeigt Begründung + E-Mail-Entwurf, Genehmigen führt die Aktion sofort aus (aktuell nur `send_followup_email` unterstützt), Ablehnen markiert sie als `rejected`. Founder-only.
- `/leads` — Pipeline, Status inline, Neuer Lead Modal, CSV Import, kontrollierte Google-Lead-Suche fuer Online First, Volltextsuche (Name/Firma/E-Mail/Telefon/Website/Ort/Region/Branche/Notizen, serverseitig, 300ms debounced), Review-Felder fuer Potenzial/Kontaktweg/naechste Aktion, Duplikat-Markierung, Bearbeiten/Kopieren/Archivieren/Löschen
- `/leads/[id]` — Lead-Detail: Kontaktdaten und Review-Felder vollständig inline editierbar (analog Kunden/Produkte), Pipeline-Status/Quelle/Follow-up/KI-Automation, Stichwörter, Aufgaben, Notizen, Aktivitäten
- `/drafts` — KI-Drafts reviewen, editieren, senden (per Venture gefiltert)
- `/kunden` — Kundenliste, Bearbeiten/Kopieren/Archivieren/Löschen, Archiv-Toggle
- `/kunden/[id]` — Kundendetail: Felder editierbar, Aufträge, Stichwörter, Aufgaben, Notizen, Anhänge
- `/aufgaben` — globale Aufgabenübersicht über Leads/Kunden im aktiven Venture; Listen- (einzeilig, kompakt) und Pipeline-Ansicht (Kanban, Spalten Offen/In Bearbeitung/Erledigt) umschaltbar; Aufgaben per Drag-and-Drop sowohl zwischen Status-Spalten (Pipeline) als auch in ihrer Reihenfolge verschiebbar (Liste und Pipeline, `sort_order`-Spalte, via `@dnd-kit/sortable`); Filter Status/Priorität/Überfällig/Zuweisung/Entity-Typ + Volltextsuche im Titel; Aufgaben direkt in der Übersicht bearbeiten/kopieren/löschen
- `/auftraege` — Auftragsliste mit Status + Wert, Bearbeiten/Kopieren/Archivieren/Löschen, Archiv-Toggle
- `/auftraege/[id]` — Auftragsdetail: Status-Timeline, Zahlungsschritte, Rechnung, Aktivitäten, Notizen, Anhänge
- `/produkte` — Produktliste, Kopieren/Archivieren/Löschen (→ siehe Produktverwaltung unten)
- `/produkte/[id]` — Produktdetail (→ siehe Produktverwaltung unten)
- `/produkte/neu` — Neues Produkt anlegen
- `/produkte/kategorien` — Kategorie-Baum verwalten (3-stufig, P1.2 ✅)
- `/produkte/lagerorte` — frei konfigurierbare Lagerort-Hierarchie pro Venture (beliebige Tiefe, kein Level-Cap wie bei Kategorien), auf Produkten mit Lagerbestand zuweisbar
- `/produkte/sync-log` — WooCommerce Sync-Log (P1.5 ✅)
- `/einstellungen` — KI-Suche, Venture-Infos (Firmendaten für Rechnungen), WooCommerce-Config, allg. Config
- `/einstellungen/zahlungsmodelle` — Zahlungsmodelle pro Venture verwalten
- `/einstellungen/team` — Teammitglieder einladen + Rollen/Permissions verwalten
- `/einstellungen/produkttypen` — Produkttypen pro Venture konfigurieren
- `/einstellungen/anschreiben-vorlagen` — frei benennbare E-Mail-Vorlagen für den manuellen Versand aus Lead-/Kunden-Detail verwalten
- `/einstellungen/marken` — Marken/Brands pro Venture verwalten
- `/einstellungen/steuern` — Steuerklassen + Steuersätze pro Venture (P1.4 ✅)
- `/reporting` — NL→SQL „Selektion": Freitext-Frage → Claude generiert Read-Only-SQL über alle Ventures → sichere Ausführung; nur für Founder sichtbar/erreichbar (hartes Gate in `proxy.ts`, nicht über Section-Permissions steuerbar)
- `/online-first` — oeffentliche Salespage fuer den produktisierten `Authority Website Sprint` als Anfrage-System (Referenzen, Problem/Loesung, Passungsfilter, Transformation, FAQ, spaetere Erweiterungen)
- `/online-first/fit` — strukturierter Projekt-Fit mit Angebots-/Zielgruppen-/Budgetqualifizierung und Checkout-/Termin-Routing
- `/online-first/erfolg`, `/online-first/briefing`, `/online-first/rechtliches` — Checkout-Uebergabe und Launch-Gate

### Globale Features
- **Venture Switcher** in Sidebar — persistiert in localStorage, alle Seiten reagieren
- **Mobile Responsive** — Sidebar als Drawer-Overlay auf Mobile, Hamburger-Menü, horizontales Table-Scrolling, responsive Padding
- **Resend E-Mail** — Domain onlinefirst.eu verifiziert, echte Absender aktiv
- **Rechnungsgenerierung** — HTML-Rechnung, editierbar (Positionen, Empfänger, MwSt.), Download + E-Mail-Versand
- **Zahlungsmodelle** — flexibel per Venture, Steps mit Trigger + Fälligkeit, Toggle pro Schritt
- **Anhänge** — Datei-Upload/Download/Löschen mit optionaler Beschreibung (Supabase Storage Bucket `attachments`)
- **Notizen** — Freitextfeld mit Auto-Save (1s Debounce) auf Kunden, Aufträgen, Produkten
- **system_config upsert** — neue Keys werden automatisch angelegt
- **Sales Funnel KPI** — Fit-Checks, Checkout-Starts und Stripe-Anzahlungen fuer Online First
- **Google Lead Search** — In `/leads` unabhaengig vom aktiven Venture sichtbar; Region-/Zielgruppen-Suche via serverseitigem `SERPER_API_KEY`, Google Custom Search nur Legacy-Fallback, Import nach gepruefter Kontaktperson/E-Mail stets nach `online_first` und ohne automatische Ansprache. Bereits gespeicherte Website-Domains werden bei neuen Suchen ausgeblendet; importierte Leads starten im Review mit `review_status=unreviewed`, `contact_channel=unchecked` und `next_action=website_pruefen`.
- **API-Zugriffsschutz** — `proxy.ts` verlangt Sitzungen und prueft Section-Permissions vor internen Service-Role-Routen
- **Stichwörter (Tags)** — Leads und Kunden koennen wie Produkte mit freien Tags versehen werden (`lead_tags`/`customer_tags`, Detailseiten-UI identisch zum Produkt-Tagging)
- **Manueller E-Mail-Versand aus Lead-/Kunden-Detail** — Button „E-Mail schreiben" öffnet `SendMailModal` mit Vorlagen-Dropdown (`outreach_templates`, Platzhalter `{{vorname}}`/`{{nachname}}`/`{{firma}}`/`{{email}}`), editierbarem Betreff/Text, Versand über Resend; bei Leads wird zusätzlich eine `lead_activities`-Aktivität (`email_sent`) protokolliert. Vorlagen verwaltbar unter `/einstellungen/anschreiben-vorlagen`
- **Aufgabenverwaltung** — `TasksPanel` auf Lead-/Kundendetail (Titel, Beschreibung, Priorität, Fälligkeitsdatum, optionale Zuweisung an Teammitglied aus `/api/team`, 3-stufiger Status offen/in Bearbeitung/erledigt, editierbar, kopierbar), plus globale Übersicht unter `/aufgaben` mit Listen- und Pipeline/Kanban-Ansicht (Drag-and-Drop zwischen Status-Spalten via `@dnd-kit`), erweiterten Filtern (Zuweisung, Entity-Typ, Volltextsuche) sowie Bearbeiten/Kopieren/Löschen. `/api/tasks` ist bewusst nicht auf eine einzelne Section gemappt (bedient Leads UND Kunden polymorph), sondern wie `/api/dashboard` nur venture-scoped für Nicht-Founder (`VENTURE_SCOPED_LIST_PATHS` in `proxy.ts`); `/api/tasks/[id]/copy` folgt demselben ungegateten Muster wie PATCH/DELETE
- **Reporting/Selektion** — Founder-only NL→SQL-Tool: `report_reader`-DB-Rolle mit reiner SELECT-Allowlist + Anwendungsvalidierung als zweite Verteidigungsebene, siehe `supabase/migrations/reporting.sql`

---

## Produktverwaltung — Feature-Stand (Stand 2026-04-09)

### Was die Produktverwaltung aktuell kann

#### Produktliste (`/produkte`)
- Alle Produkte des aktiven Ventures anzeigen
- Filter: Volltextsuche (Name/SKU/Interne Nr./Kurzbeschreibung/Beschreibung/Notizen, serverseitig, 300ms debounced, analog `/leads`), Status (Entwurf/Aktiv/Archiviert), Produkttyp, Kategorie
- Spalten: Produktbild, Name, Marke, Typ, SKU, Preis (mit Streichpreis), Channel, Status
- Aktionen pro Zeile: **Bearbeiten** (→ Detailseite), **Kopieren** (Duplikat mit neuem Namen, Status Entwurf), **Archivieren** (Bestätigung), **Löschen** (Bestätigung, inkl. Storage-Images)

#### Neues Produkt (`/produkte/neu`)
- Felder: Name, SKU, Kurzbeschreibung, Beschreibung
- Preisfelder: Verkaufspreis, Vergleichspreis (Streichpreis), Einkaufspreis
- Flags: Lagerbestand tracken, Featured, Status (Entwurf/Aktiv)
- Gewicht (erscheint nur wenn Produkttyp `has_weight = true`)
- Produkttyp & Marke zuweisen (Dropdowns, per Venture)
- Kategorien (Multi-Select aus Kategorie-Baum)
- Tags (Freitext, Enter-Eingabe, per Venture gescoped)
- Speichert und leitet auf `/produkte/[id]` weiter

#### Produktdetail (`/produkte/[id]`)

**Grunddaten (editierbar, Auto-Save beim Blur):**
- Name, SKU, Status (Entwurf/Aktiv/Archiviert)
- Kurzbeschreibung, Beschreibung (Textarea)
- Verkaufspreis, Vergleichspreis, Einkaufspreis
- Gewicht (nur bei has_weight)
- Featured-Toggle
- Lagerbestand-Toggle

**Aktionspreis (P1.1 ✅):**
- Aktionspreis (€) mit Datumsteuerung (sale_from / sale_until)
- Aktivitäts-Badge (✓ Aktionspreis aktiv / Inaktiv)
- Shop-Vorschau mit Streichpreis
- sale-price-scheduler Edge Function setzt täglich sync_status=pending

**SEO (P1.3 ✅):**
- Slug (editierbar, auto-generiert aus Name)
- Meta-Titel (60 Zeichen Counter)
- Meta-Beschreibung (160 Zeichen Counter)
- Google SERP-Vorschau (live)
- Open Graph Felder (OG-Titel, OG-Beschreibung)
- Canonical URL + noindex Toggle

**Bilder:**
- Upload via Klick oder Drag & Drop (Supabase Storage Bucket `product-images`)
- Speicherpfad: `{venture}/{product_id}/{timestamp}.{ext}`
- Vorschau aller Bilder, einzeln löschbar
- Reihenfolge: Erstes Bild = Hauptbild

**Varianten (nur wenn Produkttyp `has_variants = true`):**
- Varianten-Optionen anlegen (z.B. „Größe": S, M, L, XL)
- Mehrere Optionen möglich (z.B. Größe + Farbe)
- „Varianten generieren" erzeugt automatisch alle Kombinationen als Zeilen
- Pro Variante editierbar: SKU, Preis, Lagerbestand, Aktiv-Toggle
- Varianten-Daten per PATCH `/api/produkte/[id]/varianten` gespeichert

**Lagerort (nur wenn `has_inventory = true` oder Lagerbestand-Toggle aktiv):**
- Zuweisung eines Lagerorts aus der venture-eigenen, frei konfigurierbaren Lagerort-Hierarchie (`/produkte/lagerorte`, beliebige Tiefe)
- Ein Lagerort pro Produkt (nicht pro Variante), per PATCH `/api/produkte/[id]` (`location_id`) gespeichert
- Leerer Zustand zeigt „Jetzt anlegen →"-Link statt die Karte auszublenden

**Lagerbewegungen (nur wenn `has_inventory = true`):**
- Bewegungshistorie der letzten 100 Einträge (Typ, Menge, Vorher/Nachher-Bestand, Notiz, Datum)
- Neue Bewegung erfassen: Typ (Eingang/Ausgang/Korrektur/Retoure), Menge, Variante auswählen, Notiz
- Farbkodierung: Eingang grün, Ausgang rot, Korrektur blau, Retoure orange

**Tags:**
- Tags hinzufügen (Enter), entfernen (×)
- Tags werden per-venture in `product_tags` angelegt (upsert)

**Notizen:**
- Freitextfeld mit Auto-Save (1s Debounce)

**Anhänge:**
- Datei-Upload/Download/Löschen mit optionaler Beschreibung (Bucket `attachments`)

**Rechte Sidebar:**
- Status-Selector (Entwurf/Aktiv/Archiviert)
- Produkttyp, Marke, Erstellt-Datum (nur lesen)
- Steuerklassen-Selector (P1.4 ✅)
- Storefront-Sync Status + Auslöse-Button (P1.5 ✅)
- Tags-Verwaltung
- Notizen-Feld
- Anhänge-Panel
- Produkt löschen (mit Bestätigung, löscht auch Storage-Bilder)

#### Kategorien (`/produkte/kategorien`) — P1.2 ✅
- **3-stufige** Kategoriehierarchie (L1 → L2 → L3)
- Level-Badges (L1 Navy, L2 Gold, L3 Grau)
- Expand/Collapse pro Ebene
- Slug + Pfad automatisch via DB-Trigger generiert
- UI verhindert 4. Ebene (Parent-Selector zeigt nur L1+L2)
- Level-Preview beim Anlegen mit Pfad-Vorschau
- Sortierung per ▲▼ (swap sort_order)
- Bearbeiten-Modal: Name, Beschreibung, Meta-Titel (60 Zeichen), Meta-Description (160 Zeichen)
- Löschen nur möglich wenn keine Unterkategorien vorhanden

#### Lagerorte (`/produkte/lagerorte`)
- **Beliebig tiefe** Hierarchie, venture-eigen konfigurierbar (kein Level-Cap wie bei Kategorien — deckt sowohl "ein Raum, zwei Regale" als auch mehrstöckige Lagerhallen ab)
- Kein Slug/Pfad in der DB: Tiefe + Breadcrumb-Pfad werden clientseitig aus `parent_id` berechnet, nicht per DB-Trigger
- Expand/Collapse, Sortierung per ▲▼ (swap sort_order)
- Bearbeiten-Modal: Name, optionale Notiz
- Löschen nur möglich wenn keine Unterorte vorhanden
- Zuweisung auf Produktebene über die Lagerort-Karte in `/produkte/[id]` (nur sichtbar bei `has_inventory`/Lagerbestand-Toggle)

#### Produkttypen (`/einstellungen/produkttypen`)
- Produkttypen pro Venture definieren
- Flags: `has_variants` (Varianten-Tab erscheint), `has_inventory` (Lager-Tab erscheint), `has_weight` (Gewichtsfeld erscheint)
- Anlegen, umbenennen, löschen

#### Marken (`/einstellungen/marken`)
- Marken pro Venture verwalten
- Felder: Name, Slug (auto-generiert), Logo-URL
- Logo-Vorschau mit Fallback auf Initialen
- Anlegen, bearbeiten, löschen

### Datenbank-Tabellen (Produkte)

| Tabelle | Zweck |
|---|---|
| `products` | Kernprodukt-Daten inkl. `images` JSONB-Array, `location_id` (Lagerort, optional) |
| `product_types` | Typ-Definitionen pro Venture (Flags) |
| `product_brands` | Marken pro Venture |
| `product_categories` | Kategorie-Hierarchie (parent_id, level, path, slug, SEO-Felder) |
| `product_tags` | Tags pro Venture (unique per name+venture) |
| `product_variants` | Varianten-Kombinationen (SKU, Preis, Bestand) |
| `product_variant_options` | Varianten-Optionen (z.B. Größe, Farbe) |
| `inventory_movements` | Lager-Bewegungshistorie |
| `product_category_map` | Produkt ↔ Kategorie (n:m) |
| `product_tag_map` | Produkt ↔ Tag (n:m) |
| `product_locations` | Lagerort-Hierarchie pro Venture (parent_id, beliebige Tiefe, kein Slug/Level/Path — clientseitig berechnet) |
| `tax_classes` | Steuerklassen pro Venture (Standard 19%, Ermäßigt 7%, Steuerfrei 0%) |
| `tax_rates` | Steuersätze pro Klasse + Land |
| `product_sync_log` | WooCommerce Sync-Protokoll pro Produkt |

### Storage Buckets (Produkte)

| Bucket | Inhalt | Pfad |
|---|---|---|
| `product-images` | Produktbilder | `{venture}/{product_id}/{timestamp}.{ext}` |
| `attachments` | Anhänge für Produkte/Kunden/Aufträge | `{entity_type}/{entity_id}/{timestamp}_{filename}` |

### API-Routen (Produkte)

| Route | Methoden | Funktion |
|---|---|---|
| `/api/produkte` | GET, POST | Liste + Neu anlegen |
| `/api/produkte/[id]` | GET, PATCH, DELETE | Detail, Update, Löschen |
| `/api/produkte/[id]/copy` | POST | Duplizieren (neuer Name, Slug, Status=draft) |
| `/api/produkte/[id]/varianten` | POST | Varianten-Optionen + Kombinationen upserten |
| `/api/produkte/[id]/lager` | GET, POST | Lagerbewegungen lesen + erfassen |
| `/api/produkte/[id]/bilder` | POST, PATCH, DELETE | Bild hochladen, sortieren, löschen |
| `/api/produkt-typen` | GET, POST | Produkttypen |
| `/api/produkt-typen/[id]` | PATCH, DELETE | Produkttyp bearbeiten/löschen |
| `/api/produkt-lagerorte` | GET, POST | Lagerorte |
| `/api/produkt-lagerorte/[id]` | PATCH, DELETE | Lagerort bearbeiten/löschen (blockiert bei Unterorten) |
| `/api/produkt-marken` | GET, POST | Marken |
| `/api/produkt-marken/[id]` | PATCH, DELETE | Marke bearbeiten/löschen |
| `/api/produkt-kategorien` | GET, POST | Kategorien |
| `/api/produkt-kategorien/[id]` | PATCH, DELETE | Kategorie bearbeiten/löschen |
| `/api/produkt-tags` | GET, POST | Tags (upsert) |
| `/api/steuerklassen` | GET, POST | Steuerklassen pro Venture |
| `/api/steuerklassen/[id]` | PATCH, DELETE | Steuerklasse bearbeiten/löschen |
| `/api/produkte/sync-log` | GET, POST | Sync-Log lesen, Re-Trigger |

### Was noch fehlt / nicht implementiert

- [x] **WooCommerce-Sync** — Produkte aus/in Blazed Outfitters / Brandary Shop synchronisieren ← P1.5 ✅
- [ ] **Bestandsalarm** — Benachrichtigung wenn Lagerbestand unter Minimum fällt
- [ ] **Produktbilder neu sortieren** — Drag & Drop Reihenfolge in der UI
- [ ] **Bulk-Aktionen** — Mehrere Produkte gleichzeitig archivieren/löschen/exportieren
- [ ] **CSV/Excel Export** — Produktliste exportieren
- [ ] **Produkt-Aktivitätslog** — Änderungshistorie analog zu Aufträgen

### Env Vars (Vercel + .env.local)
```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
RESEND_API_KEY
NEXT_PUBLIC_SITE_URL
NEXT_PUBLIC_TURNSTILE_SITE_KEY
NEXT_PUBLIC_BOOKING_URL
TURNSTILE_SECRET_KEY
STRIPE_SECRET_KEY
STRIPE_WEBHOOK_SECRET
ONLINE_FIRST_LEGAL_APPROVED
SERPER_API_KEY
ANTHROPIC_API_KEY
VOYAGE_API_KEY
ELEVENLABS_API_KEY
```

---

## Offene Punkte (Phase 1)

- [ ] `supabase/migrations/product_locations.sql` in Supabase ausfuehren (neue `product_locations`-Tabelle + `products.location_id` fuer die Lagerort-Verwaltung unter `/produkte/lagerorte`)
- [ ] `supabase/migrations/lead_customer_tags.sql` und `supabase/migrations/reporting.sql` in Supabase ausfuehren, danach Edge Function `reporting-query` deployen (`supabase functions deploy reporting-query`)
- [ ] `supabase/migrations/outreach_templates.sql` in Supabase ausfuehren
- [ ] `supabase/migrations/tasks.sql` in Supabase ausfuehren, falls noch nicht geschehen (Code ist bereits in `main` gemergt — Commit `8d9303d` — die Migration selbst wurde in diesem Dokument aber noch nicht als ausgefuehrt bestaetigt)
- [x] **A3-01:** `supabase/migrations/20261130_task_ai_automation.sql` in Supabase ausgefuehrt; Live-Schema und Audit-Write verifiziert
- [ ] `supabase/migrations/tasks_pipeline_status.sql` in Supabase ausfuehren (erweitert `tasks.status` CHECK-Constraint auf `open`/`in_progress`/`done` für die neue Pipeline-Ansicht unter `/aufgaben` — setzt voraus, dass `tasks.sql` bereits gelaufen ist)
- [ ] `supabase/migrations/tasks_sort_order.sql` in Supabase ausfuehren (neue `sort_order`-Spalte für Drag-and-Drop-Reihenfolge in Liste und Pipeline unter `/aufgaben` — setzt `tasks_pipeline_status.sql` voraus)
- [ ] **KRITISCH:** geleaktes Supabase-DB-Passwort rotieren und Git-Historie bereinigen (siehe `SECURITY.md`)
- [ ] `sales_funnel.sql` in Supabase ausfuehren und aktualisierte Edge Functions deployen
- [ ] Stripe/Turnstile/Booking-Variablen konfigurieren und Webhook registrieren
- [ ] Deutsche B2B-Vertrags-, Datenschutz- und Trackingtexte juristisch pruefen; erst danach `ONLINE_FIRST_LEGAL_APPROVED=true`
- [ ] Entity-level Venture-Checks fuer dynamische interne API-IDs vor breiter Teamfreigabe ergaenzen
- [ ] pgvector Extension aktivieren (Supabase Dashboard → Extensions → vector)
- [ ] `worknest` zum `venture` Enum hinzufügen (aktuell nicht in DB)
- [ ] Vercel-URL in dieses Dokument eintragen sobald bekannt
- [ ] `supabase/migrations/jarvis_pending_actions.sql` in Supabase ausfuehren (Jarvis-Bestätigungs-Gate für kundenwirksame Aktionen)
- [ ] `supabase/migrations/jarvis_memory.sql` in Supabase ausfuehren (aktiviert dabei erstmalig die `pgvector`-Extension — bisher offener Punkt, wird durch diese Migration miterledigt)
- [ ] `supabase/migrations/jarvis_autonomy.sql` in Supabase ausfuehren (`sop_definitions` + `jarvis_autonomous_actions`)
- [ ] `VOYAGE_API_KEY` beschaffen (voyageai.com) und in `.env.local` + Vercel setzen (fuer Jarvis-Gedächtnis-Embeddings)
- [ ] Edge Function `jarvis-autonomous-check` deployen (`supabase functions deploy jarvis-autonomous-check`), `ANTHROPIC_API_KEY`/`RESEND_API_KEY` als Function-Secrets sicherstellen
- [ ] pg_cron fuer `jarvis-autonomous-check` anlegen — SQL-Vorlage steht als Kommentar am Ende von `supabase/migrations/jarvis_autonomy.sql`
- [ ] Autonomie bleibt bis auf Weiteres bewusst AUS (`system_config.jarvis_autonomy_enabled` fehlt = false). Erst nach Pruefung mehrerer Tage im Shadow-Modus (`/jarvis/aktionen` beobachten) und ggf. Anlegen erster `sop_definitions`-Eintraege gezielt aktivieren

## Venture-spezifische Navigation (Itaba)

Aktuell werden für `venture === "itaba"` einzelne Sidebar-Einträge per `&& venture !== "itaba"` ausgeblendet
(KI-Drafts, Sync-Log, Team, Zahlungsmodelle). Das ist ein pragmatischer Quickfix.

**TODO — Richtiges Konzept erarbeiten:** Venture-Profile mit expliziter Feature-Liste (welche Seiten/Module
sind sichtbar/versteckt), konfigurierbar ohne Code-Änderung. Ansätze: `system_config` pro Venture mit
`hidden_nav_items`, oder eine dedizierte `venture_features`-Tabelle. Bis dahin kein weiteres Hardcoding.

---

## Nächste Phase (Phase 2 / Phase 3)

- [ ] Schritt 3 — Operations Agent MVP (Brandary): Druckaufträge, Material, Rechnungs-Generierung → Google Drive
- [ ] Telegram-Interface als Founder-Notification-Layer
- [ ] pgvector: Leads semantisch suchen / matchen

---

## Architektur-Prinzipien

1. **Supabase ist die einzige Wahrheit.** Alle Ventures schreiben in dieselbe DB. Kein Daten-Silo pro Venture.
2. **Supabase Edge Functions sind der Orchestrator.** Claude analysiert und entscheidet, Edge Functions führen aus.
3. **Dashboard (Vercel) ist das Founder-Interface.** Next.js App, deployt via GitHub → Vercel.
4. **Haiku für Speed, Sonnet für Qualität.** Jede Automation hat eine klare Modell-Zuweisung.
5. **Phase 1 hat Priorität.** Neue Features für Phase 2/3 erst wenn Phase 1 stabil läuft.

---

## Wie diese Datei benutzen

- **Session-Start:** Offene Punkte lesen, Status einschätzen
- **Nach jedem abgeschlossenen Schritt:** Checkbox abhaken, ggf. neue Unteraufgaben ergänzen
- **Bei Architektur-Entscheidungen:** Prinzipien prüfen
- **Neue Ventures aktivieren:** Tabelle oben aktualisieren, `venture` Enum in DB erweitern

---

*Zuletzt aktualisiert: 2026-05-26 — Online-First Sales Funnel, Checkout-Integration und Security-Hardening im Branch `codex/automated-sales-platform`; Deployment-Schritte siehe `docs/ONLINE_FIRST_SALES.md` und `SECURITY.md`.*
