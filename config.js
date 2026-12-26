// ============================================================================
// config.js — Jednolita konfiguracja aplikacji (Tryb Demo / Tryb Live)
// ============================================================================
// Prowadzący wdrażający własne badanie na sali edytuje wyłącznie ten plik:
//   1. Zmień `mode` na `'live'`
//   2. Wklej swój adres Web App z Google Apps Script do `apiUrl`
//   3. Opcjonalnie dostosuj nazwy grup, parametry Flankera lub `liveMenuStages`
// ============================================================================

export const CONFIG = {
  // 'demo' = w pełni symulowane dane lokalne + ekran rozwidlenia + zakładka Metodologia (domyślny)
  // 'live' = ścisły tryb ślepy dla sali badawczej (wymaga ustawienia apiUrl)
  mode: 'demo',

  // Link Web App Google Apps Script (.../exec) używany w trybie 'live'
  apiUrl: '',

  // Identyfikator sesji dla trybu 'live' (null = bieżąca data lokalna YYYY-MM-DD)
  sessionId: null,

  // Domyślna sesja główna w trybie 'demo' (zgodna z data/demo-data.json),
  // dzięki czemu nowy wpis odwiedzającego dopisuje się do wykresów głównej próby
  demoSessionId: '2026-12-09',

  // Tytuł nagłówków w głównym repozytorium (Blind Runner używa osobnego, neutralnego tytułu)
  studyTitle: 'Stymulanty a funkcje poznawcze',

  // Adresy wdrożeniowe B++ dla Kreatora Sesji Live
  blindRunnerUrl: 'https://pomiar-poznawczy.pages.dev/uwaga/v2/',
  sheetTemplateCopyUrl: 'https://docs.google.com/spreadsheets/d/14MLuono7_JqsfoJlmqEnSrPRY4soC9F5rvU93wH19dw/copy',
  feedbackFormUrl: 'https://forms.gle/u5rdB97vwg2FbgnL8',

  // Które przyciski pokazać studentowi na gołym adresie '/' w trybie 'live':
  // ['t0', 't1'] (domyślne neutralne menu) lub ['t1'] (np. po przerwie na kawę)
  liveMenuStages: ['t0', 't1'],

  // Grupy eksperymentalne (pierwsza z `isStimulant: true` otrzymuje pytania o działanie kawy)
  groups: [
    { key: 'Kawa', label: 'Kawa', color: '#854d0e', isStimulant: true, nonRandomized: false },
    { key: 'Woda', label: 'Woda', color: '#2563eb', isStimulant: false, nonRandomized: false },
    { key: 'Bez napoju', label: 'Bez napoju', color: '#64748b', isStimulant: false, nonRandomized: true }
  ],

  coffeeFreqOptions: [
    'Codziennie',
    'Kilka razy w tygodniu',
    'Rzadko lub wcale'
  ],

  cueOptions: [
    'Mniejsza senność / większe pobudzenie',
    'Lepsze skupienie',
    'Szybsze bicie serca / lekkie drżenie',
    'Poprawa nastroju',
    'Nie czuję żadnego działania'
  ],

  noEffectCue: 'Nie czuję żadnego działania',

  // Parametry zadania uwagi selektywnej Flankera (Eriksen & Eriksen, 1974)
  flanker: {
    fixationMs: 250,
    isiMs: 100,
    maxRtMs: 1500,
    minValidTrialRtMs: 120,
    mainDurationMs: 45000,       // czas testu właściwego (w trybie live zawsze 45 s)
    demoQuickDurationMs: 15000,  // skrócony podgląd dostępny wyłącznie w trybie demo
    practiceTrials: 12,          // 6 zgodnych + 6 niezgodnych (zbalansowane)
    practiceMinCorrectTotal: 9,  // >= 75% poprawnych ogółem (9/12)
    practiceMinCorrectIncong: 4, // >= 4/6 poprawnych w próbach niezgodnych
    practiceMaxAttempts: 3       // maks. 3 podejścia; potem zapis flagi practice_passed: false
  },

  // Kryteria automatycznego filtra jakości Flankera i ostrzeżeń Dashboardu
  quality: {
    minAccPct: 60,
    minAnswered: 15,
    minMedianRtMs: 180,
    maxRecommendedElapsedMin: 30
  },

  // Metadane publikacyjne
  author: 'Michał Wijas',
  repoUrl: 'https://github.com/michal-wijas/test-poznawczy'
};
