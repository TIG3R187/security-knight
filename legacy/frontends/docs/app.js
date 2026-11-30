const DOCS = [
  {
    id: "getting-started",
    title: "Getting Started",
    description: "What happens after signup, where alerts go, and how each plan behaves.",
    file: "GETTING_STARTED.md",
    chip: "First Steps"
  },
  {
    id: "installation",
    title: "Installation Guide",
    description: "How to prepare a Linux server, run the installer safely, and verify live alerts.",
    file: "INSTALLATION.md",
    chip: "Server Setup"
  },
  {
    id: "server-setup",
    title: "Server Setup and Instructions",
    description: "Exact end-to-end steps for local testing, demo routing, and alert verification.",
    file: "SERVER_SETUP_INSTRUCTIONS.md",
    chip: "Demo Flow"
  },
  {
    id: "customer-app",
    title: "Customer App Guide",
    description: "How to sign in, connect Discord or Telegram, provision servers, and use the workspace.",
    file: "CUSTOMER_PORTAL.md",
    chip: "Workspace"
  },
  {
    id: "discord",
    title: "Discord Setup",
    description: "How to use one private customer-owned Discord channel for alerts in production.",
    file: "DISCORD.md",
    chip: "Discord"
  },
  {
    id: "telegram",
    title: "Telegram Setup",
    description: "How to use one private Telegram chat or team group per workspace.",
    file: "TELEGRAM.md",
    chip: "Telegram"
  }
];

const state = {
  activeDocId: new URLSearchParams(window.location.search).get("doc") || DOCS[0].id
};

const elements = {
  nav: document.querySelector("#docs-nav"),
  summary: document.querySelector("#docs-summary"),
  title: document.querySelector("#doc-title"),
  description: document.querySelector("#doc-description"),
  kicker: document.querySelector("#doc-kicker"),
  content: document.querySelector("#doc-content")
};

function getDocById(docId) {
  return DOCS.find((doc) => doc.id === docId) || DOCS[0];
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderInline(text) {
  let html = escapeHtml(text);

  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label, href) => {
    const safeHref = escapeHtml(href);
    const isExternal = /^https?:\/\//i.test(href);
    const attrs = isExternal ? ' target="_blank" rel="noreferrer"' : "";
    return `<a href="${safeHref}"${attrs}>${label}</a>`;
  });

  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*([^*]+)\*/g, "<em>$1</em>");

  return html;
}

function markdownToHtml(markdown) {
  const lines = markdown.replace(/\r/g, "").split("\n");
  const html = [];

  function consumeParagraph(startIndex) {
    const buffer = [];
    let index = startIndex;

    while (index < lines.length) {
      const line = lines[index];
      if (
        !line.trim() ||
        /^#{1,3}\s/.test(line) ||
        /^```/.test(line) ||
        /^\s*[-*]\s/.test(line) ||
        /^\s*\d+\.\s/.test(line) ||
        /^>\s?/.test(line)
      ) {
        break;
      }

      buffer.push(line.trim());
      index += 1;
    }

    return {
      nextIndex: index,
      html: `<p>${renderInline(buffer.join(" "))}</p>`
    };
  }

  for (let index = 0; index < lines.length; ) {
    const line = lines[index];

    if (!line.trim()) {
      index += 1;
      continue;
    }

    if (/^```/.test(line)) {
      const language = line.replace(/^```/, "").trim();
      const buffer = [];
      index += 1;

      while (index < lines.length && !/^```/.test(lines[index])) {
        buffer.push(lines[index]);
        index += 1;
      }

      index += 1;
      html.push(
        `<pre><code class="language-${escapeHtml(language || "text")}">${escapeHtml(buffer.join("\n"))}</code></pre>`
      );
      continue;
    }

    if (/^###\s/.test(line)) {
      html.push(`<h3>${renderInline(line.replace(/^###\s/, ""))}</h3>`);
      index += 1;
      continue;
    }

    if (/^##\s/.test(line)) {
      html.push(`<h2>${renderInline(line.replace(/^##\s/, ""))}</h2>`);
      index += 1;
      continue;
    }

    if (/^#\s/.test(line)) {
      html.push(`<h1>${renderInline(line.replace(/^#\s/, ""))}</h1>`);
      index += 1;
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quote = [];

      while (index < lines.length && /^>\s?/.test(lines[index])) {
        quote.push(lines[index].replace(/^>\s?/, ""));
        index += 1;
      }

      html.push(`<blockquote>${renderInline(quote.join(" "))}</blockquote>`);
      continue;
    }

    if (/^\s*[-*]\s/.test(line)) {
      const items = [];

      while (index < lines.length && /^\s*[-*]\s/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*[-*]\s/, ""));
        index += 1;
      }

      html.push(`<ul>${items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ul>`);
      continue;
    }

    if (/^\s*\d+\.\s/.test(line)) {
      const items = [];

      while (index < lines.length && /^\s*\d+\.\s/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*\d+\.\s/, ""));
        index += 1;
      }

      html.push(`<ol>${items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ol>`);
      continue;
    }

    const paragraph = consumeParagraph(index);
    html.push(paragraph.html);
    index = paragraph.nextIndex;
  }

  return html.join("");
}

function renderSummaryCards() {
  elements.summary.innerHTML = DOCS.map(
    (doc) => `
      <article class="summary-card">
        <p class="doc-chip">${doc.chip}</p>
        <strong>${doc.title}</strong>
        <p>${doc.description}</p>
      </article>
    `
  ).join("");
}

function renderNav() {
  elements.nav.innerHTML = DOCS.map(
    (doc) => `
      <a class="doc-link-card ${doc.id === state.activeDocId ? "active" : ""}" href="/docs/?doc=${doc.id}" data-doc-link="${doc.id}">
        <p class="doc-chip">${doc.chip}</p>
        <p class="nav-title">${doc.title}</p>
        <p class="nav-desc">${doc.description}</p>
      </a>
    `
  ).join("");
}

async function renderDoc(docId) {
  const doc = getDocById(docId);
  state.activeDocId = doc.id;

  renderNav();
  elements.kicker.textContent = doc.chip;
  elements.title.textContent = doc.title;
  elements.description.textContent = doc.description;
  elements.content.innerHTML = "<p>Loading guide...</p>";

  try {
    const response = await fetch(`/docs-static/${doc.file}`);

    if (!response.ok) {
      throw new Error(`Failed to load ${doc.title}`);
    }

    const markdown = await response.text();
    elements.content.innerHTML = markdownToHtml(markdown);
  } catch (error) {
    elements.content.innerHTML = `<p>${escapeHtml(error.message)}</p>`;
  }
}

function bindNavEvents() {
  elements.nav.addEventListener("click", async (event) => {
    const link = event.target.closest("[data-doc-link]");

    if (!link) {
      return;
    }

    event.preventDefault();
    const docId = link.dataset.docLink;
    window.history.replaceState({}, "", `/docs/?doc=${docId}`);
    await renderDoc(docId);
  });
}

renderSummaryCards();
bindNavEvents();
renderDoc(state.activeDocId);
