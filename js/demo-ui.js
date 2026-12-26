// ============================================================================
// js/demo-ui.js — Elementy interfejsu ładowane WYŁĄCZNIE w trybie Demo
// (dynamiczny import wyłącznie gdy CONFIG.mode !== 'live' — 0 KB w trybie Live)
// ============================================================================
import { parseK5bCode } from './stats.js';
import { getK5bIconLabel } from './icons.js';

export const DEMO_DASHBOARD_META = Object.freeze({
  heading: 'Wyniki eksperymentu (Demo — dane symulowane)',
  summaryBanner: '[UWAGA: TRYB DEMO — DANE SYMULOWANE, NIE WYSYŁAJ JAKO RAPORT Z ZAJĘĆ]',
  summaryModeLabel: 'Demo (dane symulowane)',
  summaryFooterNote: 'Tryb Demo: to podgląd raportu technicznego na danych symulowanych (nie pochodzą od realnych uczestników). W trybie Live raport techniczny pomaga zgłaszać ewentualne zgrzyty konfiguracyjne bez wyników psychologicznych.'
});

export function renderDemoBar({ mountEl, currentEtap, storage }) {
  if (!mountEl) return;
  mountEl.innerHTML = `
    <div class="demo-bar">
      <div class="demo-bar-left">
        <span class="demo-badge">Demo</span>
        <span>Pasek Demo (niewidoczny na sali) · dane symulowane</span>
      </div>
      <nav class="demo-bar-nav" aria-label="Nawigacja demo">
        <a href="./" class="demo-link ${!currentEtap ? 'active' : ''}">Start</a>
        <a href="?etap=wyniki" class="demo-link ${currentEtap === 'wyniki' ? 'active' : ''}">Panel wyników</a>
        <a href="?etap=kreator" class="demo-link ${currentEtap === 'kreator' ? 'active' : ''}">Kreator Live (QR)</a>
        <a href="?etap=metodologia" class="demo-link ${currentEtap === 'metodologia' ? 'active' : ''}">Metodologia i PDF</a>
        <button id="btn-reset-demo" type="button" class="demo-link reset">Resetuj dane demo</button>
      </nav>
    </div>
  `;

  const resetBtn = document.getElementById('btn-reset-demo');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      storage.resetDemoData();
      window.location.href = './';
    });
  }
}

export function renderDemoForkLanding({ app, config }) {
  app.innerHTML = `
    <div class="wrap wide">
      <div class="fork-hero">
        <h1>Stymulanty a funkcje poznawcze</h1>
        <p class="sub">
          Interaktywne narzędzie dydaktyczno-eksperymentalne (zadanie Flankera + pomiar T0/T1 + panel wyników na żywo).<br>
          Wybierz ścieżkę, w której chcesz przetestować aplikację:
        </p>
      </div>

      <div class="fork-grid">
        <div class="fork-card accent">
          <div>
            <span class="fork-tag">Ścieżka 1 · Pełne doświadczenie</span>
            <h2>Przejdź jak uczestnik (bez spoilera)</h2>
            <p class="sub">Biała karta pokazuje dokładnie widok studenta na sali (bez spoilera); zewnętrzny panel Demo pod spodem pozwala przyspieszyć 15-minutową przerwę i na końcu odkryć ujawnienie procedury.</p>
            <ul class="fork-list">
              <li>Pomiar bazowy T0 z niebiograficznym kodem <strong>K5b</strong> (3 ikony + liczba 1–99)</li>
              <li>Przycisk <strong>„Symuluj upływ 15 min”</strong> (realistyczny odstęp T0→T1)</li>
              <li>Zadanie <strong>Flankera</strong> (12 prób treningowych z bramką + szybki test 15 s lub 45 s)</li>
              <li>Skale końcowe T1, <strong>debriefing</strong> i Twój własny wynik w panelu wyników</li>
            </ul>
          </div>
          <div class="fork-actions">
            <a href="?etap=t0" class="btn">Rozpocznij jako uczestnik (Część 1) →</a>
          </div>
        </div>

        <div class="fork-card">
          <div>
            <span class="fork-tag research">Ścieżka 2 · Dla badaczy i prowadzących</span>
            <h2>Tryb badacza / Podgląd wyników</h2>
            <p class="sub">Natychmiastowy dostęp do w pełni symulowanych wyników (nie pochodzą od realnych uczestników), narzędzi jakości danych i dokumentacji wdrożeniowej.</p>
            <ul class="fork-list">
              <li>Odblokowany <strong>panel wyników</strong> (stopniowe odsłanianie wykresów 1 → 2 → 3)</li>
              <li>Przełącznik <strong>filtra jakości Flankera</strong> (6 przypadków brzegowych), spójna próba i filtr sesji</li>
              <li>Szybki podgląd Flankera z możliwością pominięcia treningu</li>
              <li>Zakładka <strong>Metodologia i Field Post-Mortem</strong> + przewodnik PDF (2 str. A4)</li>
            </ul>
          </div>
          <div class="fork-actions">
            <a href="?etap=wyniki" class="btn secondary">Otwórz panel wyników</a>
            <a href="?etap=kreator" class="opt-btn">Kreator Sesji Live (linki i lokalne QR)</a>
            <a href="?etap=t1&podglad=badacz" class="opt-btn">Szybki podgląd zadania Flankera</a>
            <a href="?etap=metodologia" class="opt-btn">Metodologia, wnioski z wdrożenia i PDF</a>
          </div>
        </div>
      </div>

      <p class="small-note text-center mt-16" id="fork-footer-note"></p>
    </div>
  `;
  const footerNote = document.getElementById('fork-footer-note');
  if (footerNote) {
    footerNote.textContent =
      `Autor: ${config.author} · Licencja: MIT (kod) + CC BY 4.0 (dokumentacja) · Tryb Demo używa wyłącznie w pełni symulowanych danych (nie pochodzą od realnych uczestników).`;
  }
}

