// ============================================================================
// config.js — Neutralna konfiguracja formularza zajęciowego (v2)
// ============================================================================
export const CONFIG = {
  mode: 'live',
  studyTitle: 'Zadanie uwagi wzrokowej',
  sessionId: null,
  liveMenuStages: ['t0', 't1'],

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

  flanker: {
    fixationMs: 250,
    isiMs: 100,
    maxRtMs: 1500,
    minValidTrialRtMs: 120,
    mainDurationMs: 45000,
    practiceTrials: 12,
    practiceMinCorrectTotal: 9,
    practiceMinCorrectIncong: 4,
    practiceMaxAttempts: 3
  },

  quality: {
    minAccPct: 60,
    minAnswered: 15,
    minMedianRtMs: 180,
    maxRecommendedElapsedMin: 30
  },

  // Opcjonalny adres kontaktu technicznego (wyłącznie sprawy działania strony, nie danych z ankiety)
  privacyContactEmail: '__BLIND_PRIVACY_EMAIL__'
};
