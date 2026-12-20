const { pages, operations, icons, areas = [], head, base, unmatched } = book;
const $ = (selector) => document.querySelector(selector);
const escapeText = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const pageById = (id) => directory.find((p) => p.id === id);
const external = (label, path) =>
  `<a class="external" href="https://meadtools.com/${path}" target="_blank" rel="noopener">${label} ${icons.ArrowUpRight}</a>`;
const link = (id) => `<a href="#${id}">${escapeText(pageById(id).title)}</a>`;
const content = $("#content");
const dialog = $("dialog");
const query = $("#query");
const reviewAreas = areas.filter((a) => a.files.length);
const choices = new Map();
const statuses = ["Unchecked", "Current", "Needs an edit", "No impact"];
$(".logo img").src = book.logo;
$("#search").innerHTML =
  icons.Search + "<span>Search docs</span><kbd>⌘ K</kbd>";
$("#close").innerHTML = icons.X;
function setTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  $("#theme").innerHTML = dark ? icons.Sun : icons.Moon;
}
setTheme(matchMedia("(prefers-color-scheme: dark)").matches);
$("#theme").onclick = () =>
  setTheme(!document.documentElement.classList.contains("dark"));
function menu(open) {
  $("#rail").classList.toggle("open", open);
  $("#menu").setAttribute("aria-expanded", open);
  $("#menu").innerHTML = open ? icons.X : icons.Menu;
  content.inert = open;
}
menu(false);
matchMedia("(max-width: 1050px)").addEventListener("change", () => menu(false));
$("#menu").onclick = () => menu(!$("#rail").classList.contains("open"));
const sections = book.sections;
const landing = {
  home: {
    headline: "From recipe to brew.",
    description:
      "Walk through real batches, from planning the recipe to the last bottle.",
    cards: [
      [
        "first-mead",
        "BookOpen",
        "Your first mead",
        "Plan a one-gallon traditional, feed it and track it to bottling.",
      ],
      [
        "fruit-mead",
        "FlaskConical",
        "Fruit mead, backsweetened",
        "Ferment with fruit, stabilize, then sweeten to taste.",
      ],
      [
        "packaging",
        "ClipboardCheck",
        "Bottle and share",
        "Record the bottles, print QR labels and track what's left.",
      ],
    ],
  },
  developer: {
    headline: "Build with MeadTools.",
    description: "Explore the API and the rules behind recipes and brews.",
    cards: [
      [
        "api",
        "CodeXml",
        "API reference",
        "Browse " +
          operations.length +
          " public operations by method, path or summary.",
      ],
      [
        "calculations",
        "FlaskConical",
        "Calculation rules",
        "See how shared recipe calculations are tested.",
      ],
      [
        "setup",
        "BookOpen",
        "Run locally",
        "Set up the web app, mobile client or style helper.",
      ],
    ],
  },
  maintainer: {
    headline: "Ship the monthly release.",
    description:
      "Promote preview to production, publish release notes and keep translations and support moving.",
    cards: [
      [
        "gate",
        "CodeXml",
        "Run the release",
        "Set up the promotion PR and get through the first-Monday gate.",
      ],
      [
        head ? "review" : "verification",
        "ClipboardCheck",
        "Review the docs",
        "Check the docs against what's shipping before the gate opens.",
      ],
      [
        "notes",
        "BookOpen",
        "Write release notes",
        "Draft the month's notes, then publish them after the deploy is verified.",
      ],
    ],
  },
};
const reviewPage = { id: "review", group: "Releases", title: "Release review" };
const directory = head ? [reviewPage, ...pages] : pages;
function sectionFor(page) {
  return Object.keys(sections).find((key) =>
    sections[key].groups.includes(page.group),
  );
}
$("#sections").innerHTML = Object.entries(sections)
  .map(([key, section]) => `<a href="#${key}">${section.title}</a>`)
  .join("");

