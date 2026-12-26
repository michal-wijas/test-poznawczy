// ============================================================================
// js/icons.js — 16 jednolitych ikon inline SVG dla kodu K5b (siatka 4x4)
// Renderowane wyłącznie przez DOM / createElementNS (zgodne ze ścisłym CSP).
// ============================================================================
import { K5B_ICON_CODES, formatK5bCode, parseK5bNumber } from './stats.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export const K5B_ICON_DEFS = Object.freeze([
  {
    code: 'KOT',
    label: 'Kot',
    shapes: [
      ['path', { d: 'M5 10L4 4l5 3h6l5-3-1 6c1 2 1 5-1 7-2 2-4 3-6 3s-4-1-6-3c-2-2-2-5-1-7z' }],
      ['circle', { cx: '9.5', cy: '13', r: '0.8' }],
      ['circle', { cx: '14.5', cy: '13', r: '0.8' }],
      ['path', { d: 'M10.5 16l1.5 1 1.5-1' }]
    ]
  },
  {
    code: 'RAK',
    label: 'Rakieta',
    shapes: [
      ['path', { d: 'M12 2c3.5 2.5 5 6.5 5 11l-5 3-5-3c0-4.5 1.5-8.5 5-11z' }],
      ['circle', { cx: '12', cy: '9.5', r: '1.8' }],
      ['path', { d: 'M7 13l-3 3 3 1M17 13l3 3-3 1M10 18l2 4 2-4' }]
    ]
  },
  {
    code: 'KLU',
    label: 'Klucz',
    shapes: [
      ['circle', { cx: '8', cy: '12', r: '4' }],
      ['path', { d: 'M12 12h9M18 12v3M21 12v2.5' }]
    ]
  },
  {
    code: 'SLN',
    label: 'Słońce',
    shapes: [
      ['circle', { cx: '12', cy: '12', r: '4' }],
      ['path', { d: 'M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1' }]
    ]
  },
  {
    code: 'ROW',
    label: 'Rower',
    shapes: [
      ['circle', { cx: '6', cy: '16.5', r: '3.5' }],
      ['circle', { cx: '18', cy: '16.5', r: '3.5' }],
      ['path', { d: 'M6 16.5l4.5-7h4.5l3 7M10.5 9.5L13 16.5H6M14 6.5h3M9 7.5h2.5' }]
    ]
  },
  {
    code: 'SOW',
    label: 'Sowa',
    shapes: [
      ['path', { d: 'M6 7c0-2 2-3 6-3s6 1 6 3v7c0 3.5-2.5 6-6 6s-6-2.5-6-6V7z' }],
      ['circle', { cx: '9.5', cy: '10', r: '1.8' }],
      ['circle', { cx: '14.5', cy: '10', r: '1.8' }],
      ['path', { d: 'M11 13l1 1.5 1-1.5M6 6L4.5 4M18 6l1.5-2' }]
    ]
  },
  {
    code: 'GOR',
    label: 'Góry',
    shapes: [
      ['path', { d: 'M2 19l6.5-11 4 6.5 3-4.5L22 19H2z' }],
      ['path', { d: 'M6.8 11l1.7 1.3 1.7-1.3' }]
    ]
  },
  {
    code: 'GIT',
    label: 'Gitara',
    shapes: [
      ['path', { d: 'M14 10l5.5-5.5M18 3l3 3' }],
      ['path', { d: 'M12.5 8.5c-1.8-.5-3.5.3-4.3 1.8-.6 1-.3 2-1.2 2.9-.9.9-2.2.8-3.1 1.7-1.5 1.5-1.5 4 0 5.5s4 1.5 5.5 0c.9-.9.8-2.2 1.7-3.1.9-.9 1.9-.6 2.9-1.2 1.5-.8 2.3-2.5 1.8-4.3z' }],
      ['circle', { cx: '9.5', cy: '14.5', r: '1.3' }]
    ]
  },
  {
    code: 'PAR',
    label: 'Parasol',
    shapes: [
      ['path', { d: 'M3 12a9 9 0 0 1 18 0H3z' }],
      ['path', { d: 'M12 3v15.5a2 2 0 0 1-4 0' }]
    ]
  },
  {
    code: 'PAL',
    label: 'Palma',
    shapes: [
      ['path', { d: 'M12 21c0-5 1-9 2-12' }],
      ['path', { d: 'M14 9c-2.5-2.5-6.5-2.5-9 0M14 9c-1.5-3.5-4.5-5-8-4.5M14 9c2.5-2.5 6.5-2.5 8 1M14 9c1.5-3.5 4.5-4.5 7-3.5M8 21h9' }]
    ]
  },
  {
    code: 'ZOL',
    label: 'Żółw',
    shapes: [
      ['path', { d: 'M4 15a7 7 0 0 1 14 0H4z' }],
      ['path', { d: 'M18 13.5h2.5a1.5 1.5 0 0 1 0 3H18M7 15v3.5M15 15v3.5M4 15l-1.5 1M8 10.5l3 1.5 3-1.5' }]
    ]
  },
  {
    code: 'LOD',
    label: 'Łódka',
    shapes: [
      ['path', { d: 'M12 3v12M12 4l6.5 9H12M12 6l-5 7h5' }],
      ['path', { d: 'M3 16h18l-2 4H5l-2-4z' }]
    ]
  },
  {
    code: 'ZEG',
    label: 'Zegar',
    shapes: [
      ['circle', { cx: '12', cy: '12', r: '8.5' }],
      ['path', { d: 'M12 7v5l3.5 2' }]
    ]
  },
  {
    code: 'KRN',
    label: 'Korona',
    shapes: [
      ['path', { d: 'M3 18l1.5-10 4.5 4 3-6 3 6 4.5-4L21 18H3z' }],
      ['path', { d: 'M4 20h16' }]
    ]
  },
  {
    code: 'BAL',
    label: 'Balon',
    shapes: [
      ['path', { d: 'M12 2.5c-4 0-6.5 3-6.5 6.8 0 3.7 3 6.5 6.5 7.7 3.5-1.2 6.5-4 6.5-7.7 0-3.8-2.5-6.8-6.5-6.8z' }],
      ['path', { d: 'M11 17l1 1.5 1-1.5M12 18.5c0 1.8-1 2.2-1 3.5' }]
    ]
  },
  {
    code: 'LIS',
    label: 'Lis',
    shapes: [
      ['path', { d: 'M4 5l4 4h8l4-4-1 9-7 6-7-6-1-9z' }],
      ['circle', { cx: '9.5', cy: '12.5', r: '0.8' }],
      ['circle', { cx: '14.5', cy: '12.5', r: '0.8' }],
      ['path', { d: 'M11 16.5l1 1 1-1' }]
    ]
  }
]);

