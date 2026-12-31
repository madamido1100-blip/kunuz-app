/* كنوز الكتب — نسخة قابلة للتثبيت والعمل بلا إنترنت.
   المحتوى في data.json، مأخوذ من مقالات مدونة كنوز الكتب. */

const STORE_KEY = 'kunuz-progress.v1';
let BOOKS = [];
let progress = loadProgress();

function loadProgress() {
    try {
        return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {};
    } catch (error) {
        return {};
    }
}

function saveProgress() {
    try {
        localStorage.setItem(STORE_KEY, JSON.stringify(progress));
    } catch (error) {
        /* التخزين غير متاح: التقدّم يبقى في الذاكرة لهذه الجلسة فقط */
    }
}

function esc(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[character]));
}

function readList(bookId) {
    const list = progress[bookId];
    return Array.isArray(list) ? list : [];
}

function isRead(bookId, index) {
    return readList(bookId).includes(index);
}

function progressLine(done, total) {
    if (done === 0) return 'لم تبدأ هذا الكتاب بعد';
    if (done >= total) return `أتممت الكتاب: ${total} فصلًا من ${total}`;
    return `قرأت ${done} من ${total} فصلًا`;
}

function bar(value, label) {
    const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
    return `<div class="bar" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>`;
}

/* ---------------- الاستماع (Web Speech API) ---------------- */

const SPEECH = {
    supported: typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function',
    ready: false,
    voice: null,
    arabicVoices: [],
    chunks: [],
    index: 0,
    token: 0,
    active: false,
    paused: false,
    bookId: null,
    chapterIndex: -1,
    message: '',
};

function pickArabicVoice() {
    const voices = window.speechSynthesis.getVoices() || [];
    const arabic = voices.filter((voice) => /^ar([-_]|$)/i.test(voice.lang || ''));
    const egyptian = arabic.find((voice) => /^ar[-_]eg/i.test(voice.lang || ''));
    const saudi = arabic.find((voice) => /^ar[-_]sa/i.test(voice.lang || ''));
    return { voice: egyptian || saudi || arabic[0] || null, arabic: arabic, total: voices.length };
}

function refreshVoices() {
    if (!SPEECH.supported) return;
    const picked = pickArabicVoice();
    SPEECH.voice = picked.voice;
    SPEECH.arabicVoices = picked.arabic;
    SPEECH.ready = picked.total > 0;
    updateSpeechUI();
}

function initVoices() {
    if (!SPEECH.supported) return;
    refreshVoices();
    if (!SPEECH.ready) {
        try {
            window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
        } catch (error) {
            window.speechSynthesis.onvoiceschanged = refreshVoices;
        }
        window.setTimeout(refreshVoices, 500);
        window.setTimeout(refreshVoices, 2000);
    }
}

function splitForSpeech(text) {
    const sentences = String(text).match(/[^.!؟؛:]+[.!؟؛:]?/g) || [String(text)];
    const pieces = [];
    let buffer = '';
    sentences.forEach((sentence) => {
        const piece = sentence.trim();
        if (!piece) return;
        if (buffer && (buffer.length + piece.length) > 170) {
            pieces.push(buffer);
            buffer = '';
        }
        buffer = buffer ? `${buffer} ${piece}` : piece;
        while (buffer.length > 200) {
            const cut = buffer.lastIndexOf(' ', 190);
            const at = cut > 100 ? cut : 190;
            pieces.push(buffer.slice(0, at).trim());
            buffer = buffer.slice(at).trim();
        }
    });
    if (buffer) pieces.push(buffer);
    return pieces;
}

function chapterChunks(chapter) {
    const chunks = [];
    chapter.blocks.forEach((block, blockIndex) => {
        let text = '';
        if (block.type === 'p' || block.type === 'h') text = block.text || '';
        else if (block.type === 'list') text = (block.items || []).join('. ');
        if (!text) return;
        splitForSpeech(text).forEach((piece) => chunks.push({ text: piece, block: blockIndex }));
    });
    return chunks;
}

