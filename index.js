// 공책 테마 · 미색 줄노트 (실리태번 확장)
// 실리 화면 전체를 미색 줄노트로 바꿔요. 글자 크기·자간·행간·양옆 여백·문단 간격은 확장 설정에서 직접 조절해요.
import { extension_settings } from '../../../extensions.js';
import { saveSettingsDebounced, eventSource, event_types } from '../../../../script.js';

const KEY = 'notebookTheme';
// [키, 이름, 최소, 최대, 단계, 기본값, 단위, 표시]
const TYPO = [
    ['fs', '크기', 12, 20, 0.5, 15, 'px', (v) => `${v}px`],
    ['ls', '자간', -0.05, 0.15, 0.01, 0, 'em', (v) => (v === 0 ? '0' : v.toFixed(2))],
    ['lhr', '행간', 1.3, 2.4, 0.05, 1.75, '', (v) => v.toFixed(2)],
    ['pad', '양옆 여백', 2, 40, 1, 8, 'px', (v) => `${v}px`],
    ['gap', '문단 간격', 0, 2, 0.25, 0, '', (v) => `${v}줄`],
];
const settings = () => {
    const s = (extension_settings[KEY] ||= {});
    if (s.enabled === undefined) s.enabled = true;
    if (s.mute === undefined) s.mute = true;
    if (s.num === undefined) s.num = true;
    if (s.night === undefined) s.night = false;
    if (!['serif', 'sans'].includes(s.font)) s.font = 'serif';
    for (const [k, , min, max, , def] of TYPO) {
        const v = Number(s[k]);
        s[k] = Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
    }
    return s;
};

/* 실리 테마에 넣어 둔 사용자 CSS(장식 등)를 공책 테마가 켜져 있는 동안만 꺼요. 끄면 그대로 돌아와요. */
function muteThemeCss(mute) {
    const el = document.getElementById('custom-style');
    if (!el) return;
    if (mute) {
        if (el.dataset.nbkMuted !== '1') {
            el.dataset.nbkMedia = el.getAttribute('media') ?? '';
            el.dataset.nbkMuted = '1';
        }
        el.setAttribute('media', 'not all');
    } else if (el.dataset.nbkMuted === '1') {
        const m = el.dataset.nbkMedia;
        if (m) el.setAttribute('media', m);
        else el.removeAttribute('media');
        delete el.dataset.nbkMuted;
        delete el.dataset.nbkMedia;
    }
}

/* 입력창 안내 문구: 실리의 긴 도움말 문구는 폰 입력칸에서 잘려서, 켜져 있는 동안만 짧게 바꿔요. 연결 안 됨 같은 상태 문구는 그대로 둬요. */
const SHORT_PH = '메시지 쓰기 · /? 도움말';
function fitPlaceholder() {
    const t = document.getElementById('send_textarea');
    if (!t) return;
    const on = document.body.classList.contains('nbk');
    const ph = t.getAttribute('placeholder') ?? '';
    if (on && ph !== SHORT_PH && ph.includes('/?')) {
        t.dataset.nbkPh = ph;
        t.setAttribute('placeholder', SHORT_PH);
    } else if (!on && ph === SHORT_PH && t.dataset.nbkPh) {
        t.setAttribute('placeholder', t.dataset.nbkPh);
        delete t.dataset.nbkPh;
    }
}
let phWatch = null;
function watchPlaceholder() {
    const t = document.getElementById('send_textarea');
    if (!t || phWatch) return fitPlaceholder();
    phWatch = new MutationObserver(fitPlaceholder);
    phWatch.observe(t, { attributes: true, attributeFilter: ['placeholder'] });
    fitPlaceholder();
}

function applyTypo() {
    const s = settings();
    const st = document.body.style;
    for (const [k, , , , , , unit] of TYPO) st.setProperty(`--nbk-${k}`, `${s[k]}${unit}`);
}

