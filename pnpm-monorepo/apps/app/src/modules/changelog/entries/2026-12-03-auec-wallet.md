---
key: 2026-12-03-auec-wallet
date: 2026-12-03
title: aUEC Wallet
kind: Neu
apps:
  - auec-wallet
  - log-analyzer
tracked: true
requires_permission:
  resource: remoteControlProgram
  action: use
---

Das neue [aUEC Wallet](/app/auec-wallet) zeigt dir, wie sich dein Kontostand in Star Citizen entwickelt.

- Ein Diagramm zeigt den Verlauf deines Kontostands. Du kannst einen Zeitraum auswählen oder im Diagramm einen Bereich markieren, um hineinzuzoomen.
- Für den gewählten Zeitraum siehst du deine Einnahmen, Ausgaben und deinen Gewinn, jeweils im Vergleich zum Zeitraum davor.
- Du kannst zwischen LIVE und PTU umschalten.
- Im Diagramm erkennst du, wann ein neuer Patch erschienen ist.
- Unter dem Diagramm findest du alle Einträge aus deinen Game Logs, bei denen es um aUEC geht, zum Beispiel Einkäufe, Belohnungen und Strafen.

[![](../assets/2026-12-03-auec-wallet.png)](../assets/2026-12-03-auec-wallet.png)

Deinen Kontostand überträgt der Desktop Companion, während du spielst. Den Desktop Companion gibt es allerdings noch nicht für alle.

Andere sehen dein aUEC Wallet nur, wenn du ihnen deinen „Kontostand“ freigibst. Für Daten, die älter als 8 Stunden sind, brauchen sie zusätzlich eine Verlaufsfreigabe. Die Einträge aus deinen Game Logs sehen sie nur, wenn du auch die „Game Logs“ freigibst. Deine Freigaben verwaltest du unter [Freigaben](sharing-popover:grants).

Außerdem erkennt SAM jetzt weitere Einträge in den Game Logs, zum Beispiel Antworten von Shops, Betankungen, Raffinerieaufträge und Schiff-Claims. Du findest sie in der Kategorie „Handel“, auch im Log Analyzer. Damit sie hochgeladen werden und in deinem aUEC Wallet erscheinen, schalte sie unter [Runtimes › Browser](sharing-popover:runtimes/browser) ein.