function navigation(key) {
  const section = sections[key];
  for (const a of document.querySelectorAll("#sections a")) {
    if (a.hash === "#" + key) a.setAttribute("aria-current", "location");
    else a.removeAttribute("aria-current");
  }
  const rail = $("#rail");
  if (rail.dataset.section === key) return;
  rail.dataset.section = key;
  rail.innerHTML =
    `<a href="#${key}">${icons.House} Overview</a>` +
    section.groups
      .map(
        (group) =>
          `<h2>${group}</h2>` +
          directory
            .filter((p) => p.group === group)
            .map((p) => `<a href="#${p.id}">${escapeText(p.title)}</a>`)
            .join(""),
      )
      .join("");
  rail.scrollTop = 0;
}

function home(key) {
  const { title, groups } = sections[key];
  const { headline, description, cards } = landing[key];
  const chapters = groups
    .map(
      (
        group,
      ) => `<div class="split"><div><h2>${group}</h2>${group === "Recipe builder" ? external("Interactive tutorial", "tutorial") : group === "API and data" ? `<a class="external" href="erd.html" target="_blank" rel="noopener">Interactive ERD ${icons.ArrowUpRight}</a>` : ""}</div>
    <ol class="chapters">${directory
      .filter((p) => p.group === group)
      .map((p) => `<li>${link(p.id)}</li>`)
      .join("")}</ol></div>`,
    )
    .join("");
  return `<section class="hero">
    <div class="eyebrow"><span>MeadTools Docs &nbsp; / &nbsp; </span>${title}</div>
    <h1>${headline}</h1>
    <p>${description}</p>
    <button id="find">${icons.Search} Search all sections <kbd>/</kbd></button>
    </section>
    <h2>Start with a task</h2>
    <div class="cards">${cards.map(([id, icon, label, desc]) => `<a href="#${id}"><div>${icons[icon]}${icons.ArrowRight}</div><strong>${label}</strong>${desc}</a>`).join("")}</div>
    ${chapters}
    <footer><div class="eyebrow">Explore more</div>${Object.entries(sections)
      .filter(([id]) => id !== key)
      .map(([id, section]) => `<a href="#${id}">${section.title} →</a>`)
      .join("")}</footer>`;
}

function api() {
  return `<p>This index covers ${operations.length} operations in the local OpenAPI document. For parameters, authentication and examples, ${external("open the live Scalar reference", "api")}.</p>
    <input type="search" id="filter" aria-label="Filter API operations" placeholder="Filter by method, route or summary">
    <div id="ops"></div>`;
}
function filterOperations() {
  const matches = operations.filter((op) =>
    matchesQuery(Object.values(op).join(" "), $("#filter").value),
  );
  $("#ops").innerHTML =
    `<p class="meta" role="status">${matches.length} operations</p>` +
    matches
      .map(
        (op) =>
          `<div class="operation"><b>${op.method}</b><div><code>${escapeText(op.path)}</code><br>${escapeText(op.summary)}</div></div>`,
      )
      .join("");
}
function article(p) {
  const live =
    p.group === "Recipe builder"
      ? external("View on MeadTools", "recipe-building/" + p.id)
      : "";
  const toc = [...(p.html || "").matchAll(/<h2 id="([^"]+)">(.+?)<\/h2>/g)];
  const outline =
    toc.length < 3
      ? ""
      : `<details class="outline"><summary>On this page</summary>${toc.map(([, id, label]) => `<a href="#${id}">${label.replace(/<[^>]+>/g, "")}</a>`).join("")}</details>`;
  return `<article><div class="eyebrow">${p.group}</div><h1>${escapeText(p.title)}</h1>
    <div class="meta">${icons.FileText}<a href="https://github.com/ljreaux/MeadTools/blob/${book.sourceRef}/${p.source}">Source</a>
    <span>${p.source}</span>${live}</div>${outline}
    ${p.html || api()}
    <footer><div class="eyebrow">Keep reading</div>${p.related.map(link).join("")}</footer></article>`;
}

