(function () {
  'use strict';

  // Home page: show one device at a time.
  var list = document.querySelector('.devices');
  if (list) {
    var cards = Array.prototype.slice.call(document.querySelectorAll('.device'));
    var pick = function (index) {
      cards.forEach(function (card, i) {
        card.hidden = i !== index;
        list.children[i].setAttribute('aria-pressed', String(i === index));
      });
    };
    cards.forEach(function (card, i) {
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = card.dataset.name;
      button.addEventListener('click', function () { pick(i); });
      list.appendChild(button);
    });
    list.hidden = false;
    pick(0);
  }

  // Articles: turn the level 3 sections inside <div class="tabs"> into tabs.
  document.querySelectorAll('.tabs').forEach(function (box) {
    var bar = document.createElement('div');
    var panels = [];
    bar.className = 'tab-bar';
    Array.prototype.slice.call(box.childNodes).forEach(function (node) {
      if (node.nodeName === 'H3') {
        var panel = document.createElement('div');
        var button = document.createElement('button');
        button.type = 'button';
        button.textContent = node.textContent;
        button.addEventListener('click', function () { show(panels.indexOf(panel)); });
        panel.id = node.id;
        bar.appendChild(button);
        panels.push(panel);
        node.remove();
      } else if (panels.length) {
        panels[panels.length - 1].appendChild(node);
      }
    });
    function show(index) {
      panels.forEach(function (panel, i) {
        panel.hidden = i !== index;
        bar.children[i].setAttribute('aria-pressed', String(i === index));
      });
    }
    function follow() {
      var target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
      panels.forEach(function (panel, i) {
        if (target && panel.contains(target)) { show(i); target.scrollIntoView(); }
      });
    }
    if (!panels.length) { return; }
    box.appendChild(bar);
    panels.forEach(function (panel) { box.appendChild(panel); });
    show(0);
    follow();
    window.addEventListener('hashchange', follow);
  });

  // Articles: list the level 2 headings.
  var toc = document.querySelector('.toc');
  var heads = document.querySelectorAll('article h2[id]');
  if (toc && heads.length > 1) {
    var title = document.createElement('strong');
    title.textContent = 'On this page';
    toc.appendChild(title);
    heads.forEach(function (head) {
      var link = document.createElement('a');
      link.href = '#' + head.id;
      link.textContent = head.textContent;
      toc.appendChild(link);
    });
    toc.hidden = false;
  }

  // Search: load the index the first time the field is used.
  var search = document.querySelector('.search');
  if (search) {
    var input = search.querySelector('input');
    var results = search.querySelector('.results');
    var pages;
    var load = function () {
      if (!pages) {
        pages = fetch(search.dataset.index).then(function (r) {
          if (!r.ok) { throw new Error(r.status); }
          return r.json();
        });
        pages.catch(function () { pages = null; });
      }
      return pages;
    };
    var update = function () {
      var query = input.value.trim().toLowerCase();
      if (query.length < 2) { results.hidden = true; return; }
      load().then(function (all) {
        if (query !== input.value.trim().toLowerCase()) { return; }
        var words = query.split(/\s+/);
        var found = all.map(function (page) {
          var name = page.title.toLowerCase();
          var text = name + ' ' + page.url.toLowerCase() + ' ' + page.text.toLowerCase();
          var score = 0;
          var match = words.every(function (word) {
            if (name.indexOf(word) !== -1) { score += 1; }
            return text.indexOf(word) !== -1;
          });
          return { page: page, score: match ? score + 1 : 0 };
        }).filter(function (r) { return r.score; });
        found.sort(function (a, b) { return b.score - a.score; });
        results.textContent = '';
        found.slice(0, 8).forEach(function (r) {
          var link = document.createElement('a');
          link.href = r.page.url;
          link.textContent = r.page.title;
          results.appendChild(link);
        });
        if (!found.length) { results.textContent = 'No articles match. Try fewer words.'; }
        results.hidden = false;
      }).catch(function () {
        results.textContent = 'Search didn’t load. Check your connection and try again.';
        results.hidden = false;
      });
    };
    search.hidden = false;
    input.addEventListener('focus', function () { load().catch(function () {}); update(); });
    input.addEventListener('input', update);
    search.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { results.hidden = true; input.focus(); results.hidden = true; }
    });
    document.addEventListener('click', function (event) {
      if (!search.contains(event.target)) { results.hidden = true; }
    });
  }
}());
