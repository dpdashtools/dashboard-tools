// ==UserScript==
// @name         CHCPayment — Паша
// @namespace    http://tampermonkey.net
// @version      7.2
// @description  Меню настроек с 7 тумблерами. Зелёный флажок VIP и (+100) для DECLINED. Максимум за 60 дней, счётчик за 48 ч и фильтр. Мэтчинг, фиксация строк, диспуты, копирование ID, быстрый поиск.
// @updateURL    https://raw.githubusercontent.com/dpdashtools/dashboard-tools/main/dashboard-tools.user.js
// @downloadURL  https://raw.githubusercontent.com/dpdashtools/dashboard-tools/main/dashboard-tools.user.js
// @include      /https?:\/\/(.*\.)?chcpayment\.com\/.*/
// @grant        none
// @noframes
// @run-at       document-start
// ==/UserScript==

(function () {
    'use strict';
    if (window.top !== window.self) return;

    const IGNORED_MERCHANTS = ['chcmanual', 'сhcmanual', 'lion'];
    const DEFAULT_UNTRUSTED_MERCHANTS = ['casino'];
    const DEFAULT_SUPER_TRUSTED_MERCHANTS = ['galaktika'];
    const HIGHLIGHT_COLOR = '#f26d6d';
    const SUPER_TRUSTED_COLOR = '#50cd89';

    const DEFAULT_HIGHLIGHT_STYLES = {
        selectedRow:    { title: 'Фиксация строки по клику',         color: '#f1416c', alpha: 22 },
        relatedRow:     { title: 'Строки того же клиента',           color: '#b83b8a', alpha: 13 },
        freshDispute:   { title: 'Свежий диспут (< 3 мин)',          color: '#50cd89', alpha: 13 },
        systemDispute:  { title: 'Системные диспуты (Система)',      color: '#8b5cf6', alpha: 13 },
        conciergeRow:   { title: 'Заявки с меткой «Консьерж»',       color: '#2285ff', alpha: 14 },
        clipboardRow:   { title: 'Совпадение из буфера обмена',      color: '#ffa84c', alpha: 19 },
        noReceipt10m:   { title: 'Время тикета без чека > 10 мин',   color: '#f59e0b', alpha: 16 },
        highRiskRow:    { title: 'Высокий риск-балл клиента (> 100)', color: '#ef4444', alpha: 16 }
    };

    function hexToRgba(hex, alphaPct) {
        const clean = String(hex || '#888888').replace('#', '');
        const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
        const num = parseInt(full, 16) || 0;
        const r = (num >> 16) & 255;
        const g = (num >> 8) & 255;
        const b = num & 255;
        const a = Math.max(0, Math.min(100, Number(alphaPct ?? 15))) / 100;
        return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
    }

    function getHighlightStyle(key) {
        const def = DEFAULT_HIGHLIGHT_STYLES[key] || { color: '#888888', alpha: 15 };
        const custom = settings.customHighlights?.[key];
        return {
            title: def.title,
            color: custom?.color || def.color,
            alpha: custom?.alpha != null ? Number(custom.alpha) : def.alpha
        };
    }

    function applyCustomHighlightStyles() {
        let el = document.getElementById('tm-custom-highlights-css');
        if (!el) {
            el = document.createElement('style');
            el.id = 'tm-custom-highlights-css';
        }
        (document.head || document.documentElement).appendChild(el);
        const sSel = getHighlightStyle('selectedRow');
        const sRel = getHighlightStyle('relatedRow');
        const sFresh = getHighlightStyle('freshDispute');
        const sSys = getHighlightStyle('systemDispute');
        const sConc = getHighlightStyle('conciergeRow');
        const sClip = getHighlightStyle('clipboardRow');
        const sNoRcp = getHighlightStyle('noReceipt10m');
        const sRisk = getHighlightStyle('highRiskRow');

        el.textContent = `
            table tbody tr.tm-concierge > td { background-color: ${hexToRgba(sConc.color, sConc.alpha)} !important; }

            table tbody tr.tm-system-dispute:not(.tm-row-selected):not(.tm-row-related):not(.tm-row-clipboard),
            table tbody tr.tm-system-dispute:not(.tm-row-selected):not(.tm-row-related):not(.tm-row-clipboard) > td {
                background-color: ${hexToRgba(sSys.color, sSys.alpha)} !important;
                --bs-table-bg: ${hexToRgba(sSys.color, sSys.alpha)} !important;
                --bs-table-accent-bg: ${hexToRgba(sSys.color, sSys.alpha)} !important;
                border-top: 1px solid ${hexToRgba(sSys.color, Math.min(90, sSys.alpha + 25))} !important;
                border-bottom: 1px solid ${hexToRgba(sSys.color, Math.min(90, sSys.alpha + 25))} !important;
            }
            table tbody tr.tm-system-dispute:not(.tm-row-selected):not(.tm-row-related):not(.tm-row-clipboard) > td:first-child {
                box-shadow: inset 4px 0 0 ${sSys.color} !important;
            }

            table tbody tr.tm-no-receipt-10m > td:nth-child(3),
            table tbody tr.tm-no-receipt-10m > td:nth-child(3) * {
                color: ${sNoRcp.color} !important;
                font-weight: 700 !important;
            }
            table tbody tr.tm-no-receipt-10m > td:nth-child(3) {
                background-color: ${hexToRgba(sNoRcp.color, sNoRcp.alpha)} !important;
            }

            table tbody tr.tm-fresh-dispute:not(.tm-row-selected):not(.tm-row-related):not(.tm-row-clipboard) > td,
            table tbody tr.tm-my-fresh-dispute:not(.tm-row-selected):not(.tm-row-related):not(.tm-row-clipboard) > td {
                background-color: ${hexToRgba(sFresh.color, sFresh.alpha)} !important;
                border-top: 1px solid ${hexToRgba(sFresh.color, Math.min(90, sFresh.alpha + 30))} !important;
                border-bottom: 1px solid ${hexToRgba(sFresh.color, Math.min(90, sFresh.alpha + 30))} !important;
            }
            table tbody tr.tm-fresh-dispute:not(.tm-row-selected):not(.tm-row-related) > td:first-child,
            table tbody tr.tm-my-fresh-dispute:not(.tm-row-selected):not(.tm-row-related) > td:first-child {
                box-shadow: inset 4px 0 0 ${sFresh.color} !important;
            }

            table tbody tr.tm-row-selected > td {
                background-color: ${hexToRgba(sSel.color, sSel.alpha)} !important;
                border-top: 1px solid ${hexToRgba(sSel.color, Math.min(95, sSel.alpha + 40))} !important;
                border-bottom: 1px solid ${hexToRgba(sSel.color, Math.min(95, sSel.alpha + 40))} !important;
            }
            table tbody tr.tm-row-selected > td:first-child {
                box-shadow: inset 4px 0 0 ${sSel.color} !important;
            }

            table tbody tr.tm-row-related > td {
                background-color: ${hexToRgba(sRel.color, sRel.alpha)} !important;
                border-top: 1px dashed ${hexToRgba(sRel.color, Math.min(90, sRel.alpha + 35))} !important;
                border-bottom: 1px dashed ${hexToRgba(sRel.color, Math.min(90, sRel.alpha + 35))} !important;
            }
            table tbody tr.tm-row-related > td:first-child {
                box-shadow: inset 3px 0 0 ${sRel.color} !important;
            }

            table tbody tr.tm-row-clipboard:not(.tm-row-selected) > td {
                background-color: ${hexToRgba(sClip.color, sClip.alpha)} !important;
                border-top: 1px solid ${hexToRgba(sClip.color, Math.min(95, sClip.alpha + 40))} !important;
                border-bottom: 1px solid ${hexToRgba(sClip.color, Math.min(95, sClip.alpha + 40))} !important;
            }
            table tbody tr.tm-row-clipboard:not(.tm-row-selected) > td:first-child {
                box-shadow: inset 4px 0 0 ${sClip.color} !important;
            }

            table tbody tr.tm-high-risk-row:not(.tm-row-selected):not(.tm-row-clipboard) > td {
                background-color: ${hexToRgba(sRisk.color, sRisk.alpha)} !important;
                border-top: 1px solid ${hexToRgba(sRisk.color, Math.min(90, sRisk.alpha + 30))} !important;
                border-bottom: 1px solid ${hexToRgba(sRisk.color, Math.min(90, sRisk.alpha + 30))} !important;
            }
            table tbody tr.tm-high-risk-row:not(.tm-row-selected):not(.tm-row-clipboard) > td:first-child {
                box-shadow: inset 4px 0 0 ${sRisk.color} !important;
            }
        `;
    }

    function parseMerchantListOverride(rawStr, fallbackList) {
        const clean = String(rawStr || '').trim();
        if (!clean) return fallbackList;
        return clean.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    }

    const getUntrustedMerchants = () => parseMerchantListOverride(settings.untrustedMerchantsOverride, DEFAULT_UNTRUSTED_MERCHANTS);
    const getSuperTrustedMerchants = () => parseMerchantListOverride(settings.superTrustedMerchantsOverride, DEFAULT_SUPER_TRUSTED_MERCHANTS);
    const REFRESH_MS = 7000;
    const FRESH_DISPUTE_TTL_MS = 3 * 60 * 1000;
    const STORAGE_SETTINGS_KEY = 'tm_chc_settings_v1';
    const STORAGE_DISPUTES_KEY = 'tm_chc_dispute_timestamps_v2';
    const STORAGE_MY_DISPUTES_KEY = 'tm_chc_my_disputes_v1';
    const STORAGE_ONLY_DONE_KEY = 'tm_chc_tx_only_done_v1';
    const SEARCH_PARAM_KEY = 'tm_search_id';


    try { localStorage.removeItem('tm_chc_dispute_timestamps'); } catch {}

    // === НАСТРОЙКИ: 7 тумблеров, хранятся в localStorage (tm_chc_settings_v1) ===
        // === НАСТРОЙКИ: 8 тумблеров, хранятся в localStorage (tm_chc_settings_v1) ===
    const TOGGLE_DEFS = [
        { key: 'rowPinning',       title: 'Фиксация строки по клику',      desc: 'Розовое выделение строки, пурпурные строки того же клиента, его скрытые диспуты и удержание строки на её месте при обновлении.' },
        { key: 'hideIgnored',      title: 'Скрыть системных мерчантов',    desc: 'Скрывать строки с мерчантами chcmanual, сhcmanual и lion.' },
        { key: 'groupDisputes',    title: 'Группировать старые диспуты',   desc: 'Сворачивать диспуты старше 3 минут под кнопку «Показать все диспуты».' },
        { key: 'groupNoReceipt',   title: 'Группировать тикеты без чека',  desc: 'Сворачивать активные заявки без прикреплённого чека под кнопку «Показать тикеты без чека».' },
        { key: 'highlightMarkers', title: 'Подсветка маркеров',            desc: 'Слово casino (красным), сверхдоверенные мерчанты вроде galaktika (зелёным), бейдж «Консьерж» и свежие диспуты (до 3 минут).' },
        { key: 'highlightSystemDisputes', title: 'Подсветка системных диспутов', desc: 'Подсвечивает системные диспуты в таблице активных пополнений (цвет настраивается во вкладке «🎨 Подсветка»).' },
        { key: 'clickCopyId',      title: 'Копирование ID по клику',       desc: 'Клик по ID транзакции или по ссылке ID тикета копирует его в буфер обмена.' },
        { key: 'clientChecks',       title: 'Проверки клиентов',             desc: 'Зелёный флажок VIP ⚑, подсветка риск-балла > 100 в тикетах и пометка (+100) у DECLINED.' },
        { key: 'bigClientIcon',      title: 'Большая иконка клиента',        desc: 'Увеличивает иконку человечка рядом с ID клиента, чтобы по ней было проще кликать.' },
        { key: 'clipboardHighlight', title: 'Подсветка из буфера обмена',    desc: 'Подсвечивает строку (без фиксации по высоте), если в буфере скопирован ID тикета или транзакции.' },
        { key: 'safetyGuard',        title: 'Подстраховщик v2',              desc: 'Проверяет заявку при подтверждении и в окне создания диспута: определяет причину по приоритету, нужный исход и готовый черновик.' },
        { key: 'txExpandPlus',       title: 'Плюсики с транзакциями клиента', desc: 'Добавляет кнопку «+» в активных тикетах для быстрого просмотра завершённых пополнений клиента.' },
        { key: 'highlightNoReceipt10m', title: 'Подсветка тикетов без чека > 10 мин', desc: 'Подсвечивает активные заявки без прикреплённого чека, которым больше 10 минут.' },
        { key: 'compactIds',         title: 'Компактные ID в одну строку',     desc: 'Визуально обрезает длинные UUID тикетов и транзакций многоточием (…), чтобы строки таблицы не растягивались по высоте.' },
        { key: 'compactFilters', title: 'Компактная панель фильтров', desc: 'Выстраивает поиск, фильтры и кнопки в одну компактную полосу.' },
        { key: 'hotkeys',            title: 'Горячие клавиши',               desc: 'Управление строками и действиями с клавиатуры (Q/W или ↑/↓ — выбор, E — чек, A — окно принятия, X/Enter — одобрить, S — история, D — диспут, Z/R — обновить).' }
    ];

    const THEME_PRESETS = {
        default: {
            label: 'По умолчанию'
        },
        catppuccin: {
            label: 'Catppuccin Mocha',
            bgBase: '#181825',
            bgSurface: '#1e1e2e',
            bgElevated: '#262637',
            border: '#313244',
            textMain: '#cdd6f4',
            textMuted: '#a6adc8',
            primary: '#89b4fa',
            hover: '#b4befe',
            hoverAlpha: 10,
            success: '#a6e3a1',
            danger: '#f38ba8',
            warning: '#fab387'
        },
        gruvbox: {
            label: 'Gruvbox Dark',
            bgBase: '#1b1d1e',
            bgSurface: '#242627',
            bgElevated: '#2e3031',
            border: '#383a3b',
            textMain: '#dfd5be',
            textMuted: '#988f7e',
            primary: '#7daea3',
            hover: '#d8a657',
            hoverAlpha: 11,
            success: '#689d6a',
            danger: '#cc4b44',
            warning: '#d79921'
        },
        tokyonight: {
            label: 'Tokyo Night',
            bgBase: '#16161e',
            bgSurface: '#1a1b26',
            bgElevated: '#24283b',
            border: '#292e42',
            textMain: '#c0caf5',
            textMuted: '#787c99',
            primary: '#7aa2f7',
            hover: '#bb9af7',
            hoverAlpha: 11,
            success: '#73b36b',
            danger: '#e05f78',
            warning: '#d6a45c'
        },
        everforest: {
            label: 'Everforest Dark',
            bgBase: '#1e2427',
            bgSurface: '#272f33',
            bgElevated: '#30393e',
            border: '#3b464b',
            textMain: '#d3c6aa',
            textMuted: '#859289',
            primary: '#73ada6',
            hover: '#a7c080',
            hoverAlpha: 11,
            success: '#6d946c',
            danger: '#d66b6d',
            warning: '#d4946a'
        },
        purple: {
            label: 'Midnight Purple',
            bgBase: '#15131f',
            bgSurface: '#1c1929',
            bgElevated: '#262238',
            border: '#332e4a',
            textMain: '#e2dff2',
            textMuted: '#948eb3',
            primary: '#a78bfa',
            hover: '#c084fc',
            hoverAlpha: 12,
            success: '#68b893',
            danger: '#e86f8c',
            warning: '#e0a96d'
        },
        cherry: {
            label: 'Dark Cherry',
            bgBase: '#1a1216',
            bgSurface: '#23181d',
            bgElevated: '#2f2027',
            border: '#3f2b34',
            textMain: '#eddde2',
            textMuted: '#a68b94',
            primary: '#e06c88',
            hover: '#f472b6',
            hoverAlpha: 11,
            success: '#6db58e',
            danger: '#f05d73',
            warning: '#e39e68'
        },
        aqua: {
            label: 'Deep Aqua',
            bgBase: '#10191e',
            bgSurface: '#16232a',
            bgElevated: '#1f3039',
            border: '#2b414d',
            textMain: '#d8ecef',
            textMuted: '#83a3ab',
            primary: '#4cc9d6',
            hover: '#2dd4bf',
            hoverAlpha: 11,
            success: '#5eb896',
            danger: '#e36b7b',
            warning: '#dfb068'
        },
        nord: {
            label: 'Nord Frost',
            bgBase: '#242933',
            bgSurface: '#2e3440',
            bgElevated: '#3b4252',
            border: '#434c5e',
            textMain: '#eceff4',
            textMuted: '#9aa5b8',
            primary: '#88c0d0',
            hover: '#8fbcbb',
            hoverAlpha: 12,
            success: '#a3be8c',
            danger: '#bf616a',
            warning: '#ebcb8b'
        },
        espresso: {
            label: 'Espresso Cocoa',
            bgBase: '#181412',
            bgSurface: '#211c19',
            bgElevated: '#2c2521',
            border: '#3b322d',
            textMain: '#e6dcd5',
            textMuted: '#9c8e85',
            primary: '#d49a6a',
            hover: '#e5b567',
            hoverAlpha: 11,
            success: '#7da87b',
            danger: '#d96b66',
            warning: '#e0b05c'
        },
        solarized: {
            label: 'Solarized Slate',
            bgBase: '#00212b',
            bgSurface: '#073642',
            bgElevated: '#0d4352',
            border: '#195466',
            textMain: '#d3e0e3',
            textMuted: '#839496',
            primary: '#2aa198',
            hover: '#38bdf8',
            hoverAlpha: 11,
            success: '#859900',
            danger: '#dc322f',
            warning: '#b58900'
        },
        eva01: {
            label: 'EVA-01',
            bgBase: '#110d1b',
            bgSurface: '#1a1429',
            bgElevated: '#251d3a',
            border: '#3a2d59',
            textMain: '#ece8f8',
            textMuted: '#9c90bd',
            primary: '#8ce64c',
            hover: '#9eff3d',
            hoverAlpha: 13,
            success: '#6fd957',
            danger: '#f25574',
            warning: '#ff9d42'
        }
    };

    function applyCustomFont() {
        let fontEl = document.getElementById('tm-custom-font');
        const fontChoice = settings.fontFamily || 'default';
        const customTtf = settings.customTtfData || '';
        const customName = settings.customTtfName || 'TMCustomFont';

        if (fontChoice === 'default' && !customTtf) {
            if (fontEl) fontEl.remove();
            return;
        }
        if (!fontEl) {
            fontEl = document.createElement('style');
            fontEl.id = 'tm-custom-font';
            (document.head || document.documentElement).appendChild(fontEl);
        }
        const fontFace = (fontChoice === 'custom_ttf' && customTtf)
            ? `@font-face { font-family: '${customName}'; src: url('${customTtf}'); font-display: swap; }`
            : '';
        const targetFamily = fontChoice === 'custom_ttf' ? `'${customName}'` : fontChoice;
        fontEl.textContent = `
            ${fontFace}
            body, body *:not(i):not([class*="ki-"]):not([class*="ki-"] *):not([class*="fa-"]):not([class*="bi-"]):not(svg):not(path) {
                font-family: ${targetFamily}, "Inter", Helvetica, sans-serif !important;
            }
        `;
    }

    function applyInputContrastStyles(t) {
        let inpEl = document.getElementById('tm-input-contrast');
        if (!inpEl) {
            inpEl = document.createElement('style');
            inpEl.id = 'tm-input-contrast';
            (document.head || document.documentElement).appendChild(inpEl);
        }
        const isDark = settings.darkInputs !== false;
        const darkBg = t?.bgBase || '#13151c';
        const borderCol = t?.border || '#323648';
        const focusCol = t?.primary || '#3699ff';

        inpEl.textContent = `
            table td input[type="number"], table td input.form-control, table td input.form-control-solid {
                box-sizing: border-box !important;
                height: auto !important;
                line-height: 1.35 !important;
                padding: 5px 9px !important;
                border-radius: 5px !important;
                font-size: 13.5px !important;
                font-weight: 650 !important;
                text-align: left !important;
                vertical-align: middle !important;
                opacity: 1 !important;
                filter: none !important;
                box-shadow: none !important;
            }
            ${isDark ? `
            table td input, table td input[style], table td div[style*="background"] {
                background: ${darkBg} !important;
                background-color: ${darkBg} !important;
                border: 1px solid ${borderCol} !important;
                color: #f8fafc !important;
            }
            table td input:focus {
                border-color: ${focusCol} !important;
                outline: none !important;
            }
            table td input::placeholder {
                color: #f8fafc !important;
                opacity: 1 !important;
                font-weight: 650 !important;
            }` : `
            table td input, table td input[style], table td div[style*="background"] {
                background: #ffffff !important;
                background-color: #ffffff !important;
                border: 1px solid #94a3b8 !important;
                color: #0f172a !important;
            }
            table td input:focus {
                border-color: ${focusCol} !important;
                outline: none !important;
            }
            table td input::placeholder {
                color: #0f172a !important;
                opacity: 1 !important;
                font-weight: 650 !important;
            }`}
        `;
    }

    function hslToHex(h, s, l) {
        h = ((h % 360) + 360) % 360;
        s = Math.max(0, Math.min(100, s)) / 100;
        l = Math.max(0, Math.min(100, l)) / 100;
        const k = (n) => (n + h / 30) % 12;
        const a = s * Math.min(l, 1 - l);
        const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
        const toHex = (x) => Math.round(x * 255).toString(16).padStart(2, '0');
        return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
    }

    function generateHarmonicDarkTheme() {
        const rand = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
        const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

        // 10 дизайнерских комбо-архетипов с продуманным индивидуальным цветом hover
        const archetypes = [
            { base: 235, surf: 265, elev: 215, prim: 328, hov: 192, text: 45,  sat: 24 }, // Cyberpunk Indigo + Neon Pink / Cyan hover
            { base: 168, surf: 195, elev: 150, prim: 38,  hov: 156, text: 48,  sat: 22 }, // Deep Emerald + Warm Gold / Mint hover
            { base: 215, surf: 240, elev: 195, prim: 16,  hov: 205, text: 35,  sat: 23 }, // Midnight Ocean + Coral / Azure hover
            { base: 278, surf: 310, elev: 255, prim: 94,  hov: 98,  text: 55,  sat: 23 }, // Bio-Mecha Violet + Toxic Lime hover
            { base: 345, surf: 20,  elev: 330, prim: 185, hov: 342, text: 42,  sat: 20 }, // Velvet Bordeaux + Ice Cyan / Rose hover
            { base: 195, surf: 222, elev: 175, prim: 88,  hov: 176, text: 65,  sat: 21 }, // Abyssal Teal + Lime Pulse / Aqua hover
            { base: 25,  surf: 245, elev: 15,  prim: 198, hov: 36,  text: 40,  sat: 18 }, // Espresso Bronze + Cobalt / Honey hover
            { base: 250, surf: 190, elev: 270, prim: 48,  hov: 266, text: 52,  sat: 23 }, // Cosmic Violet + Amber / Lavender hover
            { base: 140, surf: 165, elev: 125, prim: 46,  hov: 138, text: 50,  sat: 20 }, // Obsidian Forest + Saffron / Jade hover
            { base: 225, surf: 205, elev: 242, prim: 285, hov: 210, text: 48,  sat: 21 }  // Slate Cobalt + Orchid / Sky hover
        ];

        const arch = pick(archetypes);
        const jitter = rand(-12, 12);
        const baseHue = arch.base + jitter;
        const surfaceHue = arch.surf + jitter;
        const elevatedHue = arch.elev + jitter;
        const primaryHue = arch.prim + rand(-10, 10);
        const hoverHue = arch.hov + rand(-10, 10);
        const textHue = arch.text + rand(-10, 10);

        const baseL = rand(8, 10);
        const s = arch.sat + rand(-3, 4);

        return {
            label: '🎲 Рандомная',
            bgBase: hslToHex(baseHue, s, baseL),
            bgSurface: hslToHex(surfaceHue, s + 4, baseL + 4),
            bgElevated: hslToHex(elevatedHue, s + 6, baseL + 8),
            border: hslToHex(surfaceHue, Math.max(10, s - 6), baseL + 12),
            textMain: hslToHex(textHue, rand(18, 28), rand(90, 94)),
            textMuted: hslToHex(surfaceHue, rand(14, 22), rand(62, 68)),
            primary: hslToHex(primaryHue, rand(74, 88), rand(66, 74)),
            hover: hslToHex(hoverHue, rand(76, 92), rand(64, 73)),
            hoverAlpha: rand(10, 13),
            success: hslToHex(145 + rand(-12, 14), rand(54, 68), rand(62, 70)),
            danger: hslToHex(348 + rand(-8, 10), rand(68, 82), rand(66, 73)),
            warning: hslToHex(38 + rand(-8, 10), rand(74, 86), rand(64, 72))
        };
    }

    function applyThemePreset(themeKey) {
        applyCustomFont();
        const t = themeKey === 'random'
            ? settings.customRandomTheme
            : String(themeKey || '').startsWith('saved_')
                ? (settings.savedThemes?.[Number(themeKey.split('_')[1])] || null)
                : THEME_PRESETS[themeKey];
        applyInputContrastStyles(themeKey === 'default' ? null : t);
        let styleEl = document.getElementById('tm-theme-override');
        if (!t || themeKey === 'default') {
            if (styleEl) styleEl.remove();
            return;
        }
        const hoverCol = t.hover || t.primary;
        const hoverAlpha = Number.isFinite(Number(t.hoverAlpha)) ? Number(t.hoverAlpha) : 11;
        if (!styleEl) {
            styleEl = document.createElement('style');
            styleEl.id = 'tm-theme-override';
            (document.head || document.documentElement).appendChild(styleEl);
        }
        styleEl.textContent = `
            :root, [data-bs-theme="dark"], body {
                --bs-body-bg: ${t.bgBase} !important;
                --bs-card-bg: ${t.bgSurface} !important;
                --bs-secondary-bg: ${t.bgElevated} !important;
                --bs-tertiary-bg: ${t.bgElevated} !important;
                --bs-border-color: ${t.border} !important;
                --bs-body-color: ${t.textMain} !important;
                --bs-table-color: ${t.textMain} !important;
                --bs-table-border-color: ${t.border} !important;
                --bs-table-striped-bg: rgba(255, 255, 255, 0.022) !important;
                --bs-table-hover-bg: rgba(255, 255, 255, 0.045) !important;
                --bs-primary: ${t.primary} !important;
                --bs-success: ${t.success} !important;
                --bs-danger: ${t.danger} !important;
                --bs-warning: ${t.warning} !important;
                --bs-app-bg-color: ${t.bgBase} !important;
                --bs-app-header-base-bg-color: ${t.bgBase} !important;
                --bs-app-sidebar-dark-bg-color: ${t.bgSurface} !important;
            }
            .btn-primary, .btn-primary * {
                background-color: ${t.primary} !important;
                border-color: ${t.primary} !important;
                color: #ffffff !important;
                font-weight: 700 !important;
                text-shadow: 0 1px 2px rgba(0, 0, 0, 0.78), 0 0 1px rgba(0, 0, 0, 0.9) !important;
            }
            .btn-primary * {
                background-color: transparent !important;
                border-color: transparent !important;
            }
            .btn-success, .btn-success *,
            .btn-light-success, .btn-light-success * {
                background-color: ${t.success} !important;
                border-color: ${t.success} !important;
                color: #141718 !important;
                font-weight: 650 !important;
            }
            .btn-success *, .btn-light-success * {
                background-color: transparent !important;
                border-color: transparent !important;
            }
            .btn-warning, .btn-light-warning {
                background-color: ${t.bgElevated} !important;
                border: 1px solid ${t.warning} !important;
                color: ${t.warning} !important;
                font-weight: 650 !important;
            }
            .btn-secondary, .btn-light {
                background-color: ${t.bgElevated} !important;
                border-color: ${t.border} !important;
                color: ${t.textMain} !important;
            }
            table tbody td a {
                color: ${t.primary} !important;
            }
            /* Тёмные приглушённые плашки сумм вместо ярких белых */
            .badge-light, .badge-white, .bg-light, .bg-white {
                background-color: ${t.bgElevated} !important;
                border: 1px solid ${t.border} !important;
                color: ${t.textMain} !important;
            }
            .badge-light *, .badge-white *, .bg-light *, .bg-white * {
                color: ${t.textMain} !important;
            }
            html, body, #kt_app_root, #kt_app_page, #kt_app_wrapper, #kt_app_main, #kt_app_content, .app-header, #kt_app_header, .app-footer, #kt_app_footer {
                background-color: ${t.bgBase} !important;
                color: ${t.textMain} !important;
                border-color: ${t.border} !important;
            }
            .app-sidebar, #kt_app_sidebar, .card, .modal-content, .dropdown-menu, .swal2-popup {
                background-color: ${t.bgSurface} !important;
                color: ${t.textMain} !important;
                border-color: ${t.border} !important;
            }
            .card-header, .card-footer, .modal-header, .modal-footer, table thead th, table tbody td, table tbody tr {
                border-color: ${t.border} !important;
                color: ${t.textMain} !important;
            }
            .table-striped > tbody > tr:nth-of-type(odd) > * {
                --bs-table-bg-type: rgba(255, 255, 255, 0.022) !important;
            }
            /* Инпуты управляются через applyInputContrastStyles */
            .text-muted, .text-gray-500, .text-gray-600 {
                color: ${t.textMuted} !important;
            }
            /* Индивидуальный hover строк таблицы из палитры темы */
            table tbody tr:not(.tm-dispute-toggle-row):not(.tm-tx-child-row):hover:not(.tm-row-selected):not(.tm-row-related):not(.tm-row-clipboard):not(.tm-fresh-dispute):not(.tm-my-fresh-dispute):not(.tm-system-dispute):not(.tm-high-risk-row) > td {
                background-color: ${hexToRgba(hoverCol, hoverAlpha)} !important;
            }
            table tbody tr:not(.tm-dispute-toggle-row):not(.tm-tx-child-row):hover:not(.tm-row-selected):not(.tm-row-related):not(.tm-row-clipboard):not(.tm-fresh-dispute):not(.tm-my-fresh-dispute):not(.tm-system-dispute):not(.tm-high-risk-row) > td:first-child {
                box-shadow: inset 3px 0 0 ${hexToRgba(hoverCol, Math.min(90, hoverAlpha + 52))} !important;
            }
            table thead th {
                background-color: ${t.bgElevated} !important;
            }

            /* Элементы самого плагина подстраиваются под выбранную тему */
            #tm-plugin-modal .tm-modal-card, .tm-menu-btn, #tm-tx-bar {
                background-color: ${t.bgSurface} !important;
                border-color: ${t.border} !important;
                color: ${t.textMain} !important;
            }
            .tm-menu-btn:hover {
                border-color: ${hoverCol} !important;
                background-color: ${t.bgElevated} !important;
            }
            #tm-plugin-modal .tm-modal-tab-btn.is-active,
            .tm-tx-child-tab.is-active,
            .tm-mat-opt.is-active {
                background-color: ${t.primary} !important;
                color: #141718 !important;
            }
            #tm-plugin-modal .tm-modal-card::-webkit-scrollbar {
                width: 6px;
            }
            #tm-plugin-modal .tm-modal-card::-webkit-scrollbar-thumb {
                background: ${t.border};
                border-radius: 6px;
            }
            #tm-plugin-modal .tm-disclaimer-box, #tm-plugin-modal .tm-rules-info-box, .tm-safety-panel, .tm-tx-child-card, .tm-dispute-toggle-btn {
                background-color: ${t.bgBase} !important;
                border-color: ${t.border} !important;
                color: ${t.textMain} !important;
            }
            #tm-plugin-modal .tm-modal-subtitle, #tm-plugin-modal .tm-modal-row-desc, #tm-plugin-modal .tm-modal-footer, #tm-tx-bar small, .tm-tx-child-head, .tm-tx-child-table th {
                color: ${t.textMuted} !important;
            }
            #tm-plugin-modal .tm-modal-title, #tm-plugin-modal .tm-modal-row-title, #tm-tx-bar strong, .tm-tx-child-table td {
                color: ${t.textMain} !important;
            }
            .is-on .tm-switch-track { background: ${t.success} !important; }
        `;
    }

    function loadSettings() {
        const defaults = {
            theme: 'default',
            customRandomTheme: null,
            savedThemes: [null, null, null],
            customHighlights: {},
            darkInputs: true,
            fontFamily: 'default',
            customTtfData: '',
            customTtfName: '',
            untrustedMerchantsOverride: '',
            superTrustedMerchantsOverride: '',
            autoRefreshMode: 'smart',
            rowPinning: true,
            hideIgnored: true,
            groupDisputes: true,
            groupNoReceipt: false,
            highlightMarkers: true,
            highlightSystemDisputes: true,
            clickCopyId: true,
            clientChecks: true,
            bigClientIcon: false,
            clipboardHighlight: true,
            safetyGuard: true,
            txExpandPlus: true,
            highlightNoReceipt10m: false,
            compactIds: false,
            compactFilters: false,
            hotkeys: false
        };

        let stored = {};
        try {
            stored = JSON.parse(localStorage.getItem(STORAGE_SETTINGS_KEY) || '{}') || {};
        } catch {
            stored = {};
        }
        const merged = { ...defaults, ...stored };
        // Миграция со старых версий (булевый autoRefresh -> autoRefreshMode)
        if (!('autoRefreshMode' in stored)) {
            if (typeof stored.autoRefresh === 'boolean') {
                merged.autoRefreshMode = stored.autoRefresh ? 'smart' : 'off';
            } else if (localStorage.getItem(STORAGE_SETTINGS_KEY) === null) {
                const legacy = localStorage.getItem('tm_chc_autorefresh');
                if (legacy !== null) merged.autoRefreshMode = legacy !== 'false' ? 'smart' : 'off';
            }
        }
        if (!['smart', 'idle', 'off'].includes(merged.autoRefreshMode)) {
            merged.autoRefreshMode = 'smart';
        }
        return merged;
    }

    const settings = loadSettings();

    function saveSettings() {
        try {
            localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
        } catch {}
    }

    let selectedRowKey = null;
    let selectedClientId = null;
    let pinnedSection = null;
    let pinnedSectionIndex = null;

    let lastInteractedRowKey = null;
    let lastInteractedTs = 0;

    let isPointerDownInTable = false;
    let lastTextSelectionTs = 0;

    let disputesExpanded = false;
    let noReceiptExpanded = false;
    let modalOpen = false;

    let pendingSearchId = null;
    let pendingSearchAttempts = 0;
    let pendingSearchTimer = null;

    // Состояние заморозки прокрутки страницы и внутренних контейнеров на время автообновления
    let scrollFreezeUntil = 0;
    let lockedScrollPositions = new Map();

    const pageLoadTs = Date.now();
    const WARMUP_WINDOW_MS = 4000;

    let disputeSeenMap = {};
    try {
        disputeSeenMap = JSON.parse(localStorage.getItem(STORAGE_DISPUTES_KEY) || '{}');
    } catch {
        disputeSeenMap = {};
    }

    let myDisputesMap = {};
    try {
        myDisputesMap = JSON.parse(localStorage.getItem(STORAGE_MY_DISPUTES_KEY) || '{}');
    } catch {
        myDisputesMap = {};
    }

    function saveDisputeMap() {
        const cutoff = Date.now() - 24 * 60 * 60 * 1000;
        for (const k of Object.keys(disputeSeenMap)) {
            if (disputeSeenMap[k] < cutoff) delete disputeSeenMap[k];
        }
        try {
            localStorage.setItem(STORAGE_DISPUTES_KEY, JSON.stringify(disputeSeenMap));
        } catch {}
    }

    function saveMyDisputesMap() {
        const cutoff = Date.now() - 24 * 60 * 60 * 1000;
        for (const k of Object.keys(myDisputesMap)) {
            if (myDisputesMap[k] < cutoff) delete myDisputesMap[k];
        }
        try {
            localStorage.setItem(STORAGE_MY_DISPUTES_KEY, JSON.stringify(myDisputesMap));
        } catch {}
    }

        // ===== Кнопка копирования шаблона с вариантами сумм =====
    const OFFER_MARKER = 'Ровно под эту сумму выплаты нет';

    function fmtMoney(n) {
        return n.toLocaleString('ru-RU').replace(/[\u00A0\u202F]/g, ' ');
    }

    function joinAmounts(list) {
        if (list.length === 1) return list[0];
        return list.slice(0, -1).join(', ') + ' и ' + list[list.length - 1];
    }

    function readOfferAmounts(box) {
        return Array.from(box.querySelectorAll('.d-flex.flex-wrap button:not(.tm-copy-offer)'))
            .map((b) => {
                const t = (b.textContent || '').trim();
                const num = parseFloat(t.replace(/\s/g, '').replace(',', '.').replace(/[^\d.]/g, ''));
                return Number.isFinite(num) ? num : null;
            })
            .filter((n) => n !== null);
    }

    function buildOfferText(amounts, requested) {
        const nums = amounts.map(fmtMoney);
        if (nums.length === 1) {
            return `Сейчас доступно на сумму ${nums[0]} ₽. Подойдет данный вариант?`;
        }
        const head = requested
            ? `На ${fmtMoney(requested)} ₽ подобрать реквизиты не удалось.`
            : 'На запрошенную сумму подобрать реквизиты не удалось.';
        return `${head} Сейчас доступны ${joinAmounts(nums)} ₽. Подойдёт какая-нибудь из этих сумм?`;
    }

        // Запрошенная сумма из поля ввода над блоком с вариантами
    function getRequestedAmount(box) {
        let scope = box.parentElement;
        let input = null;
        // поднимаемся вверх до ближайшего контейнера, в котором есть это поле
        while (scope && !(input = scope.querySelector('input[aria-label="concierge-amount"]'))) {
            scope = scope.parentElement;
        }
        if (!input) return null;

        const num = parseFloat(String(input.value).replace(/\s/g, '').replace(',', '.'));
        return Number.isFinite(num) && num > 0 ? num : null;
    }

    function enhanceAmountOffers() {
        document.querySelectorAll('div.mb-2').forEach((label) => {
            if (!(label.textContent || '').includes(OFFER_MARKER)) return;

            const box = label.parentElement;
            const btnRow = box?.querySelector('.d-flex.flex-wrap');
            if (!btnRow || btnRow.querySelector('.tm-copy-offer')) return;

            const copyBtn = document.createElement('button');
            copyBtn.type = 'button';
            copyBtn.className = 'btn btn-sm btn-light-success tm-copy-offer';
            copyBtn.textContent = '📋 Копировать текст';

            copyBtn.addEventListener('click', async (e) => {
                e.preventDefault();
                e.stopPropagation();

                const amounts = readOfferAmounts(box);
                if (!amounts.length) return;
                const text = buildOfferText(amounts, getRequestedAmount(box));

                try {
                    await navigator.clipboard.writeText(text);
                    showTooltip('Скопировано', e.clientX, e.clientY);
                } catch (error) {
                    console.error('Не удалось скопировать:', error);
                }
            });

            btnRow.appendChild(copyBtn);
        });
    }

    function markDisputeAsMine(idOrKey) {
        if (!idOrKey) return;
        const clean = String(idOrKey).toLowerCase().trim();
        if (!clean) return;
        myDisputesMap[clean] = Date.now();
        saveMyDisputesMap();
    }

    // === ЗАЩИТА ОТ АВТОПРОКРУТКИ СТРАНИЦЫ И БЛОКОВ ПРИ ОБНОВЛЕНИИ ===
    function captureScrollPositions() {
        lockedScrollPositions.clear();
        lockedScrollPositions.set(window, { x: window.scrollX, y: window.scrollY });
        if (document.documentElement) {
            lockedScrollPositions.set(document.documentElement, {
                x: document.documentElement.scrollLeft,
                y: document.documentElement.scrollTop
            });
        }
        if (document.body) {
            lockedScrollPositions.set(document.body, {
                x: document.body.scrollLeft,
                y: document.body.scrollTop
            });
        }

        // Запоминаем скролл всех прокручиваемых оберток вокруг таблицы (table-responsive, kt_app_content и т.д.)
        const table = document.querySelector('table');
        let el = table;
        while (el && el !== document.body && el !== document.documentElement) {
            if (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth) {
                lockedScrollPositions.set(el, { x: el.scrollLeft, y: el.scrollTop });
            }
            el = el.parentElement;
        }
        document.querySelectorAll('.table-responsive, #kt_app_content, #kt_app_main, .app-main, .app-wrapper').forEach((node) => {
            if (!lockedScrollPositions.has(node)) {
                lockedScrollPositions.set(node, { x: node.scrollLeft, y: node.scrollTop });
            }
        });
    }

    function restoreScrollPositions() {
        if (Date.now() > scrollFreezeUntil) return;
        lockedScrollPositions.forEach((pos, target) => {
            try {
                if (target === window) {
                    if (Math.abs(window.scrollX - pos.x) > 1 || Math.abs(window.scrollY - pos.y) > 1) {
                        window.scrollTo(pos.x, pos.y);
                    }
                } else if (target && target.isConnected) {
                    if (Math.abs(target.scrollTop - pos.y) > 1) target.scrollTop = pos.y;
                    if (Math.abs(target.scrollLeft - pos.x) > 1) target.scrollLeft = pos.x;
                }
            } catch {}
        });
    }

    function freezeScrollForAutoRefresh(durationMs = 1800) {
        captureScrollPositions();
        scrollFreezeUntil = Date.now() + durationMs;

        // Контрольно возвращаем скролл в нескольких кадрах анимации, пока React перерисовывает таблицу
        let frames = 0;
        const tick = () => {
            if (Date.now() <= scrollFreezeUntil && frames < 45) {
                restoreScrollPositions();
                frames++;
                requestAnimationFrame(tick);
            }
        };
        requestAnimationFrame(tick);
    }

    // Если пользователь сам крутит колёсико мыши или нажимает клавиши прокрутки — мгновенно снимаем заморозку, чтобы не мешать ручному скроллу
    const cancelScrollFreeze = () => { scrollFreezeUntil = 0; };
    window.addEventListener('wheel', cancelScrollFreeze, { passive: true, capture: true });
    window.addEventListener('touchstart', cancelScrollFreeze, { passive: true, capture: true });
    window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Space'].includes(e.code)) {
            cancelScrollFreeze();
        }
    }, true);

    // Перехватываем программные вызовы window.scrollTo / element.scrollIntoView во время автообновления
    const origWindowScrollTo = window.scrollTo.bind(window);
    window.scrollTo = function (...args) {
        if (Date.now() <= scrollFreezeUntil) {
            const winPos = lockedScrollPositions.get(window);
            if (winPos) return origWindowScrollTo(winPos.x, winPos.y);
            return;
        }
        return origWindowScrollTo(...args);
    };

    const origScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (...args) {
        if (Date.now() <= scrollFreezeUntil) return;
        return origScrollIntoView.apply(this, args);
    };

    window.addEventListener('scroll', () => {
        if (Date.now() <= scrollFreezeUntil) restoreScrollPositions();
    }, true);

    const serverDisputeTimeById = new Map();
    const activeTicketsByToken = new Map();
    const activeTicketsByClient = new Map();

    function captureMatchingTicketsFromJson(url, node) {
        if (!node || typeof node !== 'object') return;
        const u = String(url || '');
        if (!u.includes('/matching-ticket/payment/list') && !Array.isArray(node.list)) return;
        if (!Array.isArray(node.list) || !node.list.length || !node.list[0]?.ticketToken) return;

        activeTicketsByClient.clear();
        for (const t of node.list) {
            if (!t || !t.ticketToken) continue;
            const tok = String(t.ticketToken).toLowerCase();
            activeTicketsByToken.set(tok, t);
            if (t.clientToken) {
                const cTok = String(t.clientToken).toLowerCase();
                if (!activeTicketsByClient.has(cTok)) activeTicketsByClient.set(cTok, []);
                activeTicketsByClient.get(cTok).push(t);
            }
        }
    }

    function extractDisputeTimestampsFromJson(node) {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) {
            node.forEach(extractDisputeTimestampsFromJson);
            return;
        }
        const possibleId = node.id || node.uuid || node.ticket_id || node.payment_id;
        const possibleDisputeTs =
            node.dispute_created_at ||
            node.disputed_at ||
            node.dispute_at ||
            (node.dispute && node.dispute.created_at);

        if (possibleId && possibleDisputeTs) {
            const parsed = Date.parse(possibleDisputeTs);
            if (!Number.isNaN(parsed)) {
                serverDisputeTimeById.set(String(possibleId).toLowerCase(), parsed);
            }
        }
        Object.values(node).forEach(extractDisputeTimestampsFromJson);
    }

    function inspectOutgoingAction(url, method, body) {
        const m = String(method || 'GET').toUpperCase();
        if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return;

        const urlStr = String(url || '').toLowerCase();
        let bodyStr = '';
        if (typeof body === 'string') {
            bodyStr = body;
        } else if (body instanceof FormData) {
            try {
                const parts = [];
                body.forEach((v, k) => {
                    if (typeof v === 'string') parts.push(`${k}:${v}`);
                });
                bodyStr = parts.join(' ');
            } catch {}
        }
        const combined = `${urlStr} ${bodyStr.toLowerCase()}`;

        if (/disput|appeal|claim/.test(combined)) {
            const uuids = combined.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) || [];
            uuids.forEach((u) => markDisputeAsMine(u));

            if (lastInteractedRowKey && (Date.now() - lastInteractedTs) < 45000) {
                markDisputeAsMine(lastInteractedRowKey);
                const [tId, txId] = lastInteractedRowKey.split('|');
                if (tId) markDisputeAsMine(tId);
                if (txId) markDisputeAsMine(txId);
            }
        }
    }

    const origFetch = window.fetch;
    if (origFetch) {
        window.fetch = async function (...args) {
            let reqUrl = '';
            try {
                const req = args[0];
                const init = args[1] || {};
                const url = typeof req === 'string' ? req : req?.url;
                reqUrl = url;
                const method = init.method || (typeof req === 'object' ? req?.method : 'GET');
                inspectOutgoingAction(url, method, init.body);
            } catch {}

            const response = await origFetch.apply(this, args);
            try {
                const clone = response.clone();
                const ct = clone.headers.get('content-type') || '';
                if (ct.includes('application/json')) {
                    clone.json().then((j) => {
                        captureMatchingTicketsFromJson(reqUrl, j);
                        extractDisputeTimestampsFromJson(j);
                    }).catch(() => {});
                }
            } catch {}
            return response;
        };
    }

    let interceptedApiKey = '';
    const origXhrOpen = XMLHttpRequest.prototype.open;
    const origXhrSetHeader = XMLHttpRequest.prototype.setRequestHeader;
    const origXhrSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
        this._tmMethod = method;
        this._tmUrl = url;
        return origXhrOpen.apply(this, [method, url, ...rest]);
    };
    XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
        if (String(name || '').toLowerCase() === 'x-api-key' && value) {
            interceptedApiKey = String(value);
        }
        return origXhrSetHeader.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function (body) {
        try {
            inspectOutgoingAction(this._tmUrl, this._tmMethod, body);
        } catch {}

        this.addEventListener('load', function () {
            try {
                if (this.responseType === '' || this.responseType === 'text') {
                    const text = this.responseText;
                    if (text && (text.startsWith('{') || text.startsWith('['))) {
                        const parsed = JSON.parse(text);
                        captureMatchingTicketsFromJson(this._tmUrl, parsed);
                        extractDisputeTimestampsFromJson(parsed);
                    }
                }
            } catch {}
        });
        return origXhrSend.apply(this, arguments);
    };

    function injectStyles() {
        applyThemePreset(settings.theme);
        applyCustomHighlightStyles();
        if (document.getElementById('tm-chc-styles')) return;
        const style = document.createElement('style');
        style.id = 'tm-chc-styles';
        style.textContent = `

                        /* Увеличиваем иконку профиля клиента только при включённой опции */
            body.tm-big-client-icon [data-testid="client-snapshot-icon"] > i.ki-profile-circle {
                font-size: calc(1.15rem + 20px) !important;
            }

            /* Компактные ID в одну строку без растягивания строк по высоте (полный текст остаётся в DOM для Ctrl + F) */
            body.tm-compact-ids table:not(.tm-tx-child-table) thead th:nth-child(1),
            body.tm-compact-ids table:not(.tm-tx-child-table) > tbody > tr:not(.tm-dispute-toggle-row):not(.tm-tx-child-row) > td:nth-child(1) {
                width: 155px !important;
                min-width: 155px !important;
                max-width: 155px !important;
            }
            body.tm-compact-ids table:not(.tm-tx-child-table) > tbody > tr:not(.tm-dispute-toggle-row):not(.tm-tx-child-row) > td:nth-child(1) > p,
            body.tm-compact-ids table:not(.tm-tx-child-table) > tbody > tr:not(.tm-dispute-toggle-row):not(.tm-tx-child-row) > td:nth-child(1) > div {
                display: flex !important;
                align-items: center !important;
                white-space: nowrap !important;
                overflow: hidden !important;
                margin-bottom: 1px !important;
                line-height: 1.25 !important;
            }
            body.tm-compact-ids table:not(.tm-tx-child-table) > tbody > tr:not(.tm-dispute-toggle-row):not(.tm-tx-child-row) > td:nth-child(1) a {
                display: inline-block !important;
                min-width: 0 !important;
                max-width: 100% !important;
                overflow: hidden !important;
                text-overflow: ellipsis !important;
                white-space: nowrap !important;
                vertical-align: middle !important;
            }
            body.tm-compact-ids table:not(.tm-tx-child-table) > tbody > tr:not(.tm-dispute-toggle-row):not(.tm-tx-child-row) > td:nth-child(1) .tm-tx-plus-btn,
            body.tm-compact-ids table:not(.tm-tx-child-table) > tbody > tr:not(.tm-dispute-toggle-row):not(.tm-tx-child-row) > td:nth-child(1) .tm-lookup-btn,
            body.tm-compact-ids table:not(.tm-tx-child-table) > tbody > tr:not(.tm-dispute-toggle-row):not(.tm-tx-child-row) > td:nth-child(1) .badge {
                flex-shrink: 0 !important;
            }
            body.tm-compact-ids table:not(.tm-tx-child-table) thead th:nth-child(2),
            body.tm-compact-ids table:not(.tm-tx-child-table) > tbody > tr:not(.tm-dispute-toggle-row):not(.tm-tx-child-row) > td:nth-child(2) {
                width: 130px !important;
                min-width: 130px !important;
                max-width: 130px !important;
                overflow: hidden !important;
                text-overflow: ellipsis !important;
                white-space: nowrap !important;
            }


            body.tm-compact-filters .card:has(.SearchAdvancedFilter_field__JTBJq) { margin-bottom: 10px !important; }
            body.tm-compact-filters .card:has(.SearchAdvancedFilter_field__JTBJq) .card-body { padding: 8px 12px !important; }
            body.tm-compact-filters .card:has(.SearchAdvancedFilter_field__JTBJq) .row { align-items: center !important; }
            body.tm-compact-filters .card:has(.SearchAdvancedFilter_field__JTBJq) .col-lg-9 { width: 64% !important; }
            body.tm-compact-filters .card:has(.SearchAdvancedFilter_field__JTBJq) .col-lg-3 { width: 36% !important; flex-direction: row !important; gap: 6px !important; margin-top: 0 !important; }
            body.tm-compact-filters .card:has(.SearchAdvancedFilter_field__JTBJq) label { display: none !important; }
            body.tm-compact-filters .card:has(.SearchAdvancedFilter_field__JTBJq) .col-12:has(.SearchAdvancedFilter_field__JTBJq) { width: 44% !important; }
            body.tm-compact-filters .card:has(.SearchAdvancedFilter_field__JTBJq) .col-md-6 { width: 28% !important; }
            body.tm-compact-filters .card:has(.SearchAdvancedFilter_field__JTBJq) button { padding: 6px 10px !important; font-size: 12px !important; margin: 0 !important; white-space: nowrap !important; }

            td:has(> .tm-vip54) { white-space:nowrap !important; }
            .tm-vip54 { display:inline-block; vertical-align:middle; margin-left:3px; line-height:1; }
            .tm-vip54::before { content:"⚑"; color:#42e598; font:1.25em/1 "Segoe UI Symbol",sans-serif; }
            tr.tm-excluded { display:none!important }
            td[data-tm-risk]::after {content:attr(data-tm-risk)!important;display:inline-block!important;margin-left:.42em;color:#ffad65;font:inherit;font-weight:700;white-space:nowrap}

            #tm-tx-bar {display:flex;align-items:center;flex-wrap:wrap;gap:10px 20px;margin:10px 0 14px;
                padding:12px 15px;background:#202132;border:1px solid #ffffff17;border-radius:8px;color:#bdc3d6;font:inherit}
            #tm-tx-bar .tm-metric {display:flex;align-items:baseline;gap:8px;white-space:nowrap}
            #tm-tx-bar strong {color:#f2f5ff;font-size:1.14em;font-variant-numeric:tabular-nums}
            #tm-tx-bar [data-alert]:not(:empty) {padding:4px 10px;background:#ff557325;border:1px solid #ff879955;
                border-radius:20px;color:#ffb7c2;font-weight:650;white-space:nowrap}
            #tm-tx-bar [data-alert]:empty {display:none}
            #tm-tx-bar small {flex-basis:100%;font-size:.94em;color:#a6adc7}
            #tm-tx-bar.tm-incomplete small {color:#ffc67e}
            #tm-tx-bar .tm-tx-switch {display:inline-flex;align-items:center;gap:10px;cursor:pointer;
                border:0;background:transparent;color:#e5e7eb;font:inherit;padding:3px 0;margin-left:auto}

            /* Отключаем браузерный scroll-anchoring внутри таблицы, чтобы вставка/сортировка строк не дёргала окно */
            html, body, #kt_app_content, .table-responsive, table, table tbody {
                overflow-anchor: none !important;
            }

            table tbody tr:not(.tm-dispute-toggle-row) { cursor: pointer; transition: background-color 0.15s ease; }
            table tbody tr:not(.tm-dispute-toggle-row):hover:not(.tm-row-selected):not(.tm-row-related):not(.tm-row-clipboard):not(.tm-fresh-dispute):not(.tm-my-fresh-dispute) > td { background-color: rgba(255, 255, 255, 0.04) !important; }

            /* Строки с меткой «Консьерж» — голубоватый фон */
            table tbody tr.tm-concierge > td { background-color: rgba(34, 133, 255, 0.14); }

            /* Системные диспуты (createdBy: SYSTEM) — спокойный мягкий фиолетовый оттенок */
            table tbody tr.tm-system-dispute:not(.tm-row-selected):not(.tm-row-related):not(.tm-row-clipboard) > td {
                background-color: rgba(139, 92, 246, 0.13) !important;
                border-top: 1px solid rgba(167, 139, 250, 0.36) !important;
                border-bottom: 1px solid rgba(167, 139, 250, 0.36) !important;
            }
            table tbody tr.tm-system-dispute:not(.tm-row-selected):not(.tm-row-related):not(.tm-row-clipboard) > td:first-child {
                box-shadow: inset 3px 0 0 rgba(167, 139, 250, 0.75) !important;
            }

            /* Тикеты без чека старше 10 минут — заметное жёлтое выделение времени (3-я колонка) */
            table tbody tr.tm-no-receipt-10m > td:nth-child(3),
            table tbody tr.tm-no-receipt-10m > td:nth-child(3) * {
                color: #fbbf24 !important;
                font-weight: 700 !important;
            }
            table tbody tr.tm-no-receipt-10m > td:nth-child(3) {
                background-color: rgba(245, 158, 11, 0.16) !important;
            }

            /* Свежий диспут (< 3 минут) — зелёное выделение строки */
            table tbody tr.tm-fresh-dispute:not(.tm-row-selected):not(.tm-row-related):not(.tm-row-clipboard) > td,
            table tbody tr.tm-my-fresh-dispute:not(.tm-row-selected):not(.tm-row-related):not(.tm-row-clipboard) > td {
                background-color: rgba(80, 205, 137, 0.13) !important;
                border-top: 1px solid rgba(80, 205, 137, 0.45) !important;
                border-bottom: 1px solid rgba(80, 205, 137, 0.45) !important;
            }
            table tbody tr.tm-fresh-dispute:not(.tm-row-selected):not(.tm-row-related) > td:first-child,
            table tbody tr.tm-my-fresh-dispute:not(.tm-row-selected):not(.tm-row-related) > td:first-child { box-shadow: inset 4px 0 0 #50cd89 !important; }

            /* Красим в зелёный ТОЛЬКО плашку "Диспут" в 1-й колонке, не трогая rejected и другие статусы */
            table tbody tr.tm-fresh-dispute > td:first-child .badge,
            table tbody tr.tm-fresh-dispute > td:first-child [class*="badge" i],
            table tbody tr.tm-my-fresh-dispute > td:first-child .badge,
            table tbody tr.tm-my-fresh-dispute > td:first-child [class*="badge" i] {
                background-color: rgba(80, 205, 137, 0.22) !important;
                color: #50cd89 !important;
                border-color: rgba(80, 205, 137, 0.45) !important;
            }

            /* Основное выделение строки по клику — насыщенный малиново-розовый */
            table tbody tr.tm-row-selected > td {
                background-color: rgba(241, 65, 108, 0.22) !important;
                border-top: 1px solid rgba(241, 65, 108, 0.65) !important;
                border-bottom: 1px solid rgba(241, 65, 108, 0.65) !important;
            }
            table tbody tr.tm-row-selected > td:first-child { box-shadow: inset 4px 0 0 #f1416c !important; }

            /* Побочное выделение строк с тем же ID клиента — приглушённый пурпурно-малиновый с пунктирной рамкой */
            table tbody tr.tm-row-related > td {
                background-color: rgba(184, 59, 138, 0.13) !important;
                border-top: 1px dashed rgba(214, 86, 156, 0.48) !important;
                border-bottom: 1px dashed rgba(214, 86, 156, 0.48) !important;
            }
            table tbody tr.tm-row-related > td:first-child { box-shadow: inset 3px 0 0 rgba(214, 86, 156, 0.75) !important; }

            /* Выделение строки из буфера обмена — тёплый янтарно-персиковый */
            table tbody tr.tm-row-clipboard:not(.tm-row-selected) > td {
                background-color: rgba(255, 168, 76, 0.19) !important;
                border-top: 1px solid rgba(255, 173, 101, 0.62) !important;
                border-bottom: 1px solid rgba(255, 173, 101, 0.62) !important;
            }
            table tbody tr.tm-row-clipboard:not(.tm-row-selected) > td:first-child { box-shadow: inset 4px 0 0 #ffad65 !important; }

            /* Высокий риск-балл клиента (> 100) на страницах тикетов */
            table tbody tr.tm-high-risk-row:not(.tm-row-selected):not(.tm-row-clipboard) > td {
                background-color: rgba(239, 68, 68, 0.16) !important;
                border-top: 1px solid rgba(239, 68, 68, 0.45) !important;
                border-bottom: 1px solid rgba(239, 68, 68, 0.45) !important;
            }
            table tbody tr.tm-high-risk-row:not(.tm-row-selected):not(.tm-row-clipboard) > td:first-child {
                box-shadow: inset 4px 0 0 #ef4444 !important;
            }
            .tm-high-risk-client, .tm-high-risk-client * {
                color: #ff4d6d !important;
                font-weight: 700 !important;
            }

            table tbody tr.tm-dispute-toggle-row > td { padding: 12px 16px !important; background: transparent !important; border: none !important; }
            .tm-dispute-toggle-btn {
                width: 100%; display: flex; align-items: center; justify-content: center; gap: 10px;
                padding: 14px 20px; background: #242636; border: 1px dashed rgba(245, 158, 11, 0.45);
                border-radius: 8px; color: #f59e0b; font-size: 14px; font-weight: 600; cursor: pointer; user-select: none;
            }
            .tm-dispute-toggle-btn:hover { background: rgba(245, 158, 11, 0.12); border-color: #f59e0b; }
            .tm-dispute-badge { background: rgba(245, 158, 11, 0.2); color: #fbbf24; padding: 2px 9px; border-radius: 12px; font-size: 13px; font-weight: 700; }
            .tm-fresh-badge { background: rgba(80, 205, 137, 0.22); color: #50cd89; padding: 2px 9px; border-radius: 12px; font-size: 12px; font-weight: 700; }

            /* Трёхпозиционный переключатель режима автообновления (Smart / Idle / Off) */
            .tm-seg-control {
                display: inline-flex; align-items: center; padding: 3px; border-radius: 8px;
                background: rgba(0, 0, 0, 0.28); border: 1px solid rgba(255, 255, 255, 0.12);
                gap: 3px; flex-shrink: 0;
            }
            .tm-seg-btn {
                padding: 5px 11px; border-radius: 6px; border: none; background: transparent;
                color: #9ca3af; font-size: 12px; font-weight: 700; cursor: pointer;
                transition: all 0.15s ease; white-space: nowrap;
            }
            .tm-seg-btn:hover { color: #f3f4f6; }
            .tm-seg-btn.is-active[data-mode="smart"] { background: #50cd89; color: #141718; }
            .tm-seg-btn.is-active[data-mode="idle"]  { background: #3699ff; color: #ffffff; }
            .tm-seg-btn.is-active[data-mode="off"]   { background: #f1416c; color: #ffffff; }
            .tm-menu-btn.is-idle .tm-menu-dot { background: #3699ff; box-shadow: 0 0 7px rgba(54, 153, 255, 0.8); }

            /* Общий тумблер (в панели транзакций и в модальном окне настроек) */
            .tm-switch-track {
                position: relative; width: 38px; height: 20px; background: #3f4254;
                border-radius: 20px; transition: background 0.2s ease; flex-shrink: 0;
            }
            .tm-switch-thumb {
                position: absolute; top: 2px; left: 2px; width: 16px; height: 16px;
                background: #fff; border-radius: 50%; transition: transform 0.2s ease;
            }
            .is-on .tm-switch-track { background: #50cd89; }
            .is-on .tm-switch-thumb { transform: translateX(18px); }

            /* Кнопка меню настроек рядом с «Применить» / «Сбросить фильтр» */
            .tm-menu-btn {
                display: inline-flex; align-items: center; gap: 8px; margin-left: 12px;
                padding: 8px 14px; background: #1e1e2d; border: 1px solid rgba(255, 255, 255, 0.14);
                border-radius: 6px; color: #e5e7eb; font-size: 13px; font-weight: 600;
                cursor: pointer; user-select: none; transition: all 0.15s ease;
            }
            .tm-menu-btn:hover { border-color: rgba(80, 205, 137, 0.6); color: #ffffff; }
            .tm-menu-dot {
                width: 8px; height: 8px; border-radius: 50%; background: #f1416c; flex-shrink: 0;
                transition: background 0.2s ease, box-shadow 0.2s ease;
            }
            .tm-menu-btn.is-on .tm-menu-dot { background: #50cd89; box-shadow: 0 0 7px rgba(80, 205, 137, 0.8); }

            .tm-lookup-btn {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                margin-left: 8px;
                padding: 3px 8px;
                background: rgba(54, 153, 255, 0.16);
                border: 1px solid rgba(54, 153, 255, 0.42);
                border-radius: 5px;
                color: #60a5fa;
                font-size: 11px;
                font-weight: 600;
                cursor: pointer;
                vertical-align: middle;
                transition: all 0.15s ease;
                text-decoration: none;
            }
            .tm-lookup-btn:hover {
                background: rgba(54, 153, 255, 0.28);
                border-color: #60a5fa;
                color: #ffffff;
            }
            .tm-dispute-tpl-btn {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                margin-left: 6px;
                padding: 2px 8px;
                background: rgba(167, 139, 250, 0.16);
                border: 1px solid rgba(167, 139, 250, 0.45);
                border-radius: 5px;
                color: #ddd6fe;
                font-size: 11px;
                font-weight: 600;
                cursor: pointer;
                vertical-align: middle;
                line-height: 1.35;
                transition: all 0.15s ease;
            }
            .tm-dispute-tpl-btn:hover {
                background: rgba(167, 139, 250, 0.30);
                border-color: #c084fc;
                color: #ffffff;
            }

            /* Модальное окно настроек плагина */
            #tm-plugin-modal { position: fixed; top: 0; left: 0; right: 0; bottom: 0; z-index: 100000; }
            #tm-plugin-modal[hidden] { display: none !important; }
            #tm-plugin-modal .tm-modal-backdrop { position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(10, 11, 18, 0.72); }
            #tm-plugin-modal .tm-modal-card {
                position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
                width: min(520px, 94vw); max-height: 86vh; overflow-y: auto;
                background: #1e1e2d; border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 12px;
                box-shadow: 0 18px 60px rgba(0, 0, 0, 0.55); padding: 22px 24px 16px; color: #e5e7eb; font: inherit;
            }
            #tm-plugin-modal .tm-modal-header { display: flex; align-items: flex-start; gap: 12px; }
            #tm-plugin-modal .tm-modal-title { font-size: 16px; font-weight: 700; color: #ffffff; }
            #tm-plugin-modal .tm-modal-subtitle { font-size: 12px; color: #8d93a9; margin-top: 3px; }
            #tm-plugin-modal .tm-modal-close {
                margin-left: auto; flex-shrink: 0; width: 30px; height: 30px; border-radius: 6px;
                border: 1px solid rgba(255, 255, 255, 0.14); background: transparent; color: #a6adc7;
                font-size: 18px; line-height: 1; cursor: pointer; transition: all 0.15s ease;
            }
            #tm-plugin-modal .tm-modal-close:hover { border-color: rgba(241, 65, 108, 0.7); color: #f1416c; background: rgba(241, 65, 108, 0.12); }
            #tm-plugin-modal .tm-disclaimer-btn {
                display: flex; align-items: center; justify-content: center; gap: 8px;
                width: 100%; margin: 14px 0 0; padding: 12px 16px; border-radius: 8px;
                background: rgba(241, 65, 108, 0.16); border: 1.5px solid #f1416c;
                color: #ff6b8b; font-size: 14px; font-weight: 800; letter-spacing: 0.04em;
                text-transform: uppercase; cursor: pointer; user-select: none;
                box-shadow: 0 0 18px rgba(241, 65, 108, 0.22); transition: all 0.15s ease;
            }
            #tm-plugin-modal .tm-disclaimer-btn:hover {
                background: rgba(241, 65, 108, 0.26); color: #ffffff;
                box-shadow: 0 0 24px rgba(241, 65, 108, 0.38);
            }
            #tm-plugin-modal .tm-disclaimer-box {
                margin: 10px 0 4px; padding: 13px 15px; border-radius: 8px;
                background: #171824; border: 1px solid rgba(241, 65, 108, 0.45);
                color: #d6dae8; font-size: 12.5px; line-height: 1.5;
            }
            #tm-plugin-modal .tm-disclaimer-box[hidden] { display: none !important; }
            #tm-plugin-modal .tm-disclaimer-box p { margin: 0 0 8px; }
            #tm-plugin-modal .tm-disclaimer-box ul { margin: 4px 0 0; padding-left: 18px; }
            #tm-plugin-modal .tm-disclaimer-box li { margin-bottom: 6px; }
            #tm-plugin-modal .tm-disclaimer-box li:last-child { margin-bottom: 0; }
            #tm-plugin-modal .tm-disclaimer-quote {
                display: block; margin-top: 5px; padding: 6px 9px; border-radius: 5px;
                background: rgba(255, 255, 255, 0.05); border-left: 3px solid #f59e0b;
                color: #fbbf24; font-family: monospace; font-size: 11.5px; user-select: all;
            }
            #tm-plugin-modal .tm-modal-note {
                margin: 12px 0 14px; padding: 8px 12px; border-radius: 6px;
                background: rgba(80, 205, 137, 0.10); border: 1px solid rgba(80, 205, 137, 0.35);
                color: #50cd89; font-size: 12px; font-weight: 600;
            }
            #tm-plugin-modal .tm-modal-toggles { display: flex; flex-direction: column; gap: 4px; }
            #tm-plugin-modal .tm-modal-row {
                display: flex; align-items: center; gap: 14px; padding: 11px 12px; border-radius: 8px;
                border: 1px solid transparent; cursor: pointer; user-select: none;
                transition: background 0.15s ease, border-color 0.15s ease;
            }
            #tm-plugin-modal .tm-modal-row:hover { background: rgba(255, 255, 255, 0.045); border-color: rgba(255, 255, 255, 0.09); }
            #tm-plugin-modal .tm-modal-row-text { flex: 1 1 auto; min-width: 0; }
            #tm-plugin-modal .tm-modal-row-title { display: flex; align-items: center; gap: 7px; font-size: 13.5px; font-weight: 650; color: #f2f5ff; }
            #tm-plugin-modal .tm-modal-row-desc { font-size: 12px; color: #8d93a9; margin-top: 2px; line-height: 1.45; }
            #tm-plugin-modal .tm-modal-row .tm-switch-track { flex-shrink: 0; }
            #tm-plugin-modal .tm-info-btn {
                display: inline-flex; align-items: center; justify-content: center;
                width: 20px; height: 20px; border-radius: 50%; flex-shrink: 0;
                background: rgba(54, 153, 255, 0.22); border: 1.5px solid #60a5fa;
                color: #93c5fd; font-family: Georgia, serif; font-size: 12.5px; font-weight: 800; font-style: italic;
                cursor: pointer; line-height: 1; transition: all 0.15s ease;
            }
            #tm-plugin-modal .tm-info-btn:hover { background: #3699ff; color: #ffffff; box-shadow: 0 0 10px rgba(54, 153, 255, 0.55); }
            #tm-plugin-modal .tm-rules-info-box {
                margin: 2px 6px 8px; padding: 11px 13px; border-radius: 8px;
                background: #171824; border: 1px solid rgba(54, 153, 255, 0.45);
                color: #d6dae8; font-size: 12px; line-height: 1.48;
            }
            #tm-plugin-modal .tm-rules-info-box[hidden] { display: none !important; }
            #tm-plugin-modal .tm-rules-info-box ul { margin: 6px 0; padding-left: 17px; }
            #tm-plugin-modal .tm-rules-info-box li { margin-bottom: 5px; }
            #tm-plugin-modal .tm-rules-info-note { margin-top: 6px; color: #ffad65; font-weight: 600; }
            #tm-plugin-modal .tm-modal-tabs { display:flex; gap:6px; margin-top:12px; padding:4px; border-radius:8px; background:rgba(0,0,0,0.24); border:1px solid rgba(255,255,255,0.08); }
            #tm-plugin-modal .tm-modal-tab-btn { flex:1; padding:7px 10px; border-radius:6px; border:none; background:transparent; color:#9ca3af; font-size:12.5px; font-weight:700; cursor:pointer; transition:all 0.15s ease; }
            #tm-plugin-modal .tm-modal-tab-btn.is-active { background:#3699ff; color:#ffffff; }
            #tm-plugin-modal .tm-hl-item { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:9px 11px; border-radius:8px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.08); margin-bottom:6px; }
            #tm-plugin-modal .tm-hl-controls { display:inline-flex; align-items:center; gap:8px; flex-shrink:0; }
            #tm-plugin-modal .tm-hl-color { width:30px; height:26px; padding:0; border:1px solid rgba(255,255,255,0.25); border-radius:5px; background:transparent; cursor:pointer; }
            #tm-plugin-modal .tm-hl-alpha { width:78px; accent-color:#3699ff; cursor:pointer; }
            #tm-plugin-modal .tm-hl-reset-one { padding:3px 7px; border-radius:5px; border:1px solid rgba(255,255,255,0.18); background:rgba(255,255,255,0.06); color:#cbd5e1; font-size:11.5px; cursor:pointer; }
            #tm-plugin-modal .tm-hl-reset-one:hover { border-color:#f59e0b; color:#fbbf24; }
            #tm-plugin-modal .tm-theme-slots { display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; margin-top:8px; }
            #tm-plugin-modal .tm-slot-brick { display:flex; align-items:stretch; height:26px; border-radius:6px; overflow:hidden; border:1px solid rgba(255,255,255,0.14); background:rgba(0,0,0,0.22); transition:border-color 0.15s ease; }
            #tm-plugin-modal .tm-slot-brick.is-active { border-color:#50cd89; box-shadow:0 0 8px rgba(80,205,137,0.25); }
            #tm-plugin-modal .tm-slot-half { flex:1; display:inline-flex; align-items:center; justify-content:center; gap:4px; border:none; background:transparent; color:#9ca3af; font-size:11px; font-weight:600; cursor:pointer; padding:0 6px; transition:all 0.15s ease; }
            #tm-plugin-modal .tm-slot-half:hover:not(:disabled) { background:rgba(255,255,255,0.08); color:#ffffff; }
            #tm-plugin-modal .tm-slot-half:disabled { opacity:0.32; cursor:not-allowed; }
            #tm-plugin-modal .tm-slot-sep { width:1px; background:rgba(255,255,255,0.12); flex-shrink:0; }
            #tm-plugin-modal .tm-slot-dot { width:7px; height:7px; border-radius:50%; flex-shrink:0; border:1px solid rgba(255,255,255,0.3); }
            #tm-plugin-modal .tm-modal-footer {
                margin-top: 14px; padding-top: 12px; border-top: 1px solid rgba(255, 255, 255, 0.08);
                font-size: 11.5px; color: #6f7590;
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    function isClientDisputesPage() {
        return location.pathname.includes('/client/disputes');
    }

    const systemDisputeTicketTokens = new Set();
    const systemDisputeIds = new Set();
    const openDisputeByTicketToken = new Map();
    const openDisputeById = new Map();
    let lastSystemDisputesFetchTs = 0;
    let systemDisputesFetchInFlight = false;

    async function syncSystemDisputesCache() {
        if (!settings.highlightSystemDisputes || !isMatchingPage() || payoutPage() || isFinishedMatchingPage()) return;
        const now = Date.now();
        if (systemDisputesFetchInFlight || (now - lastSystemDisputesFetchTs) < 12000) return;

        systemDisputesFetchInFlight = true;
        lastSystemDisputesFetchTs = now;
        try {
            const apiBase = 'https://' + 'api.' + 'chcpayment.com';
            const fromIso = new Date(now - 3 * DAY).toISOString();
            const toIso = new Date(now + 60 * 60 * 1000).toISOString();
            const url = `${apiBase}/api/internal/dispute/list?startedAtFrom=${encodeURIComponent(fromIso)}&startedAtTo=${encodeURIComponent(toIso)}&page=1&perPage=100`;
            const res = await apiGetJson(url, 6000);
            const arr = res.data?.data || res.data?.list || [];
            if (res.ok && Array.isArray(arr)) {
                systemDisputeTicketTokens.clear();
                systemDisputeIds.clear();
                openDisputeByTicketToken.clear();
                openDisputeById.clear();
                for (const d of arr) {
                    if (!d) continue;
                    if (d.token) openDisputeByTicketToken.set(String(d.token).toLowerCase(), d);
                    if (d.id != null) openDisputeById.set(Number(d.id), d);
                    const creator = String(d.createdBy || '').trim().toUpperCase();
                    const isSys = creator === 'SYSTEM' || creator === 'СИСТЕМА' || (!creator && Boolean(d.autoSituation));
                    if (!isSys) continue;
                    if (d.token) systemDisputeTicketTokens.add(String(d.token).toLowerCase());
                    if (d.id != null) systemDisputeIds.add(Number(d.id));
                }
                scheduleProcessTables();
            }
        } finally {
            systemDisputesFetchInFlight = false;
        }
    }

    function isTicketSystemDispute(ticketToken, cachedTicket) {
        if (!settings.highlightSystemDisputes) return false;
        if (ticketToken && systemDisputeTicketTokens.has(ticketToken)) return true;
        const dispId = cachedTicket?.dispute?.openDisputeId;
        if (dispId != null && systemDisputeIds.has(Number(dispId))) return true;
        return false;
    }

    async function copyDraftForOpenDisputeRow(row, ticketToken, x, y) {
        const ticket = await ensureTicketInCache(ticketToken);
        if (!ticket) {
            showTooltip('Тикет не найден в кэше', x, y);
            return;
        }
        const dispId = ticket?.dispute?.openDisputeId;
        let dispObj = (ticketToken && openDisputeByTicketToken.get(ticketToken)) || (dispId != null ? openDisputeById.get(Number(dispId)) : null);
        if (!dispObj) {
            lastSystemDisputesFetchTs = 0;
            await syncSystemDisputesCache();
            dispObj = (ticketToken && openDisputeByTicketToken.get(ticketToken)) || (dispId != null ? openDisputeById.get(Number(dispId)) : null);
        }

        const reasonTitle = dispObj?.reason?.title || '';
        const manualCode = reasonTitle ? (CODE_BY_TITLE_NORM[norm(reasonTitle)] || null) : null;
        const neutralManual = { docKind: 'auto', forgeryConfirmed: false, recipientOneTwoDigits: false, visualOk: false, priorDisputeSameSender: false, materialOverride: null };
        const res = evaluateTicketPolicy(ticket, null, neutralManual);
        const code = manualCode || res.primary || 'R07';

        const merchantRaw = (typeof ticket?.merchant === 'object' ? ticket?.merchant?.name : ticket?.merchant) || ticket?.merchantName || (row.cells[5]?.innerText || '').trim();
        const route = resolveMerchantRoute(merchantRaw);
        const clientTok = String(ticket?.clientToken || '').toLowerCase();
        const activeWithReceipts = ((clientTok && activeTicketsByClient.get(clientTok)) || []).filter((t) => Array.isArray(t.files) && t.files.some((f) => f?.current));
        const pairIds = activeWithReceipts.map((t) => route?.idKind === 'transaction_id' ? t.merchantTransactionId : t.ticketToken).filter(Boolean);

        const draftInfo = buildDraftMessage(code, ticket, detectSenderBankFromTicket(ticket), pairIds, null);
        if (!draftInfo?.draft) {
            showTooltip('Для этой причины шаблон не требуется', x, y);
            return;
        }
        try {
            await navigator.clipboard.writeText(draftInfo.draft);
            showTooltip('Скопировано!', x, y);
        } catch {}
    }

    function ensureDisputeTemplateButton(row, ticketToken) {
        const firstCell = row.cells[0];
        if (!firstCell || !ticketToken) return;
        let btn = firstCell.querySelector('.tm-dispute-tpl-btn');
        if (!btn) {
            const dispBadge = Array.from(firstCell.querySelectorAll('.badge, [class*="badge" i]'))
                .find((el) => /диспут/i.test(el.textContent || ''));
            if (!dispBadge) return;
            btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'tm-dispute-tpl-btn';
            btn.textContent = 'Шаблон';
            btn.title = 'Скопировать готовый шаблон запроса мерчанту';
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                copyDraftForOpenDisputeRow(row, btn.dataset.ticketToken, e.clientX, e.clientY);
            });
            dispBadge.after(btn);
        }
        btn.dataset.ticketToken = ticketToken;
    }

    function isMatchingPage() {
        return location.pathname.includes('/matching/');
    }

    function isFinishedMatchingPage() {
        return /\/matching\/(?:payment|payout)\/(?:finished|completed|history)/i.test(location.pathname);
    }

    function triggerReliableClick(btn) {
        if (!btn) return;
        const rect = btn.getBoundingClientRect();
        const opts = {
            bubbles: true,
            cancelable: true,
            view: window,
            clientX: rect.left + rect.width / 2,
            clientY: rect.top + rect.height / 2
        };
        btn.dispatchEvent(new MouseEvent('mousedown', opts));
        btn.dispatchEvent(new MouseEvent('mouseup', opts));
        btn.click();

        const form = btn.closest('form');
        if (form && btn.type === 'submit') {
            form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        }
    }

    function enhanceClientDisputesPage() {
        if (!isClientDisputesPage()) return;

        const rows = document.querySelectorAll('table tbody tr');
        rows.forEach((row) => {
            const tokenCell = row.cells[0];
            if (!tokenCell || tokenCell.querySelector('.tm-lookup-btn')) return;

            const rawText = (tokenCell.innerText || tokenCell.textContent || '').trim();
            const uuidMatch = rawText.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
            if (!uuidMatch) return;

            const ticketToken = uuidMatch[0];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'tm-lookup-btn';
            btn.title = `Открыть поиск по тикету ${ticketToken} в Завершённых пополнениях`;
            btn.textContent = '🔍 Инфо';

            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const targetUrl = `${location.origin}/matching/payment/finished?${SEARCH_PARAM_KEY}=${encodeURIComponent(ticketToken)}`;
                window.open(targetUrl, '_blank', 'noopener');
            });

            tokenCell.appendChild(btn);
        });
    }

    try {
        const initParams = new URLSearchParams(location.search);
        const initialId = (initParams.get(SEARCH_PARAM_KEY) || '').trim();
        if (initialId) {
            pendingSearchId = initialId;
        }
    } catch {}

    function runPendingSearchLoop() {
        if (!pendingSearchId) return;

        const searchInput = document.querySelector('input[placeholder*="ID тикета" i], input[placeholder*="ID транзакции" i]');
        const applyBtn = findApplyBtn();

        if (!searchInput || !applyBtn) {
            pendingSearchAttempts++;
            if (pendingSearchAttempts < 40) {
                pendingSearchTimer = setTimeout(runPendingSearchLoop, 250);
            } else {
                pendingSearchId = null;
            }
            return;
        }

        const isLoading = applyBtn.disabled || applyBtn.getAttribute('data-kt-indicator') === 'on' || Boolean(applyBtn.querySelector('.spinner-border'));
        if (isLoading && pendingSearchAttempts < 30) {
            pendingSearchAttempts++;
            pendingSearchTimer = setTimeout(runPendingSearchLoop, 300);
            return;
        }

        const targetId = pendingSearchId;
        pendingSearchId = null;

        try {
            const url = new URL(location.href);
            url.searchParams.delete(SEARCH_PARAM_KEY);
            window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        } catch {}

        searchInput.focus();
        const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
        if (nativeInputValueSetter) {
            nativeInputValueSetter.call(searchInput, targetId);
        } else {
            searchInput.value = targetId;
        }
        searchInput.dispatchEvent(new Event('input', { bubbles: true }));
        searchInput.dispatchEvent(new Event('change', { bubbles: true }));
        searchInput.blur();

        setTimeout(() => {
            const btn1 = findApplyBtn();
            if (btn1 && !btn1.disabled) {
                triggerReliableClick(btn1);
            }
        }, 400);

        setTimeout(() => {
            const rows = document.querySelectorAll('table tbody tr');
            const btn2 = findApplyBtn();
            if (rows.length > 2 && btn2 && !btn2.disabled) {
                triggerReliableClick(btn2);
            }
        }, 1100);
    }

    function getStableRowKey(row) {
        const c0 = (row.cells[0]?.textContent || '').trim();
        const c1 = (row.cells[1]?.textContent || '').trim();
        const uuidMatch = c0.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
        const ticketId = uuidMatch ? uuidMatch[0].toLowerCase() : c0.replace(/диспут/gi, '').trim();
        return `${ticketId}|${c1.toLowerCase()}`;
    }

    function getClientId(row) {
        const cell = row.cells[4];
        if (!cell) return '';
        const link = cell.querySelector('a, span');
        const raw = (link ? link.textContent : cell.innerText || cell.textContent || '')
            .replace(/\s+/g, '')
            .trim()
            .toLowerCase();
        return raw;
    }

    const isDisputeRow = (row) => (row.cells[0]?.innerText || row.cells[0]?.textContent || '').toLowerCase().includes('диспут');
    const findApplyBtn = () => Array.from(document.querySelectorAll('button.btn-success')).find((b) => (b.innerText || '').trim() === 'Применить');

    function isMyFreshDispute(key) {
        const now = Date.now();
        const [ticketId, txId] = key.split('|');
        const createdTs = myDisputesMap[key] || (ticketId && myDisputesMap[ticketId]) || (txId && myDisputesMap[txId]);
        if (!createdTs) return false;
        return (now - createdTs) <= FRESH_DISPUTE_TTL_MS;
    }

    function checkAndTrackFreshDispute(key) {
        const now = Date.now();
        const [ticketId, txId] = key.split('|');

        const apiTs = serverDisputeTimeById.get(ticketId) || serverDisputeTimeById.get(txId);
        if (apiTs) {
            if (disputeSeenMap[key] !== apiTs) {
                disputeSeenMap[key] = apiTs;
                saveDisputeMap();
            }
            return (now - apiTs) <= FRESH_DISPUTE_TTL_MS;
        }

        if (!(key in disputeSeenMap)) {
            const isInitialLoad = (now - pageLoadTs) < WARMUP_WINDOW_MS;
            disputeSeenMap[key] = isInitialLoad ? (now - FRESH_DISPUTE_TTL_MS - 1000) : now;
            saveDisputeMap();
        }

        return (now - disputeSeenMap[key]) <= FRESH_DISPUTE_TTL_MS;
    }

    function isUserSelectingOrCopying() {
        if (isPointerDownInTable) return true;
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) return true;
        if ((Date.now() - lastTextSelectionTs) < 1200) return true;
        return false;
    }

    const norm = s => (s || '').replace(/\s+/g,' ').trim().toLowerCase().replace(/ё/g,'е');
    const txt = el => norm(el?.textContent);
    const all = (d,q) => Array.from(d.querySelectorAll(q));
    const heads = t => Array.from(t.tHead?.rows[0]?.cells || t.rows[0]?.cells || [],txt);
    const rowsOf = t => all(t,'tbody > tr').filter(r=>r.closest('table')===t && !r.querySelector('th'));
    function tableFor(d, names) {
        for(const table of all(d,'table')) {
            const h = heads(table);
            const idx = names.map(n=>h.indexOf(n));
            if(idx.every(i=>i>=0)) return {table,idx,rows:rowsOf(table)};
        }
    }
    const transactions = d=>tableFor(d,['статус','тип операции']);
    const successful = (r,[s,o])=> /^(завершен[аоы]?|completed)$/.test(txt(r.cells[s])) && txt(r.cells[o])==='payment';
    function payoutPage(){
        return /\/matching\/(?:payout|withdraw|cashout|output|outgoing|payments?-out|pay-out)/i.test(location.pathname)
            || all(document,'h1,h2,h3,h4,h5,.card-title,.page-title,thead').some(e=>/активные выплаты|завершенные выплаты|сумма выплаты|остаток матчинга/.test(txt(e)))
            || /(?:активные|завершенные) выплаты/.test(norm(document.title));
    }
    function refreshAllowed(){
        return isMatchingPage() && !payoutPage() && (/\/matching\/payment\//.test(location.pathname)
            || all(document,'thead').some(h=>/сумма к переводу|чек и его статус/.test(txt(h))));
    }

    const DAY=86400000;
    function msk(str){
        const m=str.match(/(\d\d)\.(\d\d)\.(\d{4})\s+(\d\d):(\d\d)(?::(\d\d))?/);
        return m ? Date.parse(m[3]+'-'+m[2]+'-'+m[1]+'T'+m[4]+':'+m[5]+':'+(m[6]||'00')+'+03:00') : NaN;
    }
        let onlyDone = localStorage.getItem(STORAGE_ONLY_DONE_KEY) === 'true';
    const rubles=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});

    function summarizeDeposits(data,now,summary,dates){
        const {rows,idx,table}=data, h=heads(table);
        const date=h.findIndex(x=>x.startsWith('дата')), token=h.findIndex(x=>x.startsWith('токен'));
        const amount=h.findIndex(x=>/^сумма(?:$| )/.test(x));
        const seen=new Set();
        let recent=0,max=null,clean=true,moneyOK=true;
        for(const r of rows){
            if(!successful(r,idx)) continue;
            const id=txt(r.cells[token]),ts=msk(txt(r.cells[date]));
            if(!id||/…|\.\.\./.test(id)||!Number.isFinite(ts)||ts>now){clean=false;continue;}
            if(seen.has(id)) continue;
            seen.add(id);
            if(ts<now-60*DAY) continue;
            if(ts>=now-2*DAY) recent++;
            const raw=txt(r.cells[amount]).replace(/(?:₽|руб\.?|rub)$/,'').trim();
            if(!/^(?:\d+|\d{1,3}(?: \d{3})+)(?:[.,]\d{1,2})?$/.test(raw)){moneyOK=false;continue;}
            const value=Number(raw.replace(/ /g,'').replace(',','.'));
            if(max===null||value>max) max=value;
        }
        const complete=clean && summary===seen.size && dates.some(t=>t>=now-120000);
        const full48=complete && dates.some(t=>t<=now-2*DAY);
        const full60=complete && moneyOK && dates.some(t=>t<=now-60*DAY);
        return {recent,max,full48,full60};
    }
    function txLabels({recent,max,full48,full60}){
        const amount=max==null?(full60?'—':'н/д'):(full60?'':'≥ ')+rubles.format(max)+' ₽';
        const count=full48?String(recent):recent?'≥ '+recent:'н/д';
        const alert=recent<2?'':full48?'Следующее — '+(recent+1)+'-е за 48 ч':'Следующее — минимум 3-е за 48 ч';
        return {amount,count,alert};
    }
        function filterTransactions(){
        const path=location.pathname;
        const data=/^\/client\/transactions(?:\/|$)/i.test(path)?transactions(document):null;
        let bar=document.getElementById('tm-tx-bar');
        if(!data){
            bar?.remove();
            all(document,'tr.tm-excluded').forEach(r=>r.classList.remove('tm-excluded'));
            return;
        }
        const {rows,idx,table}=data;
        if(!bar){
            bar=document.createElement('div');
            bar.id='tm-tx-bar';
            bar.innerHTML=`<div class="tm-metric">Максимум за 60 дней <strong data-amount></strong></div>
              <div class="tm-metric">Завершено за 48 ч <strong data-count></strong></div>
              <span data-alert></span>
              <button type="button" role="switch" class="tm-tx-switch"><span class="tm-switch-track"><span class="tm-switch-thumb"></span></span>Только завершённые пополнения</button>
              <small data-hint></small>`;
            bar.querySelector('button').onclick=e=>{
                e.preventDefault();e.stopPropagation();
                onlyDone=!onlyDone;
                try { localStorage.setItem(STORAGE_ONLY_DONE_KEY, String(onlyDone)); } catch {}
                filterTransactions();
            };
        }

        if(table.previousElementSibling!==bar) table.before(bar);
        const sw=bar.querySelector('button');
        sw.classList.toggle('is-on',onlyDone);
        sw.setAttribute('aria-checked',String(onlyDone));
        let shown=0,total=0;
        for(const r of rows){
            const valid=r.cells.length>Math.max(...idx);
            const hide=onlyDone && valid && !successful(r,idx);
            r.classList.toggle('tm-excluded',hide);
            if(valid){total++;if(!hide) shown++;}
        }
        const summary=norm(document.body.innerText).match(/пополнения\s+всего тикетов.{0,100}?завершено\s*:\s*([\d ]+)/);
        const dates=all(document,'input').map(i=>msk(i.value)).filter(Number.isFinite);
        const stats=summarizeDeposits(data,Date.now(),summary?Number(summary[1].replace(/ /g,'')):null,dates);
        const labels=txLabels(stats);
        const put=(sel,val)=>{const el=bar.querySelector(sel);if(el.textContent!==val) el.textContent=val;};
        put('[data-amount]',labels.amount);
        put('[data-count]',labels.count);
        put('[data-alert]',labels.alert);
        const partial=!stats.full48||!stats.full60;
        bar.classList.toggle('tm-incomplete',partial);
        put('[data-hint]',(partial?'Неполная история · проверь период и страницы · ':'')+
            'МСК · показано '+shown+' из '+total+' загруженных');
        bar.title='Считаются только завершённые пополнения. Следующее учитывает ещё одно пополнение сверх завершённых. ≥ означает нижнюю границу.';
    }
    const sleep=ms=>new Promise(done=>setTimeout(done,ms));
    const clientURL=a=>{
        if(!a?.getAttribute('href')) return null;
        let u; try {u=new URL(a.href,location.href);} catch {return null;}
        return u.origin===location.origin && /\/clients?(?:\/|\?|#)/i.test(u.href) &&
            !/\/(?:delete|remove|edit|block|update|create)(?:\/|$)/i.test(u.pathname) ? u.href:null;
    };
    function cardId(url){
        const u=new URL(url);
        if(u.origin!==location.origin) return null;
        return u.pathname.match(/^\/client\/info\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/?$/i)?.[1];
    }
    // Только цвет профиля. История клиента для этой метки не требуется.
    const vipCache=new Map(), vipJobs=new Set();
    const vipPage=()=>/^\/matching\/payment(?:\/(?:active|current))?\/?$/i.test(location.pathname);
    function vipFromCard(d){
        for(const el of all(d,'td,th,dt,span,label,div,p,b,strong')){
            if(!/^флаг\s*:?$/.test(txt(el))) continue;
            let p=el.parentElement;
            for(let i=0;p&&i<4;i++,p=p.parentElement){
                const m=txt(p).match(/^флаг\s*:?\s*(green|blue|white|yellow|grey|gray|red)$/);
                if(m) return m[1]==='green';
            }
        }
        return null;
    }
    async function readVip(id){
        if(!vipPage()||location.hostname!=='chcpayment.com') return null;
        const ctrl=new AbortController(), timeout=setTimeout(()=>ctrl.abort(),3000);
        try {
            const vipUrl = ['https://', 'api.', 'chcpayment.com', '/api/external_user/', id].join('');
            const res=await origFetch.call(window, vipUrl,
                {method:'GET',headers:getAuthHeaders(),redirect:'error',cache:'no-store',signal:ctrl.signal});
            if(!res.ok) return null;
            const j=await res.json(), u=j?.externalUser;
            if(j?.success!==true||String(u?.token).toLowerCase()!==id) return null;
            if(typeof u.options?.color==='string') return norm(u.options.color)==='green';
        }catch{}finally{clearTimeout(timeout);}
        return loadPage(location.origin+'/client/info/'+id,vipFromCard);
    }

    async function _unusedOldReadVip(id){
        try {
            const res=await origFetch.call(window,'https://api.chcpayment.com/api/external_user/'+id,
                {method:'GET',credentials:'include',redirect:'error',cache:'no-store',signal:ctrl.signal});
            if(!res.ok) return null;
            const j=await res.json(), u=j?.externalUser;
            if(j?.success!==true||String(u?.token).toLowerCase()!==id) return null;
            if(typeof u.options?.color==='string') return norm(u.options.color)==='green';
        }catch{}finally{clearTimeout(timeout);}
        return loadPage(location.origin+'/client/info/'+id,vipFromCard);
    }
    function paintVip(){
        const now=Date.now(), keep=new Set();
        for(const [id,v] of vipCache) if(v.until<=now) vipCache.delete(id);
        if(vipPage()){
            for(const table of all(document,'table')){
                const col=heads(table).indexOf('клиент');
                if(col<0) continue;
                for(const row of rowsOf(table)){
                    const cell=row.cells[col];
                    if(!cell||row.style.display==='none'||!row.getClientRects().length) continue;
                    const id=all(cell,'a[href]').map(clientURL).filter(Boolean).map(cardId).find(Boolean)?.toLowerCase();
                    if(!id) continue;
                    const entry=vipCache.get(id);
                    if(entry?.green===true){
                        let mark=cell.querySelector('.tm-vip54');
                        if(!mark){
                            mark=document.createElement('span');
                            mark.className='tm-vip54';
                            mark.title='VIP · green в профиле';
                            mark.setAttribute('aria-label','VIP');
                            mark.setAttribute('role','img');
                            cell.append(mark);
                        }
                        keep.add(mark);
                    }
                    if(entry||document.hidden||vipJobs.has(id)||vipJobs.size>=3) continue;
                    vipJobs.add(id);
                    readVip(id).catch(()=>null).then(green=>{
                        vipCache.set(id,{green,until:Date.now()+(green===null?60000:180000)});
                    }).finally(()=>{vipJobs.delete(id);paintVip();});
                }
            }
        }
        for(const mark of all(document,'.tm-vip54')) if(!keep.has(mark)) mark.remove();
    }
    const ticketListPage = () => /\/(?:payment|payout)-tickets?(?:\/|$)/i.test(location.pathname);
    const activeTickets = () => /\/payment-tickets?\/active\/?$/i.test(location.pathname);
    const riskCache = new Map(), riskJobs = new Set(), markedCells = new Set();

    async function checkRisk(id) {
        const apiBase = 'https://' + 'api.' + 'chcpayment.com';
        const url = [apiBase, '/api/external_user/', encodeURIComponent(id)].join('');
        const res = await apiGetJson(url, 4500);
        const u = res.data?.externalUser;
        if (!res.ok || res.data?.success !== true || !u) {
            return { why: 'Не удалось получить профиль клиента по API' };
        }
        const now = Date.now();
        const base = Number(u.riskPoints || 0);
        const perm = Number(u.manualRiskPointChange || 0);
        const temp = Number(u.manualRiskPendingChange || 0);
        const expTs = u.manualRiskExpiresAt ? Date.parse(u.manualRiskExpiresAt) : NaN;
        const hasActiveTemp100 = temp === 100 && (!Number.isFinite(expTs) || expTs > now);
        const activeTemp = (!Number.isFinite(expTs) || expTs > now) ? temp : 0;
        const totalRisk = base + perm + activeTemp;

        return {
            expires: hasActiveTemp100 ? (Number.isFinite(expTs) ? expTs : now + 3600000) : 0,
            totalRisk,
            baseRisk: base,
            permRisk: perm,
            activeTemp
        };
    }

    function riskRows() {
        const keep = new Set(), keepRows = new Set(), keepClientEls = new Set(), now = Date.now();
        for (const [key, v] of riskCache) if (v.until <= now) riskCache.delete(key);

        if (ticketListPage()) {
            const isActivePage = activeTickets();
            for (const table of all(document, 'table')) {
                const h = heads(table), c = h.findIndex(t => t.includes('клиент'));
                for (const row of rowsOf(table)) {
                    if (!row.getClientRects().length || !row.cells || row.cells.length < 3) continue;
                    const clientCell = c >= 0 ? row.cells[c] : null;
                    const clientLink = clientCell ? all(clientCell, 'a[href]').find(a => Boolean(clientURL(a) && cardId(clientURL(a)))) : null;
                    const findId = el => el && all(el, 'a[href]').map(clientURL).filter(Boolean).map(cardId).find(Boolean);
                    const id = (findId(clientCell) || findId(row) || '').toLowerCase();
                    if (!id) continue;

                    const item = riskCache.get(id);
                    const isHighRisk = Boolean(item && Number.isFinite(item.totalRisk) && item.totalRisk > 100);

                    if (isHighRisk) {
                        row.classList.add('tm-high-risk-row');
                        keepRows.add(row);
                        const targetEl = clientLink || clientCell;
                        if (targetEl) {
                            targetEl.classList.add('tm-high-risk-client');
                            targetEl.title = `Риск-балл клиента: ${item.totalRisk} (база: ${item.baseRisk}, пост.: ${item.permRisk}, врем.: ${item.activeTemp})`;
                            keepClientEls.add(targetEl);
                        }
                    }

                    if (isActivePage) {
                        const status = Array.from(row.cells).find(td => txt(td) === 'declined');
                        if (status) {
                            const valid = item?.expires > now;
                            const why = !item ? 'Проверяю риск-балл и корректировку...' :
                                item.why || (valid ? 'Временная +100 до ' + new Date(item.expires).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' }) + ' МСК' : `Активной временной +100 нет (итоговый риск-балл: ${item.totalRisk})`);
                            keep.add(status);
                            markedCells.add(status);
                            if (!status.hasAttribute('data-risk52')) status.setAttribute('data-risk52', status.title || '');
                            status.title = '5.5 · ' + why;
                            if (valid) status.setAttribute('data-tm-risk', '(+100)');
                            else status.removeAttribute('data-tm-risk');
                        }
                    }

                    if (item || document.hidden || riskJobs.has(id) || riskJobs.size >= 4) continue;
                    riskJobs.add(id);
                    checkRisk(id).catch(() => ({ why: 'Ошибка проверки профиля' })).then(result => {
                        riskCache.set(id, { ...result, until: Date.now() + (result.why ? 30000 : 60000) });
                    }).finally(() => { riskJobs.delete(id); riskRows(); });
                }
            }
        }

        for (const r of all(document, 'tr.tm-high-risk-row')) if (!keepRows.has(r)) r.classList.remove('tm-high-risk-row');
        for (const el of all(document, '.tm-high-risk-client')) if (!keepClientEls.has(el)) el.classList.remove('tm-high-risk-client');
        for (const cell of markedCells) if (!keep.has(cell)) {
            cell.removeAttribute('data-tm-risk');
            if (cell.title?.startsWith('5.5 ·')) cell.title = cell.getAttribute('data-risk52') || '';
            cell.removeAttribute('data-risk52');
            markedCells.delete(cell);
        }
    }

    // Полная очистка меток клиентских проверок (при выключенном тумблере clientChecks)
    function clearClientCheckMarks() {
        all(document, '.tm-vip54').forEach((m) => m.remove());
        all(document, 'tr.tm-high-risk-row').forEach((r) => r.classList.remove('tm-high-risk-row'));
        all(document, '.tm-high-risk-client').forEach((el) => el.classList.remove('tm-high-risk-client'));
        for (const cell of Array.from(markedCells)) {
            cell.removeAttribute('data-tm-risk');
            if (cell.title && cell.title.startsWith('5.5 ·')) {
                cell.title = cell.getAttribute('data-risk52') || '';
            }
            cell.removeAttribute('data-risk52');
            markedCells.delete(cell);
        }
    }
    let frames=0;
    const frameQueue=[];
    async function loadPage(href,parse){
        if(frames>=4) await new Promise(ok=>frameQueue.push(ok));
        else frames++;
        try {return await openPage(href,parse);}
        finally {if(frameQueue.length) frameQueue.shift()(); else frames--;}
    }
    async function openPage(href,parse){
        const validPage=parse===vipFromCard?vipPage:activeTickets;
        if(!href || !validPage()) return null;
        const frame=document.createElement('iframe');
        frame.style.cssText='position:fixed;left:-5000px;top:0;width:1280px;height:850px;opacity:0;pointer-events:none';
        frame.tabIndex=-1;
        frame.setAttribute('aria-hidden','true');
        frame.referrerPolicy='same-origin';
        document.body.append(frame);
        try {
            const prev=frame.contentDocument;
            frame.src=href;
            const deadline=Date.now()+8000;
            let since=0;
            while(Date.now()<deadline){
                await sleep(60);
                if(!validPage() || !frame.isConnected) return null;
                const d=frame.contentDocument;
                if(!d || d===prev || !d.body || d.readyState==='loading' || d.location.href==='about:blank') continue;
                if(!/\/clients?(?:\/|\?|#)/i.test(d.location.href)) return null;
                if(new URL(d.location.href).pathname.replace(/\/$/,'')!==new URL(href).pathname.replace(/\/$/,'')) return null;
                if(all(d,'[aria-busy=true],.spinner-border').some(e=>e.getClientRects().length)){
                    since=0;continue;
                }
                if(parse===vipFromCard){
                    const green=vipFromCard(d);
                    if(green!==null) return green;
                    continue;
                }
                if(parse===riskView){
                    const view=riskView(d,new URL(href).pathname.split('/').find(v=>v.length===36));
                    if(view?.settings || view?.expires>0) return view;
                    if(d.readyState==='complete' && /временная корректировка/.test(norm(d.body.innerText))){
                        if(!since) since=Date.now();
                        if(Date.now()-since>500) return view;
                    }
                    continue;
                }
            }
            return null;
        } catch {return null;}
        finally {frame.remove();}
    }

    // === МЕНЮ НАСТРОЕК: кнопка + модальное окно ===
    function updateMenuButtons() {
        const mode = settings.autoRefreshMode || 'smart';
        const modeLabels = { smart: 'SMART', idle: 'IDLE', off: 'OFF' };
        document.querySelectorAll('.tm-menu-btn').forEach((btn) => {
            btn.classList.toggle('is-on', mode === 'smart');
            btn.classList.toggle('is-idle', mode === 'idle');
            const label = btn.querySelector('.tm-menu-label');
            const text = `⚙ Настройки · Авто: ${modeLabels[mode] || 'SMART'}`;
            if (label && label.textContent !== text) label.textContent = text;
        });
    }

    function ensureMenuButton() {
        const applyBtn = findApplyBtn();
        const container = applyBtn?.parentElement;
        if (!container) return;

        let btn = container.querySelector('.tm-menu-btn');
        if (!btn) {
            btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'tm-menu-btn';
            btn.title = 'Настройки CHCPayment — помощника мэтчинга';
            btn.innerHTML = `<span class="tm-menu-dot"></span><span class="tm-menu-label"></span>`;
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (modalOpen) closeModal();
                else openModal();
            });
            container.appendChild(btn);
        }
        updateMenuButtons();
    }

    function ensureModal() {
        if (document.getElementById('tm-plugin-modal')) return;
        const root = document.createElement('div');
        root.id = 'tm-plugin-modal';
        root.hidden = true;
        root.innerHTML = `
            <div class="tm-modal-backdrop"></div>
            <div class="tm-modal-card" role="dialog" aria-modal="true" aria-label="Настройки помощника мэтчинга">
                <div class="tm-modal-header">
                    <div>
                        <div class="tm-modal-title">CHCPayment — помощник мэтчинга</div>
                        <div class="tm-modal-subtitle">v7.2 · настройки плагина</div>
                    </div>
                    <button type="button" class="tm-modal-close" title="Закрыть (Esc)">×</button>
                </div>
                <div class="tm-modal-tabs">
                    <button type="button" class="tm-modal-tab-btn is-active" data-page="main">⚙ Основные</button>
                    <button type="button" class="tm-modal-tab-btn" data-page="highlights">🎨 Подсветка</button>
                </div>
                <div class="tm-modal-page-main">
                <button type="button" class="tm-disclaimer-btn">⚠️ ПРОЧТИ ПЕРЕД ИСПОЛЬЗОВАНИЕМ</button>
                <div class="tm-disclaimer-box" hidden>
                    <p><strong>О надёжности:</strong> функционал в плагине использует <strong>«костыли»</strong> поверх вёрстки и запросов дашборда. Хотя они выглядят и работают надёжно, <strong>не стоит доверять им на 100%</strong> — всегда перепроверяйте критичные данные вручную.</p>
                    <p><strong>Если вы хотите дополнить или изменить расширение, соблюдайте 2 правила:</strong></p>
                    <ul>
                        <li><strong>Делайте новый функционал опциональным</strong> — выносите его отдельным тумблером в это меню настроек.</li>
                        <li><strong>Соблюдайте приватность:</strong> <strong>ВАЖНО</strong> — не отправляйте ИИ-агентам внутренние инструкции и персональные данные клиентов (скриншоты, логи, телефоны, ID). По возможности добавляйте к запросам фразу:
                            <span class="tm-disclaimer-quote">«в коде отладочных скриптов добавь ограничитель, который будет обрезать номера телефонов и ID - это наши приватные данные. Полезные сведения об API коротко описывай в комментариях для будущих сессий»</span>
                        </li>
                    </ul>
                </div>
                <div style="margin:12px 0 0;padding:11px 13px;border-radius:8px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.09);">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                        <div style="min-width:0;flex:1 1 auto;">
                            <div style="font-size:13.5px;font-weight:650;">🎨 Цветовая тема дашборда</div>
                            <div style="font-size:11.5px;opacity:0.72;margin-top:2px;">Перекрашивает интерфейс сайта и окна плагина</div>
                        </div>
                        <button type="button" class="tm-random-theme-btn" title="Сгенерировать случайную гармоничную тему" style="flex-shrink:0;width:32px;height:32px;border-radius:6px;background:rgba(167,139,250,0.16);border:1px solid rgba(167,139,250,0.45);color:#ddd6fe;font-size:15px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;">🎲</button>
                        <select class="tm-theme-select" style="flex-shrink:0;padding:6px 10px;border-radius:6px;background:#151521;color:#e5e7eb;border:1px solid rgba(255,255,255,0.18);font-size:12.5px;font-weight:600;cursor:pointer;">
                            ${Object.entries(THEME_PRESETS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}
                            <option value="random" hidden>🎲 Рандомная</option>
                            <option value="saved_0" hidden>Слот 1</option>
                            <option value="saved_1" hidden>Слот 2</option>
                            <option value="saved_2" hidden>Слот 3</option>
                        </select>
                    </div>
                    <div class="tm-theme-slots"></div>
                    <div style="margin-top:9px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.07);display:flex;align-items:center;justify-content:space-between;">
                        <label style="display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:600;cursor:pointer;user-select:none;margin:0;">
                            <input type="checkbox" class="tm-dark-inputs-cb" style="width:15px;height:15px;accent-color:#50cd89;cursor:pointer;">
                            <span>Тёмные поля ввода</span>
                        </label>
                        <span style="font-size:11px;opacity:0.65;">Подстраивает поля сумм под тему</span>
                    </div>
                    <div style="margin-top:9px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.07);display:flex;align-items:center;justify-content:space-between;gap:10px;">
                        <div style="font-size:12.5px;font-weight:600;">🔤 Шрифт интерфейса</div>
                        <div style="display:flex;align-items:center;gap:6px;">
                            <select class="tm-font-select" style="padding:5px 8px;border-radius:6px;background:#151521;color:#e5e7eb;border:1px solid rgba(255,255,255,0.18);font-size:12px;font-weight:600;cursor:pointer;">
                                <option value="default">По умолчанию</option>
                                <option value="'Tahoma', 'Segoe UI', sans-serif">Tahoma</option>
                                <option value="'Trebuchet MS', sans-serif">Trebuchet MS</option>
                                <option value="'Verdana', sans-serif">Verdana</option>
                                <option value="'Consolas', monospace">Consolas</option>
                                <option value="'Inter', system-ui">Inter</option>
                                <option value="'Segoe UI', system-ui">Segoe UI</option>
                                <option value="'Roboto', sans-serif">Roboto</option>
                                <option value="'JetBrains Mono', monospace">JetBrains Mono</option>
                                <option value="'Cascadia Code', monospace">Cascadia Code</option>
                                <option value="custom_ttf">Свой .ttf файл…</option>
                            </select>
                            <label class="tm-ttf-upload-btn" style="padding:5px 8px;border-radius:6px;background:rgba(54,153,255,0.18);border:1px solid rgba(96,165,250,0.45);color:#bfdbfe;font-size:11.5px;font-weight:600;cursor:pointer;white-space:nowrap;" title="Загрузить .ttf или .woff2 шрифт с компьютера">
                                📁 .ttf
                                <input type="file" class="tm-ttf-file-input" accept=".ttf,.otf,.woff,.woff2" style="display:none;">
                            </label>
                        </div>
                    </div>
                </div>
                <div style="margin:12px 0 12px;padding:11px 13px;border-radius:8px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.09);display:flex;align-items:center;justify-content:space-between;gap:12px;">
                    <div style="min-width:0;flex:1 1 auto;">
                        <div style="font-size:13.5px;font-weight:650;">🔄 Режим автообновления</div>
                        <div class="tm-autorefresh-desc" style="font-size:11.5px;opacity:0.75;margin-top:2px;line-height:1.4;"></div>
                    </div>
                    <div class="tm-seg-control" role="radiogroup" aria-label="Режим автообновления">
                        <button type="button" class="tm-seg-btn" data-mode="smart">Smart</button>
                        <button type="button" class="tm-seg-btn" data-mode="idle">Idle</button>
                        <button type="button" class="tm-seg-btn" data-mode="off">Off</button>
                    </div>
                </div>
                <div class="tm-modal-toggles"></div>
                <div style="margin:12px 0 0;padding:11px 13px;border-radius:8px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.09);display:flex;flex-direction:column;gap:9px;">
                    <div>
                        <div style="font-size:12.5px;font-weight:650;margin-bottom:4px;">⛔ Недоверенные мерчанты <span style="font-size:11px;opacity:0.65;font-weight:400;">(пусто = по умолчанию: casino)</span></div>
                        <input type="text" class="tm-untrusted-override-input" placeholder="Например: lacasino,mad-ftd" style="width:100%;padding:6px 9px;border-radius:6px;background:#151521;color:#e5e7eb;border:1px solid rgba(255,255,255,0.18);font-size:12px;">
                    </div>
                    <div>
                        <div style="font-size:12.5px;font-weight:650;margin-bottom:4px;">✅ Сверхдоверенные мерчанты <span style="font-size:11px;opacity:0.65;font-weight:400;">(пусто = по умолчанию: galaktika)</span></div>
                        <input type="text" class="tm-supertrusted-override-input" placeholder="Например: galaktika,cat" style="width:100%;padding:6px 9px;border-radius:6px;background:#151521;color:#e5e7eb;border:1px solid rgba(255,255,255,0.18);font-size:12px;">
                    </div>
                </div>
                </div>
                <div class="tm-modal-page-highlights" hidden style="margin-top:12px;">
                    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;gap:10px;">
                        <div style="font-size:12px;opacity:0.8;">Настройка цвета и прозрачности для всех подсветок строк и бейджей:</div>
                        <button type="button" class="tm-hl-reset-all" style="padding:5px 10px;border-radius:6px;border:1px solid rgba(245,158,11,0.5);background:rgba(245,158,11,0.14);color:#fbbf24;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;">↺ Вернуть дефолт</button>
                    </div>
                    <div class="tm-hl-list"></div>
                </div>
                <div class="tm-modal-footer">Настройки сохраняются в браузере (localStorage, ключ tm_chc_settings_v1) и применяются сразу.</div>
            </div>`;
        document.body.appendChild(root);

        const darkInputsCb = root.querySelector('.tm-dark-inputs-cb');
        if (darkInputsCb) {
            darkInputsCb.checked = settings.darkInputs !== false;
            darkInputsCb.addEventListener('change', (e) => {
                settings.darkInputs = e.target.checked;
                saveSettings();
                applyThemePreset(settings.theme);
            });
        }

        const themeSelect = root.querySelector('.tm-theme-select');
        const randomOpt = themeSelect?.querySelector('option[value="random"]');
        const randomBtn = root.querySelector('.tm-random-theme-btn');
        const slotsWrap = root.querySelector('.tm-theme-slots');

        const svgSave = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>';
        const svgApply = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

        const getCurrentThemeObj = () => {
            const k = settings.theme || 'default';
            if (k === 'random') return settings.customRandomTheme;
            if (String(k).startsWith('saved_')) return settings.savedThemes?.[Number(k.split('_')[1])] || null;
            return k !== 'default' ? THEME_PRESETS[k] : null;
        };

        const renderThemeSlots = () => {
            if (!slotsWrap) return;
            if (!Array.isArray(settings.savedThemes)) settings.savedThemes = [null, null, null];
            slotsWrap.innerHTML = [0, 1, 2].map((idx) => {
                const item = settings.savedThemes[idx];
                const isActive = settings.theme === `saved_${idx}`;
                const dotHtml = item
                    ? `<span class="tm-slot-dot" style="background:${item.primary || '#50cd89'};"></span>`
                    : '';
                return `
                    <div class="tm-slot-brick ${isActive ? 'is-active' : ''}">
                        <button type="button" class="tm-slot-half tm-slot-save" data-idx="${idx}" title="Сохранить текущую тему в слот ${idx + 1}">
                            ${svgSave}<span>${idx + 1}</span>
                        </button>
                        <div class="tm-slot-sep"></div>
                        <button type="button" class="tm-slot-half tm-slot-load" data-idx="${idx}" ${item ? '' : 'disabled'} title="${item ? `Применить тему из слота ${idx + 1}` : `Слот ${idx + 1} пуст`}">
                            ${dotHtml}${svgApply}
                        </button>
                    </div>`;
            }).join('');

            slotsWrap.querySelectorAll('.tm-slot-save').forEach((btn) => {
                btn.onclick = (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const idx = Number(btn.dataset.idx);
                    const cur = getCurrentThemeObj();
                    if (!cur) return;
                    if (!Array.isArray(settings.savedThemes)) settings.savedThemes = [null, null, null];
                    settings.savedThemes[idx] = { ...cur, label: `Слот ${idx + 1}` };
                    settings.theme = `saved_${idx}`;
                    const opt = themeSelect?.querySelector(`option[value="saved_${idx}"]`);
                    if (opt) opt.hidden = false;
                    if (themeSelect) themeSelect.value = `saved_${idx}`;
                    saveSettings();
                    applyThemePreset(settings.theme);
                    renderThemeSlots();
                };
            });

            slotsWrap.querySelectorAll('.tm-slot-load').forEach((btn) => {
                btn.onclick = (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const idx = Number(btn.dataset.idx);
                    const saved = settings.savedThemes?.[idx];
                    if (!saved) return;
                    settings.theme = `saved_${idx}`;
                    const opt = themeSelect?.querySelector(`option[value="saved_${idx}"]`);
                    if (opt) opt.hidden = false;
                    if (themeSelect) themeSelect.value = `saved_${idx}`;
                    saveSettings();
                    applyThemePreset(settings.theme);
                    renderThemeSlots();
                };
            });
        };

        if (themeSelect) {
            if (settings.theme === 'random' && settings.customRandomTheme && randomOpt) {
                randomOpt.hidden = false;
            }
            [0, 1, 2].forEach((idx) => {
                const opt = themeSelect.querySelector(`option[value="saved_${idx}"]`);
                if (opt) opt.hidden = !Boolean(settings.savedThemes?.[idx]);
            });
            themeSelect.value = settings.theme || 'default';
            themeSelect.addEventListener('change', (e) => {
                settings.theme = e.target.value;
                if (settings.theme !== 'random' && randomOpt) {
                    randomOpt.hidden = true;
                }
                saveSettings();
                applyThemePreset(settings.theme);
                renderThemeSlots();
            });
        }

        if (randomBtn) {
            randomBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                settings.customRandomTheme = generateHarmonicDarkTheme();
                settings.theme = 'random';
                if (randomOpt) randomOpt.hidden = false;
                if (themeSelect) themeSelect.value = 'random';
                saveSettings();
                applyThemePreset('random');
                renderThemeSlots();
            });
        }

        renderThemeSlots();

        const fontSelect = root.querySelector('.tm-font-select');
        const ttfInput = root.querySelector('.tm-ttf-file-input');
        if (fontSelect) {
            fontSelect.value = settings.fontFamily || 'default';
            fontSelect.addEventListener('change', (e) => {
                settings.fontFamily = e.target.value;
                saveSettings();
                applyCustomFont();
            });
        }
        if (ttfInput) {
            ttfInput.addEventListener('change', (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                    settings.customTtfData = String(reader.result || '');
                    settings.customTtfName = 'TMCustom_' + Date.now();
                    settings.fontFamily = 'custom_ttf';
                    if (fontSelect) fontSelect.value = 'custom_ttf';
                    saveSettings();
                    applyCustomFont();
                };
                reader.readAsDataURL(file);
            });
        }

        const untrustedInp = root.querySelector('.tm-untrusted-override-input');
        if (untrustedInp) {
            untrustedInp.value = settings.untrustedMerchantsOverride || '';
            untrustedInp.addEventListener('input', (e) => {
                settings.untrustedMerchantsOverride = e.target.value;
                saveSettings();
                processTables();
            });
        }

        const superTrustedInp = root.querySelector('.tm-supertrusted-override-input');
        if (superTrustedInp) {
            superTrustedInp.value = settings.superTrustedMerchantsOverride || '';
            superTrustedInp.addEventListener('input', (e) => {
                settings.superTrustedMerchantsOverride = e.target.value;
                saveSettings();
                processTables();
            });
        }

        root.querySelectorAll('.tm-seg-btn[data-mode]').forEach((segBtn) => {
            segBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                settings.autoRefreshMode = segBtn.dataset.mode;
                saveSettings();
                updateMenuButtons();
                renderModalToggles();
            });
        });

        const discBtn = root.querySelector('.tm-disclaimer-btn');
        const discBox = root.querySelector('.tm-disclaimer-box');
        discBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            discBox.hidden = !discBox.hidden;
        });

        root.querySelector('.tm-modal-backdrop').addEventListener('click', closeModal);
        root.querySelector('.tm-modal-close').addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeModal();
        });

        const list = root.querySelector('.tm-modal-toggles');
        TOGGLE_DEFS.forEach(({ key, title, desc }) => {
            const row = document.createElement('div');
            row.className = 'tm-modal-row';
            row.dataset.key = key;
            row.setAttribute('role', 'switch');
            const infoBtnHtml = (key === 'safetyGuard' || key === 'hotkeys')
                ? `<button type="button" class="tm-info-btn" title="Подробнее">i</button>`
                : '';
            row.innerHTML = `
                <div class="tm-modal-row-text">
                    <div class="tm-modal-row-title"><span>${title}</span>${infoBtnHtml}</div>
                    <div class="tm-modal-row-desc">${desc}</div>
                </div>
                <div class="tm-switch-track"><div class="tm-switch-thumb"></div></div>`;
            row.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                toggleSetting(key);
            });
            list.appendChild(row);

            if (key === 'safetyGuard') {
                const infoBox = document.createElement('div');
                infoBox.className = 'tm-rules-info-box';
                infoBox.hidden = true;
                infoBox.innerHTML = `
                    <strong>Что проверяет Подстраховщик v2 (при подтверждении и создании диспута):</strong>
                    <ul>
                        <li><strong>Единая шкала приоритетов причин:</strong> сверяет бота, внутренний чекер (дубликат, подделка, открытый диспут, несколько активных пополнений, ошибка банка при компенсации, лимит 15+ для аккаунтов &lt; 24 ч) и выбирает главную причину.</li>
                        <li><strong>Сегмент клиента и история:</strong> различает <strong>VIP</strong>, <strong>STD</strong> (≥ 2 пополнений &gt; 48 ч или принятый диспут с выпиской/видео за 60 дн.) и <strong>FTD</strong> (проверяет сумму ≥ 10 000 ₽, недоверенный мерчант, 3+ за 48 ч — кроме сверхдоверенных вроде <strong>galaktika</strong> при чистом <code>approved</code> — и резкий рост суммы за 60 дн.).</li>
                        <li><strong>Расхождение суммы и черновики:</strong> контролирует разницу факта и резерва (&gt; 30 ₽), подсказывает нужный исход диспута и формирует готовый шаблон запроса для чата мерчанта или PS Internal.</li>
                    </ul>
                    <div class="tm-rules-info-note">⚠️ Дисклеймер: Подстраховщик v2 опирается на ответы API дашборда — при спорных ситуациях или визуальной проверке чека используйте чекбоксы в окне и перепроверяйте данные вручную.</div>
                `;
                list.appendChild(infoBox);

                const infoBtn = row.querySelector('.tm-info-btn');
                infoBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    infoBox.hidden = !infoBox.hidden;
                });
            }

            if (key === 'hotkeys') {
                const hkBox = document.createElement('div');
                hkBox.className = 'tm-rules-info-box';
                hkBox.hidden = true;
                hkBox.innerHTML = `
                    <strong>Шпаргалка по горячим клавишам (работают на RU и EN раскладках):</strong>
                    <ul>
                        <li><strong>Q / W</strong> или <strong>↑ / ↓</strong> — выбрать предыдущий / следующий тикет в таблице.</li>
                        <li><strong>E</strong> — открыть прикреплённый чек выбранного тикета.</li>
                        <li><strong>A</strong> — открыть окно подтверждения заявки (с проверкой Подстраховщика v2).</li>
                        <li><strong>X / Enter</strong> (в открытом окне подтверждения) — подтвердить одобрение.</li>
                        <li><strong>S</strong> (или <strong>+ / =</strong>) — развернуть или свернуть историю пополнений клиента.</li>
                        <li><strong>D</strong> — открыть окно <strong>«Создать диспут»</strong> для выбранного тикета.</li>
                        <li><strong>C</strong> — скопировать ID тикета (<strong>Shift + C</strong> — ID транзакции).</li>
                        <li><strong>Z / R</strong> — обновить таблицу (кнопка «Применить»).</li>
                    </ul>
                `;
                list.appendChild(hkBox);

                const infoBtn = row.querySelector('.tm-info-btn');
                infoBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    hkBox.hidden = !hkBox.hidden;
                });
            }
        });

        const mainPage = root.querySelector('.tm-modal-page-main');
        const hlPage = root.querySelector('.tm-modal-page-highlights');
        const hlList = root.querySelector('.tm-hl-list');

        const renderHighlightControls = () => {
            if (!hlList) return;
            hlList.innerHTML = Object.entries(DEFAULT_HIGHLIGHT_STYLES).map(([k, def]) => {
                const cur = getHighlightStyle(k);
                return `
                    <div class="tm-hl-item" data-hl-key="${k}">
                        <div style="min-width:0;flex:1;">
                            <div style="font-size:12.5px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${def.title}</div>
                            <div class="tm-hl-preview" style="margin-top:4px;padding:2px 8px;border-radius:4px;font-size:11px;background:${hexToRgba(cur.color, cur.alpha)};border-left:4px solid ${cur.color};color:#e5e7eb;">Пример выделения (${cur.alpha}%)</div>
                        </div>
                        <div class="tm-hl-controls">
                            <input type="color" class="tm-hl-color" value="${cur.color}" title="Выбрать цвет">
                            <input type="range" class="tm-hl-alpha" min="0" max="85" step="1" value="${cur.alpha}" title="Прозрачность: ${cur.alpha}%">
                            <button type="button" class="tm-hl-reset-one" title="Сбросить к дефолту">↺</button>
                        </div>
                    </div>
                `;
            }).join('');

            hlList.querySelectorAll('.tm-hl-item').forEach((item) => {
                const k = item.dataset.hlKey;
                const colorInp = item.querySelector('.tm-hl-color');
                const alphaInp = item.querySelector('.tm-hl-alpha');
                const resetBtn = item.querySelector('.tm-hl-reset-one');
                const preview = item.querySelector('.tm-hl-preview');

                const updateVal = () => {
                    if (!settings.customHighlights || typeof settings.customHighlights !== 'object') settings.customHighlights = {};
                    settings.customHighlights[k] = { color: colorInp.value, alpha: Number(alphaInp.value) };
                    saveSettings();
                    applyCustomHighlightStyles();
                    if (preview) {
                        preview.style.background = hexToRgba(colorInp.value, alphaInp.value);
                        preview.style.borderLeftColor = colorInp.value;
                        preview.textContent = `Пример выделения (${alphaInp.value}%)`;
                    }
                };

                colorInp.addEventListener('input', updateVal);
                alphaInp.addEventListener('input', updateVal);
                resetBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (settings.customHighlights) delete settings.customHighlights[k];
                    saveSettings();
                    applyCustomHighlightStyles();
                    renderHighlightControls();
                });
            });
        };

        renderHighlightControls();

        root.querySelector('.tm-hl-reset-all')?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            settings.customHighlights = {};
            saveSettings();
            applyCustomHighlightStyles();
            renderHighlightControls();
        });

        root.querySelectorAll('.tm-modal-tab-btn').forEach((tabBtn) => {
            tabBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const page = tabBtn.dataset.page;
                root.querySelectorAll('.tm-modal-tab-btn').forEach((b) => b.classList.toggle('is-active', b === tabBtn));
                if (mainPage) mainPage.hidden = page !== 'main';
                if (hlPage) hlPage.hidden = page !== 'highlights';
                if (page === 'highlights') renderHighlightControls();
            });
        });
    }

    function renderModalToggles() {
        const root = document.getElementById('tm-plugin-modal');
        if (!root) return;
        const mode = settings.autoRefreshMode || 'smart';
        root.querySelectorAll('.tm-seg-btn[data-mode]').forEach((btn) => {
            const active = btn.dataset.mode === mode;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-checked', String(active));
        });
        const descEl = root.querySelector('.tm-autorefresh-desc');
        if (descEl) {
            const descs = {
                smart: 'Обновляет каждые 7 сек. Ставит паузу при выделении текста, вводе данных или открытом окне.',
                idle:  'Обновляет только когда вы не двигаете мышкой и ничего не нажимаете больше 3 секунд.',
                off:   'Автообновление выключено. Обновить таблицу можно кнопкой «Применить» или клавишей R.'
            };
            descEl.textContent = descs[mode] || descs.smart;
        }
        root.querySelectorAll('.tm-modal-row').forEach((row) => {
            const on = Boolean(settings[row.dataset.key]);
            row.classList.toggle('is-on', on);
            row.setAttribute('aria-checked', String(on));
        });
    }

    function toggleSetting(key) {
        if (!(key in settings)) return;
        settings[key] = !settings[key];
        saveSettings();

        if (key === 'rowPinning' && !settings.rowPinning) {
            selectedRowKey = null;
            selectedClientId = null;
            pinnedSection = null;
            pinnedSectionIndex = null;
        }
        if (key === 'clientChecks' && !settings.clientChecks) {
            clearClientCheckMarks();
        }
        if (key === 'clipboardHighlight') {
            if (settings.clipboardHighlight) scheduleFocusClipboardSync();
            else setClipboardTarget('');
        }

        updateMenuButtons();
        renderModalToggles();
        processTables();
    }

    function openModal() {
        ensureModal();
        modalOpen = true;
        renderModalToggles();
        const root = document.getElementById('tm-plugin-modal');
        if (root) root.hidden = false;
    }

    function closeModal() {
        modalOpen = false;
        const root = document.getElementById('tm-plugin-modal');
        if (root) root.hidden = true;
    }

    let lastAutoRefreshTs = Date.now();
    let lastUserActivityTs = Date.now();
    let lastMouseAnchor = null;
    const IDLE_QUIET_MS = 3000;
    const MOUSE_JITTER_PX = 6;

    function recordUserActivity() {
        lastUserActivityTs = Date.now();
    }

    window.addEventListener('mousemove', (e) => {
        if (!lastMouseAnchor) {
            lastMouseAnchor = { x: e.clientX, y: e.clientY };
            recordUserActivity();
            return;
        }
        const dist = Math.hypot(e.clientX - lastMouseAnchor.x, e.clientY - lastMouseAnchor.y);
        if (dist > MOUSE_JITTER_PX) {
            lastMouseAnchor = { x: e.clientX, y: e.clientY };
            recordUserActivity();
        }
    }, { passive: true, capture: true });

    ['pointerdown', 'keydown', 'wheel', 'touchstart', 'input'].forEach((evt) => {
        window.addEventListener(evt, recordUserActivity, { passive: true, capture: true });
    });

    function hasVisibleBlockingDialog() {
        const candidates = document.querySelectorAll('.modal.show, .swal2-popup.swal2-show, .dropdown-menu.show');
        for (const el of candidates) {
            if (el.offsetParent !== null || el.getClientRects().length > 0) return true;
        }
        return false;
    }

    function triggerRefresh() {
        const mode = settings.autoRefreshMode || 'smart';
        if (mode === 'off') return;
        if (!refreshAllowed()) return;
        if (pendingSearchId) return;
        if (modalOpen) return;
        if (document.hidden) return;
        if (isUserSelectingOrCopying()) return;

        const now = Date.now();
        // Накопление таймера: с прошлого обновления должно пройти не меньше REFRESH_MS (7 сек)
        if ((now - lastAutoRefreshTs) < REFRESH_MS) return;

        if (mode === 'idle') {
            // В режиме Idle ждём минимум 3 секунды полной неподвижности пользователя
            if ((now - lastUserActivityTs) < IDLE_QUIET_MS) return;
        }

        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        if (hasVisibleBlockingDialog()) return;

        const btn = findApplyBtn();
        if (btn && !btn.disabled) {
            lastAutoRefreshTs = now;
            // Замораживаем текущие координаты скролла окна и всех контейнеров на 1.8 сек, пока идёт обновление
            freezeScrollForAutoRefresh(1800);
            btn.click();
        }
    }

    // === Быстрое копирование ID по клику (тумблер clickCopyId) ===
    function showTooltip(message, x, y) {
        const tooltip = document.createElement('div');
        tooltip.textContent = message;
        Object.assign(tooltip.style, {
            position: 'fixed',
            left: `${x}px`,
            top: `${y - 10}px`,
            transform: 'translate(-50%, -100%)', // по центру над курсором
            padding: '4px 8px',
            background: '#50cd89',
            color: '#fff',
            fontSize: '12px',
            borderRadius: '4px',
            whiteSpace: 'nowrap',
            pointerEvents: 'none', // не мешает кликам
            zIndex: '100001'
        });
        document.body.appendChild(tooltip);
        setTimeout(() => tooltip.remove(), 1000);
    }

    // Копировать ID транзакции при нажатии
    document.addEventListener('click', async (event) => {
        if (!settings.clickCopyId) return;
        const cell = event.target.closest('td.w-200px');
        if (!cell) return;

        const { clientX, clientY } = event;
        const text = cell.textContent.trim();
        if (!text) return;

        try {
            await navigator.clipboard.writeText(text);
            showTooltip('Скопировано', clientX, clientY);
        } catch (error) {
            console.error('Не удалось скопировать:', error);
        }
    });

    // Копировать ID тикета при нажатии
    document.addEventListener('click', async (event) => {
        if (!settings.clickCopyId) return;
        const cell = event.target.closest('td.w-300px');
        if (!cell) return;

        // клики по ссылкам и названию мерчанта пропускаем
        if (event.target.closest('a, [data-testid="related-payout-merchant"]')) return;

        // не копируем, если пользователь выделяет текст мышью
        if (window.getSelection().toString()) return;

        // верхняя ссылка в ячейке
        const link = cell.querySelector(':scope > p > a');
        if (!link) return;

        const { clientX, clientY } = event;

        try {
            await navigator.clipboard.writeText(link.textContent.trim());
            showTooltip('Скопировано', clientX, clientY);
        } catch (error) {
            console.error('Не удалось скопировать:', error);
        }
    });

    document.addEventListener('mousedown', (e) => {
        if (e.target.closest('table')) {
            isPointerDownInTable = true;
        }
    }, true);

    document.addEventListener('mouseup', () => {
        if (isPointerDownInTable) {
            isPointerDownInTable = false;
            const sel = window.getSelection();
            if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
                lastTextSelectionTs = Date.now();
            }
        }
    }, true);

    document.addEventListener('copy', () => {
        lastTextSelectionTs = Date.now();
    }, true);

    document.addEventListener('click', (e) => {
        if (e.target.closest('.tm-lookup-btn, .tm-tx-plus-btn, .tm-tx-child-row')) return;
        if (e.target.closest('.tm-menu-btn, #tm-plugin-modal')) return;

        if (e.target.closest('.tm-noreceipt-toggle-btn')) {
            noReceiptExpanded = !noReceiptExpanded;
            processTables();
            return;
        }
        if (e.target.closest('.tm-dispute-toggle-btn')) {
            disputesExpanded = !disputesExpanded;
            processTables();
            return;
        }

        const clickedRowAny = e.target.closest('table tbody tr:not(.tm-dispute-toggle-row)');
        if (clickedRowAny) {
            const k = getStableRowKey(clickedRowAny);
            if (k && k !== '|') {
                lastInteractedRowKey = k;
                lastInteractedTs = Date.now();
            }
        }

        const actionEl = e.target.closest('button, a, [role="button"], .dropdown-item, .menu-link');
        if (actionEl) {
            const actionText = (actionEl.innerText || actionEl.textContent || actionEl.getAttribute('title') || '').toLowerCase();
            if (/диспут|спор|disput/.test(actionText)) {
                if (lastInteractedRowKey && (Date.now() - lastInteractedTs) < 60000) {
                    markDisputeAsMine(lastInteractedRowKey);
                    const [tId, txId] = lastInteractedRowKey.split('|');
                    if (tId) markDisputeAsMine(tId);
                    if (txId) markDisputeAsMine(txId);
                }
            }
            return;
        }

        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
            lastTextSelectionTs = Date.now();
            return;
        }

        if (e.target.closest('input, select, textarea, .tm-switch-wrap')) return;
        if (!isMatchingPage() || !settings.rowPinning) return;

        const row = clickedRowAny;
        if (!row) return;

        const key = getStableRowKey(row);
        if (!key || key === '|') return;

        const tbody = row.closest('tbody');

        document.querySelectorAll('table tbody tr.tm-row-selected, table tbody tr.tm-row-related').forEach((el) => {
            el.classList.remove('tm-row-selected', 'tm-row-related');
        });

        if (selectedRowKey === key) {
            selectedRowKey = null;
            selectedClientId = null;
            pinnedSection = null;
            pinnedSectionIndex = null;
            processTables();
        } else {
            selectedRowKey = key;
            selectedClientId = getClientId(row) || null;
            if (tbody) {
                const info = getRowSectionAndIndex(tbody, row);
                pinnedSection = info.section;
                pinnedSectionIndex = info.index;
            } else {
                pinnedSection = null;
                pinnedSectionIndex = null;
            }
            row.classList.add('tm-row-selected');
            processTables();
        }
    }, true);

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modalOpen) {
            closeModal();
        }
    });
    function getRowSectionAndIndex(tbody, targetRow) {
        const nrToggle = tbody.querySelector(':scope > tr.tm-noreceipt-toggle-row');
        const dispToggle = tbody.querySelector(':scope > tr.tm-dispute-toggle-row:not(.tm-noreceipt-toggle-row)');
        const children = Array.from(tbody.children);
        const nrIdx = nrToggle ? children.indexOf(nrToggle) : -1;
        const dispIdx = dispToggle ? children.indexOf(dispToggle) : -1;
        const rowIdx = children.indexOf(targetRow);

        let section = 'normal';
        if (dispIdx !== -1 && rowIdx > dispIdx) section = 'dispute';
        else if (nrIdx !== -1 && rowIdx > nrIdx) section = 'noreceipt';

        const visibleInSection = children.filter((el, idx) => {
            if (el === nrToggle || el === dispToggle || el.style.display === 'none') return false;
            if (section === 'dispute') return idx > dispIdx;
            if (section === 'noreceipt') return idx > nrIdx && (dispIdx === -1 || idx < dispIdx);
            return (nrIdx === -1 || idx < nrIdx) && (dispIdx === -1 || idx < dispIdx);
        });

        const localIdx = visibleInSection.indexOf(targetRow);
        return { section, index: localIdx >= 0 ? localIdx : 0 };
    }

    function parseRowTime(r) {
        const t = (r.cells[2]?.innerText || r.cells[2]?.textContent || '').trim();
        const m = t.match(/(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?/);
        if (!m) return 0;
        return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4]), Number(m[5]), m[6] ? Number(m[6]) : 0).getTime();
    }
    const rowTimeDesc = (a, b) => parseRowTime(b) - parseRowTime(a);
    function processTables() {
        injectStyles();
        enhanceAmountOffers();

        if (document.body) {
            document.body.classList.toggle('tm-big-client-icon', Boolean(settings.bigClientIcon));
            document.body.classList.toggle('tm-compact-ids', Boolean(settings.compactIds));
            document.body.classList.toggle('tm-compact-filters', Boolean(settings.compactFilters));
        }

        if (settings.clientChecks) {
            riskRows();
            if (!vipPage()) paintVip();
        } else {
            clearClientCheckMarks();
        }

        filterTransactions();


        if (refreshAllowed()) {
            ensureMenuButton();
        } else {
            document.querySelectorAll('.tm-menu-btn').forEach((e) => e.remove());
        }
        // удаляем легаси-переключатель из прошлых версий
        document.querySelectorAll('.tm-switch-wrap').forEach((e) => e.remove());

        if (payoutPage()) return;

        if (isClientDisputesPage()) {
            enhanceClientDisputesPage();
            return;
        }

        if (settings.highlightSystemDisputes && !isFinishedMatchingPage()) {
            syncSystemDisputesCache();
        }

        if (pendingSearchId && !pendingSearchTimer) {
            runPendingSearchLoop();
        }

        if (!isMatchingPage()) return;

        const isFinishedPage = isFinishedMatchingPage();
        const freezeDomOrder = isUserSelectingOrCopying() || isFinishedPage;

        const tbodies = document.querySelectorAll('table tbody');
        if (!tbodies.length) return;

        const canShowTxPlus = Boolean(settings.txExpandPlus && !isFinishedPage && !payoutPage());

        tbodies.forEach((tbody) => {
            const allRows = Array.from(tbody.querySelectorAll(':scope > tr:not(.tm-dispute-toggle-row):not(.tm-noreceipt-toggle-row):not(.tm-tx-child-row)')).filter((r) => r.cells && r.cells.length >= 6);
            if (!allRows.length) return;

            const ignoredRows = [];
            const topSectionRows = [];
            const revealedRelatedNoReceiptRows = [];
            const hiddenNoReceiptRows = [];
            const freshOtherDisputeRows = [];
            const revealedRelatedDisputeRows = [];
            const oldVisibleDisputeRows = [];
            const hiddenOldDisputeRows = [];

            const sortedByTime = [...allRows].sort(rowTimeDesc);

            sortedByTime.forEach((row) => {
                if (settings.compactIds) {
                    row.cells[0]?.querySelectorAll('a').forEach((a) => {
                        const full = (a.textContent || '').trim();
                        if (full && !a.title) a.title = full;
                    });
                    if (row.cells[1]) {
                        const txFull = (row.cells[1].textContent || '').trim();
                        if (txFull && !row.cells[1].title) row.cells[1].title = txFull;
                    }
                }
                const merchantCell = row.cells[5];
                if (!merchantCell) return;

                const cellText = (merchantCell.innerText || merchantCell.textContent || '').trim().toLowerCase();

                if (settings.hideIgnored && IGNORED_MERCHANTS.includes(cellText)) {
                    row.style.setProperty('display', 'none', 'important');
                    row.classList.remove('tm-row-selected', 'tm-row-related', 'tm-fresh-dispute', 'tm-my-fresh-dispute', 'tm-concierge', 'tm-no-receipt-10m');
                    ignoredRows.push(row);
                    return;
                }

                if (settings.highlightMarkers && getUntrustedMerchants().some((kw) => cellText.includes(kw))) {
                    merchantCell.style.setProperty('color', HIGHLIGHT_COLOR, 'important');
                    merchantCell.style.setProperty('font-weight', '600', 'important');
                } else if (settings.highlightMarkers && getSuperTrustedMerchants().some((kw) => cellText.includes(kw))) {
                    merchantCell.style.setProperty('color', SUPER_TRUSTED_COLOR, 'important');
                    merchantCell.style.setProperty('font-weight', '600', 'important');
                } else {
                    merchantCell.style.removeProperty('color');
                    merchantCell.style.removeProperty('font-weight');
                }

                const isConcierge = settings.highlightMarkers &&
                    Array.from(row.querySelectorAll('.badge-light-primary'))
                        .some((badge) => badge.textContent.trim() === 'Консьерж');
                row.classList.toggle('tm-concierge', isConcierge);

                const key = getStableRowKey(row);
                const clientId = getClientId(row);
                const [rowTicketId, rowTxId] = key.split('|');
                const isClipboardMatch = Boolean(
                    settings.clipboardHighlight &&
                    clipboardTargetId &&
                    ((rowTicketId && rowTicketId === clipboardTargetId) || (rowTxId && rowTxId === clipboardTargetId))
                );
                const isSelected = Boolean(settings.rowPinning && selectedRowKey && selectedRowKey === key);
                const isRelated = Boolean(
                    settings.rowPinning &&
                    !isSelected &&
                    selectedRowKey &&
                    selectedClientId &&
                    clientId &&
                    clientId === selectedClientId
                );

                let isNoReceipt10m = false;
                const hasConciergeBadge = Array.from(row.querySelectorAll('.badge-light-primary'))
                    .some((badge) => badge.textContent.trim() === 'Консьерж');
                const cachedTicket = rowTicketId ? activeTicketsByToken.get(rowTicketId) : null;
                const hasApiFile = Array.isArray(cachedTicket?.files) && cachedTicket.files.some((f) => f?.current || f?.url);
                const statusCell = row.cells[7];
                const statusText = (statusCell?.innerText || statusCell?.textContent || '').trim();
                // Считаем чек присутствующим в DOM только если есть явный бейдж статуса чека или ссылка/иконка файла (исключая прочерки и пустые заглушки)
                const hasDomReceipt = Boolean(
                    statusCell?.querySelector('a[href], .badge, [class*="badge" i], i.ki-file, i.ki-eye, i.ki-document, i.ki-cheque')
                ) || (statusText.length > 1 && !/^[-—–]+$/.test(statusText));
                const hasReceipt = hasApiFile || hasDomReceipt;

                if (settings.highlightNoReceipt10m && !isFinishedPage && !isDisputeRow(row) && !hasConciergeBadge && !hasReceipt) {
                    const createdTs = cachedTicket?.createdAt ? Date.parse(cachedTicket.createdAt) : parseRowTime(row);
                    if (Number.isFinite(createdTs) && createdTs > 0 && (Date.now() - createdTs) > 10 * 60 * 1000) {
                        isNoReceipt10m = true;
                    }
                }

                row.classList.toggle('tm-row-selected', isSelected);
                row.classList.toggle('tm-row-related', isRelated);
                row.classList.toggle('tm-row-clipboard', isClipboardMatch);
                row.classList.toggle('tm-no-receipt-10m', isNoReceipt10m);

                if (!isFinishedPage && isDisputeRow(row)) {
                    ensureDisputeTemplateButton(row, rowTicketId);
                    row.classList.toggle('tm-system-dispute', isTicketSystemDispute(rowTicketId, cachedTicket));
                    const mineFresh = isMyFreshDispute(key);
                    const otherFresh = !mineFresh && checkAndTrackFreshDispute(key);

                    if (mineFresh) {
                        row.classList.remove('tm-fresh-dispute');
                        row.classList.toggle('tm-my-fresh-dispute', settings.highlightMarkers);
                        row.style.removeProperty('display');
                        topSectionRows.push(row);
                    } else if (otherFresh) {
                        row.classList.remove('tm-my-fresh-dispute');
                        row.classList.toggle('tm-fresh-dispute', settings.highlightMarkers);
                        row.style.removeProperty('display');
                        freshOtherDisputeRows.push(row);
                    } else if (isSelected || isRelated) {
                        row.classList.remove('tm-fresh-dispute', 'tm-my-fresh-dispute');
                        row.style.removeProperty('display');
                        revealedRelatedDisputeRows.push(row);
                    } else if (settings.groupDisputes) {
                        row.classList.remove('tm-fresh-dispute', 'tm-my-fresh-dispute');
                        if (disputesExpanded) row.style.removeProperty('display');
                        else row.style.setProperty('display', 'none', 'important');
                        hiddenOldDisputeRows.push(row);
                    } else {
                        row.classList.remove('tm-fresh-dispute', 'tm-my-fresh-dispute');
                        row.style.removeProperty('display');
                        oldVisibleDisputeRows.push(row);
                    }
                } else {
                    row.querySelector('.tm-dispute-tpl-btn')?.remove();
                    if (key in disputeSeenMap) {
                        delete disputeSeenMap[key];
                        saveDisputeMap();
                    }
                    row.classList.remove('tm-fresh-dispute', 'tm-my-fresh-dispute', 'tm-system-dispute');

                    if (!isFinishedPage && settings.groupNoReceipt && !hasReceipt && !hasConciergeBadge) {
                        if (isSelected || isRelated) {
                            row.style.removeProperty('display');
                            revealedRelatedNoReceiptRows.push(row);
                        } else {
                            if (noReceiptExpanded) row.style.removeProperty('display');
                            else row.style.setProperty('display', 'none', 'important');
                            hiddenNoReceiptRows.push(row);
                        }
                    } else {
                        row.style.removeProperty('display');
                        topSectionRows.push(row);
                    }
                }
            });

            if (freezeDomOrder) return;

            const totalDisputesInSection =
                freshOtherDisputeRows.length +
                revealedRelatedDisputeRows.length +
                hiddenOldDisputeRows.length;

            let toggleRow = tbody.querySelector(':scope > tr.tm-dispute-toggle-row:not(.tm-noreceipt-toggle-row)');

            if (!settings.groupDisputes || totalDisputesInSection === 0) {
                if (toggleRow) {
                    toggleRow.remove();
                    toggleRow = null;
                }
            } else {
                if (!toggleRow) {
                    toggleRow = document.createElement('tr');
                    toggleRow.className = 'tm-dispute-toggle-row';
                    const td = document.createElement('td');
                    td.colSpan = 10;
                    const btnDiv = document.createElement('div');
                    btnDiv.className = 'tm-dispute-toggle-btn';
                    td.appendChild(btnDiv);
                    toggleRow.appendChild(td);
                }

                const btn = toggleRow.querySelector('.tm-dispute-toggle-btn');
                const freshTag = freshOtherDisputeRows.length > 0
                    ? `<span class="tm-fresh-badge">новых: ${freshOtherDisputeRows.length}</span>`
                    : '';
                const nextHtml = `<span>${disputesExpanded ? '▲ Скрыть старые диспуты' : '▼ Показать все диспуты'}</span><span class="tm-dispute-badge">${totalDisputesInSection}</span>${freshTag}`;
                if (btn.innerHTML !== nextHtml) btn.innerHTML = nextHtml;
            }

            const laterDisputes = [
                ...revealedRelatedDisputeRows,
                ...(settings.groupDisputes && disputesExpanded ? hiddenOldDisputeRows : []),
                ...(settings.groupDisputes ? [] : oldVisibleDisputeRows)
            ].sort(rowTimeDesc);

            const visibleDisputeSection = [
                ...freshOtherDisputeRows,
                ...laterDisputes
            ];

            if (settings.rowPinning && selectedRowKey && pinnedSectionIndex !== null) {
                const targetArr = pinnedSection === 'dispute'
                    ? visibleDisputeSection
                    : pinnedSection === 'noreceipt'
                        ? visibleNoReceiptSection
                        : topSectionRows;
                const idxInSec = targetArr.findIndex((el) => getStableRowKey(el) === selectedRowKey);

                if (idxInSec !== -1) {
                    const [pinnedRow] = targetArr.splice(idxInSec, 1);
                    const clampedIdx = Math.min(Math.max(0, pinnedSectionIndex), targetArr.length);
                    targetArr.splice(clampedIdx, 0, pinnedRow);
                }
            }

            const expandWithChildRows = (rowsArr) => {
                const out = [];
                for (const r of rowsArr) {
                    const key = getStableRowKey(r);
                    if (canShowTxPlus) {
                        ensureTxPlusButton(r, key);
                    } else {
                        r.querySelector('.tm-tx-plus-btn')?.remove();
                    }
                    out.push(r);

                    if (canShowTxPlus && expandedTxRowKeys.has(key) && r.style.display !== 'none') {
                        const childRow = getOrCreateTxChildRow(r, key);
                        out.push(childRow);
                    }
                }
                return out;
            };

            const totalNoReceiptInSection =
                revealedRelatedNoReceiptRows.length +
                hiddenNoReceiptRows.length;

            let noReceiptToggleRow = tbody.querySelector(':scope > tr.tm-noreceipt-toggle-row');

            if (!settings.groupNoReceipt || totalNoReceiptInSection === 0) {
                if (noReceiptToggleRow) {
                    noReceiptToggleRow.remove();
                    noReceiptToggleRow = null;
                }
            } else {
                if (!noReceiptToggleRow) {
                    noReceiptToggleRow = document.createElement('tr');
                    noReceiptToggleRow.className = 'tm-dispute-toggle-row tm-noreceipt-toggle-row';
                    const td = document.createElement('td');
                    td.colSpan = 10;
                    const btnDiv = document.createElement('div');
                    btnDiv.className = 'tm-dispute-toggle-btn tm-noreceipt-toggle-btn';
                    td.appendChild(btnDiv);
                    noReceiptToggleRow.appendChild(td);
                }

                const nrBtn = noReceiptToggleRow.querySelector('.tm-noreceipt-toggle-btn');
                const nextNrHtml = `<span>${noReceiptExpanded ? '▲ Скрыть тикеты без чека' : '▼ Показать тикеты без чека'}</span><span class="tm-dispute-badge">${totalNoReceiptInSection}</span>`;
                if (nrBtn.innerHTML !== nextNrHtml) nrBtn.innerHTML = nextNrHtml;
            }

            const visibleNoReceiptSection = [
                ...revealedRelatedNoReceiptRows,
                ...(settings.groupNoReceipt && noReceiptExpanded ? hiddenNoReceiptRows : [])
            ].sort(rowTimeDesc);

            const visibleSequence = [
                ...expandWithChildRows(topSectionRows),
                ...(noReceiptToggleRow ? [noReceiptToggleRow] : []),
                ...expandWithChildRows(visibleNoReceiptSection),
                ...(toggleRow ? [toggleRow] : []),
                ...expandWithChildRows(visibleDisputeSection)
            ];

            tbody.querySelectorAll(':scope > tr.tm-tx-child-row').forEach((cr) => {
                if (!visibleSequence.includes(cr)) cr.remove();
            });

            const hiddenSequence = [
                ...(settings.groupNoReceipt && !noReceiptExpanded ? hiddenNoReceiptRows : []),
                ...(settings.groupDisputes && !disputesExpanded ? hiddenOldDisputeRows : []),
                ...ignoredRows
            ];

            const finalOrder = [...visibleSequence, ...hiddenSequence];
            const currentChildren = Array.from(tbody.children);

            const needsReorder =
                finalOrder.length !== currentChildren.length ||
                finalOrder.some((el, i) => currentChildren[i] !== el);

            if (needsReorder) {
                finalOrder.forEach((el) => tbody.appendChild(el));
                if (Date.now() <= scrollFreezeUntil) {
                    restoreScrollPositions();
                }
            }
        });

        if (settings.clientChecks && vipPage()) paintVip();
    }

    // === ПЛЮСИКИ С ЗАВЕРШЁННЫМИ ПОПОЛНЕНИЯМИ И ДИСПУТАМИ КЛИЕНТА В АКТИВНЫХ ТИКЕТАХ ===
    const expandedTxRowKeys = new Set();
    const txChildTabByRowKey = new Map(); // rowKey -> 'deposits' | 'disputes'
    const txChildCache = new Map();
    const txDisputeChildCache = new Map();

    function ensureTxPlusStyles() {
        if (document.getElementById('tm-tx-plus-styles')) return;
        const st = document.createElement('style');
        st.id = 'tm-tx-plus-styles';
        st.textContent = [
            '.tm-tx-plus-btn { display:inline-flex; align-items:center; justify-content:center; width:23px; height:23px; margin-left:8px; border-radius:5px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); color:#9ca3af; font-size:16px; font-weight:700; line-height:1; cursor:pointer; vertical-align:middle; user-select:none; transition:all 0.15s ease; }',
            '.tm-tx-plus-btn:hover { background:rgba(54,153,255,0.22); border-color:#60a5fa; color:#ffffff; }',
            '.tm-tx-plus-btn.is-open { background:rgba(241,65,108,0.2); border-color:#f1416c; color:#ff6b8b; }',
            'tr.tm-tx-child-row { cursor:default !important; background:transparent !important; }',
            'tr.tm-tx-child-row:hover > td { background:transparent !important; }',
            'tr.tm-tx-child-row > td { padding:6px 14px 12px 24px !important; border-top:none !important; }',
            '.tm-tx-child-card { background:#1b1c28; border:1px solid rgba(255,255,255,0.09); border-left:3px solid #f1416c; border-radius:8px; padding:10px 14px; color:#d6dae8; font-size:12.5px; box-shadow:0 6px 18px rgba(0,0,0,0.28); }',
            '.tm-tx-child-head { display:flex; align-items:center; justify-content:flex-start; gap:12px; min-height:22px; margin-bottom:6px; font-size:12px; color:#8d93a9; font-weight:600; }',
            '.tm-tx-child-tabs { display:inline-flex; align-items:center; height:22px; border-radius:5px; overflow:hidden; border:1px solid rgba(255,255,255,0.16); background:rgba(0,0,0,0.24); flex-shrink:0; }',
            '.tm-tx-child-tab { display:inline-flex; align-items:center; justify-content:center; height:100%; padding:0 9px; border:none; background:transparent; color:#9ca3af; font-size:11.5px; font-weight:600; cursor:pointer; white-space:nowrap; transition:all 0.15s ease; }',
            '.tm-tx-child-tab:hover { color:#e5e7eb; }',
            '.tm-tx-child-tab.is-active { background:#3699ff; color:#ffffff; }',
            '.tm-tx-child-table { width:100% !important; table-layout:auto !important; border-collapse:collapse; }',
            '.tm-tx-child-table th { text-align:left; padding:5px 14px 5px 8px; font-size:11.5px; font-weight:700; color:#8d93a9; border-bottom:1px solid rgba(255,255,255,0.08); white-space:nowrap; width:auto !important; min-width:0 !important; max-width:none !important; }',
            '.tm-tx-child-table td { padding:5px 14px 5px 8px; border-bottom:1px solid rgba(255,255,255,0.05); color:#e5e7eb; font-size:12px; line-height:1.25; white-space:nowrap; width:auto !important; min-width:0 !important; max-width:none !important; overflow:visible !important; }',
            '.tm-tx-child-table tr:last-child td { border-bottom:none; }',
            '.tm-tx-child-token { display:inline-block; max-width:145px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; vertical-align:middle; color:#3699ff; font-family:monospace; font-size:12px; cursor:pointer; }',
            '.tm-tx-child-token:hover { text-decoration:underline; }',
            '.tm-tx-child-status { display:inline-block; padding:2px 8px; border-radius:4px; background:rgba(80,205,137,0.16); color:#50cd89; font-size:11.5px; font-weight:600; }',
            '.tm-tx-child-status.is-reject { background:rgba(241,65,108,0.16); color:#ff6b8b; }',
            '.tm-tx-child-status.is-open { background:rgba(245,158,11,0.16); color:#fbbf24; }'
        ].join('\n');
        (document.head || document.documentElement).appendChild(st);
    }

    function ensureTxPlusButton(row, key) {
        const firstCell = row.cells[0];
        if (!firstCell || !key || key === '|') return;
        ensureTxPlusStyles();

        let btn = firstCell.querySelector('.tm-tx-plus-btn');
        if (!btn) {
            btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'tm-tx-plus-btn';
            btn.title = 'Показать завершённые пополнения клиента';
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (expandedTxRowKeys.has(key)) expandedTxRowKeys.delete(key);
                else expandedTxRowKeys.add(key);
                runProcessSafe();
            });

            // Ищем строку "Тикет выплаты:" между двумя UUID и вставляем плюсик прямо в неё
            const payoutLabel = Array.from(firstCell.querySelectorAll('p, div, span'))
                .find((el) => /тикет выплаты/i.test(el.textContent || '') && !el.querySelector('a'));
            const firstLink = firstCell.querySelector(':scope > p > a, a');

            if (payoutLabel) {
                payoutLabel.appendChild(btn);
            } else if (firstLink && firstLink.parentElement) {
                firstLink.parentElement.appendChild(btn);
            } else {
                firstCell.appendChild(btn);
            }
        }
        const isOpen = expandedTxRowKeys.has(key);
        btn.classList.toggle('is-open', isOpen);
        btn.textContent = isOpen ? '−' : '+';
    }

    async function fetchCompletedDepositsForChild(clientUuid) {
        if (!clientUuid) return { ok: false, items: [], totalCompleted: 0 };
        const cached = txChildCache.get(clientUuid);
        if (cached && cached.until > Date.now()) return cached.data;

        const now = Date.now();
        const endIso = new Date(now + 60 * 60 * 1000).toISOString();
        const startIso = new Date(now - 60 * DAY).toISOString();
        const apiBase = 'https://' + 'api.' + 'chcpayment.com';
        const url = [apiBase, '/api/external_user/transactions/', encodeURIComponent(clientUuid), '?createdDateStart=', encodeURIComponent(startIso), '&createdDateEnd=', encodeURIComponent(endIso), '&type[]=payment'].join('');

        const res = await apiGetJson(url, 8000);
        if (!res.ok || res.data?.success !== true || !res.data?.data) {
            return { ok: false, items: [], totalCompleted: 0 };
        }

        const list = res.data.data.transactionList || [];
        const totalCompleted = Number(res.data.data.summary?.payment?.ticketCompletedCount || 0);
        const completed = list.filter((tx) => {
            const st = String(tx.status || '').toUpperCase();
            const tp = String(tx.type || '').toLowerCase();
            return tp === 'payment' && (st === 'COMPLETED' || st === 'SUCCESS');
        });

        const payload = { ok: true, items: completed, totalCompleted };
        txChildCache.set(clientUuid, { data: payload, until: now + 25000 });
        return payload;
    }

    function formatMskDate(isoStr) {
        const ts = Date.parse(isoStr);
        if (!Number.isFinite(ts)) return isoStr || '—';
        return new Date(ts).toLocaleString('ru-RU', {
            timeZone: 'Europe/Moscow',
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
    }

    async function fetchDisputesForChild(clientUuid) {
        if (!clientUuid) return { ok: false, items: [], totalRows: 0 };
        const cached = txDisputeChildCache.get(clientUuid);
        if (cached && cached.until > Date.now()) return cached.data;

        const apiBase = 'https://' + 'api.' + 'chcpayment.com';
        const url = `${apiBase}/api/internal/dispute/by-client/${encodeURIComponent(clientUuid)}?page=1&perPage=50`;
        const res = await apiGetJson(url, 8000);
        if (!res.ok || res.data?.success !== true || !Array.isArray(res.data?.data)) {
            return { ok: false, items: [], totalRows: 0 };
        }

        const payload = {
            ok: true,
            items: res.data.data,
            totalRows: Number(res.data.totalRows ?? res.data.data.length)
        };
        txDisputeChildCache.set(clientUuid, { data: payload, until: Date.now() + 25000 });
        return payload;
    }

    function getOrCreateTxChildRow(parentRow, key) {
        const tbody = parentRow.closest('tbody');
        let childRow = Array.from(tbody.querySelectorAll(':scope > tr.tm-tx-child-row'))
            .find((tr) => tr.dataset.parentKey === key);

        const clientUuid = getFullClientUuidFromRow(parentRow);
        const colSpan = parentRow.cells.length || 10;
        const activeTab = txChildTabByRowKey.get(key) || 'deposits';

        if (!childRow) {
            childRow = document.createElement('tr');
            childRow.className = 'tm-tx-child-row';
            childRow.dataset.parentKey = key;
            const td = document.createElement('td');
            td.colSpan = colSpan;
            td.innerHTML = '<div class="tm-tx-child-card"><div class="tm-tx-child-head"><span>⏳ Загрузка...</span></div></div>';
            childRow.appendChild(td);
        }

        const renderKey = `${clientUuid || 'none'}|${activeTab}`;
        if (childRow.dataset.loadedState !== renderKey) {
            childRow.dataset.loadedState = renderKey;
            const card = childRow.querySelector('.tm-tx-child-card');

            const buildHead = (summaryText) => `
                <div class="tm-tx-child-head">
                    <div class="tm-tx-child-tabs">
                        <button type="button" class="tm-tx-child-tab ${activeTab === 'deposits' ? 'is-active' : ''}" data-tab="deposits">Пополнения</button>
                        <button type="button" class="tm-tx-child-tab ${activeTab === 'disputes' ? 'is-active' : ''}" data-tab="disputes">Диспуты</button>
                    </div>
                    <span>${summaryText}</span>
                </div>`;

            const bindTabClicks = () => {
                card.querySelectorAll('.tm-tx-child-tab').forEach((btn) => {
                    btn.onclick = (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const nextTab = btn.dataset.tab;
                        if (nextTab && nextTab !== (txChildTabByRowKey.get(key) || 'deposits')) {
                            txChildTabByRowKey.set(key, nextTab);
                            runProcessSafe();
                        }
                    };
                });
            };

            if (!clientUuid) {
                card.innerHTML = buildHead('⚠️ Не удалось определить UUID клиента');
                bindTabClicks();
                return childRow;
            }

            card.innerHTML = buildHead(activeTab === 'disputes' ? '⏳ Загрузка диспутов клиента...' : '⏳ Загрузка завершённых пополнений клиента...');
            bindTabClicks();

            if (activeTab === 'deposits') {
                fetchCompletedDepositsForChild(clientUuid).then((res) => {
                    if (!childRow.isConnected || childRow.dataset.loadedState !== renderKey) return;
                    if (!res.ok) {
                        card.innerHTML = buildHead('⚠️ Ошибка загрузки транзакций клиента');
                        bindTabClicks();
                        return;
                    }
                    if (!res.items.length) {
                        card.innerHTML = buildHead(`Завершённых пополнений за 60 дней нет (всего по профилю: ${res.totalCompleted})`);
                        bindTabClicks();
                        return;
                    }
                    const rowsHtml = res.items.map((tx) => {
                        const amt = Number(tx.amount);
                        const amtStr = Number.isFinite(amt) ? `${rubles.format(amt)} ₽` : (tx.amount || '—');
                        const tokStr = tx.token || '—';
                        return [
                            '<tr>',
                            `<td><span class="tm-tx-child-token" data-copy-token="${tokStr}" title="Кликните, чтобы скопировать: ${tokStr}">${tokStr}</span></td>`,
                            `<td><strong>${amtStr}</strong></td>`,
                            '<td><span class="tm-tx-child-status">Завершена</span></td>',
                            `<td>${tx.payment_method || '—'}</td>`,
                            `<td>${formatMskDate(tx.created_at)}</td>`,
                            '</tr>'
                        ].join('');
                    }).join('');

                    card.innerHTML = [
                        buildHead(`Завершённые пополнения за 60 дней: ${res.items.length} (всего по профилю: ${res.totalCompleted})`),
                        '<table class="tm-tx-child-table">',
                        '<thead><tr><th>Токен пополнения</th><th>Сумма</th><th>Статус</th><th>Способ оплаты</th><th>Дата (МСК)</th></tr></thead>',
                        `<tbody>${rowsHtml}</tbody>`,
                        '</table>'
                    ].join('');
                    bindTabClicks();
                    card.querySelectorAll('.tm-tx-child-token[data-copy-token]').forEach((el) => {
                        el.onclick = async (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const val = el.dataset.copyToken;
                            if (!val || val === '—') return;
                            try {
                                await navigator.clipboard.writeText(val);
                                showTooltip('Скопировано', e.clientX, e.clientY);
                            } catch {}
                        };
                    });
                });
            } else {
                fetchDisputesForChild(clientUuid).then((res) => {
                    if (!childRow.isConnected || childRow.dataset.loadedState !== renderKey) return;
                    if (!res.ok) {
                        card.innerHTML = buildHead('⚠️ Ошибка загрузки диспутов клиента');
                        bindTabClicks();
                        return;
                    }
                    if (!res.items.length) {
                        card.innerHTML = buildHead('Диспутов у клиента не найдено');
                        bindTabClicks();
                        return;
                    }
                    const rowsHtml = res.items.map((d) => {
                        const rawCandidates = [
                            d.ticketToken,
                            d.paymentTicketToken,
                            d.depositTicketToken,
                            d.matchingTicketToken,
                            d.ticket?.token,
                            d.paymentTicket?.token,
                            d.depositTicket?.token,
                            d.matchingTicket?.token,
                            d.payment?.ticketToken,
                            d.payment?.token
                        ];
                        let ticketUuid = '';
                        for (const cand of rawCandidates) {
                            const m = String(cand || '').match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
                            if (m && m[0].toLowerCase() !== clientUuid.toLowerCase() && m[0].toLowerCase() !== String(d.token || '').toLowerCase()) {
                                ticketUuid = m[0];
                                break;
                            }
                        }
                        if (!ticketUuid && d.token) {
                            const mTok = String(d.token).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
                            if (mTok && mTok[0].toLowerCase() !== clientUuid.toLowerCase()) ticketUuid = mTok[0];
                        }
                        const tokenVal = ticketUuid || String(d.id || '—');
                        const infoBtnHtml = ticketUuid
                            ? `<button type="button" class="tm-lookup-btn" data-lookup-token="${ticketUuid}" title="Открыть поиск по тикету ${ticketUuid} в Завершённых пополнениях">🔍 Инфо</button>`
                            : '';

                        const stUpper = String(d.status || '').toUpperCase();
                        const verdictUpper = String(d.outcome?.verdict || '').toUpperCase();
                        const stClass = (stUpper === 'RESOLVED_SUCCESS' || verdictUpper === 'SUCCESS')
                            ? ''
                            : (stUpper.includes('REJECT') || stUpper.includes('CANCEL') || verdictUpper === 'REJECT')
                                ? 'is-reject'
                                : 'is-open';
                        const stLabel = (stUpper === 'RESOLVED_SUCCESS' || verdictUpper === 'SUCCESS')
                            ? 'Завершён успешно'
                            : (stUpper.includes('REJECT') || verdictUpper === 'REJECT')
                                ? 'Отклонён'
                                : (d.status || 'В работе');

                        const reasonStr = d.reason?.title || '—';
                        const outcomeParts = [d.outcome?.title, d.resolutionReason?.title].filter(Boolean);
                        const outcomeStr = outcomeParts.length ? outcomeParts.join(' · ') : '—';
                        const dateStr = formatMskDate(d.startedAt || d.createdAt || d.resolvedAt);

                        return [
                            '<tr>',
                            `<td><span class="tm-tx-child-token" data-copy-token="${tokenVal}" title="Кликните, чтобы скопировать: ${tokenVal}">${tokenVal}</span>${infoBtnHtml}</td>`,
                            `<td>${reasonStr}</td>`,
                            `<td><span class="tm-tx-child-status ${stClass}">${stLabel}</span></td>`,
                            `<td>${outcomeStr}</td>`,
                            `<td>${dateStr}</td>`,
                            '</tr>'
                        ].join('');
                    }).join('');

                    card.innerHTML = [
                        buildHead(`Диспуты клиента: ${res.items.length}${res.totalRows > res.items.length ? ` из ${res.totalRows}` : ''}`),
                        '<table class="tm-tx-child-table">',
                        '<thead><tr><th>Тикет / ID</th><th>Причина</th><th>Статус</th><th>Исход / Подтверждение</th><th>Дата (МСК)</th></tr></thead>',
                        `<tbody>${rowsHtml}</tbody>`,
                        '</table>'
                    ].join('');
                    bindTabClicks();
                    card.querySelectorAll('.tm-tx-child-token[data-copy-token]').forEach((el) => {
                        el.onclick = async (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const val = el.dataset.copyToken;
                            if (!val || val === '—') return;
                            try {
                                await navigator.clipboard.writeText(val);
                                showTooltip('Скопировано', e.clientX, e.clientY);
                            } catch {}
                        };
                    });
                    card.querySelectorAll('.tm-lookup-btn[data-lookup-token]').forEach((btn) => {
                        btn.onclick = (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const tok = btn.dataset.lookupToken;
                            if (!tok) return;
                            const targetUrl = `${location.origin}/matching/payment/finished?${SEARCH_PARAM_KEY}=${encodeURIComponent(tok)}`;
                            window.open(targetUrl, '_blank', 'noopener');
                        };
                    });
                });
            }
        }

        return childRow;
    }

    let clipboardTargetId = '';
    let lastClipboardReadTs = 0;
    let clipboardNeedsGestureRead = false;

    function extractClipboardId(raw) {
        const clean = String(raw || '').trim().toLowerCase();
        if (!clean || clean.length > 150) return '';
        const uuid = clean.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
        if (uuid) return uuid[0].toLowerCase();
        const token = clean.match(/^[a-z0-9_-]{6,64}$/i);
        return token ? token[0].toLowerCase() : '';
    }

    function setClipboardTarget(nextId) {
        if (nextId !== clipboardTargetId) {
            clipboardTargetId = nextId;
            processTables();
        }
    }

    async function syncClipboardHighlight(force = false) {
        if (!settings.clipboardHighlight) {
            setClipboardTarget('');
            return;
        }
        if (!isMatchingPage() || payoutPage()) return;
        const now = Date.now();
        if (!force && (now - lastClipboardReadTs) < 900) return;
        lastClipboardReadTs = now;

        try {
            if (!navigator.clipboard?.readText) return;
            const text = await navigator.clipboard.readText();
            clipboardNeedsGestureRead = false;
            setClipboardTarget(extractClipboardId(text));
        } catch {
            // Браузер отклонил чтение без активного фокуса/жеста — сбрасываем старую подсветку и ждём фокус/клик
            clipboardNeedsGestureRead = true;
            setClipboardTarget('');
        }
    }

    function scheduleFocusClipboardSync() {
        syncClipboardHighlight(true);
        setTimeout(() => syncClipboardHighlight(true), 150);
        setTimeout(() => syncClipboardHighlight(true), 500);
    }

    // =========================================================================
    // СПРАВОЧНИК API CHCPAYMENT (для быстрой доработки правил в будущих сессиях)
    // =========================================================================
    // 1. Профиль клиента (VIP-цвет):
    //    GET https://chcpayment.com<UUID>
    //    Ответ: { success: true, externalUser: { token: "<UUID>", options: { color: "green" | ... } } }
    //
    // 2. Транзакции клиента (пополнения и выплаты):
    //    GET https://chcpayment.com<UUID>?page=1&perPage=100&createdDateStart=<ISO>&createdDateEnd=<ISO>&type[]=payment
    //    Ответ: {
    //      success: true, totalRows: number,
    //      data: {
    //        transactionList: [{ token, created_at (ISO), amount, status ("COMPLETED"|"DECLINED"|...), payment_method, type ("payment"|"payout") }],
    //        summary: { payment: { ticketAmount, ticketCount, ticketCompletedAmount, ticketCompletedCount, ticketCanceledAmount, ticketCanceledCount }, payout: {...} },
    //        total: { ticketAmount, ticketCount }
    //      }
    //    }
    //
    // 3. Диспуты клиента:
    //    GET https://chcpayment.com<UUID>?page=1&perPage=50
    //    Ответ: {
    //      success: true, totalRows: number,
    //      data: [{
    //        id, type ("DEPOSIT_DISPUTE"|...), startedAt, resolvedAt, status ("RESOLVED_SUCCESS"|...),
    //        reason: { id, code, title },
    //        outcome: { id, code, title, verdict ("SUCCESS"|"REJECT"|...) },
    //        resolutionReason: { id, title ("Подтверждено выпиской по QR"|...) },
    //        comment, amount, ticketStatus, concierge, files: [{ url, fileName, autoCheckStatus, autoCheckMessage }]
    //      }]
    //    }
    // =========================================================================

    // === ПОДСТРАХОВЩИК ПЕРВОЙ ЛИНИИ (R01–R15 по спецификации v1.0) ===
    const safetyProfileCache = new Map();
    let lastConfirmRowContext = null;
    let lastInspectedSwalEl = null;

    const DISPUTE_REASONS = [
        ['R01', 'Явная подделка', 'NONE'],
        ['R02', 'Ошибка в реквизите', 'NONE'],
        ['R03', 'Ошибка Банка', 'NONE'],
        ['R04', 'Открытый диспут', 'VIDEO_NEW'],
        ['R05', 'Несколько активных пополнений', 'VIDEO_BOTH'],
        ['R06', 'Чек в обработке', 'PDF_SUCCESS'],
        ['R07', 'Подозрение на подделку', 'BY_SENDER_BANK'],
        ['R08', 'Чек не распознан', 'BY_SENDER_BANK'],
        ['R09', 'Дубликат чека', 'PDF_CURRENT'],
        ['R10', 'Фантик', 'PDF_CURRENT'],
        ['R11', 'В ожидании чека', 'PDF_CURRENT'],
        ['R12', 'Проверка FTD', 'BY_SENDER_BANK'],
        ['R13', 'Сигнал по истории', 'BY_SENDER_BANK'],
        ['R14', 'Расхождение с тикетом', 'NONE'],
        ['R15', 'Проверка лимита', 'BY_SENDER_BANK']
    ];
    const REASON_BY_CODE = Object.fromEntries(DISPUTE_REASONS.map(([c, title, mat], idx) => [c, { code: c, title, material: mat, rank: idx + 1 }]));
    const CODE_BY_TITLE_NORM = Object.fromEntries(DISPUTE_REASONS.map(([c, title]) => [title.toLowerCase().replace(/ё/g, 'е').trim(), c]));

    function isTempProcessingPolicyActive() {
        const now = Date.now();
        return now >= Date.parse('2026-12-28T00:00:00+03:00') && now <= Date.parse('2027-01-11T23:59:59+03:00');
    }

    const MERCHANT_ROUTES = [
        ['Dualipay x LeeBet/Banda | Support', 'transaction_id', 'plain', ['Leebet', 'Banda', 'Kush', 'Eva', 'Apex', 'Velora', 'Panda', 'Navar']],
        ['Dualipay | Normcasino | Support', 'ticket_id', 'matching', ['Normcasino', 'LAcasino', 'Volkcasino', 'Ikracasino']],
        ['Dualipay|Kaya|Support', 'ticket_id', 'plain', ['Kaya']],
        ['Duyeko | Cat | Support', 'transaction_id', 'plain', ['Cat', 'Daddy', 'Gama', 'Kometa', 'R7', 'Kent', 'Arkada']],
        ['Dualipay x CHC Cactus | Support', 'ticket_id', 'plain', ['CHC Cactus']],
        ['Dualipay|Pelican|Support', 'ticket_id', 'plain', ['Pelican']],
        ['Dualipay|MAD|Support', 'ticket_id', 'plain', ['MAD']],
        ['Dualipay|Lion|Support', 'transaction_id', 'plain', ['LION']],
        ['Проверка чеков Betrun', 'ticket_id', 'plain', ['chcmanual', 'BetRun']],
        ['DualiPay & Galaktika | Support', 'ticket_id', 'plain', ['Galaktika']]
    ];

    const ALL_KNOWN_MERCHANTS_SET = new Set(
        MERCHANT_ROUTES.flatMap(([, , , list]) => list.map((m) => m.toLowerCase()))
    );

    // Имена мерчантов в таблице, которые отличаются от имён в MERCHANT_ROUTES. Действует и на выбор чата, и на доверенность.
    const MERCHANT_ROUTE_ALIASES = { cactus: 'chc cactus' };

    function resolveMerchantRoute(merchantRaw) {
        const raw = String(merchantRaw || '').trim().toLowerCase();
        const clean = MERCHANT_ROUTE_ALIASES[raw] || raw;
        if (!clean) return null;
        for (const [group, idKind, format, merchants] of MERCHANT_ROUTES) {
            if (merchants.some((m) => m.toLowerCase() === clean)) return { group, idKind, format };
        }
        return null;
    }

    function resolveMerchantTrust(merchantRaw) {
        const raw = String(merchantRaw || '').trim().toLowerCase();
        const clean = MERCHANT_ROUTE_ALIASES[raw] || raw;
        if (!clean) return null;
        const untrusted = getUntrustedMerchants();
        if (untrusted.some((kw) => clean.includes(kw) || raw.includes(kw))) return false;
        const superTrusted = getSuperTrustedMerchants();
        if (superTrusted.some((kw) => clean.includes(kw) || raw.includes(kw))) return true;
        return ALL_KNOWN_MERCHANTS_SET.has(clean) ? true : null;
    }

    function getFullClientUuidFromRow(row) {
        if (!row) return null;
        for (const a of row.querySelectorAll('a[href]')) {
            const href = clientURL(a);
            if (!href) continue;
            const id = cardId(href);
            if (id) return id.toLowerCase();
        }
        return null;
    }

    // Авторизация API: заголовок x-api-key (32-символьный auth_token из localStorage['kt-auth-react-v'] или перехваченный из XHR).
    // ВАЖНО: запросы на https://chcpayment.com отправлять БЕЗ credentials: 'include' (иначе браузер блокирует CORS).
    function getAuthHeaders() {
        const headers = { 'Accept': 'application/json' };
        if (interceptedApiKey) {
            headers['x-api-key'] = interceptedApiKey;
            return headers;
        }
        try {
            const raw = localStorage.getItem('kt-auth-react-v');
            if (raw) {
                const parsed = JSON.parse(raw);
                const tok = parsed?.auth_token || parsed?.access_token || parsed?.token;
                if (typeof tok === 'string' && tok.length > 10) {
                    headers['x-api-key'] = tok;
                    return headers;
                }
            }
        } catch {}
        return headers;
    }

    async function apiGetJson(url, timeoutMs = 5000) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
            const res = await origFetch.call(window, url, {
                method: 'GET',
                cache: 'no-store',
                headers: getAuthHeaders(),
                signal: ctrl.signal
            });
            if (!res.ok) return { ok: false, status: res.status, data: null };
            const json = await res.json();
            return { ok: true, status: res.status, data: json };
        } catch (err) {
            return { ok: false, status: 0, data: null, err };
        } finally {
            clearTimeout(timer);
        }
    }

    async function ensureTicketInCache(ticketToken) {
        const tok = String(ticketToken || '').toLowerCase();
        if (!tok) return null;
        if (activeTicketsByToken.has(tok)) return activeTicketsByToken.get(tok);

        const apiBase = 'https://' + 'api.' + 'chcpayment.com';
        const url = `${apiBase}/api/matching-ticket/payment/list?page=1&perPage=100&statusList[]=PAYMENT_PENDING&statusList[]=DISPUTE`;
        const res = await apiGetJson(url, 4500);
        if (res.ok && res.data?.success && Array.isArray(res.data?.list)) {
            captureMatchingTicketsFromJson(url, res.data);
        }
        return activeTicketsByToken.get(tok) || null;
    }

    async function fetchClientSafetySnapshot(clientUuid, currentTicketToken, merchantRaw) {
        if (!clientUuid) return null;
        const cacheKey = `${clientUuid}|${String(merchantRaw || '').toLowerCase()}`;
        const cached = safetyProfileCache.get(cacheKey);
        if (cached && cached.until > Date.now()) return cached.data;

        const now = Date.now();
        const endIso = new Date(now + 60 * 60 * 1000).toISOString();
        const startIso = new Date(now - 60 * DAY).toISOString();
        const apiBase = 'https://' + 'api.' + 'chcpayment.com';

        const [userRes, txRes, dispRes] = await Promise.all([
            apiGetJson(`${apiBase}/api/external_user/${encodeURIComponent(clientUuid)}`),
            apiGetJson(`${apiBase}/api/external_user/transactions/${encodeURIComponent(clientUuid)}?createdDateStart=${encodeURIComponent(startIso)}&createdDateEnd=${encodeURIComponent(endIso)}&type[]=payment`, 8000),
            apiGetJson(`${apiBase}/api/internal/dispute/by-client/${encodeURIComponent(clientUuid)}?page=1&perPage=50`)
        ]);

        const userOk = Boolean(userRes.ok && userRes.data?.success && userRes.data?.externalUser);
        const txOk = Boolean(txRes.ok && txRes.data?.success && txRes.data?.data);
        const dispOk = Boolean(dispRes.ok && dispRes.data?.success && Array.isArray(dispRes.data?.data));
        if (!userOk && !txOk && !dispOk) return null;

        const extUser = userOk ? userRes.data.externalUser : {};
        const isVip = norm(extUser?.options?.color) === 'green';
        const regTs = extUser?.createdAt ? Date.parse(extUser.createdAt) : NaN;
        const accountAgeHours = Number.isFinite(regTs) ? (now - regTs) / 3600000 : null;
        const trafficVal = String(extUser?.trafficType?.value || '').toLowerCase();

        const txList = txOk ? (txRes.data.data.transactionList || []) : [];
        const historyComplete = txOk;
        const disputes = dispOk ? dispRes.data.data : [];

        const targetMerchantNorm = norm(merchantRaw);
        const curTokNorm = String(currentTicketToken || '').toLowerCase();
        const border48h = now - 2 * DAY;
        const border60d = now - 60 * DAY;

        let completedOlderThan48h = 0, completedWithin48h = 0, max60Kop = null;
        const seenTx = new Set();

        for (const tx of txList) {
            const tok = String(tx.token || '').toLowerCase();
            if (!tok || seenTx.has(tok) || tok === curTokNorm) continue;
            seenTx.add(tok);
            const st = String(tx.status || '').toUpperCase();
            if (String(tx.type || '').toLowerCase() !== 'payment' || (st !== 'COMPLETED' && st !== 'SUCCESS')) continue;
            const ts = Date.parse(tx.created_at);
            if (!Number.isFinite(ts)) continue;

            if (ts < border48h) completedOlderThan48h++;
            else completedWithin48h++;

            if (ts >= border60d) {
                const amt = Number(tx.amount);
                if (Number.isFinite(amt) && amt > 0) {
                    const kop = Math.round(amt * 100);
                    if (max60Kop === null || kop > max60Kop) max60Kop = kop;
                }
            }
        }

        const totalCompleted = Number(txRes.data?.data?.summary?.payment?.ticketCompletedCount ?? (completedOlderThan48h + completedWithin48h));
        if (totalCompleted > seenTx.size) {
            completedOlderThan48h = Math.max(completedOlderThan48h, totalCompleted - completedWithin48h);
        }

        const verifiedDisputes = disputes.filter((d) => {
            const verdict = String(d?.outcome?.verdict || '').toUpperCase();
            const st = String(d?.status || '').toUpperCase();
            if (verdict !== 'SUCCESS' && st !== 'RESOLVED_SUCCESS') return false;
            const sTs = Date.parse(d?.startedAt || d?.resolvedAt || '');
            if (Number.isFinite(sTs) && sTs < border60d) return false;

            const resText = norm([d?.resolutionReason?.title, d?.outcome?.title, d?.comment].filter(Boolean).join(' '));
            if (/выписк|видео/.test(resText)) return true;

            if (!d?.resolutionReason?.title) {
                const reasonTitle = norm(d?.reason?.title || '');
                return /подозрение на подделку|чек не распознан|проверка ftd|сигнал по истории|проверка лимита|открытый диспут|несколько активных пополнений/.test(reasonTitle);
            }
            return false;
        });

        let segment = 'UNKNOWN';
        if (isVip) segment = 'VIP';
        else if (completedOlderThan48h >= 2 || verifiedDisputes.length > 0) segment = 'STD';
        else if (userOk && txOk) segment = 'FTD';

        const snapshot = { userOk, txOk, dispOk, historyComplete, txStatus: txRes.status, isVip, segment, accountAgeHours, max60Kop, totalCompleted, completedOlderThan48h, completedWithin48h, verifiedDisputes };
        safetyProfileCache.set(cacheKey, { data: snapshot, until: now + 20000 });
        return snapshot;
    }

    function detectSenderBankFromTicket(ticket) {
        const curFile = (ticket?.files || []).find((f) => f?.current === true) || (ticket?.files || [])[0];
        const botMsg = norm(curFile?.autoCheckMessage || '');
        if (/sber|сбер/.test(botMsg)) return 'Сбер';
        const detail = norm((ticket?.antifraudSignal?.checks || []).find((c) => c.type === 'bank_mismatch')?.detail || '');
        if (/tinkoff|т-?банк|тинькофф/.test(detail)) return 'Т-Банк';
        if (/alfa|альфа/.test(detail)) return 'Альфа-Банк';
        if (/vtb|втб/.test(detail)) return 'ВТБ';
        if (/ozon|озон/.test(detail)) return 'Ozon Банк';
        if (/raiffeisen|райффайзен/.test(detail)) return 'Райффайзен';
        if (/gazprom|газпром/.test(detail)) return 'Газпромбанк';
        const m = detail.match(/receipt\s*:\s*([a-zа-я0-9_-]+)/i);
        return m ? m[1] : null;
    }

    const formatRub = (kop) => Number.isFinite(kop) ? rubles.format(kop / 100) + ' ₽' : '—';
    const formatAgeMinutes = (iso) => Number.isFinite(Date.parse(iso || '')) ? Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000)) : null;

    function getTicketAmounts(ticket) {
        const checks = Array.isArray(ticket?.antifraudSignal?.checks) ? ticket.antifraudSignal.checks : [];
        const amtDetail = String(checks.find((c) => c?.type === 'amount_mismatch')?.detail || '');
        const parsedReceiptAmt = amtDetail.match(/в\s+чеке\s+([\d\s]+(?:[.,]\d+)?)/i)?.[1];
        const parsedReceiptNum = parsedReceiptAmt ? Number(parsedReceiptAmt.replace(/\s+/g, '').replace(',', '.')) : NaN;

        const baseExpected = (ticket?.requisiteAmount != null && Number(ticket.requisiteAmount) > 0) ? Number(ticket.requisiteAmount) : Number(ticket?.expectedAmount || 0);
        const reserveKop = Math.round(baseExpected * 100);
        const hasActual = (ticket?.amount != null && Number.isFinite(Number(ticket.amount))) || Number.isFinite(parsedReceiptNum);
        const actualKop = (ticket?.amount != null && Number.isFinite(Number(ticket.amount)))
            ? Math.round(Number(ticket.amount) * 100)
            : Number.isFinite(parsedReceiptNum)
                ? Math.round(parsedReceiptNum * 100)
                : reserveKop;
        const deltaKop = actualKop - reserveKop;
        return { reserveKop, actualKop, deltaKop, hasActual, amtDetail, parsedReceiptNum };
    }

    function buildDraftMessage(code, ticket, senderBank, pairIds, materialOverride = null) {
        const merchantRaw = (typeof ticket?.merchant === 'object' ? ticket?.merchant?.name : ticket?.merchant) || ticket?.merchantName || lastConfirmRowContext?.merchantRaw || '';
        const route = resolveMerchantRoute(merchantRaw);
        const ticketId = ticket?.ticketToken || '';
        const txId = ticket?.merchantTransactionId || '';
        const { reserveKop, actualKop, deltaKop, hasActual } = getTicketAmounts(ticket);

        if (code === 'R14') {
            if (deltaKop < -3000) return { group: 'PS Internal', draft: `Тикет: ${ticketId}\nСоздан диспут «Расхождение с тикетом». Клиент перевёл меньше суммы пополнения.\nРезерв ${formatRub(reserveKop)}. Факт: ${formatRub(actualKop)}.\n@Sp_dp_2` };
            if (deltaKop > 100000) return { group: 'PS Internal', draft: `Тикет: ${ticketId}\nСоздан диспут «Расхождение с тикетом».\nРезерв: ${formatRub(reserveKop)}. Факт по чеку: ${formatRub(actualKop)}. Переплата: ${formatRub(deltaKop)}.\n@Sp_dp_2` };
            if (!hasActual && deltaKop === 0) return { group: 'PS Internal', draft: `Тикет: ${ticketId}\nСоздан диспут «Расхождение с тикетом».\nРезерв: ${formatRub(reserveKop)}. Факт по чеку: <сумма> ₽.\n@Sp_dp_2` };
            return null;
        }
        if (code === 'R01') {
            const shortUser = ticket?.externalUserId || ticket?.clientId || '<ID_клиента>';
            return { group: route ? route.group : 'Чат мерчанта (после блокировки)', draft: `Клиент ${shortUser}\nТикет ${ticketId}\nСкам (фейк-чек)\nДля информации — клиент заблокирован (отключён).` };
        }

        const spec = REASON_BY_CODE[code];
        if (!spec || spec.material === 'NONE') return null;

        const curFile = (ticket?.files || []).find((f) => f?.current === true) || (ticket?.files || [])[0];
        const botStatus = norm(curFile?.autoCheckStatus || '');
        const hasAnyCheck = (ticket?.antifraudSignal?.checks || []).some((c) => c?.triggered === true);
        const curKop = Math.max(actualKop, reserveKop);
        const tempR06Video = code === 'R06' && isTempProcessingPolicyActive() && senderBank !== 'Сбер' && curKop <= 500000 && (botStatus === 'rejected' || hasAnyCheck);

        const needPdfCurrent = spec.material === 'PDF_CURRENT';
        const needPdfSuccess = spec.material === 'PDF_SUCCESS' && !tempR06Video;
        const hasMatPicker = !needPdfCurrent && !needPdfSuccess;
        const isBankKnown = Boolean(senderBank);
        const autoMode = (senderBank === 'Сбер' && !tempR06Video) ? 'statement' : 'video';
        const activeMode = hasMatPicker ? (materialOverride || autoMode) : null;
        const needStatement = hasMatPicker && activeMode === 'statement';

        const plainBody = needStatement
            ? 'Предоставьте выписку из банка'
            : needPdfCurrent
                ? 'Чек не соответствует тикету, направьте актуальный в формате PDF, пожалуйста'
                : needPdfSuccess
                    ? 'Запросите, пожалуйста, у клиента чек в формате PDF, с успешным статусом.'
                    : 'Предоставьте видео из ЛК банка';

        if (!route) {
            const fb = txId ? `${txId} / ${ticketId}` : ticketId;
            return { group: `Маршрут не найден (${merchantRaw || 'неизвестен'})`, draft: `${fb}\n${plainBody}`, hasMatPicker, activeMode, isBankKnown };
        }

        const useTxId = route.idKind === 'transaction_id';
        const chosenId = useTxId ? txId : ticketId;
        if (!chosenId) return { group: route.group, draft: null, missing: useTxId ? 'Отсутствует ID транзакции' : 'Отсутствует ID тикета' };

        if (route.format === 'matching') {
            const ts = Date.parse(ticket?.createdAt || '');
            const dateStr = Number.isFinite(ts) ? new Date(ts).toLocaleDateString('ru-RU', { timeZone: 'Europe/Moscow' }) : '<ДД.ММ.ГГГГ>';
            const amtStr = rubles.format(actualKop / 100);
            const matchingBody = needStatement
                ? `Направьте выписку из банка клиента, пожалуйста.\nна сумму ${amtStr} по дате ${dateStr}`
                : needPdfCurrent
                    ? `Чек не относится к тикету, Запросите у клиента актуальный чек в формате PDF на сумму ${amtStr} по дате ${dateStr}`
                    : needPdfSuccess
                        ? `Запросите, пожалуйста, у клиента чек в формате PDF, с успешным статусом на сумму ${amtStr} по дате ${dateStr}`
                        : `Направьте видео из ЛК банка клиента, пожалуйста.\nна сумму ${amtStr} по дате ${dateStr}`;
            return { group: route.group, draft: `/matching ${ticketId}\n${matchingBody}`, hasMatPicker, activeMode, isBankKnown };
        }

        const headerId = (code === 'R05' && pairIds?.length >= 2) ? pairIds.join(', ') : chosenId;
        return { group: route.group, draft: `${headerId}\n${plainBody}`, hasMatPicker, activeMode, isBankKnown };
    }

    function evaluateTicketPolicy(ticket, snap, manualState) {
        const candidates = [], excluded = [], unresolved = [], trace = [];
        const addCandidate = (code, why) => { if (!candidates.includes(code)) candidates.push(code); trace.push({ code, why }); };

        const files = Array.isArray(ticket?.files) ? ticket.files : [];
        const currentFile = files.find((f) => f?.current === true) || files[files.length - 1] || null;
        const docKind = manualState.docKind === 'auto' ? (currentFile ? 'receipt' : 'absent') : manualState.docKind;

        const botStatus = norm(currentFile?.autoCheckStatus || '');
        const botMsg = String(currentFile?.autoCheckMessage || '');
        const checks = Array.isArray(ticket?.antifraudSignal?.checks) ? ticket.antifraudSignal.checks : [];
        const byType = (t) => checks.find((c) => c?.type === t);

        const { reserveKop, actualKop, deltaKop, hasActual, amtDetail, parsedReceiptNum } = getTicketAmounts(ticket);
        const merchantRaw = String((typeof ticket?.merchant === 'object' ? ticket?.merchant?.name : ticket?.merchant) || ticket?.merchantName || lastConfirmRowContext?.merchantRaw || '');
        const trust = resolveMerchantTrust(merchantRaw);

        if (manualState.forgeryConfirmed) addCandidate('R01', 'Оператором подтверждена явная подделка или ранний перевод');
        if (manualState.recipientOneTwoDigits) addCandidate('R02', 'Оператором подтверждена ошибка в 1–2 цифрах реквизита');
        if (byType('bank_mismatch')?.triggered) {
            if (ticket?.relatedPayoutTicket?.isOverpaymentCompensation) {
                addCandidate('R03', `Компенсационная выплата и другой банк получателя (${byType('bank_mismatch').detail || 'bank_mismatch'})`);
            } else {
                excluded.push('Перевод в другой банк по выданным реквизитам не требует диспута (обычное пополнение)');
            }
        }

        if (docKind === 'absent') addCandidate('R11', 'К тикету не прикреплён чек');
        else if (docKind === 'unrelated') addCandidate('R10', 'Сторонний документ, скриншот или чек на совсем другой реквизит');

        if (docKind !== 'absent' && byType('client_open_dispute')?.triggered) {
            addCandidate('R04', `У клиента открыт диспут по предыдущему пополнению (${byType('client_open_dispute').detail || 'client_open_dispute'})`);
        }

        const clientTok = String(ticket?.clientToken || '').toLowerCase();
        const activeWithReceipts = ((clientTok && activeTicketsByClient.get(clientTok)) || []).filter((t) => Array.isArray(t.files) && t.files.some((f) => f?.current));
        if (docKind !== 'absent' && (activeWithReceipts.length >= 2 || byType('client_active_deposits')?.triggered)) {
            if (activeWithReceipts.length >= 2) addCandidate('R05', `Активных пополнений клиента с чеками: ${activeWithReceipts.length}`);
            else unresolved.push(`Сигнал «client_active_deposits» (${byType('client_active_deposits').detail || 'проверьте чек второго тикета'})`);
        }

        if (docKind === 'receipt') {
            const isProcessingReceipt = botStatus === 'processing' || /в обработке/i.test(botMsg);
            const senderBank = detectSenderBankFromTicket(ticket);
            const curKopForR06 = Math.max(actualKop, reserveKop);
            const hasCheckerSuspicion = Boolean(byType('forgery_suspect')?.triggered || byType('forgery_suspect_v2')?.triggered);
            const hasOtherCheckerSignals = checks.some((c) => c?.triggered === true && !['forgery_suspect', 'forgery_suspect_v2', 'bank_mismatch'].includes(c.type));
            const hasAnyR06Signal = hasCheckerSuspicion || hasOtherCheckerSignals;
            const hasBotRejected = botStatus === 'rejected';
            const useTempR06 = isProcessingReceipt && isTempProcessingPolicyActive();

            if (isProcessingReceipt) {
                if (!useTempR06) {
                    addCandidate('R06', `Чек в обработке (${botMsg || 'processing'})`);
                } else if (senderBank === 'Сбер') {
                    addCandidate('R06', 'Врем. правило (до 11.01): чек в обработке + Сбер → ждём PDF с успешным статусом');
                } else if (curKopForR06 > 500000) {
                    addCandidate('R06', `Врем. правило (до 11.01): чек в обработке > 5 000 ₽ (${formatRub(curKopForR06)}) → ждём PDF с успешным статусом`);
                } else if (!hasBotRejected && !hasAnyR06Signal) {
                    excluded.push('Врем. правило (до 11.01): чек в обработке ≤ 5 000 ₽, не rejected и чекер без сигналов → принимаем без диспута R06');
                } else if (snap?.isVip && !hasOtherCheckerSignals) {
                    if (!hasCheckerSuspicion && hasBotRejected) {
                        unresolved.push('Врем. правило VIP (до 11.01): чек в обработке ≤ 5 000 ₽, rejected только у бота — проверьте чек визуально и примите без диспута');
                    } else if (hasCheckerSuspicion) {
                        if (snap?.verifiedDisputes?.length > 0) {
                            unresolved.push('Врем. правило VIP (до 11.01): чек в обработке + подозрение чекера — есть принятый диспут с выпиской/видео, сверьте отправителя (если совпал — принимаем без диспута)');
                        } else {
                            addCandidate('R06', 'Врем. правило VIP (до 11.01): чек в обработке ≤ 5 000 ₽ + подозрение чекера (нет принятого диспута) → запрос видео');
                        }
                    }
                } else {
                    addCandidate('R06', `Врем. правило (до 11.01): чек в обработке ≤ 5 000 ₽ (${hasBotRejected ? 'бот: rejected' : 'сигнал чекера'}) → запрос видео из ЛК`);
                }
            }

            if (byType('duplicate')?.triggered) addCandidate('R09', `Дубликат чека (${byType('duplicate').detail || 'duplicate'})`);

            const recDetail = String(byType('receipt_mismatch')?.detail || '');
            const hasSecWarn = /секунд/i.test(botMsg) || /секунд/i.test(amtDetail);

            const isUnreadableReceipt = /чек не читается|не распознан/i.test(recDetail) || /no \.pdf extension/i.test(botMsg);
            const hasWrongRequisite = /реквизит\s*:\s*в чеке/i.test(recDetail);
            const hasWrongDate = /дата и время\s*:/i.test(recDetail);
            const hasWrongAmount = Number.isFinite(parsedReceiptNum) && Math.abs(deltaKop) > 3000;
            const isAutoFantik = !hasCheckerSuspicion && hasWrongRequisite && (hasWrongDate || hasWrongAmount);

            if (isAutoFantik) {
                addCandidate('R10', `Чек от другой операции (не совпадают реквизит и ${hasWrongDate ? 'дата/время' : 'сумма'})`);
            } else if (isUnreadableReceipt && !hasCheckerSuspicion && !hasBotRejected && !useTempR06) {
                if (snap?.isVip) {
                    if (manualState.visualOk) excluded.push('Чек не распознан пропущен для VIP после ручной сверки');
                    else unresolved.push('VIP + нечитаемый файл: проверьте чек вручную');
                } else {
                    addCandidate('R08', `Чек не читается / не является PDF (${recDetail.replace(/\n/g, '; ') || botMsg})`);
                }
            } else if (!useTempR06 && (hasBotRejected || hasCheckerSuspicion || hasSecWarn)) {
                const src = [hasBotRejected && `бот: rejected`, hasCheckerSuspicion && `чекер: подозрение`, hasSecWarn && `случай секунд`].filter(Boolean).join(', ');
                if (snap?.isVip && !hasCheckerSuspicion && !hasSecWarn && hasBotRejected) {
                    if (manualState.visualOk) excluded.push('R07 снят для VIP (нет сигнала чекера, визуально ОК)');
                    else unresolved.push('VIP + rejected: подтвердите визуальную корректность чека');
                } else if (snap?.verifiedDisputes?.length > 0 && !hasSecWarn) {
                    if (manualState.priorDisputeSameSender) excluded.push(`R07 снят по принятому диспуту с выпиской/видео (${src})`);
                    else { addCandidate('R07', `Подозрение на подделку (${src})`); unresolved.push('Есть принятый диспут с выпиской/видео — проверьте совпадение банка и отправителя'); }
                } else addCandidate('R07', `Подозрение на подделку (${src})`);
            }

            if (botStatus === 'needs_review' && !isUnreadableReceipt && !isAutoFantik) {
                if (snap?.isVip) {
                    if (manualState.visualOk) excluded.push('R08 пропущен для VIP после визуальной сверки');
                    else unresolved.push('VIP + needs_review: подтвердите визуальную корректность чека');
                } else if (snap?.verifiedDisputes?.length > 0 && manualState.priorDisputeSameSender) {
                    excluded.push('R08 снят по принятому диспуту (выписка/видео)');
                } else {
                    addCandidate('R08', `Бот вернул needs_review (${botMsg || 'требуется проверка'})`);
                    if (snap?.verifiedDisputes?.length > 0) unresolved.push('Проверьте совпадение банка и отправителя с прошлым диспутом для снятия R08');
                }
            }
            if (botStatus === 'error' && !isUnreadableReceipt && !manualState.visualOk) {
                unresolved.push(`Ошибка бота (${botMsg || 'error'}) — сверьте чек вручную`);
            }
            if ((byType('amount_mismatch')?.triggered || byType('receipt_mismatch')?.triggered) && !isAutoFantik && !isUnreadableReceipt && !manualState.visualOk && !manualState.forgeryConfirmed && !manualState.recipientOneTwoDigits) {
                unresolved.push(`Несостыковка по чеку (${byType('amount_mismatch')?.detail || byType('receipt_mismatch')?.detail || 'проверьте вручную'})`);
            }
        }

        if (snap?.segment === 'FTD') {
            const n48 = snap.completedWithin48h + 1;
            const isSuperTrusted = getSuperTrustedMerchants().some((kw) => norm(merchantRaw).includes(kw));
            const hasAnyTriggeredCheck = checks.some((c) => c?.triggered === true);
            const isCleanApproved = docKind === 'receipt' && botStatus === 'approved' && !hasAnyTriggeredCheck;

            if (actualKop >= 1000000 || reserveKop >= 1000000) addCandidate('R12', `Клиент FTD и сумма ≥ 10 000 ₽ (${formatRub(Math.max(actualKop, reserveKop))})`);
            else if (trust === false) addCandidate('R12', `Клиент FTD на недоверенном мерчанте «${merchantRaw}» (попытка #${n48})`);
            else if (isSuperTrusted && n48 >= 3 && isCleanApproved) {
                excluded.push(`Проверка FTD пропущена для сверхдоверенного мерчанта «${merchantRaw}» (${n48}-е поп. за 48 ч, бот approved, чекер без сигналов)`);
            } else if (trust === true) {
                if (n48 === 3) addCandidate('R12', `Клиент FTD на доверенном мерчанте делает 3-е пополнение за 48 ч`);
                else if (n48 > 3) unresolved.push(`Клиент FTD делает ${n48}-е пополнение за 48 ч (< 10 000 ₽) — проверьте статус в карточке`);
            } else unresolved.push(`Доверенность мерчанта «${merchantRaw}» не задана для FTD < 10 000 ₽`);
        } else if (!snap || snap.segment === 'UNKNOWN') unresolved.push('Не удалось определить сегмент клиента (FTD / STD)');

        if (snap && !snap.isVip && snap.max60Kop != null && snap.max60Kop > 0) {
            const mKop = snap.max60Kop, curKop = Math.max(actualKop, reserveKop);
            if (mKop >= 400000 && curKop >= 2 * mKop) {
                addCandidate('R13', `Рост суммы: ${formatRub(curKop)} ≥ 2 × прошлый макс. ${formatRub(mKop)} за 60 дн.`);
            } else if (snap.segment === 'FTD' && mKop >= 100000 && mKop <= 399900 && curKop > mKop + 300000) {
                addCandidate('R13', `Рост для FTD: ${formatRub(curKop)} > макс. ${formatRub(mKop)} + 3 000 ₽`);
            } else if (curKop >= 2 * mKop && mKop < 400000) {
                excluded.push(`Сигнал по истории не требуется: прошлый макс. за 60 дн. ${formatRub(mKop)} (< 4 000 ₽, порог ×2 действует от 4 000 ₽)`);
            }
        } else if (snap && !snap.isVip && !snap.historyComplete) unresolved.push('История за 60 дн. выгружена частично — возможен пропуск «Сигнала по истории»');

        if (docKind === 'receipt' && hasActual && Math.abs(deltaKop) > 3000) {
            const kind = deltaKop < 0 ? `недоплата ${formatRub(Math.abs(deltaKop))}` : deltaKop <= 100000 ? `переплата ${formatRub(deltaKop)} (флажок «Автоматически завершить в успех»)` : `крупная переплата ${formatRub(deltaKop)} (> 1 000 ₽ — без флажка, в PS Internal)`;
            addCandidate('R14', `Разница факта и резерва: ${kind}`);
        }

        if (byType('client_deposit_limit')?.triggered) {
            if (snap?.accountAgeHours != null) {
                if (snap.accountAgeHours < 24 && candidates.length === 0) addCandidate('R15', `«Лимит 15+» и аккаунту ${snap.accountAgeHours.toFixed(1)} ч (< 24 ч)`);
                else if (snap.accountAgeHours >= 24) unresolved.push(`Конфликт: «Лимит 15+», но аккаунту ${snap.accountAgeHours.toFixed(1)} ч (≥ 24 ч)`);
            } else unresolved.push('Сработал «Лимит 15+», но дата регистрации клиента неизвестна');
        }

        candidates.sort((a, b) => (REASON_BY_CODE[a]?.rank || 99) - (REASON_BY_CODE[b]?.rank || 99));
        const primary = candidates[0] || null;
        if (ticket?.disputeStatus) unresolved.push(`По тикету уже есть статус диспута (${ticket.disputeStatus}) — не дублируйте диспут`);

        const outcome = primary ? (['R01', 'R02', 'R03'].includes(primary) ? 'CANCEL_VIA_DISPUTE' : 'DISPUTE') : (unresolved.length ? 'REVIEW' : 'ACCEPT');
        const route = resolveMerchantRoute(merchantRaw);
        const pairIds = activeWithReceipts.map((t) => route?.idKind === 'transaction_id' ? t.merchantTransactionId : t.ticketToken).filter(Boolean);
        const draftInfo = primary ? buildDraftMessage(primary, ticket, detectSenderBankFromTicket(ticket), pairIds, manualState.materialOverride || null) : null;

        const hints = {
            R01: 'Автоотмена с блокировкой клиента и бессрочная корректировка +200. После блокировки — уведомить мерчанта.',
            R02: 'Автоотмена без блокировки клиента.',
            R03: 'Нажать «Автоматически отменить» (даже при совпадении реквизита).',
            R04: `Карточка клиента → Настройки → Временная корректировка: поставить +100 по справочнику для ${ticket?.relatedPayoutTicket?.merchant || 'мерчанта выплаты'}.`,
            R14: deltaKop > 3000 && deltaKop <= 100000 ? 'Если других оснований нет — при создании диспута поставить флажок «Автоматически завершить в успех». Отправка сообщения в группу не требуется.' : null
        };

        return { outcome, primary, primaryTitle: primary ? REASON_BY_CODE[primary].title : null, excluded, unresolved, trace, correctionHint: hints[primary] || null, creditKop: outcome === 'ACCEPT' ? actualKop : null, reserveKop, actualKop, deltaKop, draftInfo, ageMinutes: formatAgeMinutes(ticket?.createdAt) };
    }

    function ensureSafetyStyles() {
        if (document.getElementById('tm-safety-styles')) return;
        const st = document.createElement('style');
        st.id = 'tm-safety-styles';
        st.textContent = `
            .swal2-html-container { max-height:none !important; overflow:visible !important; }
            .tm-safety-panel { margin:10px 0 4px; padding:11px 13px; min-height:112px; box-sizing:border-box; border-radius:8px; text-align:left; background:#171824; border:1.5px solid rgba(255,255,255,0.14); color:#d6dae8; font-size:12.5px; line-height:1.4; }
            .tm-safety-panel.is-ok { background:rgba(80,205,137,0.08); border-color:rgba(80,205,137,0.45); }
            .tm-safety-panel.is-warn { background:rgba(245,158,11,0.10); border-color:rgba(245,158,11,0.55); }
            .tm-safety-panel.is-danger { background:rgba(241,65,108,0.14); border-color:#f1416c; }
            .tm-safety-verdict { font-size:13.5px; font-weight:800; margin-bottom:6px; color:#fff; }
            .tm-safety-panel.is-ok .tm-safety-verdict { color:#50cd89; }
            .tm-safety-panel.is-warn .tm-safety-verdict { color:#fbbf24; }
            .tm-safety-panel.is-danger .tm-safety-verdict { color:#ff6b8b; }
            .tm-safety-meta { display:flex; flex-wrap:wrap; gap:6px 12px; font-size:11.5px; color:#9ca3af; margin-bottom:8px; padding-bottom:6px; border-bottom:1px solid rgba(255,255,255,0.08); }
            .tm-safety-list { margin:4px 0; padding-left:16px; }
            .tm-safety-hint { margin-top:6px; padding:6px 9px; border-radius:6px; background:rgba(245,158,11,0.12); border-left:3px solid #f59e0b; color:#fde68a; }
            .tm-safety-draft-box { margin-top:8px; padding:8px 10px; border-radius:6px; background:rgba(0,0,0,0.28); border:1px solid rgba(255,255,255,0.12); }
            .tm-safety-draft-head { display:flex; align-items:center; justify-content:space-between; gap:10px; font-size:11.5px; font-weight:700; color:#93c5fd; margin-bottom:6px; padding-bottom:5px; border-bottom:1px solid rgba(255,255,255,0.08); }
            .tm-safety-draft-head > span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
            .tm-safety-draft-head > div { flex-shrink:0; gap:8px !important; }
            .tm-safety-copy-btn { display:inline-flex; align-items:center; justify-content:center; height:24px; padding:0 9px; border-radius:5px; border:1px solid rgba(96,165,250,0.5); background:rgba(54,153,255,0.18); color:#bfdbfe; font-size:11px; font-weight:600; cursor:pointer; white-space:nowrap; }
            .tm-safety-copy-btn:hover { background:rgba(54,153,255,0.3); color:#ffffff; }
            .tm-mat-picker { display:inline-flex; align-items:stretch; height:24px; border-radius:5px; overflow:hidden; border:1px solid rgba(255,255,255,0.22); background:rgba(0,0,0,0.28); box-sizing:border-box; }
            .tm-mat-picker.is-uncertain { border:1.5px solid #f59e0b; box-shadow:0 0 8px rgba(245,158,11,0.35); }
            .tm-mat-opt { display:inline-flex; align-items:center; justify-content:center; padding:0 8px; font-size:11px; font-weight:600; color:#9ca3af; background:transparent; border:none; cursor:pointer; white-space:nowrap; }
            .tm-mat-opt.is-active { background:#3699ff; color:#ffffff; }
            .tm-mat-picker.is-uncertain .tm-mat-opt.is-active { background:#f59e0b; color:#141718; font-weight:700; }
            .tm-safety-draft-text { white-space:pre-wrap; font-family:monospace; font-size:11.5px; color:#f3f4f6; margin:0; }
            .tm-safety-manual { margin-top:8px; padding-top:8px; border-top:1px dashed rgba(255,255,255,0.14); display:flex; flex-wrap:wrap; gap:6px 12px; font-size:11.5px; }
            .tm-safety-manual label { display:inline-flex; align-items:center; gap:5px; cursor:pointer; color:#cbd5e1; user-select:none; }
        `;
        (document.head || document.documentElement).appendChild(st);
    }

    async function runSafetyGuardOnModal(popup) {
        if (!settings.safetyGuard || !popup || popup === lastInspectedSwalEl) return;
        const titleEl = popup.querySelector('#swal2-title, .swal2-title');
        if (!titleEl || !/подтвердить/i.test(titleEl.textContent || '')) return;
        lastInspectedSwalEl = popup;
        const ctx = lastConfirmRowContext;
        if (!ctx) return;

        ensureSafetyStyles();
        const htmlBox = popup.querySelector('#swal2-html-container, .swal2-html-container');
        if (!htmlBox) return;
        htmlBox.style.display = 'block';
        htmlBox.innerHTML = `<div class="tm-safety-panel"><div class="tm-safety-verdict">⏳ Подстраховщик: анализ тикета, чека и истории...</div></div>`;

        const [ticketToken] = (ctx.rowKey || '').split('|');
        const ticket = await ensureTicketInCache(ticketToken);
        const snap = ctx.clientUuid ? await fetchClientSafetySnapshot(ctx.clientUuid, ticketToken, ctx.merchantRaw) : null;
        if (!popup.isConnected) return;
        if (!ticket) {
            htmlBox.innerHTML = `<div class="tm-safety-panel is-warn"><div class="tm-safety-verdict">⚠️ Нужна ручная проверка: тикет не найден в кэше API</div><div>Нажмите «Применить» для обновления таблицы и повторите.</div></div>`;
            return;
        }

        const manualState = { docKind: 'auto', forgeryConfirmed: false, recipientOneTwoDigits: false, visualOk: false, priorDisputeSameSender: false };
        const renderVerdict = () => {
            if (!popup.isConnected) return;
            const res = evaluateTicketPolicy(ticket, snap, manualState);
            const cls = res.outcome === 'ACCEPT' ? 'is-ok' : res.outcome === 'REVIEW' ? 'is-warn' : 'is-danger';
            const verdict = res.outcome === 'ACCEPT' ? `✅ Можно подтвердить: ${formatRub(res.creditKop)}`
                : res.outcome === 'CANCEL_VIA_DISPUTE' ? `⛔ Не подтверждать. Диспут «${res.primaryTitle}»`
                : res.outcome === 'DISPUTE' ? `⛔ Не подтверждать. Предложить диспут «${res.primaryTitle}»`
                : '⚠️ Нужна ручная проверка перед подтверждением';

            const curFile = (ticket.files || []).find((f) => f?.current) || (ticket.files || [])[0];
            const reasonsHtml = res.trace.length ? `<ul class="tm-safety-list">${res.trace.map((t) => `<li><strong>${REASON_BY_CODE[t.code]?.title}:</strong> ${t.why}</li>`).join('')}</ul>` : '';
            const excludedHtml = res.excluded.length ? `<div style="font-size:11.5px;color:#86efac;margin-top:4px;">Пояснение: ${res.excluded.join(' · ')}</div>` : '';
            const unresolvedHtml = res.unresolved.length ? `<ul class="tm-safety-list" style="color:#fcd34d;">${res.unresolved.map((u) => `<li>❓ ${u}</li>`).join('')}</ul>` : '';
            const hintHtml = res.correctionHint ? `<div class="tm-safety-hint">💡 ${res.correctionHint}</div>` : '';
            const matPickerHtml = res.draftInfo?.hasMatPicker ? `<div class="tm-mat-picker ${res.draftInfo.isBankKnown ? '' : 'is-uncertain'}" title="${res.draftInfo.isBankKnown ? 'Тип запроса по банку' : 'Банк в чеке не определён — проверьте выбор'}"><button type="button" class="tm-mat-opt ${res.draftInfo.activeMode === 'statement' ? 'is-active' : ''}" data-mat="statement">Выписка</button><button type="button" class="tm-mat-opt ${res.draftInfo.activeMode === 'video' ? 'is-active' : ''}" data-mat="video">Видео</button></div>` : '';
            const draftHtml = res.draftInfo?.draft ? `<div class="tm-safety-draft-box"><div class="tm-safety-draft-head"><span>Черновик (${res.draftInfo.group})</span><div style="display:inline-flex;align-items:center;gap:6px;">${matPickerHtml}<button type="button" class="tm-safety-copy-btn">Копировать</button></div></div><pre class="tm-safety-draft-text">${res.draftInfo.draft}</pre></div>`
                : res.draftInfo?.missing ? `<div class="tm-safety-hint">⚠️ Черновик (${res.draftInfo.group}): ${res.draftInfo.missing}</div>` : '';

            htmlBox.innerHTML = `<div class="tm-safety-panel ${cls}"><div class="tm-safety-verdict">${verdict}</div><div class="tm-safety-meta"><span>Сегмент: <strong>${snap?.segment || 'UNKNOWN'}</strong></span><span>Мерчант: <strong>${ticket.merchant || '—'}</strong></span><span>Возраст: <strong>${res.ageMinutes != null ? res.ageMinutes + ' мин' : 'н/д'}</strong></span><span>Бот: <strong>${curFile ? (curFile.autoCheckStatus || 'нет') : 'без файла'}</strong></span><span>Резерв / Факт: <strong>${formatRub(res.reserveKop)} / ${formatRub(res.actualKop)}</strong></span></div>${reasonsHtml}${excludedHtml}${unresolvedHtml}${hintHtml}${draftHtml}</div>`;

            htmlBox.querySelectorAll('.tm-mat-opt').forEach((btn) => { btn.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); manualState.materialOverride = btn.dataset.mat; renderVerdict(); }; });
            const copyBtn = htmlBox.querySelector('.tm-safety-copy-btn');
            if (copyBtn && res.draftInfo?.draft) {
                copyBtn.onclick = async (ev) => { ev.preventDefault(); ev.stopPropagation(); await navigator.clipboard.writeText(res.draftInfo.draft); copyBtn.textContent = 'Скопировано ✓'; };
            }
        };
        renderVerdict();
    }

    let lastInspectedDisputeModalEl = null;

    async function runSafetyGuardOnDisputeModal(modalEl) {
        if (!settings.safetyGuard || !modalEl || modalEl === lastInspectedDisputeModalEl) return;
        const titleEl = modalEl.querySelector('.modal-title');
        if (!titleEl || !/создать диспут/i.test(titleEl.textContent || '')) return;

        lastInspectedDisputeModalEl = modalEl;
        const bodyEl = modalEl.querySelector('.modal-body');
        if (!bodyEl) return;

        ensureSafetyStyles();
        const uuidText = (bodyEl.querySelector('.text-monospace')?.textContent || '').trim().toLowerCase();
        const ticketToken = (uuidText.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i) || [])[0] || '';

        const host = document.createElement('div');
        host.className = 'tm-dispute-guard-host';
        host.innerHTML = `<div class="tm-safety-panel"><div class="tm-safety-verdict">⏳ Подстраховщик: расчёт причины и исхода диспута...</div></div>`;
        const outcomeBlock = bodyEl.querySelector('#dispute-outcome-NONE')?.closest('.mb-4');
        if (outcomeBlock) bodyEl.insertBefore(host, outcomeBlock);
        else bodyEl.prepend(host);

        const ticket = await ensureTicketInCache(ticketToken);
        const clientUuid = ticket?.clientToken ? String(ticket.clientToken).toLowerCase() : null;
        const snap = clientUuid ? await fetchClientSafetySnapshot(clientUuid, ticketToken, ticket?.merchant || '') : null;
        if (!modalEl.isConnected) return;

        if (!ticket) {
            host.innerHTML = `<div class="tm-safety-panel is-warn"><div class="tm-safety-verdict">⚠️ Тикет не найден в кэше API — проверьте причину диспута вручную</div></div>`;
            return;
        }

        const neutralManual = { docKind: 'auto', forgeryConfirmed: false, recipientOneTwoDigits: false, visualOk: false, priorDisputeSameSender: false, materialOverride: null };

        const renderDisputeGuard = () => {
            if (!modalEl.isConnected) return;
            const res = evaluateTicketPolicy(ticket, snap, neutralManual);
            const outcomeNames = { NONE: 'Не завершать', REJECT: 'Автоматически отменить', SUCCESS: 'Автоматически завершить в успех' };

            const selectedReason = (modalEl.querySelector('.dispute-reason__single-value')?.textContent || '').trim();
            const manualCode = selectedReason ? (CODE_BY_TITLE_NORM[norm(selectedReason)] || null) : null;
            const selectedOutcome = modalEl.querySelector('input[name="resolution"]:checked')?.id?.replace('dispute-outcome-', '') || 'NONE';

            const activeCode = manualCode || res.primary;
            const activeTitle = manualCode ? (REASON_BY_CODE[manualCode]?.title || selectedReason) : res.primaryTitle;

            const expectedOutcome = activeCode
                ? (['R01', 'R02', 'R03'].includes(activeCode) ? 'REJECT'
                    : (activeCode === 'R14' && res.deltaKop > 3000 && res.deltaKop <= 100000) ? 'SUCCESS'
                    : 'NONE')
                : 'NONE';

            const mismatchWarnings = [];
            if (!manualCode && res.outcome === 'ACCEPT') {
                mismatchWarnings.push('По правилам оснований для диспута нет — заявку можно подтвердить!');
            } else if (manualCode && res.primary && manualCode !== res.primary) {
                mismatchWarnings.push(`Выбрана причина «${selectedReason}», а по приоритету регламента нужна «${res.primaryTitle}»`);
            }
            if (activeCode && selectedOutcome !== expectedOutcome) {
                mismatchWarnings.push(`Выбран исход «${outcomeNames[selectedOutcome]}», а для «${activeTitle}» нужен «${outcomeNames[expectedOutcome]}»`);
            }

            let activeDraftInfo = res.draftInfo;
            if (manualCode) {
                const route = resolveMerchantRoute(ticket?.merchant || '');
                const clientTok = String(ticket?.clientToken || '').toLowerCase();
                const activeWithReceipts = ((clientTok && activeTicketsByClient.get(clientTok)) || []).filter((t) => Array.isArray(t.files) && t.files.some((f) => f?.current));
                const pairIds = activeWithReceipts.map((t) => route?.idKind === 'transaction_id' ? t.merchantTransactionId : t.ticketToken).filter(Boolean);
                activeDraftInfo = buildDraftMessage(manualCode, ticket, detectSenderBankFromTicket(ticket), pairIds, neutralManual.materialOverride);
            }

            const hintsByCode = {
                R01: 'Автоотмена с блокировкой клиента и бессрочная корректировка +200. После блокировки — уведомить мерчанта.',
                R02: 'Автоотмена без блокировки клиента.',
                R03: 'Нажать «Автоматически отменить» (даже при совпадении реквизита).',
                R04: `Карточка клиента → Настройки → Временная корректировка: поставить +100 по справочнику для ${ticket?.relatedPayoutTicket?.merchant || 'мерчанта выплаты'}.`,
                R14: res.deltaKop > 3000 && res.deltaKop <= 100000 ? 'Если других оснований нет — при создании диспута поставить флажок «Автоматически завершить в успех». Отправка сообщения в группу не требуется.' : null
            };
            const activeHint = activeCode ? (hintsByCode[activeCode] || null) : res.correctionHint;

            const applyRecommendedDisputeFields = async () => {
                const targetCode = res.primary || activeCode;
                const targetTitle = res.primaryTitle || activeTitle;
                if (!targetCode || !targetTitle) return;

                const route = resolveMerchantRoute(ticket?.merchant || '');
                const clientTok = String(ticket?.clientToken || '').toLowerCase();
                const activeWithReceipts = ((clientTok && activeTicketsByClient.get(clientTok)) || []).filter((t) => Array.isArray(t.files) && t.files.some((f) => f?.current));
                const pairIds = activeWithReceipts.map((t) => route?.idKind === 'transaction_id' ? t.merchantTransactionId : t.ticketToken).filter(Boolean);
                const targetDraft = buildDraftMessage(targetCode, ticket, detectSenderBankFromTicket(ticket), pairIds, neutralManual.materialOverride)?.draft;

                let wasCopied = false;
                if (targetDraft) {
                    try {
                        await navigator.clipboard.writeText(targetDraft);
                        wasCopied = true;
                    } catch {}
                }

                const showCopiedBadge = () => {
                    if (!wasCopied) return;
                    const cBtn = host.querySelector('.tm-safety-copy-btn');
                    if (cBtn) cBtn.textContent = 'Скопировано ✓';
                };
                showCopiedBadge();

                const targetOutcome = ['R01', 'R02', 'R03'].includes(targetCode) ? 'REJECT'
                    : (targetCode === 'R14' && res.deltaKop > 3000 && res.deltaKop <= 100000) ? 'SUCCESS'
                    : 'NONE';
                const radio = modalEl.querySelector(`#dispute-outcome-${targetOutcome}`);
                if (radio && !radio.checked) {
                    radio.click();
                }

                const inp = modalEl.querySelector('.dispute-reason__input');
                if (!inp) return;
                inp.focus();
                inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, which: 40, bubbles: true }));

                setTimeout(() => {
                    const targetNorm = norm(targetTitle);
                    const opts = Array.from(document.querySelectorAll('.dispute-reason__option, [id^="react-select-"][id*="-option-"], [role="option"]'));
                    const match = opts.find((o) => norm(o.textContent) === targetNorm);
                    if (match) {
                        match.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
                        match.click();
                        setTimeout(() => {
                            renderDisputeGuard();
                            showCopiedBadge();
                        }, 60);
                    }
                }, 70);
            };

            const hasSelectableOption = Boolean((res.primary || activeCode) && !['R01', 'R02'].includes(res.primary || activeCode));
            const autoFillBtnHtml = hasSelectableOption
                ? `<button type="button" class="tm-safety-autofill-btn" style="margin-left:auto;padding:3px 9px;border-radius:5px;border:1px solid rgba(80,205,137,0.55);background:rgba(80,205,137,0.18);color:#50cd89;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;">⚡ Выбрать в списке</button>`
                : '';

            const cls = mismatchWarnings.length ? 'is-danger' : (activeTitle ? 'is-ok' : 'is-warn');
            const verdict = activeTitle
                ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;"><span>🛡️ Причина: «${activeTitle}»${manualCode && !res.primary ? ' (выбрана вручную)' : ''} · Исход: «${outcomeNames[expectedOutcome]}»</span>${autoFillBtnHtml}</div>`
                : res.outcome === 'ACCEPT'
                    ? `⚠️ Оснований для диспута не найдено (можно принять ${formatRub(res.creditKop)})`
                    : '⚠️ Нужна ручная сверка перед выбором причины диспута';

            const mismatchHtml = mismatchWarnings.length
                ? `<div class="tm-safety-hint" style="background:rgba(241,65,108,0.18);border-left-color:#f1416c;color:#ffd6e0;">⛔ ${mismatchWarnings.join('<br>⛔ ')}</div>`
                : '';
            const softNoteHtml = (manualCode && res.outcome === 'ACCEPT')
                ? `<div style="font-size:11.5px;color:#9ca3af;margin-top:3px;">Автоматических сигналов не было — шаблон сформирован под выбранную вручную причину.</div>`
                : '';
            const reasonsHtml = res.trace.length ? `<ul class="tm-safety-list">${res.trace.map((t) => `<li><strong>${REASON_BY_CODE[t.code]?.title}:</strong> ${t.why}</li>`).join('')}</ul>` : '';
            const excludedHtml = res.excluded.length ? `<div style="font-size:11.5px;color:#86efac;margin-top:4px;">Пояснение: ${res.excluded.join(' · ')}</div>` : '';
            const unresolvedHtml = res.unresolved.length ? `<ul class="tm-safety-list" style="color:#fcd34d;">${res.unresolved.map((u) => `<li>❓ ${u}</li>`).join('')}</ul>` : '';
            const hintHtml = activeHint ? `<div class="tm-safety-hint">💡 ${activeHint}</div>` : '';
            const matPickerHtml = activeDraftInfo?.hasMatPicker ? `<div class="tm-mat-picker ${activeDraftInfo.isBankKnown ? '' : 'is-uncertain'}" title="${activeDraftInfo.isBankKnown ? 'Тип запроса по банку' : 'Банк в чеке не определён — проверьте выбор'}"><button type="button" class="tm-mat-opt ${activeDraftInfo.activeMode === 'statement' ? 'is-active' : ''}" data-mat="statement">Выписка</button><button type="button" class="tm-mat-opt ${activeDraftInfo.activeMode === 'video' ? 'is-active' : ''}" data-mat="video">Видео</button></div>` : '';
            const draftHtml = activeDraftInfo?.draft ? `<div class="tm-safety-draft-box"><div class="tm-safety-draft-head"><span>Черновик (${activeDraftInfo.group})</span><div style="display:inline-flex;align-items:center;gap:6px;">${matPickerHtml}<button type="button" class="tm-safety-copy-btn">Копировать</button></div></div><pre class="tm-safety-draft-text">${activeDraftInfo.draft}</pre></div>` : '';

            host.innerHTML = `<div class="tm-safety-panel ${cls}"><div class="tm-safety-verdict">${verdict}</div>${mismatchHtml}${softNoteHtml}${reasonsHtml}${excludedHtml}${unresolvedHtml}${hintHtml}${draftHtml}</div>`;

            const autoFillBtn = host.querySelector('.tm-safety-autofill-btn');
            if (autoFillBtn) {
                autoFillBtn.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); applyRecommendedDisputeFields(); };
            }

            host.querySelectorAll('.tm-mat-opt').forEach((btn) => { btn.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); neutralManual.materialOverride = btn.dataset.mat; renderDisputeGuard(); }; });
            const copyBtn = host.querySelector('.tm-safety-copy-btn');
            if (copyBtn && activeDraftInfo?.draft) {
                copyBtn.onclick = async (ev) => { ev.preventDefault(); ev.stopPropagation(); await navigator.clipboard.writeText(activeDraftInfo.draft); copyBtn.textContent = 'Скопировано ✓'; };
            }
        };

        renderDisputeGuard();
        modalEl.addEventListener('change', (ev) => {
            if (ev.target?.name === 'resolution') setTimeout(renderDisputeGuard, 20);
        });
        const onDocSelectOrKey = (ev) => {
            if (!modalEl.isConnected) {
                document.removeEventListener('click', onDocSelectOrKey, true);
                document.removeEventListener('keydown', onDocSelectOrKey, true);
                return;
            }
            if (host.contains(ev.target)) return;
            if (ev.type === 'keydown' && ev.key !== 'Enter' && ev.key !== 'Tab') return;
            setTimeout(renderDisputeGuard, 60);
        };
        document.addEventListener('click', onDocSelectOrKey, true);
        document.addEventListener('keydown', onDocSelectOrKey, true);
    }

    document.addEventListener('click', (e) => {
        if (!settings.safetyGuard || !isMatchingPage() || payoutPage()) return;
        const row = e.target.closest('table tbody tr:not(.tm-dispute-toggle-row)');
        if (!row) return;
        const actionBtn = e.target.closest('button, a, [role="button"]');
        if (!actionBtn) return;

        const merchantRaw = (row.cells[5]?.innerText || row.cells[5]?.textContent || '').trim();
        lastConfirmRowContext = {
            rowKey: getStableRowKey(row),
            merchantRaw,
            merchant: merchantRaw.toLowerCase(),
            clientUuid: getFullClientUuidFromRow(row),
            ts: Date.now()
        };
        setTimeout(() => {
            const popup = document.querySelector('.swal2-popup.swal2-show, .swal2-popup[role="dialog"]');
            if (popup) runSafetyGuardOnModal(popup);
        }, 50);
    }, true);

    new MutationObserver(() => {
        if (!settings.safetyGuard) return;
        const popup = document.querySelector('.swal2-popup.swal2-show, .swal2-popup[role="dialog"]');
        if (popup && popup !== lastInspectedSwalEl) {
            runSafetyGuardOnModal(popup);
        }
        const dispModal = document.querySelector('.modal.show[role="dialog"]');
        if (dispModal && dispModal !== lastInspectedDisputeModalEl) {
            runSafetyGuardOnDisputeModal(dispModal);
        }
    }).observe(document.documentElement, { childList: true, subtree: true });

    // === ГОРЯЧИЕ КЛАВИШИ (опция hotkeys) ===
    function getVisibleActiveTicketRows() {
        return Array.from(document.querySelectorAll('table:not(.tm-tx-child-table) > tbody > tr:not(.tm-dispute-toggle-row):not(.tm-tx-child-row)'))
            .filter((r) => !r.closest('.tm-tx-child-row') && r.cells && r.cells.length >= 6 && r.style.display !== 'none' && r.getClientRects().length > 0);
    }

    function selectRowByElement(row) {
        if (!row) return;
        const key = getStableRowKey(row);
        if (!key || key === '|') return;
        const tbody = row.closest('tbody');
        selectedRowKey = key;
        selectedClientId = getClientId(row) || null;
        if (tbody) {
            const info = getRowSectionAndIndex(tbody, row);
            pinnedSection = info.section;
            pinnedSectionIndex = info.index;
        }
        processTables();
        row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    function getActiveHotkeyRow() {
        const visible = getVisibleActiveTicketRows();
        if (!visible.length) return null;
        if (selectedRowKey) {
            const found = visible.find((r) => getStableRowKey(r) === selectedRowKey);
            if (found) return found;
        }
        const first = visible[0];
        selectRowByElement(first);
        return first;
    }

    document.addEventListener('keydown', async (e) => {
        if (modalOpen) return;
        const isOffManualR = (settings.autoRefreshMode === 'off' && e.code === 'KeyR');
        if (!settings.hotkeys && !isOffManualR) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;

        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;

        // Подтверждение в окне SweetAlert2 по X или Enter
        const swalPopup = document.querySelector('.swal2-popup.swal2-show, .swal2-popup[role="dialog"]');
        if (swalPopup && (swalPopup.offsetParent !== null || swalPopup.getClientRects().length > 0)) {
            if (settings.hotkeys && (e.code === 'KeyX' || e.code === 'Enter' || e.code === 'NumpadEnter')) {
                const confirmBtn = swalPopup.querySelector('.swal2-confirm');
                if (confirmBtn && !confirmBtn.disabled) {
                    e.preventDefault();
                    e.stopPropagation();
                    confirmBtn.click();
                }
            }
            return;
        }

        if (hasVisibleBlockingDialog()) return;
        if (!isMatchingPage() || payoutPage()) return;

        const code = e.code;

        if (code === 'KeyR' || (settings.hotkeys && code === 'KeyZ')) {
            const btn = findApplyBtn();
            if (btn && !btn.disabled) {
                e.preventDefault();
                lastAutoRefreshTs = Date.now();
                freezeScrollForAutoRefresh(1800);
                btn.click();
            }
            return;
        }

        if (!settings.hotkeys) return;

        if (code === 'ArrowDown' || code === 'KeyW' || code === 'ArrowUp' || code === 'KeyQ') {
            const visible = getVisibleActiveTicketRows();
            if (!visible.length) return;
            e.preventDefault();
            const curIdx = selectedRowKey ? visible.findIndex((r) => getStableRowKey(r) === selectedRowKey) : -1;
            const delta = (code === 'ArrowDown' || code === 'KeyW') ? 1 : -1;
            const nextIdx = curIdx === -1 ? 0 : Math.min(Math.max(0, curIdx + delta), visible.length - 1);
            selectRowByElement(visible[nextIdx]);
            return;
        }

        const row = getActiveHotkeyRow();
        if (!row) return;

        if (code === 'KeyE') {
            const statusBadge = Array.from(row.querySelectorAll('td .badge, td [class*="badge"]'))
                .find((el) => /^(approved|rejected|needs_review|processing|error)$/i.test((el.textContent || '').trim()));
            const checkCell = statusBadge ? statusBadge.closest('td') : row.cells[7];
            const receiptBtn = checkCell?.querySelector('a[href], button:not([title*="обнов" i])')
                || row.querySelector('i.ki-file, i.ki-eye, i.ki-document, i.ki-cheque')?.closest('a, button');
            if (receiptBtn && !receiptBtn.disabled) {
                e.preventDefault();
                receiptBtn.click();
            }
            return;
        }

        if (code === 'KeyA') {
            const approveBtn = row.querySelector('button[title^="Завершить тикет"]') || row.querySelector('i.ki-check-circle')?.closest('button');
            if (approveBtn && !approveBtn.disabled) {
                e.preventDefault();
                approveBtn.click();
            }
            return;
        }

        if (code === 'KeyD') {
            const kebabBtn = row.querySelector('button[title="Действия по тикету"], button.kebab-toggle');
            if (kebabBtn) {
                e.preventDefault();
                kebabBtn.click();
                setTimeout(() => {
                    const items = Array.from(document.querySelectorAll('.dropdown-menu.show button, .dropdown-menu.show a, .dropdown-menu.show [role="menuitem"], .menu.show .menu-link'));
                    const dispItem = items.find((el) => /создать диспут|диспут/i.test(el.textContent || ''));
                    if (dispItem) dispItem.click();
                }, 60);
            }
            return;
        }

        if (code === 'KeyC') {
            const [ticketId, txId] = getStableRowKey(row).split('|');
            const toCopy = e.shiftKey ? txId : ticketId;
            if (toCopy) {
                e.preventDefault();
                try {
                    await navigator.clipboard.writeText(toCopy);
                    const rect = row.getBoundingClientRect();
                    showTooltip(e.shiftKey ? 'ID транзакции скопирован' : 'ID тикета скопирован', rect.left + 120, rect.top + 14);
                } catch {}
            }
            return;
        }

        if (code === 'KeyS' || code === 'Equal' || code === 'NumpadAdd') {
            const plusBtn = row.querySelector('.tm-tx-plus-btn');
            if (plusBtn) {
                e.preventDefault();
                plusBtn.click();
            }
        }
    }, true);

    let domObserver = null;
    let processScheduled = false;

    function runProcessSafe() {
        processScheduled = false;
        if (domObserver) domObserver.disconnect();
        try {
            processTables();
        } finally {
            if (domObserver && document.documentElement) {
                domObserver.observe(document.documentElement, {
                    childList: true,
                    subtree: true
                });
            }
        }
    }

    function scheduleProcessTables() {
        if (processScheduled) return;
        processScheduled = true;
        requestAnimationFrame(runProcessSafe);
    }

    function init() {
        if (pendingSearchId) {
            runPendingSearchLoop();
        }
        runProcessSafe();
        scheduleFocusClipboardSync();
        setTimeout(runProcessSafe, 500);
        setInterval(() => {
            runProcessSafe();
            if (!document.hidden && document.hasFocus()) syncClipboardHighlight(false);
            triggerRefresh();
        }, 1000);

        const onTabReturn = () => {
            isPointerDownInTable = false;
            scheduleFocusClipboardSync();
            runProcessSafe();
            if ((Date.now() - lastAutoRefreshTs) >= 5000) {
                setTimeout(triggerRefresh, 200);
            }
        };

        window.addEventListener('blur', () => {
            isPointerDownInTable = false;
        });
        window.addEventListener('focus', onTabReturn);
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) onTabReturn();
            else isPointerDownInTable = false;
        });
        document.addEventListener('pointerdown', () => syncClipboardHighlight(true), true);
        document.addEventListener('mousemove', () => {
            if (clipboardNeedsGestureRead) syncClipboardHighlight(true);
        }, { passive: true, capture: true });
        document.addEventListener('copy', () => setTimeout(() => syncClipboardHighlight(true), 40), true);
        document.addEventListener('click', () => setTimeout(() => syncClipboardHighlight(true), 60), true);

        domObserver = new MutationObserver(scheduleProcessTables);
        domObserver.observe(document.documentElement, {
            childList: true,
            subtree: true
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