const ICON_BY_CODE = new Map(K5B_ICON_DEFS.map((d) => [d.code, d]));

export function getK5bIconLabel(code) {
  const def = ICON_BY_CODE.get(String(code || '').toUpperCase());
  return def ? def.label : String(code || '');
}

export function createK5bIconSvg(code) {
  const def = ICON_BY_CODE.get(String(code || '').toUpperCase());
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.9');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('k5b-svg');

  if (def) {
    for (const [tag, attrs] of def.shapes) {
      const el = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, v);
      }
      svg.appendChild(el);
    }
  }
  return svg;
}

/**
 * Montuje komponent wyboru niebiograficznego kodu K5b (3 z 16 ikon SVG + liczba 1–99).
 * Zwraca API: { getCode, getIcons, getNumber, setSelection, reset }.
 */
export function mountK5bPicker({
  container,
  idPrefix,
  headingText,
  initialIcons = [],
  initialNum = '',
  onChange = null
}) {
  let selectedIcons = Array.isArray(initialIcons)
    ? initialIcons.filter((c) => ICON_BY_CODE.has(c)).slice(0, 3)
    : [];
  let rawNum = initialNum !== null && initialNum !== undefined ? String(initialNum) : '';

  container.replaceChildren();

  const field = document.createElement('div');
  field.className = 'field';

  const label = document.createElement('label');
  label.className = 'q';
  label.textContent = headingText;
  field.appendChild(label);

  const step1Hint = document.createElement('div');
  step1Hint.className = 'sgic-hint k5b-step-hint';
  step1Hint.textContent = 'Krok 1: wybierz 3 różne ikony (w zapamiętanej kolejności 1 → 2 → 3):';
  field.appendChild(step1Hint);

  const grid = document.createElement('div');
  grid.className = 'k5b-grid';
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', 'Wybierz 3 różne ikony');

  const btnByCode = new Map();

  for (const code of K5B_ICON_CODES) {
    const def = ICON_BY_CODE.get(code);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'k5b-btn';
    btn.dataset.iconCode = code;
    btn.setAttribute('aria-pressed', 'false');

    const badge = document.createElement('span');
    badge.className = 'k5b-badge hidden';
    badge.setAttribute('aria-hidden', 'true');

    const lbl = document.createElement('span');
    lbl.className = 'k5b-lbl';
    lbl.textContent = def.label;

    btn.appendChild(badge);
    btn.appendChild(createK5bIconSvg(code));
    btn.appendChild(lbl);

    btn.addEventListener('click', () => {
      const idx = selectedIcons.indexOf(code);
      if (idx >= 0) {
        selectedIcons.splice(idx, 1);
      } else if (selectedIcons.length < 3) {
        selectedIcons.push(code);
      }
      syncUi();
      emitChange();
    });

    btnByCode.set(code, { btn, badge });
    grid.appendChild(btn);
  }
  field.appendChild(grid);

  const numBlock = document.createElement('div');
  numBlock.className = 'k5b-num-block';

  const numLabel = document.createElement('label');
  numLabel.className = 'sgic-hint k5b-num-label';
  numLabel.setAttribute('for', `${idPrefix}-k5b-num`);
  numLabel.textContent = 'Krok 2: wpisz ulubioną liczbę całkowitą od 1 do 99 (nie wpisuj daty urodzenia):';

  const numRow = document.createElement('div');
  numRow.className = 'k5b-num-row';

  const numInput = document.createElement('input');
  numInput.id = `${idPrefix}-k5b-num`;
  numInput.type = 'text';
  numInput.setAttribute('inputmode', 'numeric');
  numInput.setAttribute('pattern', '[0-9]*');
  numInput.maxLength = 2;
  numInput.autocomplete = 'off';
  numInput.spellcheck = false;
  numInput.placeholder = '1–99';
  numInput.className = 'k5b-num-input';
  numInput.value = rawNum;

  const preview = document.createElement('div');
  preview.className = 'k5b-preview';
  preview.setAttribute('aria-live', 'polite');

  numInput.addEventListener('input', () => {
    const digitsOnly = numInput.value.replace(/[^0-9]/g, '').slice(0, 2);
    if (numInput.value !== digitsOnly) numInput.value = digitsOnly;
    rawNum = digitsOnly;
    syncPreview();
    emitChange();
  });

  numInput.addEventListener('blur', () => {
    const parsed = parseK5bNumber(numInput.value);
    if (parsed !== null) {
      rawNum = String(parsed);
      numInput.value = rawNum;
    }
    syncPreview();
    emitChange();
  });

  numRow.appendChild(numInput);
  numRow.appendChild(preview);
  numBlock.appendChild(numLabel);
  numBlock.appendChild(numRow);
  field.appendChild(numBlock);
  container.appendChild(field);

  function syncPreview() {
    const parsedNum = parseK5bNumber(rawNum);
    const iconsText = selectedIcons.length
      ? selectedIcons.map((c, i) => `${i + 1}. ${getK5bIconLabel(c)}`).join(' · ')
      : 'nie wybrano ikon';
    const numText = parsedNum !== null ? `liczba ${parsedNum}` : 'liczba 1–99';
    preview.textContent = `Twój wybór: ${iconsText} | ${numText}`;
  }

  function syncUi() {
    const full = selectedIcons.length >= 3;
    for (const [code, refs] of btnByCode.entries()) {
      const idx = selectedIcons.indexOf(code);
      const isSelected = idx >= 0;
      refs.btn.classList.toggle('selected', isSelected);
      refs.btn.classList.toggle('dimmed', full && !isSelected);
      refs.btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      if (isSelected) {
        refs.badge.textContent = String(idx + 1);
        refs.badge.classList.remove('hidden');
      } else {
        refs.badge.textContent = '';
        refs.badge.classList.add('hidden');
      }
    }
    syncPreview();
  }

  function emitChange() {
    if (typeof onChange === 'function') {
      onChange({
        icons: [...selectedIcons],
        num: parseK5bNumber(rawNum),
        code: formatK5bCode(selectedIcons, rawNum)
      });
    }
  }

  syncUi();

  return {
    getIcons: () => [...selectedIcons],
    getNumber: () => parseK5bNumber(rawNum),
    getCode: () => formatK5bCode(selectedIcons, rawNum),
    setSelection(icons, num) {
      selectedIcons = Array.isArray(icons)
        ? icons.filter((c) => ICON_BY_CODE.has(c)).slice(0, 3)
        : [];
      const parsed = parseK5bNumber(num);
      rawNum = parsed !== null ? String(parsed) : '';
      numInput.value = rawNum;
      syncUi();
      emitChange();
    },
    reset() {
      selectedIcons = [];
      rawNum = '';
      numInput.value = '';
      syncUi();
      emitChange();
    }
  };
}