function apply() {
    const s = settings();
    const on = s.enabled !== false;
    const b = document.body;
    muteThemeCss(on && s.mute);
    b.classList.toggle('nbk', on);
    const flag = (name, v) => (v ? (b.dataset[name] = '1') : delete b.dataset[name]);
    flag('nbkNum', on && s.num);
    flag('nbkNight', on && s.night);
    flag('nbkSans', on && s.font === 'sans');
    applyTypo();
    watchPlaceholder();
}

const save = () => {
    saveSettingsDebounced();
    apply();
};

function settingsPanel() {
    const host = document.getElementById('extensions_settings');
    if (!host || document.getElementById('nbk-settings')) return;
    const box = document.createElement('div');
    box.id = 'nbk-settings';
    box.innerHTML = `<div class="inline-drawer">
        <div class="inline-drawer-toggle inline-drawer-header"><b>공책 테마</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
        <div class="inline-drawer-content">
            <label class="checkbox_label"><input type="checkbox" data-k="enabled"><span>켜기</span></label>
            <label class="checkbox_label"><input type="checkbox" data-k="mute"><span>원래 테마 꾸밈 끄기 (실리 테마의 사용자 CSS를 켜 둔 동안만 잠시 꺼요)</span></label>
            <label class="checkbox_label"><input type="checkbox" data-k="num"><span>메시지 번호</span></label>
            <label class="checkbox_label"><input type="checkbox" data-k="night"><span>밤 노트 (어두운 먹색 공책)</span></label>
            <div class="nbk-sub">글자</div>
            <div class="nbk-row"><span>글꼴</span><select class="text_pole" data-k="font" style="flex:1"><option value="serif">명조 (Noto Serif KR)</option><option value="sans">고딕</option></select></div>
            ${TYPO.map(([k, label, min, max, step]) => `<div class="nbk-row"><span>${label}</span><input type="range" data-t="${k}" min="${min}" max="${max}" step="${step}"><output data-o="${k}"></output></div>`).join('')}
            <div style="text-align:right;margin-top:6px"><div class="menu_button" id="nbk-reset" style="display:inline-block;font-size:12px;padding:3px 12px">기본값</div></div>
        </div></div>`;
    host.append(box);

    const s = settings();
    for (const el of box.querySelectorAll('input[type="checkbox"][data-k]')) {
        el.checked = !!s[el.dataset.k];
        el.addEventListener('change', () => {
            settings()[el.dataset.k] = el.checked;
            save();
        });
    }
    const font = box.querySelector('select[data-k="font"]');
    font.value = s.font;
    font.addEventListener('change', () => {
        settings().font = font.value;
        save();
    });
    const show = () => {
        const cur = settings();
        for (const [k, , , , , , , fmt] of TYPO) {
            box.querySelector(`[data-t="${k}"]`).value = String(cur[k]);
            box.querySelector(`[data-o="${k}"]`).textContent = fmt(cur[k]);
        }
    };
    for (const [k, , , , , , , fmt] of TYPO) {
        const el = box.querySelector(`[data-t="${k}"]`);
        el.addEventListener('input', () => {
            settings()[k] = Number(el.value);
            box.querySelector(`[data-o="${k}"]`).textContent = fmt(settings()[k]);
            applyTypo(); // 밀면서 바로 보이게
        });
        el.addEventListener('change', save);
    }
    box.querySelector('#nbk-reset').addEventListener('click', () => {
        const cur = settings();
        for (const [k, , , , , def] of TYPO) cur[k] = def;
        show();
        save();
    });
    show();
}

jQuery(() => {
    settings();
    settingsPanel();
    apply();
    // 실리가 사용자 CSS를 나중에 만들 수도 있어서, 준비가 끝나면 한 번 더
    if (event_types.APP_READY) eventSource.on(event_types.APP_READY, apply);
    if (event_types.SETTINGS_UPDATED) eventSource.on(event_types.SETTINGS_UPDATED, () => muteThemeCss(settings().enabled !== false && settings().mute));
    console.log('[공책 테마] loaded');
});