export function mountDemoT0Panel({ wrapEl, clientId, storage, onNavigate }) {
  if (!wrapEl) return;
  const panel = document.createElement('div');
  panel.className = 'demo-stage-panel';

  const tag = document.createElement('div');
  tag.className = 'demo-stage-tag';
  tag.textContent = 'Tryb Demo · poza widokiem uczestnika';

  const desc = document.createElement('p');
  desc.className = 'demo-stage-desc';
  desc.textContent = 'Na tym ekranie kończy się Część 1 dla studenta na sali (następuje 15–20 min przerwy). Kliknij poniżej, aby zasymulować upływ 15 minut i przejść do Części 2.';

  const btn = document.createElement('button');
  btn.id = 'btn-sim-15m';
  btn.type = 'button';
  btn.className = 'btn';
  btn.textContent = 'Symuluj upływ 15 min i przejdź do Części 2 →';
  btn.addEventListener('click', () => {
    storage.shiftDemoT0Timestamp(clientId, 15);
    onNavigate(`?etap=t1&tryb=uczestnik&cid=${encodeURIComponent(clientId)}`);
  });

  panel.appendChild(tag);
  panel.appendChild(desc);
  panel.appendChild(btn);
  wrapEl.appendChild(panel);
}

export function mountDemoT1Quickfill({ slotEl, rememberedCode, rememberedGroup, onQuickfill }) {
  if (!slotEl || !rememberedCode) return;
  const parsed = parseK5bCode(rememberedCode);
  if (!parsed) return;

  const box = document.createElement('div');
  box.className = 'sgic-quickfill';

  const info = document.createElement('span');
  const humanIcons = parsed.icons.map(getK5bIconLabel).join(' → ');
  info.textContent = `Przypomnienie z cz. 1 (Demo): ${humanIcons} · liczba ${parsed.num}` +
    (rememberedGroup ? ` · grupa ${rememberedGroup}` : '');

  const btn = document.createElement('button');
  btn.id = 'btn-quickfill-k5b';
  btn.type = 'button';
  btn.className = 'btn-sm';
  btn.textContent = 'Uzupełnij kod z cz. 1';
  btn.addEventListener('click', () => onQuickfill(parsed, rememberedGroup));

  box.appendChild(info);
  box.appendChild(btn);
  slotEl.replaceChildren(box);
}

export function mountDemoT1EndPanel({ wrapEl, allowSkipPractice, onNavigate }) {
  if (!wrapEl) return;
  const panel = document.createElement('div');
  panel.id = 'demo-end-panel';
  panel.className = 'demo-stage-panel';

  const renderDebrief = (tagText) => {
    panel.replaceChildren();

    const tag = document.createElement('div');
    tag.className = 'demo-stage-tag';
    tag.textContent = tagText;

    const p1 = document.createElement('p');
    p1.className = 'mb-8';
    p1.innerHTML = 'W tym eksperymencie dydaktycznym kawa podawana grupie „Kawa” jest w rzeczywistości <strong>kawą bezkofeinową (placebo)</strong>. Demonstracja zestawia wpływ <strong>manipulacji oczekiwaniami</strong> (subiektywne poczucie pobudzenia i samoocena sprawności) z <strong>behawioralnym wykonaniem zmodyfikowanego zadania Flankera</strong>.';

    const p2 = document.createElement('p');
    p2.className = 'demo-stage-desc';
    p2.textContent = 'Twój wynik został dopisany lokalnie do przykładowej sesji Demo — możesz go teraz zobaczyć na wykresach grupowych.';

    const grid = document.createElement('div');
    grid.className = 'opt-grid gap-8';

    const btnDash = document.createElement('button');
    btnDash.id = 'btn-go-dash';
    btnDash.type = 'button';
    btnDash.className = 'btn';
    btnDash.textContent = 'Otwórz panel wyników (z Twoim wynikiem) →';
    btnDash.addEventListener('click', () => onNavigate('?etap=wyniki'));

    const btnMethod = document.createElement('button');
    btnMethod.id = 'btn-go-method';
    btnMethod.type = 'button';
    btnMethod.className = 'btn outline';
    btnMethod.textContent = 'Metodologia i omówienie badania';
    btnMethod.addEventListener('click', () => onNavigate('?etap=metodologia'));

    grid.appendChild(btnDash);
    grid.appendChild(btnMethod);
    panel.appendChild(tag);
    panel.appendChild(p1);
    panel.appendChild(p2);
    panel.appendChild(grid);
  };

  if (allowSkipPractice) {
    renderDebrief('Tryb Demo · podgląd badacza');
  } else {
    const tag = document.createElement('div');
    tag.className = 'demo-stage-tag';
    tag.textContent = 'Tryb Demo · poza widokiem uczestnika';

    const desc = document.createElement('p');
    desc.className = 'demo-stage-desc';
    desc.textContent = 'Dokładnie na tym ekranie kończy badanie student na sali — bez ujawniania celu ćwiczenia ani dostępu do wyników grupy.';

    const revealBtn = document.createElement('button');
    revealBtn.id = 'btn-reveal-debrief';
    revealBtn.type = 'button';
    revealBtn.className = 'btn secondary';
    revealBtn.textContent = 'Wyjdź z roli uczestnika: odkryj omówienie i swój wynik →';
    revealBtn.addEventListener('click', () => {
      renderDebrief('Tryb Demo · ujawnienie procedury');
      panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    panel.appendChild(tag);
    panel.appendChild(desc);
    panel.appendChild(revealBtn);
  }

  wrapEl.appendChild(panel);
}