function speechStatusText() {
    const total = SPEECH.chunks.length;
    if (!SPEECH.supported) return 'هذا المتصفح لا يدعم القراءة الصوتية. افتح التطبيق في Chrome أو Safari حديث.';
    if (!SPEECH.ready) return 'اضغط «استمع» لبدء القراءة الصوتية.';
    if (!SPEECH.voice) return 'لا يوجد صوت عربي مثبّت على هذا الجهاز، لذلك لا يمكن تشغيل الاستماع. ثبّت صوتًا عربيًا (Arabic) من إعدادات الجهاز أو افتح التطبيق في Chrome على أندرويد ثم أعد المحاولة.';
    if (SPEECH.active) return `يقرأ الآن المقطع ${SPEECH.index + 1} من ${total} — الصوت: ${SPEECH.voice.name} (${SPEECH.voice.lang}).`;
    if (SPEECH.paused) return `الاستماع متوقف عند المقطع ${SPEECH.index + 1} من ${total}. اضغط «متابعة الاستماع» لتكمل من نفس الموضع.`;
    return `يقرأ الفصل بصوت عربي من الجهاز — الصوت: ${SPEECH.voice.name} (${SPEECH.voice.lang}).`;
}

function updateSpeechUI() {
    const wrap = document.querySelector('[data-speech]');
    if (!wrap) return;
    const status = wrap.querySelector('[data-speech-status]');
    if (status) status.textContent = SPEECH.message || speechStatusText();
    const play = wrap.querySelector('[data-action="listen-play"]');
    if (play) {
        play.disabled = !SPEECH.supported;
        play.textContent = SPEECH.active ? 'إيقاف مؤقت' : (SPEECH.paused ? 'متابعة الاستماع' : 'استمع');
    }
    const stop = wrap.querySelector('[data-action="listen-stop"]');
    if (stop) {
        stop.hidden = !(SPEECH.active || SPEECH.paused);
        stop.style.display = stop.hidden ? 'none' : '';
    }
    const fill = wrap.querySelector('[data-speech-bar] span');
    if (fill) {
        const total = SPEECH.chunks.length || 1;
        const done = SPEECH.index + (SPEECH.active ? 1 : 0);
        fill.style.width = `${Math.min(100, Math.round((done / total) * 100))}%`;
    }
    document.querySelectorAll('.read .speaking').forEach((element) => element.classList.remove('speaking'));
    if (SPEECH.active || SPEECH.paused) {
        const chunk = SPEECH.chunks[SPEECH.index];
        if (chunk) {
            const element = document.querySelector(`.read [data-block="${chunk.block}"]`);
            if (element) element.classList.add('speaking');
        }
    }
}

function speakFrom(index) {
    if (!SPEECH.supported || !SPEECH.voice) {
        updateSpeechUI();
        return;
    }
    if (index >= SPEECH.chunks.length) {
        SPEECH.active = false;
        SPEECH.paused = false;
        SPEECH.message = 'انتهى الفصل.';
        updateSpeechUI();
        return;
    }
    SPEECH.index = index;
    SPEECH.active = true;
    SPEECH.paused = false;
    SPEECH.message = '';
    const token = SPEECH.token + 1;
    SPEECH.token = token;
    const chunk = SPEECH.chunks[index];
    const utterance = new SpeechSynthesisUtterance(chunk.text);
    try {
        utterance.voice = SPEECH.voice;
    } catch (error) {
        /* بعض المتصفحات ترفض كائن الصوت وتستخدم اللغة وحدها */
    }
    utterance.lang = (SPEECH.voice && SPEECH.voice.lang) || 'ar-EG';
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.onend = () => {
        if (token === SPEECH.token) speakFrom(index + 1);
    };
    utterance.onerror = (event) => {
        if (token !== SPEECH.token) return;
        if (event.error === 'interrupted' || event.error === 'canceled') return;
        SPEECH.active = false;
        SPEECH.message = event.error === 'not-allowed'
            ? 'المتصفح منع تشغيل الصوت. اضغط «استمع» مرة أخرى.'
            : `تعذّر تشغيل الصوت (${event.error}).`;
        updateSpeechUI();
    };
    try {
        window.speechSynthesis.speak(utterance);
    } catch (error) {
        SPEECH.active = false;
        SPEECH.message = 'تعذّر تشغيل الصوت على هذا المتصفح.';
    }
    updateSpeechUI();
}

function startSpeech(book, index) {
    const chapter = book && book.chapters[index];
    if (!chapter) return;
    if (SPEECH.bookId !== book.id || SPEECH.chapterIndex !== index) {
        SPEECH.chunks = chapterChunks(chapter);
        SPEECH.index = 0;
    }
    SPEECH.bookId = book.id;
    SPEECH.chapterIndex = index;
    if (!SPEECH.chunks.length) return;
    speakFrom(SPEECH.index);
}

function pauseSpeech() {
    if (!SPEECH.active) return;
    SPEECH.token += 1;
    window.speechSynthesis.cancel();
    SPEECH.active = false;
    SPEECH.paused = true;
    SPEECH.message = '';
    updateSpeechUI();
}

