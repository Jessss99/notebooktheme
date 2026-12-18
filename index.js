// 테마 모음 (실리태번 확장) · 공책(미색 줄노트) / 매화(한지와 먹)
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
// 입력창 자리: 폰 앱마다 화면 가장자리·스와이프바가 달라서 직접 맞춰요
const FORM = [
    ['fx', '양옆 띄우기', 0, 40, 1, 12, 'px', (v) => `${v}px`],
    ['fb', '아래 띄우기', -20, 60, 1, 7, 'px', (v) => `${v}px`],
];
const SLIDERS = [...TYPO, ...FORM];
const settings = () => {
    const s = (extension_settings[KEY] ||= {});
    if (s.enabled === undefined) s.enabled = true;
    if (s.mute === undefined) s.mute = true;
    if (s.num === undefined) s.num = true;
    if (s.night === undefined) s.night = false;
    if (!['notebook', 'plum'].includes(s.skin)) s.skin = 'notebook';
    if (s.ilko === undefined) s.ilko = true;
    if (!['serif', 'sans'].includes(s.font)) s.font = 'serif';
    for (const [k, , min, max, , def] of SLIDERS) {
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
    for (const [k, , , , , , unit] of SLIDERS) st.setProperty(`--nbk-${k}`, `${s[k]}${unit}`);
}

function apply() {
    const s = settings();
    const on = s.enabled !== false;
    const b = document.body;
    muteThemeCss(on && s.mute);
    b.classList.toggle('nbk', on);
    const flag = (name, v) => (v ? (b.dataset[name] = '1') : delete b.dataset[name]);
    flag('nbkNum', on && s.num);
    b.dataset.nbkSkin = s.skin;
    flag('nbkNight', on && s.night && s.skin === 'notebook');
    flag('nbkSans', on && s.font === 'sans');
    flag('nbkIlko', on && s.ilko);
    ilkoParts(on && s.ilko);
    watchSeals();
    applyTypo();
    watchPlaceholder();
    barColor(on);
}

/* 폰 맨 아래 시스템 줄 색: 앱이 페이지의 theme-color를 따르면 테이프 색으로 (안 따르는 앱도 있어요) */
function barColor(on) {
    let m = document.querySelector('meta[name="theme-color"]');
    if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.append(m); }
    if (m.dataset.nbkOld === undefined) m.dataset.nbkOld = m.content || '';
    m.content = on ? (getComputedStyle(document.body).getPropertyValue('--nbk-tape').trim() || '#7d8893') : m.dataset.nbkOld;
}

/* ══ 일코 모드 ══
   위 테이프: 아이콘 9개를 접고 「노트 · 날짜」만. ⋮를 누르면 원래 버튼이 펼쳐져요.
   입력창: 평소엔 숨기고 오른쪽 아래 작은 연필로 열어요. 보내거나 공책을 누르면 다시 숨어요. 답을 받는 중엔 연필이 ■(멈추기)로. */
