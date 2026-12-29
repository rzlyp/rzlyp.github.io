/**
 * rzlyp.github.io
 * Progressive enhancement only: every piece of content is in the HTML,
 * this file adds the system trace, command palette, theme switch and small helpers.
 */
(function () {
    'use strict';

    var EMAIL = 'rizalyogip@gmail.com';
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var $ = function (sel, root) { return (root || document).querySelector(sel); };
    var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

    /* ---------------- Toast ---------------- */

    var toastEl = $('[data-toast]');
    var toastTimer;
    function toast(message) {
        if (!toastEl) return;
        toastEl.textContent = message;
        toastEl.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
    }

    /* ---------------- Copy email ---------------- */

    function copyEmail() {
        var done = function () { toast('Email address copied'); };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(EMAIL).then(done, fallback);
        } else {
            fallback();
        }
        function fallback() {
            var ta = document.createElement('textarea');
            ta.value = EMAIL;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy'); done(); }
            catch (e) { toast(EMAIL); }
            document.body.removeChild(ta);
        }
    }
    $$('[data-copy-email]').forEach(function (b) { b.addEventListener('click', copyEmail); });

    /* ---------------- Theme ---------------- */

    var root = document.documentElement;

    function currentTheme() {
        return root.dataset.theme === 'dark' ? 'dark' : 'light';
    }
    function setTheme(theme) {
        root.dataset.theme = theme;
        try { localStorage.setItem('theme', theme); } catch (e) {}
        syncThemeButton();
    }
    function toggleTheme() {
        setTheme(currentTheme() === 'dark' ? 'light' : 'dark');
    }
    function syncThemeButton() {
        var next = currentTheme() === 'dark' ? 'light' : 'dark';
        $$('[data-theme-toggle]').forEach(function (b) {
            b.setAttribute('aria-label', 'Switch to ' + next + ' theme');
            b.title = 'Switch to ' + next + ' theme';
        });
    }
    $$('[data-theme-toggle]').forEach(function (b) { b.addEventListener('click', toggleTheme); });
    syncThemeButton();

    /* ---------------- Keyboard hint (⌘K on Mac, Ctrl K elsewhere) ---------------- */

    var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    if (!isMac) {
        $$('kbd').forEach(function (k) { if (k.textContent === '⌘K') k.textContent = 'Ctrl K'; });
    }

    /* ---------------- Year ---------------- */

    $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

    /* ---------------- Active section in nav ---------------- */

    var navLinks = $$('.site-nav a');
    if ('IntersectionObserver' in window && navLinks.length) {
        var byId = {};
        navLinks.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
        var spy = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                navLinks.forEach(function (a) { a.removeAttribute('aria-current'); });
                var link = byId[entry.target.id];
                if (link) link.setAttribute('aria-current', 'true');
            });
        }, { rootMargin: '-40% 0px -55% 0px' });
        $$('main section[id]').forEach(function (s) { spy.observe(s); });
    }

    /* ---------------- System trace ---------------- */

    var NODES = {
        client:    { title: 'Browser and POS', body: 'Storefronts and point-of-sale screens for appliance retailers, built with Vue.js and Nuxt.js.' },
        gateway:   { title: 'API', body: 'Node.js and Go services on AWS, kept at 99.9% uptime, shipped through Jenkins and Docker pipelines that made deploys 60% faster.' },
        payments:  { title: 'Payments', body: 'High-throughput payment processing with a 99.95% success rate.' },
        routing:   { title: 'Routing', body: 'Real-time delivery routing that cut delivery times by 25%.' },
        inventory: { title: 'Inventory', body: 'Inventory and eCommerce sync across stores, warehouses and online channels.' },
        postgres:  { title: 'PostgreSQL and MySQL', body: 'Schema design and query tuning across PostgreSQL, MySQL and MongoDB.' },
        redis:     { title: 'Redis', body: 'Caching and queues that keep the hot paths fast, with Elasticsearch for search.' }
    };

    var ROUTES = {
        checkout: {
            path: ['client', 'gateway', 'payments', 'postgres'],
            focus: 'payments',
            log: [
                'POST /api/checkout',
                'api → payments  authorize card <span class="ms">38ms</span>',
                'payments → postgres  insert order <span class="ms">6ms</span>',
                '<span class="ok">200 OK</span>  order placed <span class="ms">84ms</span>'
            ]
        },
        delivery: {
            path: ['client', 'gateway', 'routing', 'redis'],
            focus: 'routing',
            log: [
                'POST /api/deliveries/plan',
                'api → routing  optimize 12 stops <span class="ms">96ms</span>',
                'routing → redis  cached distances <span class="ms">2ms</span>',
                '<span class="ok">200 OK</span>  route ready <span class="ms">131ms</span>'
            ]
        },
        stock: {
            path: ['client', 'gateway', 'inventory', 'postgres'],
            focus: 'inventory',
            log: [
                'GET /api/stock?sku=WF45R6100',
                'api → inventory  lookup across 3 stores <span class="ms">9ms</span>',
                'inventory → postgres  select stock <span class="ms">4ms</span>',
                '<span class="ok">200 OK</span>  7 in stock <span class="ms">27ms</span>'
            ]
        }
    };

    var trace = $('.trace');
    if (trace) initTrace();

    function initTrace() {
        var svg = $('.trace-map', trace);
        var packet = $('.packet', svg);
        var logEl = $('[data-log]', trace);
        var titleEl = $('[data-detail-title]', trace);
        var bodyEl = $('[data-detail-body]', trace);
        var sendBtn = $('[data-send]', trace);
        var radios = $$('[data-route]', trace);
        var nodeEls = {};
        $$('.node', svg).forEach(function (g) { nodeEls[g.dataset.node] = g; });

        var routeKey = 'checkout';
        var running = false;
        var runId = 0;

        function edgeFor(a, b) {
            var el = document.getElementById('e-' + a + '-' + b);
            if (el) return { el: el, reverse: false };
            el = document.getElementById('e-' + b + '-' + a);
            return el ? { el: el, reverse: true } : null;
        }

        function select(nodeKey) {
            Object.keys(nodeEls).forEach(function (k) {
                nodeEls[k].classList.toggle('selected', k === nodeKey);
                nodeEls[k].setAttribute('aria-pressed', k === nodeKey ? 'true' : 'false');
            });
            titleEl.textContent = NODES[nodeKey].title;
            bodyEl.textContent = NODES[nodeKey].body;
        }

        function highlight(key) {
            var path = ROUTES[key].path;
            $$('.edges path', svg).forEach(function (p) { p.classList.remove('on'); });
            Object.keys(nodeEls).forEach(function (k) { nodeEls[k].classList.toggle('on', path.indexOf(k) !== -1); });
            for (var i = 0; i < path.length - 1; i++) {
                var e = edgeFor(path[i], path[i + 1]);
                if (e) e.el.classList.add('on');
            }
        }

        function log(html) {
            var li = document.createElement('li');
            li.innerHTML = html;
            logEl.appendChild(li);
            while (logEl.children.length > 4) logEl.removeChild(logEl.firstChild);
        }

        function flash(nodeKey) {
            var el = nodeEls[nodeKey];
            el.classList.add('hit');
            setTimeout(function () { el.classList.remove('hit'); }, 380);
        }

        function travel(edge, backwards, ms, id) {
            var len = edge.el.getTotalLength();
            var flip = edge.reverse !== backwards;
            return new Promise(function (resolve) {
                var start = null;
                function step(ts) {
                    if (id !== runId) return resolve(false);
                    if (start === null) start = ts;
                    var t = Math.min(1, (ts - start) / ms);
                    var eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
                    var pt = edge.el.getPointAtLength((flip ? 1 - eased : eased) * len);
                    packet.setAttribute('cx', pt.x);
                    packet.setAttribute('cy', pt.y);
                    if (t < 1) requestAnimationFrame(step); else resolve(true);
                }
                requestAnimationFrame(step);
            });
        }

        function showStatic(key) {
            logEl.innerHTML = '';
            ROUTES[key].log.forEach(log);
        }

        async function send() {
            var route = ROUTES[routeKey];
            var id = ++runId;
            running = true;
            sendBtn.disabled = true;
            logEl.innerHTML = '';

            if (reduceMotion.matches) {
                showStatic(routeKey);
                finish(id);
                return;
            }

            var hops = route.path;
            log(route.log[0]);
            packet.classList.remove('back');
            packet.classList.add('moving');
            for (var i = 0; i < hops.length - 1; i++) {
                var edge = edgeFor(hops[i], hops[i + 1]);
                if (!(await travel(edge, false, 420, id))) return;
                flash(hops[i + 1]);
                if (i >= 1) log(route.log[i]);
            }
            packet.classList.add('back');
            for (var j = hops.length - 1; j > 0; j--) {
                var back = edgeFor(hops[j - 1], hops[j]);
                if (!(await travel(back, true, 300, id))) return;
            }
            flash('client');
            log(route.log[route.log.length - 1]);
            finish(id);
        }

        function finish(id) {
            if (id !== runId) return;
            running = false;
            sendBtn.disabled = false;
            packet.setAttribute('cx', -20);
            packet.setAttribute('cy', -20);
            packet.classList.remove('back', 'moving');
        }

        function chooseRoute(key, autoSend) {
            routeKey = key;
            radios.forEach(function (r) {
                var on = r.dataset.route === key;
                r.setAttribute('aria-checked', on ? 'true' : 'false');
                r.tabIndex = on ? 0 : -1;
            });
            highlight(key);
            select(ROUTES[key].focus);
            if (autoSend) {
                runId++;
                running = false;
                send();
            }
        }

        radios.forEach(function (r, i) {
            r.addEventListener('click', function () { chooseRoute(r.dataset.route, true); });
            r.addEventListener('keydown', function (e) {
                var d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
                if (!d) return;
                e.preventDefault();
                var next = radios[(i + d + radios.length) % radios.length];
                next.focus();
                chooseRoute(next.dataset.route, true);
            });
        });

        sendBtn.addEventListener('click', function () { if (!running) send(); });

        Object.keys(nodeEls).forEach(function (k) {
            var el = nodeEls[k];
            el.addEventListener('click', function () { select(k); });
            el.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(k); }
            });
        });

        chooseRoute('checkout', false);
        showStatic('checkout');

        // Play one trace the first time the diagram is on screen.
        if (!reduceMotion.matches && 'IntersectionObserver' in window) {
            var once = new IntersectionObserver(function (entries) {
                if (entries[0].isIntersecting) {
                    once.disconnect();
                    setTimeout(function () { if (!running) send(); }, 500);
                }
            }, { threshold: 0.5 });
            once.observe(svg);
        }
    }

    /* ---------------- Command palette ---------------- */

    var dialog = $('.palette');
    if (dialog && typeof dialog.showModal === 'function') initPalette();
    else $$('[data-open-palette]').forEach(function (b) { b.hidden = true; });

    function initPalette() {
        var input = $('[data-palette-input]', dialog);
        var list = $('[data-palette-list]', dialog);
        var empty = $('[data-palette-empty]', dialog);
        var lastFocus = null;

        function go(id) {
            return function () {
                var el = document.getElementById(id);
                if (!el) return;
                el.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth' });
                var h = el.querySelector('h1, h2');
                if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
                history.replaceState(null, '', '#' + id);
            };
        }
        function open(url) { return function () { window.open(url, '_blank', 'noopener'); }; }

        var commands = [
            { label: 'Experience', hint: 'Section', keys: 'work jobs career history', run: go('experience') },
            { label: 'Skills', hint: 'Section', keys: 'stack tech languages', run: go('skills') },
            { label: 'Projects', hint: 'Section', keys: 'portfolio work apps', run: go('projects') },
            { label: 'About', hint: 'Section', keys: 'bio summary', run: go('about') },
            { label: 'Education and awards', hint: 'Section', keys: 'degree university hackathon', run: go('education') },
            { label: 'Contact', hint: 'Section', keys: 'hire reach', run: go('contact') },
            { label: 'Copy email address', hint: EMAIL, keys: 'mail contact', run: copyEmail },
            { label: 'Send an email', hint: 'Opens your mail app', keys: 'mail contact', run: function () { location.href = 'mailto:' + EMAIL; } },
            { label: 'Open LinkedIn', hint: 'linkedin.com/in/rzlyp', keys: 'social profile', run: open('https://www.linkedin.com/in/rzlyp') },
            { label: 'Open GitHub', hint: 'github.com/rzlyp', keys: 'code repos source', run: open('https://github.com/rzlyp') },
            { label: 'Open Medium', hint: 'medium.com/@rzlyp', keys: 'blog articles writing', run: open('https://medium.com/@rzlyp') },
            { label: 'Switch theme', hint: 'Light or dark', keys: 'dark light mode color', run: toggleTheme }
        ];

        var shown = [];
        var active = 0;

        function render() {
            var q = input.value.trim().toLowerCase();
            shown = commands.filter(function (c) {
                return !q || (c.label + ' ' + c.keys + ' ' + c.hint).toLowerCase().indexOf(q) !== -1;
            });
            active = Math.min(active, Math.max(0, shown.length - 1));
            list.innerHTML = '';
            shown.forEach(function (c, i) {
                var li = document.createElement('li');
                li.id = 'cmd-' + i;
                li.setAttribute('role', 'option');
                li.setAttribute('aria-selected', i === active ? 'true' : 'false');
                var label = document.createElement('span');
                label.textContent = c.label;
                var hint = document.createElement('span');
                hint.className = 'hint';
                hint.textContent = c.hint;
                li.appendChild(label);
                li.appendChild(hint);
                li.addEventListener('mousemove', function () { if (active !== i) { active = i; mark(); } });
                li.addEventListener('click', function () { runAt(i); });
                list.appendChild(li);
            });
            empty.hidden = shown.length > 0;
            mark();
        }

        function mark() {
            $$('li', list).forEach(function (li, i) {
                li.setAttribute('aria-selected', i === active ? 'true' : 'false');
                if (i === active) li.scrollIntoView({ block: 'nearest' });
            });
            input.setAttribute('aria-activedescendant', shown.length ? 'cmd-' + active : '');
        }

        function runAt(i) {
            var c = shown[i];
            if (!c) return;
            close(true);
            c.run();
        }

        function openPalette() {
            if (dialog.open) return;
            lastFocus = document.activeElement;
            input.value = '';
            active = 0;
            render();
            dialog.showModal();
            input.focus();
        }

        function close(skipRestore) {
            if (!dialog.open) return;
            dialog.close();
            if (!skipRestore && lastFocus && lastFocus.focus) lastFocus.focus();
        }

        input.addEventListener('input', function () { active = 0; render(); });
        input.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % Math.max(1, shown.length); mark(); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + shown.length) % Math.max(1, shown.length); mark(); }
            else if (e.key === 'Enter') { e.preventDefault(); runAt(active); }
        });
        dialog.addEventListener('click', function (e) { if (e.target === dialog) close(); });

        $$('[data-open-palette]').forEach(function (b) { b.addEventListener('click', openPalette); });

        document.addEventListener('keydown', function (e) {
            var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                dialog.open ? close() : openPalette();
            } else if (e.key === '/' && !typing && !dialog.open) {
                e.preventDefault();
                openPalette();
            }
        });
    }
})();