function stopSpeech(reset) {
    SPEECH.token += 1;
    if (SPEECH.supported) window.speechSynthesis.cancel();
    SPEECH.active = false;
    SPEECH.paused = false;
    SPEECH.message = '';
    if (reset) SPEECH.index = 0;
    updateSpeechUI();
}

/* ---------------- الواجهة ---------------- */

function navHtml(path) {
    const onLibrary = path === '/' || /^\/k\d/.test(path);
    return `<a href="#/"${onLibrary ? ' aria-current="page"' : ''}>المكتبة</a>` +
        `<a href="#/note"${path === '/note' ? ' aria-current="page"' : ''}>ما يعمل الآن</a>`;
}

function coverHtml(book) {
    return `<span class="cover" aria-hidden="true"><span class="cover-in">` +
        `<span class="cover-brand">كنوز الكتب</span>` +
        `<span class="cover-title">${esc(book.title)}</span>` +
        `<span class="cover-author">${esc(book.author)}</span>` +
        `</span></span>`;
}

function viewLibrary() {
    const chapters = BOOKS.reduce((total, book) => total + book.chapters.length, 0);
    const shelf = BOOKS.map((book) => {
        const done = readList(book.id).length;
        return `<a class="book" href="#/${book.id}">${coverHtml(book)}` +
            `<span class="book-body">` +
            `<span class="book-title">${esc(book.title)}</span>` +
            `<span class="meta">${esc(book.author)} · ${book.chapters.length} فصلًا</span>` +
            bar(done / book.chapters.length, `تقدّم قراءة ${book.title}`) +
            `<span class="meta">${progressLine(done, book.chapters.length)}</span>` +
            `</span></a>`;
    }).join('');

    return `<h1>كنوز الكتب</h1>` +
        `<p class="fact">${BOOKS.length} كتب، ${chapters} فصلًا</p>` +
        `<p class="intro">ملخصات كتب من مدونة كنوز الكتب، مقسّمة فصولًا تُقرأ على الموبايل. تقدّمك محفوظ على هذا الجهاز، والنص يعمل بلا إنترنت بعد أول فتح.</p>` +
        `<h2>المكتبة</h2><div class="shelf">${shelf}</div>` +
        `<div class="note"><strong>الاستماع يعمل الآن</strong>افتح أي فصل واضغط «استمع» ليُقرأ النص بصوت عربي من الجهاز، مع إيقاف مؤقت ومتابعة من نفس الموضع.</div>`;
}

function viewBook(book) {
    const done = readList(book.id).length;
    const next = book.chapters.findIndex((_, index) => !isRead(book.id, index));
    const chapters = book.chapters.map((chapter, index) =>
        `<li><a class="chapter" href="#/${book.id}/${index + 1}">` +
        `<span class="num">${index + 1}</span>` +
        `<span class="chapter-title">${esc(chapter.title)}</span>` +
        `${isRead(book.id, index) ? '<span class="done">تم</span>' : ''}` +
        `</a></li>`).join('');

    const listen = `<h2>استماع</h2>` +
        `<p class="intro">كل فصل يُقرأ بصوت عربي من جهازك: افتح الفصل واضغط زر «استمع» أعلى النص، ويمكنك الإيقاف المؤقت والمتابعة من نفس الموضع.</p>` +
        `<p><a class="btn" href="#/${book.id}/1">افتح الفصل الأول واستمع</a></p>` +
        (book.playlist
            ? `<p class="intro">الملخص مسموعًا متاح أيضًا في سلسلة الحلقات على يوتيوب.</p><p><a class="btn" href="${esc(book.playlist)}" target="_blank" rel="noopener">سلسلة ${esc(book.title)} على يوتيوب</a></p>`
            : '');

    return `<h1>${esc(book.title)}</h1>` +
        `<p class="fact">${esc(book.author)}</p>` +
        `<p class="intro">${esc(book.intro)}</p>` +
        (book.cover ? `<img class="hero" src="${esc(book.cover)}" alt="غلاف ملخص كتاب ${esc(book.title)}" loading="lazy">` : '') +
        `<h2>تقدّمك</h2>` +
        bar(done / book.chapters.length, `تقدّم قراءة ${book.title}`) +
        `<p class="meta">${progressLine(done, book.chapters.length)}</p>` +
        (next >= 0
            ? `<p><a class="btn primary" href="#/${book.id}/${next + 1}">${done === 0 ? 'ابدأ من الفصل الأول' : `تابع من الفصل ${next + 1}`}</a></p>`
            : '') +
        `<h2>الفصول</h2><ol class="chapters">${chapters}</ol>` +
        listen +
        (book.sourceNote
            ? `<h2>المصدر</h2><p class="intro">${esc(book.sourceNote)}</p>` +
              (book.seriesUrl ? `<p><a class="btn" href="${esc(book.seriesUrl)}" target="_blank" rel="noopener">سلسلة ${esc(book.title)} على يوتيوب</a></p>` : '')
            : '') +
        `<h2>الكتاب</h2>` +
        (book.buyUrl
            ? `<p class="intro">النسخة العربية للكتاب متاحة على جوميا.</p>` +
              `<p><a class="btn" href="${esc(book.buyUrl)}" target="_blank" rel="noopener">اطلب الكتاب من جوميا</a></p>` +
              `<p class="meta">${esc(book.buyNote || 'صفحة الكتاب على جوميا.')}</p>`
            : `<p class="intro">الملخص كامل على مدونة كنوز الكتب.</p>`) +
        (book.postUrl
            ? `<p><a class="btn ghost" href="${esc(book.postUrl)}" target="_blank" rel="noopener">المقال على مدونة كنوز الكتب</a></p>`
            : '') +
        `<p><a class="btn ghost" href="#/">رجوع إلى المكتبة</a></p>`;
}

