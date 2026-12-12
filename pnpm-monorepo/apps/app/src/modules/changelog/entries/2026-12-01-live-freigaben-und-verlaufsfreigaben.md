---
key: 2026-12-01-live-freigaben-und-verlaufsfreigaben
date: 2026-12-01
title: Live-Freigaben und Verlaufsfreigaben
kind: Änderung
apps:
  - log-analyzer
tracked: true
requires_permission:
  resource: remoteControlProgram
  action: use
---

Im Remote Control Program gibt es jetzt zwei Arten von Freigaben:

- **Live-Freigaben** gelten für deine Daten der letzten 8 Stunden, auf Wunsch nur für eine bestimmte Zeit.
- **Verlaufsfreigaben** gelten für alle älteren Daten, auch für die von vor der Freigabe, bis du sie widerrufst. Sie zeigen nur Daten, die hochgeladen wurden, während eine Runtime lief. Ältere Game Logs kannst du nachträglich hochladen, Vitalwerte, Schiffsstatus und Kontostand nicht.

[![](../assets/2026-12-01-grants.png)](../assets/2026-12-01-grants.png)

Ohne Verlaufsfreigabe sieht niemand außer dir deine Daten, die älter als 8 Stunden sind. Bisher konnten alle mit der Berechtigung für den Log Analyzer deine älteren Einträge sehen.

Alle bisherigen Freigaben wurden widerrufen. Erstelle unter [Freigaben](sharing-popover:grants) neue, wenn andere deine Daten weiterhin sehen sollen.