/**
 * "How I work" flow band: hub-and-spoke diagram with travelling light pulses.
 * Built from the fallback list in the HTML, so the content lives in one place.
 */
(function () {
    'use strict';

    var stage = document.querySelector('[data-flow]');
    if (!stage || !document.createElementNS) return;

    var caption = document.querySelector('[data-flow-caption]');
    var defaultCaption = caption ? caption.innerHTML : '';
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var NS = 'http://www.w3.org/2000/svg';

    var items = Array.prototype.map.call(stage.querySelectorAll('.flow-fallback li'), function (li) {
        return {
            side: li.dataset.side,
            label: li.querySelector('strong').textContent.trim(),
            short: li.dataset.short || li.querySelector('strong').textContent.trim(),
            desc: li.querySelector('span').textContent.trim()
        };
    });
    var ins = items.filter(function (i) { return i.side === 'in'; });
    var outs = items.filter(function (i) { return i.side === 'out'; });
    if (ins.length !== 3 || outs.length !== 3) return;

    var measureCtx = document.createElement('canvas').getContext('2d');
    function textWidth(text, size) {
        measureCtx.font = '500 ' + size + 'px "Schibsted Grotesk", system-ui, sans-serif';
        return measureCtx.measureText(text).width;
    }

    /* Polyline to path with rounded corners */
    function roundedPath(pts, r) {
        var clean = [pts[0]];
        for (var i = 1; i < pts.length; i++) {
            var p = clean[clean.length - 1];
            if (Math.abs(p[0] - pts[i][0]) > 0.01 || Math.abs(p[1] - pts[i][1]) > 0.01) clean.push(pts[i]);
        }
        var d = 'M' + clean[0][0] + ' ' + clean[0][1];
        for (var j = 1; j < clean.length - 1; j++) {
            var a = clean[j - 1], b = clean[j], c = clean[j + 1];
            var l1 = Math.hypot(b[0] - a[0], b[1] - a[1]);
            var l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
            var u1 = [(b[0] - a[0]) / l1, (b[1] - a[1]) / l1];
            var u2 = [(c[0] - b[0]) / l2, (c[1] - b[1]) / l2];
            if (Math.abs(u1[0] - u2[0]) < 1e-6 && Math.abs(u1[1] - u2[1]) < 1e-6) continue;
            var rr = Math.min(r, l1 / 2, l2 / 2);
            d += ' L' + (b[0] - u1[0] * rr) + ' ' + (b[1] - u1[1] * rr) +
                 ' Q' + b[0] + ' ' + b[1] + ' ' + (b[0] + u2[0] * rr) + ' ' + (b[1] + u2[1] * rr);
        }
        var last = clean[clean.length - 1];
        return d + ' L' + last[0] + ' ' + last[1];
    }

    /* Wide layout: inputs on the left, outputs on the right */
    function wideLayout() {
        var W = 1200, H = 420, cx = 600, cy = 210, T = 112, font = 17, ph = 44;
        var busL = cx - 150, rows = [cy - 120, cy, cy + 120];
        var spokes = [];
        [ins, outs].forEach(function (group, g) {
            var X = function (x) { return g === 0 ? x : W - x; }; // mirror the right side
            group.forEach(function (item, i) {
                var py = rows[i];
                var px = i === 1 ? cx - 440 : cx - 330;
                var pw = textWidth(item.label, font) + 48;
                var tailX = i === 0 ? cx - 470 : cx - 445;
                var pts = [[cx - T / 2, cy], [busL, cy], [busL, py], [px, py]];
                if (i === 1) pts.push([-20, py]);
                else pts.push([tailX, py], [tailX, py + (i === 0 ? -72 : 72)], [-20, py + (i === 0 ? -72 : 72)]);
                spokes.push({
                    item: item, text: item.label, dir: item.side,
                    pts: pts.map(function (p) { return [X(p[0]), p[1]]; }),
                    pill: { x: X(px), y: py, w: pw, h: ph, font: font }
                });
            });
        });
        return { W: W, H: H, cx: cx, cy: cy, T: T, spokes: spokes, fade: 'x', label: { x: cx, y: cy + T / 2 + 40 } };
    }

    /* Narrow layout: inputs on top, outputs below */
    function narrowLayout() {
        var W = 380, H = 520, cx = 190, cy = 260, T = 92, font = 15, ph = 38;
        var cols = [70, 190, 310];
        var spokes = [];
        [ins, outs].forEach(function (group, g) {
            var Y = function (y) { return g === 0 ? y : H - y; };
            group.forEach(function (item, i) {
                var px = cols[i], py = 64, bus = 150;
                var pw = Math.min(textWidth(item.short, font) + 32, 116);
                var pts = [[cx, cy - T / 2], [cx, bus], [px, bus], [px, py], [px, -20]];
                spokes.push({
                    item: item, text: item.short, dir: item.side,
                    pts: pts.map(function (p) { return [p[0], Y(p[1])]; }),
                    pill: { x: px, y: Y(py), w: pw, h: ph, font: font }
                });
            });
        });
        return { W: W, H: H, cx: cx, cy: cy, T: T, spokes: spokes, fade: 'y', label: null };
    }

    function el(name, attrs, parent) {
        var n = document.createElementNS(NS, name);
        for (var k in attrs) n.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(n);
        return n;
    }

    var svg = null, animations = [], visible = false, currentMode = null;

    function render() {
        var mode = stage.clientWidth < 640 ? 'narrow' : 'wide';
        currentMode = mode;
        var L = mode === 'wide' ? wideLayout() : narrowLayout();

        animations.forEach(function (a) { a.cancel(); });
        animations = [];
        if (svg) svg.remove();

        svg = el('svg', { viewBox: '0 0 ' + L.W + ' ' + L.H, role: 'group', 'aria-label': 'Diagram: what I take in and what I deliver' });
        var defs = el('defs', {}, svg);

        var glow = el('radialGradient', { id: 'flow-glow' }, defs);
        el('stop', { offset: '0', 'stop-color': '#3cc3a6', 'stop-opacity': '0.16' }, glow);
        el('stop', { offset: '1', 'stop-color': '#3cc3a6', 'stop-opacity': '0' }, glow);

        var gridFade = el('radialGradient', { id: 'flow-grid-fade' }, defs);
        el('stop', { offset: '0', 'stop-color': '#fff', 'stop-opacity': '1' }, gridFade);
        el('stop', { offset: '1', 'stop-color': '#fff', 'stop-opacity': '0' }, gridFade);
        var gridMask = el('mask', { id: 'flow-grid-mask' }, defs);
        el('rect', { x: 0, y: 0, width: L.W, height: L.H, fill: 'url(#flow-grid-fade)' }, gridMask);

        var edge = el('linearGradient', L.fade === 'x' ? { id: 'flow-edge', x1: 0, x2: 1, y1: 0, y2: 0 } : { id: 'flow-edge', x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
        [[0, 0], [0.14, 1], [0.86, 1], [1, 0]].forEach(function (s) {
            el('stop', { offset: s[0], 'stop-color': '#fff', 'stop-opacity': s[1] }, edge);
        });
        var edgeMask = el('mask', { id: 'flow-edge-mask', maskUnits: 'userSpaceOnUse', x: -40, y: -40, width: L.W + 80, height: L.H + 80 }, defs);
        el('rect', { x: 0, y: 0, width: L.W, height: L.H, fill: 'url(#flow-edge)' }, edgeMask);

        var tileGrad = el('linearGradient', { id: 'flow-tile', x1: 0, y1: 0, x2: 1, y2: 1 }, defs);
        el('stop', { offset: '0', 'stop-color': '#17b393' }, tileGrad);
        el('stop', { offset: '1', 'stop-color': '#0a5a4b' }, tileGrad);

        // Grid, faded towards the edges
        var grid = el('g', { class: 'flow-grid', mask: 'url(#flow-grid-mask)', 'aria-hidden': 'true' }, svg);
        var step = mode === 'wide' ? 48 : 38;
        for (var gx = L.cx % step; gx <= L.W; gx += step) el('line', { x1: gx, y1: 0, x2: gx, y2: L.H }, grid);
        for (var gy = L.cy % step; gy <= L.H; gy += step) el('line', { x1: 0, y1: gy, x2: L.W, y2: gy }, grid);
        el('circle', { cx: L.cx, cy: L.cy, r: L.T * 2.2, fill: 'url(#flow-glow)', 'aria-hidden': 'true' }, svg);

        // Spokes
        var spokeLayer = el('g', { mask: 'url(#flow-edge-mask)', 'aria-hidden': 'true' }, svg);
        var pillLayer = el('g', {}, svg);

        L.spokes.forEach(function (sp, idx) {
            var g = el('g', { class: 'flow-spoke' }, spokeLayer);
            var d = roundedPath(sp.pts, mode === 'wide' ? 16 : 12);
            el('path', { class: 'base', d: d }, g);
            var pulse = el('path', { class: 'pulse', d: d }, g);
            sp.g = g;

            var len = pulse.getTotalLength();
            var seg = mode === 'wide' ? 70 : 50;
            pulse.style.strokeDasharray = seg + ' ' + (len + seg);
            var inbound = sp.dir === 'in';
            var from = inbound ? -len : seg, to = inbound ? seg : -len;
            pulse.style.strokeDashoffset = from;

            if (!reduceMotion.matches && pulse.animate) {
                var travel = len / (mode === 'wide' ? 0.24 : 0.16); // ms
                var pause = 1400;
                var a = pulse.animate([
                    { strokeDashoffset: from, offset: 0 },
                    { strokeDashoffset: to, offset: travel / (travel + pause) },
                    { strokeDashoffset: to, offset: 1 }
                ], { duration: travel + pause, iterations: Infinity, delay: (inbound ? 0 : travel * 0.55) + (idx % 3) * 520, easing: 'linear' });
                if (!visible) a.pause();
                animations.push(a);
            } else {
                pulse.style.display = 'none';
            }

            // Pill
            var p = sp.pill;
            var pg = el('g', {
                class: 'flow-pill', tabindex: '0', role: 'button',
                'aria-label': sp.item.label + ': ' + sp.item.desc
            }, pillLayer);
            el('rect', { x: p.x - p.w / 2, y: p.y - p.h / 2, width: p.w, height: p.h, rx: p.h / 2 }, pg);
            var t = el('text', { x: p.x, y: p.y + 1, 'font-size': p.font }, pg);
            t.textContent = sp.text;
            var k = 4.2;
            var knots = mode === 'wide'
                ? [[p.x - p.w / 2, p.y], [p.x + p.w / 2, p.y]]
                : [[p.x, p.y - p.h / 2], [p.x, p.y + p.h / 2]];
            knots.forEach(function (c) {
                el('rect', { class: 'flow-knot', x: c[0] - k, y: c[1] - k, width: k * 2, height: k * 2, transform: 'rotate(45 ' + c[0] + ' ' + c[1] + ')' }, pg);
            });

            var activate = function () { setActive(sp, L.spokes, pg); };
            pg.addEventListener('mouseenter', activate);
            pg.addEventListener('focus', activate);
            pg.addEventListener('click', activate);
            pg.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); } });
            pg.addEventListener('mouseleave', function () { if (document.activeElement !== pg) clearActive(L.spokes); });
            pg.addEventListener('blur', function () { clearActive(L.spokes); });
            sp.pg = pg;
        });

        // Centre tile with the site's mark
        var T = L.T, tx = L.cx - T / 2, ty = L.cy - T / 2;
        var tile = el('g', { 'aria-hidden': 'true' }, svg);
        el('rect', { x: tx - 6, y: ty - 6, width: T + 12, height: T + 12, rx: T * 0.26, fill: 'none', stroke: 'rgb(60 195 166 / .25)' }, tile);
        el('rect', { x: tx, y: ty, width: T, height: T, rx: T * 0.22, fill: 'url(#flow-tile)', stroke: 'rgb(255 255 255 / .22)' }, tile);
        var mark = el('g', { transform: 'translate(' + (tx + T * 0.18) + ' ' + (ty + T * 0.18) + ') scale(' + (T * 0.64 / 64) + ')' }, tile);
        el('path', { d: 'M8 32h14M42 32c6 0 5-13 13-13M42 32c6 0 5 13 13 13', stroke: '#fff', 'stroke-width': 4, fill: 'none', 'stroke-linecap': 'round' }, mark);
        el('rect', { x: 22, y: 24, width: 20, height: 16, rx: 4, fill: '#fff' }, mark);
        [[L.cx - T / 2, L.cy], [L.cx + T / 2, L.cy], [L.cx, L.cy - T / 2], [L.cx, L.cy + T / 2]]
            .filter(function (c, i) { return mode === 'wide' ? i < 2 : i >= 2; })
            .forEach(function (c) {
                el('rect', { class: 'flow-knot', x: c[0] - 4, y: c[1] - 4, width: 8, height: 8, transform: 'rotate(45 ' + c[0] + ' ' + c[1] + ')' }, tile);
            });
        if (L.label) {
            var lbl = el('text', { class: 'flow-tile-label', x: L.label.x, y: L.label.y }, tile);
            lbl.textContent = 'Rizal Yogi Pratama';
        }

        stage.appendChild(svg);
        stage.classList.add('ready');
    }

    function setActive(sp, spokes, pg) {
        spokes.forEach(function (s) {
            var on = s === sp;
            s.g.classList.toggle('active', on);
            s.pg.classList.toggle('active', on);
        });
        if (caption) {
            caption.innerHTML = '';
            var strong = document.createElement('strong');
            strong.textContent = sp.item.label + '. ';
            caption.appendChild(strong);
            caption.appendChild(document.createTextNode(sp.item.desc));
        }
    }

    function clearActive(spokes) {
        spokes.forEach(function (s) { s.g.classList.remove('active'); s.pg.classList.remove('active'); });
        if (caption) caption.innerHTML = defaultCaption;
    }

    render();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(render);

    var resizeTimer;
    window.addEventListener('resize', function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
            var mode = stage.clientWidth < 640 ? 'narrow' : 'wide';
            if (mode !== currentMode) render();
        }, 150);
    });

    // Only animate while the band is on screen
    if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
            visible = entries[0].isIntersecting;
            animations.forEach(function (a) { visible ? a.play() : a.pause(); });
        }, { threshold: 0.15 }).observe(stage);
    } else {
        visible = true;
        animations.forEach(function (a) { a.play(); });
    }
})();

