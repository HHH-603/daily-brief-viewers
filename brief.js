/* Shared edition loader and safe Markdown renderer.
   Each viewer calls BriefViewer.init with its latest filename and dateline fallback. */
(function () {
  function init(config) {
    const latestEdition = config.latest;
    const fallbackMeta = config.fallbackMeta;
    const fileInput = document.getElementById('fileInput');
    const dropZone = document.getElementById('dropZone');
    const loader = document.getElementById('loader');
    const contentDiv = document.getElementById('content');
    const titleEl = document.getElementById('title');
    const dekEl = document.getElementById('dek');
    const metaEl = document.getElementById('meta');
    const errorEl = document.getElementById('error');
    const loadNoteEl = document.getElementById('loadNote');
    let userPickedFile = false;

    function setLoadNote(msg) {
      if (!msg) {
        loadNoteEl.textContent = '';
        loadNoteEl.hidden = true;
        return;
      }
      loadNoteEl.textContent = msg;
      loadNoteEl.hidden = false;
    }

    function plainJsonName(value) {
      if (typeof value !== 'string') return null;
      if (value.includes('..') || value.includes('/') || value.includes('\\')) return null;
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.json$/.test(value)) return null;
      return value;
    }

    function showError(msg) {
      errorEl.textContent = msg;
      errorEl.hidden = false;
    }
    function hideError() { errorEl.hidden = true; }

    function validateEdition(data) {
      const errors = [];
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        errors.push('Root must be a JSON object.');
        return errors;
      }
      if (typeof data.title !== 'string' || !data.title.trim()) {
        errors.push('Missing or invalid "title" (must be a non-empty string).');
      }
      if (data.date !== undefined && typeof data.date !== 'string') {
        errors.push('"date" must be a string if present.');
      }
      if (data.type !== undefined && typeof data.type !== 'string') {
        errors.push('"type" must be a string if present.');
      }
      if (!Array.isArray(data.sections)) {
        errors.push('"sections" must be an array.');
      } else {
        data.sections.forEach((sec, i) => {
          if (!sec || typeof sec !== 'object') {
            errors.push(`Section ${i + 1} is not an object.`);
            return;
          }
          if (typeof sec.heading !== 'string' || !sec.heading.trim()) {
            errors.push(`Section ${i + 1}: missing or invalid "heading".`);
          }
          if (typeof sec.content !== 'string') {
            errors.push(`Section ${i + 1}: "content" must be a string.`);
          }
        });
      }
      return errors;
    }

    function escapeHtml(s) {
      return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function safeUrl(raw) {
      if (typeof raw !== 'string') return null;
      const trimmed = raw.trim();
      if (!trimmed || /[\u0000-\u001F\s]/.test(trimmed)) return null;
      let url;
      try {
        url = new URL(trimmed);
      } catch (err) {
        return null;
      }
      const protocol = url.protocol.toLowerCase();
      if (protocol !== 'http:' && protocol !== 'https:' && protocol !== 'mailto:') return null;
      return url.href;
    }

    function linkHtml(innerHtml, rawUrl) {
      const href = safeUrl(rawUrl);
      if (!href) return innerHtml;
      return '<a href="' + escapeHtml(href) + '" rel="noopener noreferrer" target="_blank">' + innerHtml + '</a>';
    }

    function trimUrlTail(url) {
      let end = url.length;
      while (end > 0 && /[.,;:!?)\]"']/.test(url[end - 1])) {
        if (url[end - 1] === ')') {
          const head = url.slice(0, end);
          const open = (head.match(/\(/g) || []).length;
          const close = (head.match(/\)/g) || []).length;
          if (close <= open) break;
        }
        end--;
      }
      return url.slice(0, end);
    }

    function matchLink(rest) {
      if (rest[0] !== '[') return null;
      const closeLabel = rest.indexOf(']');
      if (closeLabel < 2 || rest[closeLabel + 1] !== '(') return null;
      const label = rest.slice(1, closeLabel);
      if (label.includes('\n')) return null;
      let i = closeLabel + 2;
      let depth = 1;
      while (i < rest.length && depth > 0) {
        const ch = rest[i];
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
        if (depth === 0) break;
        if (/\s/.test(ch)) return null;
        i++;
      }
      if (depth !== 0) return null;
      const url = rest.slice(closeLabel + 2, i).trim();
      if (!url) return null;
      return { label: label, url: url, length: i + 1 };
    }

    function renderInline(src) {
      let out = '';
      let i = 0;
      while (i < src.length) {
        const rest = src.slice(i);

        if (rest.startsWith('`')) {
          const end = src.indexOf('`', i + 1);
          if (end !== -1) {
            out += '<code>' + escapeHtml(src.slice(i + 1, end)) + '</code>';
            i = end + 1;
            continue;
          }
        }

        const link = matchLink(rest);
        if (link) {
          const href = safeUrl(link.url);
          if (href) out += linkHtml(renderInline(link.label), link.url);
          else out += escapeHtml(rest.slice(0, link.length));
          i += link.length;
          continue;
        }

        const auto = /^<((?:https?:\/\/|mailto:)[^>\s]+)>/i.exec(rest);
        if (auto) {
          out += linkHtml(escapeHtml(auto[1]), auto[1]);
          i += auto[0].length;
          continue;
        }

        if (rest.startsWith('**')) {
          const end = src.indexOf('**', i + 2);
          if (end !== -1) {
            out += '<strong>' + renderInline(src.slice(i + 2, end)) + '</strong>';
            i = end + 2;
            continue;
          }
        }

        if (rest[0] === '*' && rest[1] !== '*') {
          const end = src.indexOf('*', i + 1);
          if (end > i + 1 && src[end + 1] !== '*') {
            out += '<em>' + renderInline(src.slice(i + 1, end)) + '</em>';
            i = end + 1;
            continue;
          }
        }

        const bare = /^(?:https?:\/\/|mailto:)[^\s<]+/i.exec(rest);
        if (bare) {
          const url = trimUrlTail(bare[0]);
          if (safeUrl(url)) {
            out += linkHtml(escapeHtml(url), url);
            i += url.length;
            continue;
          }
        }

        const next = rest.search(/[`\[<*]|(?:https?:\/\/|mailto:)/i);
        if (next === -1) {
          out += escapeHtml(rest);
          break;
        }
        if (next === 0) {
          out += escapeHtml(rest[0]);
          i += 1;
          continue;
        }
        out += escapeHtml(rest.slice(0, next));
        i += next;
      }
      return out;
    }

    function isBlank(line) {
      return /^\s*$/.test(line);
    }

    function headingParts(line) {
      const match = /^(#{1,6})\s+(\S.*?)\s*#*\s*$/.exec(line);
      return match ? { hashes: match[1].length, text: match[2] } : null;
    }

    function isHr(line) {
      return /^(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line);
    }

    function isQuote(line) {
      return /^>\s?/.test(line);
    }

    function listItem(line) {
      const match = /^(\s*)([-*+]|\d+\.)\s+(.+)$/.exec(line);
      if (!match) return null;
      const indent = match[1].replace(/\t/g, '  ').length;
      return {
        level: Math.floor(indent / 2),
        ordered: /^\d+\.$/.test(match[2]),
        text: match[3]
      };
    }

    function startsBlock(line) {
      return !!headingParts(line) || isHr(line) || isQuote(line) || !!listItem(line);
    }

    function parseList(lines, start, minLevel) {
      const first = listItem(lines[start]);
      const ordered = first.ordered;
      const tag = ordered ? 'ol' : 'ul';
      let html = '<' + tag + '>';
      let i = start;
      while (i < lines.length && !isBlank(lines[i])) {
        const item = listItem(lines[i]);
        if (!item || item.level < minLevel) break;
        if (item.level === minLevel && item.ordered !== ordered) break;
        if (item.level > minLevel) break;
        i++;
        let inner = renderInline(item.text);
        if (i < lines.length && !isBlank(lines[i])) {
          const next = listItem(lines[i]);
          if (next && next.level > minLevel) {
            const nested = parseList(lines, i, next.level);
            inner += nested.html;
            i = nested.next;
          }
        }
        html += '<li>' + inner + '</li>';
      }
      html += '</' + tag + '>';
      return { html: html, next: i };
    }

    function splitRunIn(line) {
      const match = /^\*\*([^*\n]{1,80}?):\*\*(.*)$/.exec(line);
      if (!match) return null;
      return { label: match[1] + ':', rest: match[2] };
    }

    function isFullyItalic(raw) {
      const t = String(raw).trim();
      if (t.length < 3 || t.startsWith('**') || t.startsWith('__')) return false;
      let inner = null;
      if (t.startsWith('*') && t.endsWith('*')) inner = t.slice(1, -1);
      else if (t.startsWith('_') && t.endsWith('_')) inner = t.slice(1, -1);
      if (inner == null) return false;
      inner = inner.trim();
      if (!inner || inner.includes('*') || inner.includes('_')) return false;
      return true;
    }

    function unwrapItalic(raw) {
      const t = String(raw).trim();
      if (isFullyItalic(t)) return t.slice(1, -1).trim();
      return t;
    }

    function paragraphHtml(lines) {
      const runIn = splitRunIn(lines[0]);
      if (runIn) {
        let html = '<p class="has-run-in"><strong class="run-in">' + renderInline(runIn.label) + '</strong>';
        const bits = [];
        if (runIn.rest.trim()) bits.push(renderInline(runIn.rest.trim()));
        for (let k = 1; k < lines.length; k++) bits.push(renderInline(lines[k]));
        if (bits.length) html += ' ' + bits.join('<br>');
        return html + '</p>';
      }
      const raw = lines.join('\n');
      if (isFullyItalic(raw)) {
        const inner = unwrapItalic(raw);
        return '<p class="annotation">' + inner.split('\n').map(renderInline).join('<br>') + '</p>';
      }
      return '<p>' + lines.map(renderInline).join('<br>') + '</p>';
    }

    function quoteHtml(rawLines) {
      const raw = rawLines.slice();
      while (raw.length && isBlank(raw[raw.length - 1])) raw.pop();
      let attribution = null;
      if (raw.length && /^(?:—|–|--)\s*\S/.test(raw[raw.length - 1].trim())) {
        attribution = raw.pop().trim();
        while (raw.length && isBlank(raw[raw.length - 1])) raw.pop();
      }
      let html = '<blockquote>';
      if (raw.length) html += '<p>' + raw.map(renderInline).join('<br>') + '</p>';
      if (attribution) html += '<cite>' + renderInline(attribution) + '</cite>';
      return html + '</blockquote>';
    }

    function renderBlocks(lines) {
      let html = '';
      let i = 0;
      while (i < lines.length) {
        if (isBlank(lines[i])) {
          i++;
          continue;
        }
        const heading = headingParts(lines[i]);
        if (heading) {
          const level = Math.min(heading.hashes + 2, 6);
          html += '<h' + level + '>' + renderInline(heading.text) + '</h' + level + '>';
          i++;
          continue;
        }
        if (isHr(lines[i])) {
          html += '<hr>';
          i++;
          continue;
        }
        if (isQuote(lines[i])) {
          const parts = [];
          while (i < lines.length && isQuote(lines[i])) {
            parts.push(lines[i].replace(/^>\s?/, ''));
            i++;
          }
          html += quoteHtml(parts);
          continue;
        }
        if (listItem(lines[i])) {
          const parsed = parseList(lines, i, listItem(lines[i]).level);
          html += parsed.html;
          i = parsed.next;
          continue;
        }
        const parts = [];
        while (i < lines.length && !isBlank(lines[i]) && !startsBlock(lines[i])) {
          parts.push(lines[i]);
          i++;
        }
        html += paragraphHtml(parts);
      }
      return html;
    }

    function renderMarkdown(src) {
      const lines = String(src == null ? '' : src).replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
      return renderBlocks(lines);
    }

    function splitKicker(heading) {
      const trimmed = String(heading).trim();
      let match = /^(\d{1,3}\.?)\s+(\S.*)$/.exec(trimmed);
      if (match) return { kicker: match[1], title: match[2] };
      match = /^([IVXLCDM]+\.)\s+(\S.*)$/.exec(trimmed);
      if (match) return { kicker: match[1], title: match[2] };
      return null;
    }

    function isSourceSection(heading) {
      const title = String(heading).trim().replace(/^(?:\d{1,3}\.?|[IVXLCDM]+\.)\s+/, '');
      return /^(apparatus|sources|references|bibliography|works cited)$/i.test(title);
    }

    function firstParagraphDek(content) {
      const lines = String(content).replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
      let start = 0;
      while (start < lines.length && isBlank(lines[start])) start++;
      if (start >= lines.length || !isFullyItalic(lines[start])) return null;
      const next = start + 1;
      if (next < lines.length && !isBlank(lines[next])) return null;
      const rest = lines.slice(next).join('\n').replace(/^\n+/, '');
      return { dek: unwrapItalic(lines[start]), rest: rest };
    }

    function setDek(text) {
      if (!text) {
        dekEl.textContent = '';
        dekEl.hidden = true;
        return;
      }
      const lines = String(text).split(/\n+/).map(line => line.trim()).filter(Boolean);
      dekEl.innerHTML = lines.map(renderInline).join('<br>');
      dekEl.hidden = false;
    }

    function applyDropCap(root) {
      const first = root.querySelector('section .content > p');
      if (!first) return;
      if (first.classList.contains('annotation') || first.classList.contains('has-run-in')) return;
      if (first.closest('.sources')) return;
      if (first.querySelector('br, strong, em, a, code')) return;
      const text = (first.textContent || '').replace(/\s+/g, ' ').trim();
      if (text.length < 180) return;
      if (!/^[\p{L}]/u.test(text)) return;
      const node = first.firstChild;
      if (!node || node.nodeType !== Node.TEXT_NODE) return;
      if (!/^[\p{L}]/u.test(node.textContent || '')) return;
      first.classList.add('drop-cap');
    }

    function renderEdition(data) {
      hideError();
      const errors = validateEdition(data);
      if (errors.length) {
        showError(errors.join(' | '));
        return;
      }
      titleEl.textContent = data.title;
      const metaParts = [];
      if (data.date) metaParts.push(data.date);
      if (data.type) metaParts.push(data.type);
      metaEl.textContent = metaParts.join(' · ') || fallbackMeta;

      let dek = typeof data.dek === 'string' ? data.dek.trim() : '';
      const sections = data.sections.map(section => ({
        heading: section.heading,
        content: section.content || ''
      }));
      if (!dek && sections.length) {
        const lifted = firstParagraphDek(sections[0].content);
        if (lifted) {
          dek = lifted.dek;
          if (!lifted.rest.trim()) sections.shift();
          else sections[0].content = lifted.rest;
        }
      }
      setDek(dek);

      contentDiv.innerHTML = '';
      if (sections.length === 0) {
        contentDiv.innerHTML = '<p class="note">No sections found.</p>';
      } else {
        sections.forEach(section => {
          const sec = document.createElement('section');
          const h2 = document.createElement('h2');
          const kicker = splitKicker(section.heading);
          if (kicker) {
            const mark = document.createElement('span');
            mark.className = 'kicker';
            mark.textContent = kicker.kicker;
            h2.appendChild(mark);
            h2.appendChild(document.createTextNode(kicker.title));
          } else {
            h2.textContent = section.heading;
          }
          sec.appendChild(h2);
          const cont = document.createElement('div');
          cont.className = 'content';
          if (isSourceSection(section.heading)) cont.classList.add('sources');
          cont.innerHTML = renderMarkdown(section.content || '');
          sec.appendChild(cont);
          contentDiv.appendChild(sec);
        });
        applyDropCap(contentDiv);
      }
      loader.hidden = true;
      contentDiv.hidden = false;
      document.title = data.title;
    }

    function handleFile(file) {
      if (!file) return;
      userPickedFile = true;
      setLoadNote('');
      if (!file.name.endsWith('.json') && file.type !== 'application/json') {
        showError('Please select a .json file.');
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = JSON.parse(e.target.result);
          renderEdition(data);
        } catch (err) {
          showError('Failed to parse JSON: ' + err.message);
        }
      };
      reader.onerror = () => showError('Error reading file.');
      reader.readAsText(file);
    }

    fileInput.addEventListener('change', (e) => {
      if (e.target.files.length) handleFile(e.target.files[0]);
    });
    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
      if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
    });

    async function loadPublishedEdition() {
      if (location.protocol === 'file:') {
        setLoadNote('Opened as a local file, so the latest edition cannot be fetched. Choose or drop a JSON file.');
        return;
      }
      const name = plainJsonName(new URLSearchParams(location.search).get('file')) || latestEdition;
      const url = new URL(name, location.href);
      url.search = 't=' + Date.now();
      let response;
      try {
        response = await fetch(url.href, { cache: 'no-store' });
      } catch (err) {
        if (userPickedFile) return;
        setLoadNote('Could not fetch ' + name + '. Choose or drop a JSON file.');
        return;
      }
      if (userPickedFile) return;
      if (!response.ok) {
        setLoadNote('No edition at ' + name + ' (' + response.status + '). Choose or drop a JSON file.');
        return;
      }
      let data;
      try {
        data = JSON.parse(await response.text());
      } catch (err) {
        if (userPickedFile) return;
        showError('Failed to parse JSON: ' + err.message);
        setLoadNote(name + ' is not valid JSON. Choose or drop a JSON file.');
        return;
      }
      if (userPickedFile) return;
      renderEdition(data);
      if (!loader.hidden) {
        setLoadNote(name + ' failed validation. Choose or drop a JSON file.');
      }
    }

    loadPublishedEdition();
  }

  window.BriefViewer = { init: init };
})();
