$(document).ready(function () {
    // --- CSRF Setup ---
    let csrfToken = $('meta[name="csrf-token"]').attr('content') || '';

    function initCSRF() {
        $.get('/get_csrf_token', function (res) {
            if (res && res.csrf_token) {
                csrfToken = res.csrf_token;
                $('meta[name="csrf-token"]').attr('content', csrfToken);
            }
        });
    }
    initCSRF();

    $.ajaxSetup({
        beforeSend: function (xhr, settings) {
            if (!(/^http:/.test(settings.url) || /^https:/.test(settings.url))) {
                const token = csrfToken || $('meta[name="csrf-token"]').attr('content') || '';
                if (token) xhr.setRequestHeader('X-CSRFToken', token);
            }
        }
    });

    // --- Safe HTML Escaping ---
    function escapeHtml(val) {
        return $('<div>').text(val == null ? '' : String(val)).html();
    }

    // --- Toast Notifications ---
    function toast(message, type = 'info', ms = 3600) {
        const $el = $('<div>').addClass(`toast toast-${type}`).text(message);
        $('#toastContainer').append($el);
        setTimeout(() => $el.fadeOut(220, function () { $(this).remove(); }), ms);
    }
    const showError = (m) => toast(m, 'error', 4800);
    const showWarning = (m) => toast(m, 'warning', 4000);
    const showSuccess = (m) => toast(m, 'success', 2400);

    // --- Theme Toggle (docks cleanly into topbar when app opens) ---
    const $themeBtn = $('#darkModeToggle');
    function dockThemeBtn(inApp) {
        if (inApp) {
            $('body').addClass('app-active');
            $('#themeSlot').replaceWith($themeBtn);
        }
    }
    function setDark(enabled) {
        $('body').toggleClass('dark-mode', enabled);
        $themeBtn.text(enabled ? '☀️' : '🌙');
        localStorage.setItem('darkMode', enabled ? 'true' : 'false');
    }
    setDark(localStorage.getItem('darkMode') === 'true');
    if ($('body').hasClass('app-active')) {
        dockThemeBtn(true);
    }
    $themeBtn.on('click', () => setDark(!$('body').hasClass('dark-mode')));

    // --- Splash Preview Cycler ---
    const samples = [
        { pair: 'English → Telugu', src: '"Good morning, friend!"', out: 'శుభోదయం, మిత్రమా!', pron: 'śubhodayaṃ, mitramā!' },
        { pair: 'English → Hindi', src: '"Speak without borders."', out: 'बिना सीमाओं के बोलें।', pron: 'binā sīmāoṃ ke boleṃ.' },
        { pair: 'English → Japanese', src: '"One world, many voices."', out: 'ひとつの世界、多くの声。', pron: 'Hitotsu no sekai, ōku no koe.' },
        { pair: 'English → Spanish', src: '"Translate in seconds."', out: 'Traduce en segundos.', pron: 'Instant AI + fallback' }
    ];
    let spIdx = 0;
    const spTimer = setInterval(function () {
        if (!$('#splashScreen').is(':visible')) return;
        const $card = $('#splashPreview');
        $card.css('opacity', '0');
        setTimeout(() => {
            spIdx = (spIdx + 1) % samples.length;
            $('#spPair').text(samples[spIdx].pair);
            $('#spSrc').text(samples[spIdx].src);
            $('#spOut').text(samples[spIdx].out);
            $('#spPron').text(samples[spIdx].pron);
            $card.css('opacity', '1');
        }, 280);
    }, 3400);

    // --- Enter Main Studio ---
    $('#getStartedBtn').on('click', function () {
        clearInterval(spTimer);
        $('#splashScreen').fadeOut(240, function () {
            dockThemeBtn(true);
            $('#main-flex-container').css('display', 'flex').hide().fadeIn(240);
            $('#inputText').trigger('focus');
        });
    });

    // --- Slide-Over History Drawer ---
    const $drawer = $('#sidebar-history');
    const $backdrop = $('#drawerBackdrop');
    let historyCache = [];

    function openDrawer() {
        $drawer.addClass('open');
        $backdrop.addClass('open');
        fetchHistory();
    }
    function closeDrawer() {
        $drawer.removeClass('open');
        $backdrop.removeClass('open');
    }

    $('#toggleSidebarBtn').on('click', () => $drawer.hasClass('open') ? closeDrawer() : openDrawer());
    $('#closeSidebarBtn, #drawerBackdrop').on('click', closeDrawer);
    $(document).on('keydown', function (e) {
        if (e.key === 'Escape') {
            closeDrawer();
            $('#downloadMenu').removeClass('open');
            $('#downloadDropdown').attr('aria-expanded', 'false');
        }
    });

    // --- Counter & Shortcut ---
    function updateCounter() {
        const val = $('#inputText').val() || '';
        const words = val.trim() ? val.trim().split(/\s+/).length : 0;
        $('#inputCounter').text(`${val.length} / 5000 · ${words} word${words === 1 ? '' : 's'}`);
    }
    $('#inputText').on('input', updateCounter);
    $('#inputText').on('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            $('#translateBtn').click();
        }
    });
    updateCounter();

    // --- Badges ---
    function setBadges(provider, detected) {
        const $p = $('#providerChip');
        const $d = $('#detectedChip');
        if (provider) {
            const labelMap = { google: 'Google', mymemory: 'MyMemory', cache: 'Cached', identity: 'Direct' };
            $p.attr('class', `chip chip-${provider}`).text(labelMap[provider] || provider).show();
        } else {
            $p.hide();
        }
        if (detected && $('#langFrom').val() === 'Auto-Detect') {
            $d.text(`Detected: ${detected.toUpperCase()}`).show();
        } else {
            $d.hide();
        }
    }

    function renderTokens(remaining, limit) {
        $('#tokensRemaining').text(remaining);
        $('#tokensLimit').text(limit);
        const pct = limit > 0 ? Math.max(0, Math.min(100, (remaining / limit) * 100)) : 0;
        $('#tokenProgressBar').css('width', pct + '%');
        $('#tokenDisplay').attr('title', `${limit - remaining}/${limit} tokens used today`);
    }

    // --- Mode State (Single vs Compare 3) ---
    let appMode = 'single';
    let slowSpeech = false;
    let historyFilterTab = 'all';
    const STAR_KEY = 'mm_starred_keys';

    function getStarred() {
        try { return JSON.parse(localStorage.getItem(STAR_KEY) || '[]'); } catch (e) { return []; }
    }
    function saveStarred(arr) {
        localStorage.setItem(STAR_KEY, JSON.stringify(arr));
    }
    function entryKey(it) {
        return `${it.source_lang_name || it.source_lang}|${it.target_lang_name || it.target_lang}|${it.source_text}|${it.translated_text}`;
    }

    function setMode(mode) {
        appMode = mode;
        const isCompare = mode === 'compare';
        $('#modeSingleBtn').toggleClass('active', !isCompare);
        $('#modeCompareBtn').toggleClass('active', isCompare);
        $('#langTo').closest('.lang-slot').css('opacity', isCompare ? '0.45' : '1');
        $('#langTo').prop('disabled', isCompare);
        $('#outputText, #singleOutFoot, #verifyStrip, #pronStrip').toggle(!isCompare);
        $('#compareGrid').css('display', isCompare ? 'flex' : 'none');
        $('#outPaneTitle').text(isCompare ? 'Compare 3 Languages' : 'Translation');
        $('#translateBtn').html(`${isCompare ? 'Compare All' : 'Translate'} ${arrowSvg}`);
    }
    $('#modeSingleBtn').on('click', () => setMode('single'));
    $('#modeCompareBtn').on('click', () => setMode('compare'));

    // --- Quick Phrasebook ---
    const quickPhrases = [
        { cat: 'Greeting', text: 'Hello, how are you doing today?' },
        { cat: 'Travel', text: 'Could you please show me the way to the station?' },
        { cat: 'Food', text: 'What is the most popular dish here?' },
        { cat: 'Work', text: 'I will share the project update by this evening.' },
        { cat: 'Emergency', text: 'Please help me, I need a doctor urgently.' },
        { cat: 'Polite', text: 'Thank you so much for your kind help!' },
        { cat: 'Shopping', text: 'How much does this cost?' },
        { cat: 'Learning', text: 'Could you please speak a little slower?' }
    ];
    const $pMenu = $('#phraseMenu');
    quickPhrases.forEach(p => {
        const $b = $(`<button type="button" class="phrase-item"><small>${escapeHtml(p.cat)}</small><span>${escapeHtml(p.text)}</span></button>`);
        $b.on('click', () => {
            $('#inputText').val(p.text);
            updateCounter();
            $pMenu.removeClass('open');
            showSuccess(`Loaded "${p.cat}" phrase.`);
        });
        $pMenu.append($b);
    });
    $('#phrasesBtn').on('click', (e) => {
        e.stopPropagation();
        $pMenu.toggleClass('open');
    });
    $(document).on('click', () => $pMenu.removeClass('open'));

    // --- Translate (Single OR Compare 3) ---
    const arrowSvg = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="5" x2="19" y1="12" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>';

    $('#translateBtn').on('click', function () {
        const text = $('#inputText').val();
        if (!text.trim()) {
            showWarning('Please enter text to translate.');
            $('#inputText').trigger('focus');
            return;
        }
        const $btn = $(this);
        $btn.prop('disabled', true).html('<span class="spinner"></span> Translating...');

        if (appMode === 'compare') {
            const targets = [$('#cmpLang0').val(), $('#cmpLang1').val(), $('#cmpLang2').val()];
            $.ajax({
                url: '/translate_multi',
                method: 'POST',
                data: {
                    text: text,
                    lang_from: $('#langFrom').val(),
                    targets: targets.join(',')
                },
                success: function (res) {
                    (res.results || []).forEach((r, i) => {
                        if (r.error) {
                            $(`#cmpOut${i}`).text('Error: ' + r.error);
                            $(`#cmpPron${i}`).text('');
                        } else {
                            $(`#cmpOut${i}`).text(r.translated_text);
                            $(`#cmpPron${i}`).text(r.pronunciation || '');
                        }
                    });
                    if (res.detected_lang) setBadges(null, res.detected_lang);
                    if (typeof res.tokens_remaining === 'number' && typeof res.tokens_limit === 'number') {
                        renderTokens(res.tokens_remaining, res.tokens_limit);
                    }
                    showSuccess('Compared across 3 languages!');
                },
                error: function (xhr) {
                    let msg = 'Multi-translation failed.';
                    try { const p = JSON.parse(xhr.responseText); msg = p.message || p.error || msg; } catch (e) {}
                    showError(msg);
                },
                complete: function () {
                    $btn.prop('disabled', false).html(`Compare All ${arrowSvg}`);
                }
            });
            return;
        }

        $('#verifyStrip').hide().empty();
        $.ajax({
            url: '/translate',
            method: 'POST',
            data: {
                text: text,
                lang_from: $('#langFrom').val(),
                lang_to: $('#langTo').val(),
                transliterate: $('#transliterateCheckbox').is(':checked')
            },
            success: function (res) {
                if (res && res.translated_text) {
                    $('#outputText').val(res.translated_text);
                    setBadges(res.provider, res.detected_lang);

                    const lines = [];
                    if (res.input_transliterated) lines.push(`<div><strong>Script</strong>${escapeHtml(res.input_transliterated)}</div>`);
                    if (res.output_transliteration) lines.push(`<div><strong>Pronunciation</strong>${escapeHtml(res.output_transliteration)}</div>`);
                    if (lines.length) $('#pronStrip').html(lines.join('')).show();
                    else $('#pronStrip').hide().empty();

                    if (typeof res.tokens_remaining === 'number' && typeof res.tokens_limit === 'number') {
                        renderTokens(res.tokens_remaining, res.tokens_limit);
                    } else {
                        fetchTokens();
                    }
                    fetchHistory();
                    if (res.warning) showWarning(res.warning);
                } else {
                    showError((res && res.error) || 'Translation failed.');
                }
            },
            error: function (xhr) {
                let msg = '';
                try {
                    const p = JSON.parse(xhr.responseText);
                    msg = p.message || p.details || p.error || '';
                } catch (e) {}
                showError(msg || 'Could not reach the translation server.');
                if (xhr.status === 429) fetchTokens();
            },
            complete: function () {
                $btn.prop('disabled', false).html(`Translate ${arrowSvg}`);
            }
        });
    });

    // --- Compare Card Copy & Speak ---
    $(document).on('click', '.cmp-copy', function () {
        const i = $(this).data('slot');
        const txt = $(`#cmpOut${i}`).text();
        if (!txt || txt === '—') return;
        navigator.clipboard && navigator.clipboard.writeText(txt);
        showSuccess(`Copied ${$(`#cmpLang${i}`).val()}!`);
    });
    $(document).on('click', '.cmp-speak', function () {
        const i = $(this).data('slot');
        const txt = $(`#cmpOut${i}`).text();
        if (!txt || txt === '—') return;
        playTTS(txt, $(`#cmpLang${i}`).val(), null);
    });

    // --- Back-Translate Confidence Verify ---
    $('#verifyBtn').on('click', function () {
        const src = $('#inputText').val();
        const out = $('#outputText').val();
        if (!src.trim() || !out.trim()) {
            showWarning('Translate something first to verify accuracy.');
            return;
        }
        const $btn = $(this).prop('disabled', true).text('Checking...');
        $.ajax({
            url: '/verify_translation',
            method: 'POST',
            data: {
                source_text: src,
                translated_text: out,
                source_lang: $('#langFrom').val(),
                target_lang: $('#langTo').val()
            },
            success: function (res) {
                const c = res.confidence || 0;
                const cls = c >= 75 ? 'score-high' : (c >= 45 ? 'score-mid' : 'score-low');
                $('#verifyStrip').html(
                    `<span class="score-pill ${cls}">${c}% Match</span><span><strong>Back-check:</strong> ${escapeHtml(res.back_translated)}</span>`
                ).show();
            },
            error: () => showError('Verification failed.'),
            complete: () => $btn.prop('disabled', false).text('✓ Verify')
        });
    });

    // --- Speech Speed Toggle ---
    $('#speedBtn').on('click', function () {
        slowSpeech = !slowSpeech;
        $(this).toggleClass('slow-on', slowSpeech).text(slowSpeech ? '0.7×' : '1×');
        showSuccess(slowSpeech ? 'Slow learner speech ON.' : 'Normal speech speed.');
    });

    // --- History, Favorites & Live Search ---
    function renderHistory(items) {
        const $list = $('#translation-history-list').empty();
        const starred = getStarred();
        if (!items || !items.length) {
            $list.append(`<li class="history-empty">${historyFilterTab === 'starred' ? 'No starred favorites yet. Tap ☆ on any item!' : 'No matching translations yet.'}</li>`);
            return;
        }
        items.forEach(function (item) {
            const key = entryKey(item);
            const isStar = starred.includes(key);
            const fromL = escapeHtml(item.source_lang_name || (item.source_lang || '').toUpperCase());
            const toL = escapeHtml(item.target_lang_name || (item.target_lang || '').toUpperCase());
            const src = escapeHtml(item.source_text);
            const tgt = escapeHtml(item.translated_text);
            const ts = escapeHtml(item.timestamp ? new Date(item.timestamp).toLocaleString() : '');
            const $li = $(`
                <li class="history-item" title="Click to load into editor">
                    <div class="h-row-top">
                        <div class="h-langs">${fromL} → ${toL}</div>
                        <button type="button" class="star-btn ${isStar ? 'starred' : ''}" title="Save favorite">${isStar ? '★' : '☆'}</button>
                    </div>
                    <div class="h-src">${src}</div>
                    <div class="h-tgt">${tgt}</div>
                    <div class="h-time">${ts}</div>
                </li>
            `);
            $li.find('.star-btn').on('click', function (e) {
                e.stopPropagation();
                let list = getStarred();
                if (list.includes(key)) list = list.filter(k => k !== key);
                else list.push(key);
                saveStarred(list);
                filterHistory();
            });
            $li.on('click', function () {
                setMode('single');
                $('#inputText').val(item.source_text || '');
                $('#outputText').val(item.translated_text || '');
                if (item.source_lang_name) $('#langFrom').val(item.source_lang_name);
                if (item.target_lang_name) $('#langTo').val(item.target_lang_name);
                updateCounter();
                closeDrawer();
                showSuccess('Loaded from history.');
            });
            $list.append($li);
        });
    }

    function filterHistory() {
        const q = ($('#historySearch').val() || '').trim().toLowerCase();
        const starred = getStarred();
        let rows = historyCache;
        if (historyFilterTab === 'starred') {
            rows = rows.filter(it => starred.includes(entryKey(it)));
        }
        if (q) {
            rows = rows.filter(it =>
                (it.source_text || '').toLowerCase().includes(q) ||
                (it.translated_text || '').toLowerCase().includes(q) ||
                (it.source_lang_name || '').toLowerCase().includes(q) ||
                (it.target_lang_name || '').toLowerCase().includes(q)
            );
        }
        renderHistory(rows);
    }
    $('#historySearch').on('input', filterHistory);
    $('#hTabAll').on('click', () => { historyFilterTab = 'all'; $('#hTabAll').addClass('active'); $('#hTabStar').removeClass('active'); filterHistory(); });
    $('#hTabStar').on('click', () => { historyFilterTab = 'starred'; $('#hTabStar').addClass('active'); $('#hTabAll').removeClass('active'); filterHistory(); });

    function fetchHistory() {
        $.get('/history', function (data) {
            historyCache = data.entries || (Array.isArray(data) ? data : []);
            filterHistory();
        }).fail(() => $('#translation-history-list').html('<li class="history-empty">Failed to load history.</li>'));
    }

    // --- Copy ---
    $('#copyBtn').on('click', function () {
        const txt = $('#outputText').val();
        if (!txt.trim()) { showWarning('Nothing to copy yet.'); return; }
        const $btn = $(this);
        const done = () => {
            $btn.addClass('copied');
            $('#copyLabel').text('Copied!');
            setTimeout(() => { $btn.removeClass('copied'); $('#copyLabel').text('Copy'); }, 1500);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(txt).then(done).catch(() => { $('#outputText').select(); document.execCommand('copy'); done(); });
        } else {
            $('#outputText').select(); document.execCommand('copy'); done();
        }
    });

    // --- Clear ---
    $('#clearAllBtn').on('click', function () {
        $('#inputText, #outputText').val('');
        $('#pronStrip, #verifyStrip').hide().empty();
        $('#cmpOut0, #cmpOut1, #cmpOut2').text('—');
        $('#cmpPron0, #cmpPron1, #cmpPron2').text('');
        $('#fileName').hide().text('');
        setBadges(null, null);
        updateCounter();
    });

    // --- Import PDF / TXT (Click & Drag-Drop) ---
    function uploadDoc(file) {
        if (!file) return;
        const ext = (file.name || '').split('.').pop().toLowerCase();
        if (ext !== 'pdf' && ext !== 'txt') {
            showError('Only PDF and TXT files are supported.');
            return;
        }
        const fd = new FormData();
        fd.append('file', file);
        $('#fileName').text(file.name).show();
        $('#importFileBtn').prop('disabled', true);
        $.ajax({
            url: ext === 'pdf' ? '/import_pdf' : '/import_txt',
            method: 'POST',
            data: fd,
            processData: false,
            contentType: false,
            success: function (res) {
                if (res && res.content) {
                    $('#inputText').val(res.content);
                    updateCounter();
                    showSuccess(`Imported ${file.name}`);
                } else {
                    showError((res && res.error) || 'Import failed.');
                }
            },
            error: function (xhr) {
                showError((xhr.responseJSON && xhr.responseJSON.error) || 'File import failed.');
            },
            complete: function () {
                $('#importFileBtn').prop('disabled', false);
                $('#fileInput').val('');
            }
        });
    }
    $('#importFileBtn').on('click', () => $('#fileInput').click());
    $('#fileInput').on('change', function () { if (this.files[0]) uploadDoc(this.files[0]); });

    const $inPane = $('#inputPane');
    $inPane.on('dragover dragenter', (e) => { e.preventDefault(); e.stopPropagation(); $inPane.addClass('drag-over'); });
    $inPane.on('dragleave dragend drop', (e) => { e.preventDefault(); e.stopPropagation(); $inPane.removeClass('drag-over'); });
    $inPane.on('drop', (e) => {
        const files = e.originalEvent.dataTransfer && e.originalEvent.dataTransfer.files;
        if (files && files[0]) uploadDoc(files[0]);
    });

    // --- Export Dropdown ---
    $('#downloadDropdown').on('click', function (e) {
        e.stopPropagation();
        const open = $('#downloadMenu').toggleClass('open').hasClass('open');
        $(this).attr('aria-expanded', open.toString());
    });
    $(document).on('click', () => { $('#downloadMenu').removeClass('open'); $('#downloadDropdown').attr('aria-expanded', 'false'); });

    $('#downloadTextBtn').on('click', function () {
        const txt = $('#outputText').val();
        if (!txt.trim()) { showWarning('No translated text to download.'); return; }
        const url = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' }));
        const a = document.createElement('a'); a.href = url; a.download = 'translated_text.txt';
        document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    });

    $('#downloadPdfBtn').on('click', function () {
        const text = $('#inputText').val() || '';
        const translated = $('#outputText').val() || '';
        if (!text.trim() && !translated.trim()) { showWarning('Nothing to export yet.'); return; }
        const fd = new FormData();
        fd.append('text', text); fd.append('translated_text', translated);
        fd.append('source_lang', $('#langFrom').val()); fd.append('target_lang', $('#langTo').val());
        toast('Generating PDF...', 'info', 2000);
        $.ajax({
            url: '/download_translated_pdf', method: 'POST', data: fd,
            processData: false, contentType: false, xhrFields: { responseType: 'blob' },
            success: (data, s, xhr) => {
                const url = URL.createObjectURL(new Blob([data], { type: xhr.getResponseHeader('Content-Type') || 'application/pdf' }));
                const a = document.createElement('a'); a.href = url; a.download = 'translated_text.pdf';
                document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
            },
            error: () => showError('Failed to generate PDF.')
        });
    });

    $('#downloadHistoryPdfBtn').on('click', function () {
        const $btn = $(this); const old = $btn.html();
        $btn.prop('disabled', true).text('Preparing PDF...');
        $.ajax({
            url: '/download_history_pdf', method: 'GET', xhrFields: { responseType: 'blob' },
            success: (data, s, xhr) => {
                const url = URL.createObjectURL(new Blob([data], { type: xhr.getResponseHeader('Content-Type') || 'application/pdf' }));
                const a = document.createElement('a'); a.href = url; a.download = 'translation_history.pdf';
                document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
            },
            error: () => showError('Failed to download history PDF.'),
            complete: () => $btn.prop('disabled', false).html(old)
        });
    });

    // --- Voice Input ---
    const bcpMap = {
        'Arabic': 'ar', 'Bengali': 'bn', 'Chinese (simplified)': 'zh-CN', 'Chinese (traditional)': 'zh-TW',
        'Dutch': 'nl', 'English': 'en-US', 'French': 'fr', 'German': 'de', 'Greek': 'el', 'Gujarati': 'gu',
        'Hebrew': 'he', 'Hindi': 'hi', 'Indonesian': 'id', 'Italian': 'it', 'Japanese': 'ja',
        'Kannada': 'kn', 'Korean': 'ko', 'Malayalam': 'ml', 'Marathi': 'mr', 'Nepali': 'ne',
        'Polish': 'pl', 'Portuguese': 'pt', 'Punjabi': 'pa', 'Russian': 'ru', 'Spanish': 'es',
        'Tamil': 'ta', 'Telugu': 'te', 'Thai': 'th', 'Turkish': 'tr', 'Urdu': 'ur', 'Vietnamese': 'vi',
        'Auto-Detect': 'en-US'
    };
    let listening = false, rec = null;

    $('#voiceInputBtn').on('click', function () {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) { showError('Speech recognition requires Chrome or Edge.'); return; }
        if (listening && rec) { rec.stop(); return; }
        rec = new SR();
        rec.lang = bcpMap[$('#langFrom').val()] || 'en-US';
        rec.interimResults = false;
        rec.onstart = () => { listening = true; $('#voiceInputBtn').addClass('listening'); $('#voiceLabel').text('Listening...'); };
        rec.onresult = (ev) => {
            let t = '';
            for (let i = ev.resultIndex; i < ev.results.length; i++) t += ev.results[i][0].transcript;
            const cur = $('#inputText').val() || '';
            $('#inputText').val((cur ? cur + ' ' : '') + t);
            updateCounter();
        };
        rec.onerror = (ev) => showError('Voice error: ' + (ev.error || 'unknown'));
        rec.onend = () => { listening = false; $('#voiceInputBtn').removeClass('listening'); $('#voiceLabel').text('Voice'); };
        try { rec.start(); } catch (e) { showError('Could not start microphone.'); }
    });

    // --- Speak / TTS (supports slow learner mode & Compare cards) ---
    function playTTS(text, langTo, $btn) {
        if (window.currentAudio && !window.currentAudio.paused) {
            window.currentAudio.pause(); window.currentAudio.currentTime = 0; window.currentAudio = null;
            $('#speakBtn').prop('disabled', false).removeClass('speaking');
            $('#speakLabel').text('Speak');
            if ($btn) return;
        }
        if (!text || !text.trim()) { showWarning('No translated text to speak.'); return; }
        if ($btn) { $btn.prop('disabled', true); $('#speakLabel').text('Loading...'); }
        $.ajax({
            url: '/speak', method: 'POST', data: { text: text, lang_to: langTo, slow: slowSpeech },
            xhrFields: { responseType: 'blob' },
            success: function (data) {
                const url = URL.createObjectURL(data);
                const audio = new Audio(url);
                window.currentAudio = audio;
                audio.onplay = () => { if ($btn) { $btn.prop('disabled', false).addClass('speaking'); $('#speakLabel').text('Stop'); } };
                audio.onended = () => { window.currentAudio = null; $('#speakBtn').prop('disabled', false).removeClass('speaking'); $('#speakLabel').text('Speak'); URL.revokeObjectURL(url); };
                audio.onerror = () => { window.currentAudio = null; $('#speakBtn').prop('disabled', false).removeClass('speaking'); $('#speakLabel').text('Speak'); showError('Audio playback failed.'); URL.revokeObjectURL(url); };
                audio.play().catch((e) => { window.currentAudio = null; $('#speakBtn').prop('disabled', false).removeClass('speaking'); $('#speakLabel').text('Speak'); showError('Play error: ' + e.message); URL.revokeObjectURL(url); });
            },
            error: function (xhr) {
                $('#speakBtn').prop('disabled', false).removeClass('speaking');
                $('#speakLabel').text('Speak');
                if (xhr.response instanceof Blob) {
                    xhr.response.text().then(t => {
                        try { showError(JSON.parse(t).error || 'Speech synthesis failed.'); }
                        catch (e) { showError('Speech synthesis failed.'); }
                    });
                } else {
                    showError('Speech synthesis failed.');
                }
            }
        });
    }

    $('#speakBtn').on('click', () => playTTS($('#outputText').val(), $('#langTo').val(), $('#speakBtn')));

    // --- Swap Languages ---
    $('#swapLangBtn').on('click', function () {
        const $f = $('#langFrom'), $t = $('#langTo');
        if ($f.val() === 'Auto-Detect') {
            showWarning('Choose a specific source language before swapping.');
            return;
        }
        const tmp = $f.val(); $f.val($t.val()); $t.val(tmp);
        const inT = $('#inputText').val(), outT = $('#outputText').val();
        $('#inputText').val(outT); $('#outputText').val(inT);
        $('#pronStrip').hide().empty();
        setBadges(null, null);
        updateCounter();
    });

    // --- Tokens & Profile Pill ---
    function fetchTokens() {
        $.get('/token_status', function (res) {
            renderTokens(res.tokens_remaining, res.tokens_limit);
            if (res.is_registered) {
                const dName = res.display_name || res.username || 'User';
                const init = res.initial || dName.charAt(0).toUpperCase();
                $('#usernameDisplay').text(dName).show();
                $('#profileAvatar').text(init);
                $('#profilePill').css('display', 'inline-flex');
                $('#registeredBadge').show(); $('#guestBadge').hide();
            } else {
                $('#usernameDisplay').text('').hide();
                $('#profilePill').hide();
                $('#guestBadge').show(); $('#registeredBadge').hide();
            }
        });
    }

    fetchHistory();
    fetchTokens();
    setInterval(fetchTokens, 30000);
});