/**
 * Experience and skills: collapsible roles, impact figures linked to their
 * source bullets, a career bar, and a skill explorer that shows where each
 * skill was used. All content is in the HTML; this only adds behaviour.
 */
(function () {
    'use strict';

    var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var jobs = $$('.job[data-start]');
    if (!jobs.length) return;

    /* ---------- Dates ---------- */

    var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var now = new Date();
    var nowIndex = now.getFullYear() * 12 + now.getMonth();
    function ym(str) { var p = str.split('-'); return +p[0] * 12 + (+p[1] - 1); }
    function fmt(i) { return MONTHS[i % 12] + ' ' + Math.floor(i / 12); }
    function span(months) {
        var y = Math.floor(months / 12), m = months % 12, out = [];
        if (y) out.push(y + (y === 1 ? ' yr' : ' yrs'));
        if (m) out.push(m + (m === 1 ? ' mo' : ' mos'));
        return out.join(' ') || 'less than a month';
    }
    jobs.forEach(function (job) {
        job._start = ym(job.dataset.start);
        job._end = job.dataset.end ? ym(job.dataset.end) : nowIndex;
        job._current = !job.dataset.end;
    });

    /* ---------- Collapsible roles: two strongest bullets first ---------- */

    var SHOW = 2;
    jobs.forEach(function (job, n) {
        var list = job.querySelector('ul');
        if (!list) return;
        var items = $$('li', list);
        if (items.length <= SHOW + 1) return;
        list.id = list.id || 'job-list-' + n;
        var extra = items.slice(SHOW);
        extra.forEach(function (li) { li.classList.add('extra'); li.hidden = true; });
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'more-btn';
        btn.setAttribute('aria-expanded', 'false');
        btn.setAttribute('aria-controls', list.id);
        btn.textContent = 'Show ' + extra.length + ' more';
        btn.addEventListener('click', function () { setExpanded(job, btn.getAttribute('aria-expanded') !== 'true'); });
        list.insertAdjacentElement('afterend', btn);
        job._more = btn;
        job._extra = extra;
    });

    // Collapsing roles and the web font loading both shift the layout, so put a
    // deep link (#projects etc.) back on target until the visitor scrolls themselves.
    if (location.hash.length > 1) {
        var hashTarget = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (hashTarget) {
            var userMoved = false;
            var stop = function () { userMoved = true; };
            ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (ev) {
                window.addEventListener(ev, stop, { once: true, passive: true });
            });
            var fix = function () { if (!userMoved) hashTarget.scrollIntoView(); };
            requestAnimationFrame(fix);
            if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { requestAnimationFrame(fix); });
            window.addEventListener('load', function () { requestAnimationFrame(fix); });
        }
    }

    function setExpanded(job, open) {
        if (!job._more) return;
        job._extra.forEach(function (li) { li.hidden = !open; });
        job._more.setAttribute('aria-expanded', open ? 'true' : 'false');
        job._more.textContent = open ? 'Show less' : 'Show ' + job._extra.length + ' more';
    }

    /* ---------- Jump to a bullet or project and flash it ---------- */

    function reveal(target) {
        var job = target.closest('.job');
        if (job && target.hidden) setExpanded(job, true);
        target.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'center' });
        target.classList.remove('flash');
        void target.offsetWidth;
        target.classList.add('flash');
        setTimeout(function () { target.classList.remove('flash'); }, 1700);
    }

    $$('[data-impact]').forEach(function (a) {
        a.addEventListener('click', function (e) {
            var target = document.getElementById(a.getAttribute('href').slice(1));
            if (!target) return;
            e.preventDefault();
            reveal(target);
        });
    });

    /* ---------- Career bar ---------- */

    var career = document.querySelector('[data-career]');
    var segByJob = new Map();
    if (career) {
        var bar = career.querySelector('[data-career-bar]');
        var axis = career.querySelector('[data-career-axis]');
        var cap = career.querySelector('[data-career-caption]');
        var defaultCap = cap.innerHTML;
        var ordered = jobs.slice().sort(function (a, b) { return a._start - b._start; });
        var first = ordered[0]._start, total = nowIndex - first + 1;

        ordered.forEach(function (job, i) {
            var months = Math.max(1, job._end - job._start);
            var seg = document.createElement('button');
            seg.type = 'button';
            seg.className = 'career-seg' + (job._current ? ' current' : '');
            seg.style.flexGrow = months;
            var level = ordered.length > 1 ? i / (ordered.length - 1) : 1;
            seg.style.setProperty('--seg', job._current
                ? 'var(--response)'
                : 'color-mix(in srgb, var(--signal) ' + Math.round(30 + level * 70) + '%, var(--line))');
            var label = job.dataset.label;
            var when = fmt(job._start) + ' to ' + (job._current ? 'present' : fmt(job._end));
            seg.setAttribute('aria-label', label + ', ' + when + ', ' + span(months));
            var show = function () {
                cap.innerHTML = '';
                var s = document.createElement('strong');
                s.textContent = label;
                cap.appendChild(s);
                cap.appendChild(document.createTextNode('  ' + when + ', ' + span(months)));
            };
            seg.addEventListener('mouseenter', show);
            seg.addEventListener('focus', show);
            seg.addEventListener('mouseleave', function () { if (document.activeElement !== seg) cap.innerHTML = defaultCap; });
            seg.addEventListener('blur', function () { cap.innerHTML = defaultCap; });
            seg.addEventListener('click', function () {
                job.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
                var h = job.querySelector('h3');
                h.setAttribute('tabindex', '-1');
                h.focus({ preventScroll: true });
            });
            bar.appendChild(seg);
            segByJob.set(job, seg);
        });

        var firstYear = Math.floor(first / 12) + 1;
        for (var y = firstYear; y <= now.getFullYear(); y += 2) {
            var t = document.createElement('span');
            t.textContent = y;
            t.style.left = ((y * 12 - first) / total * 100) + '%';
            axis.appendChild(t);
        }
        career.hidden = false;
    }

    /* ---------- Skill explorer ---------- */

    var chips = $$('.chip[data-skill]');
    var evidenceEl = document.querySelector('[data-evidence]');
    var intro = document.querySelector('[data-skills-intro]');
    if (!chips.length || !evidenceEl) return;

    var sources = $$('.job li[data-skills], .project[data-skills]');
    var autoId = 0;
    function matchesFor(skill) {
        return sources.filter(function (el) { return el.dataset.skills.split(/\s+/).indexOf(skill) !== -1; });
    }

    var buttons = [];
    chips.forEach(function (chip) {
        var skill = chip.dataset.skill;
        var found = matchesFor(skill);
        if (!found.length) { chip.classList.add('plain'); return; }
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip';
        btn.dataset.skill = skill;
        btn.setAttribute('aria-pressed', 'false');
        btn.appendChild(document.createTextNode(chip.textContent.trim()));
        var count = document.createElement('span');
        count.className = 'count';
        count.textContent = found.length;
        count.setAttribute('aria-label', found.length + (found.length === 1 ? ' place' : ' places'));
        btn.appendChild(count);
        btn.addEventListener('click', function () {
            btn.getAttribute('aria-pressed') === 'true' ? clear() : select(btn, found);
        });
        chip.replaceWith(btn);
        buttons.push(btn);
    });
    if (intro && buttons.length) intro.hidden = false;

    function clear() {
        buttons.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
        $$('.match').forEach(function (el) { el.classList.remove('match'); });
        if (career) career.classList.remove('filtering');
        evidenceEl.hidden = true;
        evidenceEl.innerHTML = '';
    }

    function select(btn, found) {
        clear();
        btn.setAttribute('aria-pressed', 'true');
        var name = btn.firstChild.textContent;

        var roles = [], projects = [];
        found.forEach(function (el) {
            el.classList.add('match');
            if (!el.id) el.id = 'ev-' + (++autoId);
            var job = el.closest('.job');
            if (job) {
                if (roles.indexOf(job) === -1) roles.push(job);
                if (el.hidden) setExpanded(job, true);
            } else {
                projects.push(el);
            }
        });

        if (career) {
            career.classList.add('filtering');
            segByJob.forEach(function (seg, job) { seg.classList.toggle('match', roles.indexOf(job) !== -1); });
        }

        // Summary line
        var parts = [];
        if (roles.length) {
            var from = Math.min.apply(null, roles.map(function (j) { return j._start; }));
            var anyCurrent = roles.some(function (j) { return j._current; });
            var to = Math.max.apply(null, roles.map(function (j) { return j._end; }));
            parts.push(roles.length + (roles.length === 1 ? ' role' : ' roles') + ', ' +
                Math.floor(from / 12) + ' to ' + (anyCurrent ? 'present' : Math.floor(to / 12)));
        }
        if (projects.length) parts.push(projects.length + (projects.length === 1 ? ' project' : ' projects'));

        evidenceEl.innerHTML = '';
        var head = document.createElement('div');
        head.className = 'evidence-head';
        var title = document.createElement('p');
        title.textContent = name + ' ';
        var meta = document.createElement('span');
        meta.textContent = parts.join(' and ');
        title.appendChild(meta);
        var clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'evidence-clear';
        clearBtn.textContent = 'Clear selection';
        clearBtn.addEventListener('click', function () { var b = btn; clear(); b.focus(); });
        head.appendChild(title);
        head.appendChild(clearBtn);
        evidenceEl.appendChild(head);

        var ul = document.createElement('ul');
        found.forEach(function (el) {
            var job = el.closest('.job');
            var li = document.createElement('li');
            var a = document.createElement('a');
            a.href = '#' + el.id;
            var where = document.createElement('span');
            where.className = 'ev-where';
            var text = document.createElement('span');
            text.className = 'ev-text';
            if (job) {
                where.textContent = job.dataset.label + ', ' + Math.floor(job._start / 12) + ' to ' + (job._current ? 'present' : Math.floor(job._end / 12));
                text.textContent = el.textContent.trim();
            } else {
                where.textContent = 'Project';
                var h = el.querySelector('h3'), p = el.querySelector('p');
                text.textContent = h.textContent.trim() + ': ' + (p ? p.textContent.trim() : '');
            }
            a.appendChild(where);
            a.appendChild(text);
            a.addEventListener('click', function (e) { e.preventDefault(); reveal(el); });
            li.appendChild(a);
            ul.appendChild(li);
        });
        evidenceEl.appendChild(ul);
        evidenceEl.hidden = false;
    }

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !evidenceEl.hidden && !document.querySelector('dialog[open]')) clear();
    });
})();
