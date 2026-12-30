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
        `<p class="intro">ملخصات كتب من مدونة كنوز الكتب، مقسّمة فصولًا تُقرأ على الموبايل. تقدّمك محفوظ على هذا الجهاز ويعمل بلا إنترنت بعد أول فتح.</p>` +
        `<h2>المكتبة</h2><div class="shelf">${shelf}</div>` +
        `<div class="note"><strong>الاستماع لا يعمل بعد</strong>لا يوجد ملف صوتي جاهز في هذه النسخة، وزر التشغيل داخل كل كتاب معطّل عن قصد.</div>`;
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
        `<button class="btn" type="button" disabled>شغّل الملخص صوتيًا</button>` +
        `<p class="meta">التشغيل الصوتي لا يعمل في هذه النسخة: لا يوجد ملف صوتي جاهز بعد.</p>` +
        (book.playlist
            ? `<p class="intro">الملخص مسموعًا متاح الآن في سلسلة الحلقات على يوتيوب.</p><p><a class="btn" href="${esc(book.playlist)}" target="_blank" rel="noopener">سلسلة ${esc(book.title)} على يوتيوب</a></p>`
            : '');

    return `<h1>${esc(book.title)}</h1>` +
        `<p class="fact">${esc(book.author)}</p>` +
        `<p class="intro">${esc(book.intro)}</p>` +
        `<img class="hero" src="${esc(book.cover)}" alt="غلاف ملخص كتاب ${esc(book.title)}" loading="lazy">` +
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
        `<p class="intro">${book.sourceNote ? 'النسخة العربية للكتاب متاحة على جوميا.' : 'الملخص كامل على مدونة كنوز الكتب، والنسخة العربية للكتاب متاحة على جوميا.'}</p>` +
        `<p><a class="btn" href="${esc(book.buyUrl)}" target="_blank" rel="noopener">اطلب الكتاب من جوميا</a></p>` +
        `<p class="meta">${book.sourceNote ? 'صفحة الكتاب على جوميا.' : 'رابط الشراء هو نفسه المنشور في مقال المدونة.'}</p>` +
        `<p><a class="btn ghost" href="#/">رجوع إلى المكتبة</a></p>`;
}

function blockHtml(block) {
    if (block.type === 'p') return `<p>${esc(block.text)}</p>`;
    if (block.type === 'h') return `<h3>${esc(block.text)}</h3>`;
    if (block.type === 'list') {
        const tag = block.ordered ? 'ol' : 'ul';
        return `<${tag}>${block.items.map((item) => `<li>${esc(item)}</li>`).join('')}</${tag}>`;
    }
    return `<figure><img src="${esc(block.src)}" alt="${esc(block.alt)}" loading="lazy"><figcaption>${esc(block.alt)}</figcaption></figure>`;
}

function viewChapter(book, index) {
    if (index < 0 || index >= book.chapters.length) return viewBook(book);
    const chapter = book.chapters[index];
    const total = book.chapters.length;
    const read = isRead(book.id, index);
    return `<h1>${esc(chapter.title)}</h1>` +
        `<p class="fact">${esc(book.title)} · الفصل ${index + 1} من ${total}</p>` +
        bar((index + 1) / total, 'موضعك في الكتاب') +
        `<div class="read">${chapter.blocks.map(blockHtml).join('')}</div>` +
        `<div class="controls">` +
        `<button class="btn ${read ? '' : 'primary'}" type="button" data-action="toggle" data-book="${esc(book.id)}" data-index="${index}">${read ? 'أزل علامة القراءة' : 'علّم الفصل كمقروء'}</button>` +
        (index + 1 < total ? `<a class="btn" href="#/${book.id}/${index + 2}">الفصل التالي</a>` : '') +
        (index > 0 ? `<a class="btn ghost" href="#/${book.id}/${index}">الفصل السابق</a>` : '') +
        `<a class="btn ghost" href="#/${book.id}">كل فصول ${esc(book.title)}</a>` +
        `</div>` +
        `<p class="meta">${read ? 'هذا الفصل معلَّم كمقروء.' : 'هذا الفصل غير معلَّم.'} التقدّم محفوظ على هذا الجهاز.</p>`;
}

function viewNote() {
    return `<h1>ما يعمل الآن وما لا يعمل</h1>` +
        `<p class="fact">نسخة قابلة للتثبيت</p>` +
        `<p class="intro">هذه هي نسخة التطبيق التي تُثبَّت على الشاشة الرئيسية وتعمل بلا إنترنت بعد أول فتح.</p>` +
        `<h2>يعمل الآن</h2><ul class="read">` +
        `<li>المكتبة: ثلاثة كتب منشورة على مدونة كنوز الكتب.</li>` +
        `<li>كل كتاب مقسّم فصولًا من عناوين المقال نفسه، والنص كما هو بلا إضافة.</li>` +
        `<li>شريط تقدّم في صفحة الكتاب وفي كل فصل، وعلامة «تم» لكل فصل تقرأه.</li>` +
        `<li>التقدّم يُحفظ على هذا الجهاز ويبقى بعد إغلاق التطبيق.</li>` +
        `<li>التثبيت على الشاشة الرئيسية، والعمل بلا إنترنت بعد أول فتح.</li>` +
        `<li>رابط شراء الكتاب من جوميا، وهو الرابط المنشور في مقال المدونة.</li>` +
        `</ul>` +
        `<h2>لا يعمل بعد</h2><ul class="read">` +
        `<li>الاستماع للملخص: لا يوجد ملف صوتي جاهز، والزر معطّل.</li>` +
        `<li>إشعار عند نزول كتاب جديد: لم يُبنَ بعد.</li>` +
        `<li>مزامنة التقدّم بين الأجهزة: التقدّم على هذا الجهاز وحده.</li>` +
        `</ul>` +
        `<p><a class="btn ghost" href="#/">رجوع إلى المكتبة</a></p>`;
}

function render() {
    const path = (location.hash.replace(/^#/, '') || '/');
    const parts = path.split('/').filter(Boolean);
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
}

document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="toggle"]');
    if (!button) return;
    const bookId = button.dataset.book;
    const index = Number.parseInt(button.dataset.index, 10);
    const list = readList(bookId);
    progress[bookId] = list.includes(index) ? list.filter((value) => value !== index) : [...list, index].sort((a, b) => a - b);
    saveProgress();
    render();
});

window.addEventListener('hashchange', render);

fetch('data.json')
    .then((response) => response.json())
    .then((data) => {
        BOOKS = data;
        render();
    })
    .catch(() => {
        document.getElementById('app').innerHTML = '<p class="intro">تعذّر تحميل محتوى الكتب. أعد فتح الصفحة مرة أخرى.</p>';
    });

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(() => {});
    });
}