function noteTitle() {
    const d = new Date();
    return `노트 · ${d.getMonth() + 1}월 ${d.getDate()}일`;
}
function ilkoParts(on) {
    const holder = document.getElementById('top-settings-holder');
    let bar = document.getElementById('nbk-titlebar');
    if (on && holder && !bar) {
        bar = document.createElement('div');
        bar.id = 'nbk-titlebar';
        bar.innerHTML = '<i class="fa-solid fa-book-open nbk-tb-ic"></i><b></b><div class="nbk-tb-more fa-solid fa-ellipsis-vertical" title="메뉴"></div>';
        holder.prepend(bar);
        bar.querySelector('.nbk-tb-more').addEventListener('click', (e) => {
            e.stopPropagation();
            const open = document.body.classList.toggle('nbk-menu-open');
            // 접을 때 열려 있던 창도 닫음 (접힌 뒤엔 닫을 버튼이 안 보여서)
            if (!open) document.querySelectorAll('#top-settings-holder > .drawer').forEach((d) => {
                if (d.querySelector(':scope > .drawer-content.openDrawer')) d.querySelector(':scope > .drawer-toggle')?.click();
            });
        });
    }
    if (bar) bar.querySelector('b').textContent = noteTitle();
    if (!on) document.body.classList.remove('nbk-menu-open', 'nbk-typing');

    let pen = document.getElementById('nbk-pen');
    if (on && !pen) {
        pen = document.createElement('div');
        pen.id = 'nbk-pen';
        pen.title = '쓰기';
        pen.innerHTML = '<i class="fa-solid fa-pen"></i>';
        document.body.append(pen);
        pen.addEventListener('click', () => {
            if (document.body.dataset.generating) { document.getElementById('mes_stop')?.click(); return; }
            document.body.classList.add('nbk-typing');
            document.getElementById('send_textarea')?.focus();
        });
        // 공책(채팅)을 누르면 입력창을 다시 숨김. 쓰던 글은 그대로 남아요
        document.getElementById('chat')?.addEventListener('pointerdown', () => document.body.classList.remove('nbk-typing'), { passive: true });
        const hide = () => document.body.classList.remove('nbk-typing');
        if (event_types.MESSAGE_SENT) eventSource.on(event_types.MESSAGE_SENT, hide);
        if (event_types.CHAT_CHANGED) eventSource.on(event_types.CHAT_CHANGED, () => { hide(); if (bar) bar.querySelector('b').textContent = noteTitle(); });
        new MutationObserver(() => {
            pen.querySelector('i').className = document.body.dataset.generating ? 'fa-solid fa-stop' : 'fa-solid fa-pen';
        }).observe(document.body, { attributes: true, attributeFilter: ['data-generating'] });
    }
}

/* 매화 테마: 이름 앞 낙관에 이름 첫 글자를 찍어요 */
function stampSeals() {
    document.querySelectorAll('#chat .mes .name_text').forEach((el) => {
        const ch = [...(el.textContent || '').trim()][0] || '';
        if (el.dataset.nbkSeal !== ch) el.dataset.nbkSeal = ch;
    });
}
let sealWatch = null;
function watchSeals() {
    const chat = document.getElementById('chat');
    if (!chat || sealWatch) return;
    let t = 0;
    sealWatch = new MutationObserver(() => { clearTimeout(t); t = setTimeout(stampSeals, 120); });
    sealWatch.observe(chat, { childList: true, subtree: true });
    stampSeals();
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
        <div class="inline-drawer-toggle inline-drawer-header"><b>테마 모음</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
        <div class="inline-drawer-content">
            <label class="checkbox_label"><input type="checkbox" data-k="enabled"><span>켜기</span></label>
            <div class="nbk-row"><span>테마</span><select class="text_pole" data-k="skin" style="flex:1"><option value="notebook">공책 · 미색 줄노트</option><option value="plum">매화 · 한지와 먹</option></select></div>
            <label class="checkbox_label"><input type="checkbox" data-k="mute"><span>원래 테마 꾸밈 끄기 (실리 테마의 사용자 CSS를 켜 둔 동안만 잠시 꺼요)</span></label>
            <label class="checkbox_label"><input type="checkbox" data-k="num"><span>메시지 번호</span></label>
            <label class="checkbox_label"><input type="checkbox" data-k="ilko"><span>일코 모드 (위 아이콘 접기 · 입력창은 연필로 열기)</span></label>
            <label class="checkbox_label"><input type="checkbox" data-k="night"><span>밤 노트 (공책 테마에서만, 어두운 먹색 공책)</span></label>
            <div class="nbk-sub">글자</div>
            <div class="nbk-row"><span>글꼴</span><select class="text_pole" data-k="font" style="flex:1"><option value="serif">명조 (Noto Serif KR)</option><option value="sans">고딕</option></select></div>
            ${TYPO.map(([k, label, min, max, step]) => `<div class="nbk-row"><span>${label}</span><input type="range" data-t="${k}" min="${min}" max="${max}" step="${step}"><output data-o="${k}"></output></div>`).join('')}
            <div class="nbk-sub">입력창 자리 (양옆 버튼이 잘리거나 아래가 가려지면)</div>
            ${FORM.map(([k, label, min, max, step]) => `<div class="nbk-row"><span>${label}</span><input type="range" data-t="${k}" min="${min}" max="${max}" step="${step}"><output data-o="${k}"></output></div>`).join('')}
            <div style="text-align:right;margin-top:6px"><div class="menu_button" id="nbk-diag" style="display:inline-block;width:auto;white-space:nowrap;font-size:12px;padding:3px 12px">입력창 진단</div> <div class="menu_button" id="nbk-reset" style="display:inline-block;width:auto;white-space:nowrap;font-size:12px;padding:3px 12px">기본값</div></div>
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
    const skin = box.querySelector('select[data-k="skin"]');
    skin.value = s.skin;
    skin.addEventListener('change', () => {
        settings().skin = skin.value;
        save();
    });
    const font = box.querySelector('select[data-k="font"]');
    font.value = s.font;
    font.addEventListener('change', () => {
        settings().font = font.value;
        save();
    });
    const show = () => {
        const cur = settings();
        for (const [k, , , , , , , fmt] of SLIDERS) {
            box.querySelector(`[data-t="${k}"]`).value = String(cur[k]);
            box.querySelector(`[data-o="${k}"]`).textContent = fmt(cur[k]);
        }
    };
    for (const [k, , , , , , , fmt] of SLIDERS) {
        const el = box.querySelector(`[data-t="${k}"]`);
        el.addEventListener('input', () => {
            settings()[k] = Number(el.value);
            box.querySelector(`[data-o="${k}"]`).textContent = fmt(settings()[k]);
            applyTypo(); // 밀면서 바로 보이게
        });
        el.addEventListener('change', save);
    }
    box.querySelector('#nbk-diag').addEventListener('click', showDiag);
    box.querySelector('#nbk-reset').addEventListener('click', () => {
        const cur = settings();
        for (const [k, , , , , def] of SLIDERS) cur[k] = def;
        show();
        save();
    });
    show();
}