function blockHtml(block, index) {
    if (block.type === 'p') return `<p data-block="${index}">${esc(block.text)}</p>`;
    if (block.type === 'h') return `<h3 data-block="${index}">${esc(block.text)}</h3>`;
    if (block.type === 'list') {
        const tag = block.ordered ? 'ol' : 'ul';
        return `<${tag} data-block="${index}">${block.items.map((item) => `<li>${esc(item)}</li>`).join('')}</${tag}>`;
    }
    return `<figure data-block="${index}"><img src="${esc(block.src)}" alt="${esc(block.alt)}" loading="lazy"><figcaption>${esc(block.alt)}</figcaption></figure>`;
}

function speechSectionHtml(book, index) {
    return `<section class="listen" data-speech>` +
        `<h2>استماع</h2>` +
        `<div class="controls">` +
        `<button class="btn primary" type="button" data-action="listen-play" data-book="${esc(book.id)}" data-index="${index}">استمع</button>` +
        `<button class="btn ghost" type="button" data-action="listen-stop" hidden>إيقاف</button>` +
        `</div>` +
        `<div class="bar" data-speech-bar role="progressbar" aria-label="تقدّم الاستماع"><span style="width:0%"></span></div>` +
        `<p class="meta" data-speech-status>${esc(speechStatusText())}</p>` +
        `</section>`;
}

function viewChapter(book, index) {
    if (index < 0 || index >= book.chapters.length) return viewBook(book);
    const chapter = book.chapters[index];
    const total = book.chapters.length;
    const read = isRead(book.id, index);
    return `<h1>${esc(chapter.title)}</h1>` +
        `<p class="fact">${esc(book.title)} · الفصل ${index + 1} من ${total}</p>` +
        bar((index + 1) / total, 'موضعك في الكتاب') +
        speechSectionHtml(book, index) +
        `<div class="read">${chapter.blocks.map((block, blockIndex) => blockHtml(block, blockIndex)).join('')}</div>` +
        `<div class="controls">` +
        `<button class="btn ${read ? '' : 'primary'}" type="button" data-action="toggle" data-book="${esc(book.id)}" data-index="${index}">${read ? 'أزل علامة القراءة' : 'علّم الفصل كمقروء'}</button>` +
        (index + 1 < total ? `<a class="btn" href="#/${book.id}/${index + 2}">الفصل التالي</a>` : '') +
        (index > 0 ? `<a class="btn ghost" href="#/${book.id}/${index}">الفصل السابق</a>` : '') +
        `<a class="btn ghost" href="#/${book.id}">كل فصول ${esc(book.title)}</a>` +
        `</div>` +
        `<p class="meta">${read ? 'هذا الفصل معلَّم كمقروء.' : 'هذا الفصل غير معلَّم.'} التقدّم محفوظ على هذا الجهاز.</p>`;
}