function review() {
  return `<article><div class="eyebrow">Maintainer Docs &nbsp; / &nbsp; Local preview</div>
    <h1>Release review</h1><code>${base} → ${head}</code>
    <p>Paths come from the two commits. Articles reflect local files at build time. Verify your checkout and follow the ${link("verification")} procedure.</p>
    <p>Check the suggested pages against the committed changes. Record whether each topic is accurate for the release, including its platform availability.</p>
    <blockquote>${unmatched} changed paths outside the topic map. Review any other changes below. A changed source still needs a human check.</blockquote>
    <div class="banner"><strong id="progress" aria-live="polite"></strong><button id="download">Save Markdown</button></div>
    <small>Decisions last until you reload. Save a copy before leaving.</small>
    ${
      reviewAreas
        .map(
          (
            { name, files, ids, updated },
            i,
          ) => `<section class="check"><h2>${name}</h2>
      <details><summary>${files.length} changed paths</summary>${files.map((f) => `<code>${escapeText(f)}</code>`).join("")}</details>
      <p>${ids.map((id) => link(id) + (updated.includes(id) ? " (changed)" : "")).join(" · ") || "Check these files for missing documentation or new workflows."}</p>
      <div class="choices" role="group" aria-label="${name} decision">${statuses.map((status) => `<button data-area="${i}">${status}</button>`).join("")}</div>
      <input placeholder="Evidence or follow-up" aria-label="${name} evidence or follow-up" data-note="${i}"></section>`,
        )
        .join("") || "<p>No mapped changes.</p>"
    }</article>`;
}
function decision(i) {
  if (!choices.has(i)) choices.set(i, { status: statuses[0], note: "" });
  return choices.get(i);
}
function updateReview() {
  const count = (status) =>
    reviewAreas.filter((_, i) => decision(i).status === status).length;
  $("#progress").textContent =
    count("Unchecked") +
    " unchecked · " +
    count("Needs an edit") +
    " need edits · " +
    reviewAreas.filter((_, i) => !decision(i).note.trim()).length +
    " missing evidence";
  document.querySelectorAll("[data-area]").forEach((btn) => {
    const current = decision(+btn.dataset.area);
    btn.setAttribute("aria-pressed", btn.textContent === current.status);
    btn.onclick = () => {
      current.status = btn.textContent;
      updateReview();
    };
  });
}
function setupReview() {
  updateReview();
  document.querySelectorAll("[data-note]").forEach((input) => {
    const current = decision(+input.dataset.note);
    input.value = current.note;
    input.oninput = () => {
      current.note = input.value;
      updateReview();
    };
  });
  $("#download").onclick = () => {
    const complete = reviewAreas.every((_, i) => {
      const item = decision(i);
      return ["Current", "No impact"].includes(item.status) && item.note.trim();
    });
    const report = [
      "# Documentation review",
      complete && reviewAreas.length
        ? "Decisions recorded. Confirm the candidate before signing off."
        : "Draft — check for missing evidence, unresolved edits or an empty comparison.",
      base + " → " + head,
      unmatched + " paths outside the automatic topic map.",
      ...reviewAreas.map(({ name, ids, files }, i) => {
        const { status, note } = decision(i);
        return (
          "## " +
          name +
          " — " +
          status +
          "\n\n" +
          (note || "No evidence recorded.") +
          "\n\n" +
          (ids.length
            ? ids.map((id) => "- " + pageById(id).source)
            : files.map((f) => "- " + JSON.stringify(f))
          ).join("\n")
        );
      }),
    ].join("\n\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([report], { type: "text/markdown" }));
    a.download = "documentation-review-" + head.slice(0, 8) + ".md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
}

const matchesQuery = (text, q) =>
  q
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every((word) => text.toLowerCase().includes(word));
const index = directory.map((p) => {
  const div = document.createElement("div");
  div.innerHTML = p.html || "";
  return {
    ...p,
    text: [
      sections[sectionFor(p)].title,
      p.group,
      p.title,
      div.textContent,
    ].join(" "),
  };
});
function excerpt(p, q) {
  if (!q) return "";
  const text = p.text.replace(/\s+/g, " ");
  const first = q.toLowerCase().split(/\s+/)[0];
  const at = text.toLowerCase().indexOf(first);
  const start = Math.max(0, at - 38);
  return `<small>${start ? "…" : ""}${escapeText(text.slice(start, start + 130))}${text.length > start + 130 ? "…" : ""}</small>`;
}
function results() {
  const q = query.value.trim();
  const scope = $("#scope").value;
  const hits = index
    .filter(
      (p) => (!scope || sectionFor(p) === scope) && matchesQuery(p.text, q),
    )
    .sort(
      (a, b) =>
        Number(matchesQuery(b.title, q)) - Number(matchesQuery(a.title, q)),
    );
  const ops =
    q && (!scope || scope === "developer")
      ? operations
          .filter((op) => matchesQuery(Object.values(op).join(" "), q))
          .slice(0, 6)
      : [];
  $("#results").innerHTML =
    hits
      .map(
        (p) =>
          `<a href="#${p.id}"><small>${sections[sectionFor(p)].title} · ${p.group}</small>${escapeText(p.title)}${excerpt(p, q)}</a>`,
      )
      .join("") +
      ops
        .map(
          (op) =>
            `<a href="#api?filter=${encodeURIComponent(op.method + " " + op.path)}"><small>Developer Docs · API · ${escapeText(op.summary)}</small>${op.method} ${escapeText(op.path)}</a>`,
        )
        .join("") ||
    "<p>No matches. Try a different section or search for gravity, YAN or brews.</p>";
}
$("#scope").innerHTML =
  '<option value="">All sections</option>' +
  Object.entries(sections)
    .map(([key, section]) => `<option value="${key}">${section.title}</option>`)
    .join("");
$("#scope").onchange = results;
function search() {
  $("#scope").value = "";
  query.value = "";
  results();
  dialog.showModal();
  query.focus();
}
$("#search").onclick = search;
$("#close").onclick = () => dialog.close();
query.oninput = results;
query.onkeydown = (e) => {
  const first = $("#results a");
  if (e.key === "Enter") first?.click();
  if (e.key === "ArrowDown") {
    e.preventDefault();
    first?.focus();
  }
};
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("#rail").classList.contains("open")) {
    menu(false);
    $("#menu").focus();
  }
  if (dialog.open || e.target.matches("input")) return;
  if (e.key === "/" || ((e.metaKey || e.ctrlKey) && e.key === "k")) {
    e.preventDefault();
    search();
  }
});
function render() {
  const [route, params] = location.hash.slice(1).split("?");
  const [requested, anchor] = route.split("/");
  const id = requested === "review" && !head ? "verification" : requested;
  const p = pageById(id);
  const reviewing = id === "review";
  const key = p ? sectionFor(p) : Object.hasOwn(sections, id) ? id : "home";
  navigation(key);
  document.title = (p?.title || sections[key].title) + " · MeadTools Docs";
  content.innerHTML = reviewing ? review() : p ? article(p) : home(key);
  if ($("#find")) $("#find").onclick = search;
  if (reviewing) setupReview();
  if (id === "api") {
    $("#filter").value = new URLSearchParams(params).get("filter") || "";
    $("#filter").oninput = filterOperations;
    filterOperations();
  }
  document.querySelectorAll("#rail a").forEach((a) => {
    if (a.hash === "#" + (p?.id || key)) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  menu(false);
  content.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  if (anchor) document.getElementById(route)?.scrollIntoView();
  const selected = $("#rail [aria-current]");
  if (selected) $("#rail").scrollTop = Math.max(0, selected.offsetTop - 180);
}
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  if (a.classList.contains("skip")) {
    e.preventDefault();
    content.focus();
    return;
  }
  if (dialog.open) dialog.close();
  if (a.hash === location.hash) render();
});
window.onhashchange = render;
render();