/* 입력창이 폰에서 어떻게 잡혔는지 숫자로 보여 줘요 (캡처해서 보내면 원인을 찾을 수 있게) */
function showDiag() {
    const r = (n) => Math.round(n);
    const ids = ['form_sheld', 'send_form', 'qr--bar', 'nonQRFormItems', 'leftSendForm', 'options_button', 'extensionsMenuButton', 'send_textarea', 'rightSendForm', 'send_but', 'mes_stop'];
    const lines = [
        `UA ${navigator.userAgent.replace(/^Mozilla\/5\.0 /, '').slice(0, 150)}`,
        `화면 ${innerWidth}×${innerHeight} vv ${r(visualViewport?.width ?? 0)}×${r(visualViewport?.height ?? 0)} dpr ${devicePixelRatio} html ${document.documentElement.clientWidth}`,
        `지원 field-sizing:${CSS.supports('field-sizing', 'content') ? 'O' : 'X'} :has:${CSS.supports('selector(:has(a))') ? 'O' : 'X'} dvh:${CSS.supports('height', '1dvh') ? 'O' : 'X'}`,
    ];
    for (const id of ids) {
        const el = document.getElementById(id);
        if (!el) { lines.push(`${id}: 없음`); continue; }
        const b = el.getBoundingClientRect(), c = getComputedStyle(el);
        lines.push(`${id}: x ${r(b.left)}~${r(b.right)} y ${r(b.top)}~${r(b.bottom)} ${c.display} p[${c.padding}] m[${c.margin}]${id === 'send_textarea' ? ` h ${el.style.height || '-'} sh ${el.scrollHeight} lh ${c.lineHeight}` : ''}`);
    }
    const left = document.getElementById('leftSendForm');
    if (left) lines.push(`왼쪽 칸: ${[...left.children].map((e) => `${e.id || e.className.split(' ')[0]}(${getComputedStyle(e).display})`).join(', ')}`);
    const fs = document.getElementById('form_sheld');
    if (fs) lines.push(`form_sheld 바깥: ${[...fs.parentElement.children].map((e) => e.id || e.tagName).join(', ')}`);
    const pre = document.createElement('pre');
    pre.style.cssText = 'white-space:pre-wrap;word-break:break-all;font-size:10px;line-height:1.35;text-align:left;margin:0';
    pre.textContent = lines.join('\n');
    const { callGenericPopup, POPUP_TYPE } = SillyTavern.getContext();
    callGenericPopup(pre, POPUP_TYPE.TEXT, '', { wide: true });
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