function viewNote() {
    const chapters = BOOKS.reduce((total, book) => total + book.chapters.length, 0);
    return `<h1>ما يعمل الآن وما لا يعمل</h1>` +
        `<p class="fact">نسخة قابلة للتثبيت</p>` +
        `<p class="intro">هذه هي نسخة التطبيق التي تُثبَّت على الشاشة الرئيسية ويعمل نصها بلا إنترنت بعد أول فتح.</p>` +
        `<h2>يعمل الآن</h2><ul class="read">` +
        `<li>المكتبة: ${BOOKS.length} كتابًا و${chapters} فصلًا، وكلها من مقالات مدونة كنوز الكتب المنشورة، بالنص كما هو.</li>` +
        `<li>كل كتاب مقسّم فصولًا من عناوين المقال نفسه، والنص كما هو بلا إضافة.</li>` +
        `<li>الاستماع: زر «استمع» في كل فصل يقرأ النص بصوت عربي من الجهاز، مع إيقاف مؤقت ومتابعة من نفس الموضع وتتبّع المقطع الذي يُقرأ.</li>` +
        `<li>شريط تقدّم في صفحة الكتاب وفي كل فصل، وعلامة «تم» لكل فصل تقرأه.</li>` +
        `<li>التقدّم يُحفظ على هذا الجهاز ويبقى بعد إغلاق التطبيق.</li>` +
        `<li>التثبيت على الشاشة الرئيسية، والنص يعمل بلا إنترنت بعد أول فتح.</li>` +
        `</ul>` +
        `<h2>لا يعمل بعد</h2><ul class="read">` +
        `<li>صور الكتب تُحمَّل من مدونة كنوز الكتب، فتحتاج اتصالًا بالإنترنت أول مرة (النص نفسه يعمل بلا إنترنت).</li>` +
        `<li>إشعار عند نزول كتاب جديد: لم يُبنَ بعد.</li>` +
        `<li>مزامنة التقدّم بين الأجهزة: التقدّم على هذا الجهاز وحده.</li>` +
        `</ul>` +
        `<p><a class="btn ghost" href="#/">رجوع إلى المكتبة</a></p>`;
}

function render() {
    const path = (location.hash.replace(/^#/, '') || '/');
    const parts = path.split('/').filter(Boolean);

    const speakingPath = SPEECH.bookId && SPEECH.chapterIndex >= 0
        ? `/${SPEECH.bookId}/${SPEECH.chapterIndex + 1}`
        : null;
    if ((SPEECH.active || SPEECH.paused) && path !== speakingPath) {
        stopSpeech(true);
        SPEECH.bookId = null;
        SPEECH.chapterIndex = -1;
        SPEECH.chunks = [];
    }

    let html;
    if (parts.length === 0) {
        html = viewLibrary();
    } else if (parts[0] === 'note') {
        html = viewNote();
    } else {
        const book = BOOKS.find((item) => item.id === parts[0]);
        if (!book) html = viewLibrary();
        else if (parts.length === 1) html = viewBook(book);
        else html = viewChapter(book, Number.parseInt(parts[1], 10) - 1);
    }
    document.getElementById('nav').innerHTML = navHtml(path);
    document.getElementById('app').innerHTML = html;
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    if (SPEECH.chapterIndex >= 0) updateSpeechUI();
}

document.addEventListener('click', (event) => {
    const toggle = event.target.closest('[data-action="toggle"]');
    if (toggle) {
        const bookId = toggle.dataset.book;
        const index = Number.parseInt(toggle.dataset.index, 10);
        const list = readList(bookId);
        progress[bookId] = list.includes(index) ? list.filter((value) => value !== index) : [...list, index].sort((a, b) => a - b);
        saveProgress();
        render();
        return;
    }

    const play = event.target.closest('[data-action="listen-play"]');
    if (play) {
        const book = BOOKS.find((item) => item.id === play.dataset.book);
        const index = Number.parseInt(play.dataset.index, 10);
        if (!book || Number.isNaN(index)) return;
        if (SPEECH.active) {
            pauseSpeech();
            return;
        }
        if (!SPEECH.voice) refreshVoices();
        if (!SPEECH.voice) {
            SPEECH.message = speechStatusText();
            updateSpeechUI();
            return;
        }
        if (SPEECH.paused && SPEECH.bookId === book.id && SPEECH.chapterIndex === index) {
            speakFrom(SPEECH.index);
            return;
        }
        startSpeech(book, index);
        return;
    }

    const stop = event.target.closest('[data-action="listen-stop"]');
    if (stop) {
        stopSpeech(true);
    }
});

window.addEventListener('hashchange', render);

fetch('data.json')
    .then((response) => response.json())
    .then((data) => {
        BOOKS = data;
        render();
        initVoices();
    })
    .catch(() => {
        document.getElementById('app').innerHTML = '<p class="intro">تعذّر تحميل محتوى الكتب. أعد فتح الصفحة مرة أخرى.</p>';
    });

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(() => {});
    });
}
