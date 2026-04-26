/* ============================================================
   Code Crawler – Frontend Application
   ============================================================ */

const API_BASE = "http://localhost:8000";

// ─── State ────────────────────────────────────────────────────────────────────
const state = {
  mode: "forward",          // forward | backward | custom
  selectedNodes: new Map(), // id → { id, label, type, code_text }
  activeNodeId: null,
  cy: null,
  entityCache: new Map(),   // id -> entity
};

// ─── DOM refs ─────────────────────────────────────────────────────────────────
const $ = (sel) => document.querySelector(sel);

const elStatus     = $("#status-text");
const elStatusBar  = $("#status-bar");
const elParsePath  = $("#path-input");
const elParseLang  = $("#lang-select");
const elBtnParse   = $("#btn-parse");
const elBtnLoadDirectories = $("#btn-load-directories");
const elBtnRefresh = $("#btn-refresh");
const elModeBtns   = document.querySelectorAll(".mode-btn");
const elIncludeDirectories = $("#include-directories");
const elExcludeInput = $("#exclude-input");

const elRightPanel  = $("#right-panel");
const elDetailName  = $("#detail-name");
const elDetailBadge = $("#detail-badge");
const elDetailFile  = $("#detail-file");
const elCodeBlock   = $("#code-block");
const elRelatedCodeSection = $("#related-code-section");
const elRelatedCodeTitle   = $("#related-code-title");
const elRelatedCodeList    = $("#related-code-list");
const elBtnAddSel   = $("#btn-add-selection");
const elBtnClose    = $("#btn-close-detail");
const elBtnExport   = $("#btn-export");
const elBtnClearSel = $("#btn-clear-sel");
const elSelectedList= $("#selected-list");

const elTooltip    = $("#tooltip");
const elToast      = $("#toast");

const elBtnFit     = $("#btn-fit");
const elBtnZoomIn  = $("#btn-zoom-in");
const elBtnZoomOut = $("#btn-zoom-out");

// Register optional Cytoscape extensions loaded from script tags.
if (window.cytoscapeCoseBilkent) {
  cytoscape.use(window.cytoscapeCoseBilkent);
}

// ─── Utility: Status ──────────────────────────────────────────────────────────
function setStatus(msg, kind = "info") {
  elStatusBar.innerHTML = "";
  if (kind === "loading") {
    const spinner = document.createElement("div");
    spinner.className = "spinner";
    elStatusBar.appendChild(spinner);
  }
  const span = document.createElement("span");
  span.className = `status-${kind === "loading" ? "info" : kind}`;
  span.textContent = msg;
  elStatusBar.appendChild(span);
}

// ─── Utility: Toast ───────────────────────────────────────────────────────────
let _toastTimer = null;
function showToast(msg, kind = "ok") {
  elToast.textContent = msg;
  elToast.className = `show toast-${kind}`;
  if (_toastTimer) clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { elToast.className = ""; }, 2800);
}

// ─── Utility: Tooltip ─────────────────────────────────────────────────────────
function showTooltip(html, x, y) {
  elTooltip.innerHTML = html;
  elTooltip.style.display = "block";
  elTooltip.style.left = (x + 14) + "px";
  elTooltip.style.top  = (y + 14) + "px";
}
function hideTooltip() { elTooltip.style.display = "none"; }

// ─── Cytoscape stylesheet ─────────────────────────────────────────────────────
function getCyStylesheet() {
  return [
    {
      selector: "node",
      style: {
        "label": "data(label)",
        "font-size": "22px",
        "font-weight": "600",
        "font-family": "'Inter', sans-serif",
        "color": "#e2e6ff",
        "text-valign": "center",
        "text-halign": "center",
        "text-wrap": "wrap",
        "text-max-width": "192px",
        "text-outline-width": 2,
        "text-outline-color": "#1a1f34",
        "width": 184,
        "height": 68,
        "border-width": 2,
        "border-color": "#2e334d",
        "background-color": "#22263a",
        "transition-property": "background-color, border-color, width, height",
        "transition-duration": "0.15s",
      },
    },
    {
      selector: "node[type='function']",
      style: {
        "shape": "ellipse",
        "border-color": "#56cfb2",
        "background-color": "rgba(86,207,178,0.12)",
        "color": "#56cfb2",
      },
    },
    {
      selector: "node[type='class']",
      style: {
        "shape": "rectangle",
        "border-color": "#6c9eff",
        "background-color": "rgba(108,158,255,0.12)",
        "color": "#6c9eff",
      },
    },
    {
      selector: "node[type='interface']",
      style: {
        "shape": "diamond",
        "border-color": "#ffb347",
        "background-color": "rgba(255,179,71,0.12)",
        "color": "#ffb347",
        "width": 116,
        "height": 116,
      },
    },
    // Highlighted (traversal result)
    {
      selector: "node.highlighted",
      style: {
        "border-width": 3,
        "border-color": "#6c63ff",
        "background-color": "rgba(108,99,255,0.25)",
      },
    },
    // Dimmed
    {
      selector: "node.dimmed",
      style: {
        "opacity": 0.2,
      },
    },
    // Selected (multi-select export)
    {
      selector: "node.selected-export",
      style: {
        "border-width": 3,
        "border-color": "#00d4ff",
      },
    },
    // Active (clicked)
    {
      selector: "node.active-node",
      style: {
        "border-width": 4,
        "border-color": "#ffffff",
      },
    },
    // Cluster / compound parent
    {
      selector: ":parent",
      style: {
        "background-color": "rgba(46,51,77,0.4)",
        "border-color": "#3a3f5c",
        "border-width": 1,
        "label": "data(label)",
        "text-valign": "top",
        "text-halign": "center",
        "font-size": "20px",
        "font-weight": "600",
        "color": "#7a80a8",
        "padding": "12px",
      },
    },
    // Edges
    {
      selector: "edge",
      style: {
        "curve-style": "bezier",
        "width": 3.2,
        "line-color": "#5c648d",
        "target-arrow-color": "#5c648d",
        "target-arrow-shape": "triangle",
        "arrow-scale": 1.7,
        "opacity": 0.85,
        "label": "data(type)",
        "font-size": "16px",
        "font-weight": "600",
        "text-rotation": "autorotate",
        "text-margin-y": -12,
        "color": "#c8cff9",
        "text-background-opacity": 1,
        "text-background-color": "#1a1f34",
        "text-background-padding": "4px",
      },
    },
    {
      selector: "edge[type='calls']",
      style: {
        "line-color": "#a78bfa",
        "target-arrow-color": "#a78bfa",
      },
    },
    {
      selector: "edge[type='inherits']",
      style: {
        "line-color": "#34d399",
        "target-arrow-color": "#34d399",
        "line-style": "dashed",
      },
    },
    {
      selector: "edge[type='implements']",
      style: {
        "line-color": "#fbbf24",
        "target-arrow-color": "#fbbf24",
        "line-style": "dotted",
      },
    },
    {
      selector: "edge.highlighted",
      style: {
        "width": 2.5,
        "opacity": 1,
        "z-index": 10,
      },
    },
    {
      selector: "edge.dimmed",
      style: { "opacity": 0.05 },
    },
  ];
}

// ─── Build Cytoscape instance ─────────────────────────────────────────────────
function buildCytoscape(graphData) {
  if (state.cy) {
    state.cy.destroy();
    state.cy = null;
  }

  // Group nodes by file (compound graph)
  const fileGroups = {};
  graphData.nodes.forEach((n) => {
    const key = n.file || "__unknown__";
    if (!fileGroups[key]) fileGroups[key] = [];
    fileGroups[key].push(n.id);
  });

  const elements = [];

  // Create compound parent nodes (one per file)
  const fileIds = Object.keys(fileGroups);
  fileIds.forEach((file, idx) => {
    const shortName = file.replace(/\\/g, "/").split("/").pop();
    elements.push({
      group: "nodes",
      data: { id: `file__${idx}`, label: shortName, isCluster: true },
    });
  });

  const fileToCluster = {};
  fileIds.forEach((file, idx) => { fileToCluster[file] = `file__${idx}`; });

  // Entity nodes (children of cluster)
  graphData.nodes.forEach((n) => {
    const clusterId = fileToCluster[n.file || "__unknown__"];
    elements.push({
      group: "nodes",
      data: {
        id: n.id,
        label: n.label,
        type: n.type,
        file: n.file,
        language: n.language,
        parent: clusterId,
      },
    });
  });

  // Edges
  graphData.edges.forEach((e) => {
    elements.push({
      group: "edges",
      data: {
        id: `e_${e.id}`,
        source: e.source,
        target: e.target,
        type: e.type,
      },
    });
  });

  const layoutName = (window.cytoscapeCoseBilkent ? "cose-bilkent" : "cose");

  const cy = cytoscape({
    container: document.getElementById("cy"),
    elements,
    style: getCyStylesheet(),
    layout: {
      name: layoutName,
      animate: true,
      animationDuration: 600,
      randomize: false,
      nodeDimensionsIncludeLabels: true,
      idealEdgeLength: 88,
      edgeElasticity: 0.2,
      nodeRepulsion: 4400,
      gravity: 1.0,
      nestingFactor: 0.8,
      componentSpacing: 56,
      fit: true,
      padding: 28,
      numIter: 1600,
    },
    wheelSensitivity: 0.3,
    minZoom: 0.05,
    maxZoom: 5,
  });

  state.cy = cy;
  attachCyEvents(cy);
}

// ─── Cytoscape event handlers ─────────────────────────────────────────────────
function attachCyEvents(cy) {
  // Click on node
  cy.on("tap", "node", function (evt) {
    const node = evt.target;
    if (node.data("isCluster")) return;

    const isCtrl = evt.originalEvent && (evt.originalEvent.ctrlKey || evt.originalEvent.metaKey);

    if (state.mode === "custom" && isCtrl) {
      toggleExportSelection(node);
      return;
    }

    selectNode(node);
  });

  // Click on background → clear highlights
  cy.on("tap", function (evt) {
    if (evt.target === cy) {
      clearHighlights();
      closeDetailPanel();
    }
  });

  // Hover tooltip
  cy.on("mouseover", "node", function (evt) {
    const node = evt.target;
    if (node.data("isCluster")) return;
    const pos = evt.renderedPosition || { x: 0, y: 0 };
    const containerRect = document.getElementById("cy").getBoundingClientRect();
    showTooltip(
      `<strong>${escHtml(node.data("label"))}</strong><br>
       Type: ${node.data("type")}<br>
       File: ${escHtml((node.data("file") || "").replace(/\\/g, "/").split("/").pop())}`,
      containerRect.left + pos.x,
      containerRect.top + pos.y
    );
  });

  cy.on("mouseout", "node", () => hideTooltip());
  cy.on("drag", () => hideTooltip());
}

// ─── Node selection ───────────────────────────────────────────────────────────
async function selectNode(node) {
  const id = node.id();
  state.activeNodeId = id;
  elBtnExport.disabled = true;

  // Remove previous active
  state.cy.nodes().removeClass("active-node");
  node.addClass("active-node");

  // Highlight traversal
  applyTraversalHighlight(node);

  try {
    // Fetch selected and related node details for the right panel
    await loadEntityDetail(id, node.data("label"), node.data("type"), node.data("file"));
    await loadRelatedCodeBlocks(node);
  } finally {
    elBtnExport.disabled = false;
  }
}

function applyTraversalHighlight(node) {
  const cy = state.cy;
  cy.elements().removeClass("highlighted dimmed");

  if (state.mode === "forward") {
    const traversed = traverseDirected(node, "forward");
    const highlighted = traversed.union(node);
    const rest = cy.elements().not(highlighted);
    highlighted.addClass("highlighted");
    rest.addClass("dimmed");
  } else if (state.mode === "backward") {
    const traversed = traverseDirected(node, "backward");
    const highlighted = traversed.union(node);
    const rest = cy.elements().not(highlighted);
    highlighted.addClass("highlighted");
    rest.addClass("dimmed");
  }
  // "custom" mode: no auto-highlight (Ctrl+click adds to export set)
}

function traverseDirected(startNode, direction) {
  if (!state.cy) return startNode.collection();

  const cy = state.cy;
  const visitedNodeIds = new Set([startNode.id()]);
  const queue = [startNode];
  let collected = cy.collection();

  while (queue.length > 0) {
    const current = queue.shift();
    const edges = direction === "forward" ? current.outgoers("edge") : current.incomers("edge");
    collected = collected.union(edges);

    edges.forEach((edge) => {
      const nextNode = direction === "forward" ? edge.target() : edge.source();
      if (!nextNode || nextNode.length === 0) return;
      const nextId = nextNode.id();
      if (visitedNodeIds.has(nextId)) return;
      visitedNodeIds.add(nextId);
      collected = collected.union(nextNode);
      queue.push(nextNode);
    });
  }

  return collected;
}

function clearHighlights(resetActiveNode = true) {
  if (!state.cy) return;
  state.cy.elements().removeClass("highlighted dimmed active-node");
  if (resetActiveNode) state.activeNodeId = null;
}

// ─── Entity detail panel ──────────────────────────────────────────────────────
async function loadEntityDetail(id, label, type, file) {
  elRightPanel.classList.remove("hidden");
  elDetailName.textContent = label;
  elDetailFile.textContent = (file || "").replace(/\\/g, "/");
  setDetailBadge(type);
  elCodeBlock.textContent = "Loading…";

  try {
    const entity = await fetchEntityById(id);
    elCodeBlock.textContent = entity.code_text || "(no code)";
  } catch (err) {
    elCodeBlock.textContent = `Failed to load: ${err.message}`;
  }
}

async function fetchEntityById(id) {
  const key = String(id);
  if (state.entityCache.has(key)) return state.entityCache.get(key);
  const res = await fetch(`${API_BASE}/entity/${id}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const entity = await res.json();
  state.entityCache.set(key, entity);
  return entity;
}

function getRelatedNodesForMode(selectedNode) {
  if (!state.cy || !selectedNode || state.mode === "custom") {
    return [];
  }
  const traversed = traverseDirected(selectedNode, state.mode)
    .nodes()
    .filter((n) => !n.data("isCluster") && n.id() !== selectedNode.id());
  return traversed.toArray();
}

async function loadRelatedCodeBlocks(selectedNode) {
  const relatedNodes = getRelatedNodesForMode(selectedNode);
  if (relatedNodes.length === 0) {
    elRelatedCodeSection.classList.add("hidden");
    elRelatedCodeList.innerHTML = "";
    return;
  }

  const modeLabel = state.mode === "forward" ? "Forward Related Nodes" : "Backward Related Nodes";
  elRelatedCodeTitle.textContent = `${modeLabel} (${relatedNodes.length})`;
  elRelatedCodeSection.classList.remove("hidden");
  elRelatedCodeList.innerHTML = "";

  const sortedNodes = relatedNodes.sort((a, b) => {
    const an = String(a.data("label") || "").toLowerCase();
    const bn = String(b.data("label") || "").toLowerCase();
    return an.localeCompare(bn);
  });

  for (let i = 0; i < sortedNodes.length; i += 1) {
    const n = sortedNodes[i];
    const details = document.createElement("details");
    details.className = "related-code-item";
    if (i < 2) details.open = true;

    const summary = document.createElement("summary");
    const name = document.createElement("span");
    name.textContent = n.data("label");
    const meta = document.createElement("span");
    meta.className = "related-code-meta";
    meta.textContent = n.data("type") || "node";
    summary.appendChild(name);
    summary.appendChild(meta);
    details.appendChild(summary);

    const pre = document.createElement("pre");
    pre.className = "related-code-pre";
    pre.textContent = "Loading…";
    details.appendChild(pre);
    elRelatedCodeList.appendChild(details);

    try {
      const entity = await fetchEntityById(n.id());
      pre.textContent = entity.code_text || "(no code)";
    } catch (err) {
      pre.textContent = `Failed to load: ${err.message}`;
    }
  }
}

function setDetailBadge(type) {
  elDetailBadge.textContent = type || "—";
  elDetailBadge.className = "type-badge";
  if (type === "function") elDetailBadge.classList.add("badge-function");
  else if (type === "class") elDetailBadge.classList.add("badge-class");
  else if (type === "interface") elDetailBadge.classList.add("badge-interface");
}

function closeDetailPanel() {
  elRightPanel.classList.add("hidden");
  state.activeNodeId = null;
  elRelatedCodeSection.classList.add("hidden");
  elRelatedCodeList.innerHTML = "";
}

// ─── Export selection ─────────────────────────────────────────────────────────
function toggleExportSelection(node) {
  const id = node.id();
  if (state.selectedNodes.has(id)) {
    state.selectedNodes.delete(id);
    node.removeClass("selected-export");
  } else {
    state.selectedNodes.set(id, {
      id,
      label: node.data("label"),
      type: node.data("type"),
    });
    node.addClass("selected-export");
  }
  renderSelectedList();
}

function removeFromSelection(id) {
  state.selectedNodes.delete(id);
  if (state.cy) {
    const node = state.cy.getElementById(id);
    if (node) node.removeClass("selected-export");
  }
  renderSelectedList();
}

function renderSelectedList() {
  elSelectedList.innerHTML = "";
  state.selectedNodes.forEach((item, id) => {
    const chip = document.createElement("div");
    chip.className = "selected-chip";
    chip.innerHTML = `
      <span title="${escHtml(item.label)}">${escHtml(item.label)}</span>
      <button onclick="removeFromSelection('${id}')" title="Remove">✕</button>
    `;
    elSelectedList.appendChild(chip);
  });
}

async function exportSelected() {
  const exportTargets = buildExportTargets();
  if (exportTargets.length === 0) {
    showToast("No nodes selected or highlighted for export.", "err");
    return;
  }

  const sections = [];
  for (const item of exportTargets) {
    const id = item.id;
    try {
      const res = await fetch(`${API_BASE}/entity/${id}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const entity = await res.json();
      sections.push(`## ${entity.name} (${entity.type})\n\`\`\`${entity.language}\n${entity.code_text}\n\`\`\``);
    } catch {
      sections.push(`## ${item.label}\n(failed to load code)`);
    }
  }

  const output = sections.join("\n\n---\n\n");
  await copyToClipboard(output);
  showToast(`Exported ${sections.length} code block(s) to clipboard.`, "ok");
}

function buildExportTargets() {
  const byId = new Map();

  // Manual selection (Custom mode and Add to Export flow)
  state.selectedNodes.forEach((item, id) => {
    byId.set(id, { id, label: item.label, type: item.type });
  });

  // If traversal mode is active, include all currently highlighted related nodes.
  if (state.cy && state.activeNodeId && state.mode !== "custom") {
    const related = state.cy.nodes(".highlighted").filter((n) => !n.data("isCluster"));
    related.forEach((n) => {
      const id = n.id();
      if (!byId.has(id)) {
        byId.set(id, { id, label: n.data("label"), type: n.data("type") });
      }
    });

    const active = state.cy.getElementById(state.activeNodeId);
    if (active && active.length > 0 && !active.data("isCluster")) {
      const id = active.id();
      if (!byId.has(id)) {
        byId.set(id, { id, label: active.data("label"), type: active.data("type") });
      }
    }
  }

  return Array.from(byId.values());
}

async function copyToClipboard(text) {
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(text);
  } else {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }
}

// ─── Add active entity to export set ─────────────────────────────────────────
elBtnAddSel.addEventListener("click", () => {
  if (!state.activeNodeId || !state.cy) { showToast("No node selected.", "err"); return; }
  const node = state.cy.getElementById(state.activeNodeId);
  if (node.length === 0) return;
  state.selectedNodes.set(state.activeNodeId, {
    id: state.activeNodeId,
    label: node.data("label"),
    type: node.data("type"),
  });
  node.addClass("selected-export");
  renderSelectedList();
  showToast(`Added "${node.data("label")}" to export.`, "ok");
});

// ─── Parse ────────────────────────────────────────────────────────────────────
async function parseCodebase() {
  const path = elParsePath.value.trim();
  const language = elParseLang.value;
  const includeDirectories = getSelectedIncludeDirectories();
  const excludeDirectories = getExcludeDirectoryNames();

  if (!path) { showToast("Please enter a directory path.", "err"); return; }

  setStatus("Parsing… this may take a moment.", "loading");
  elBtnParse.disabled = true;

  try {
    const res = await fetch(`${API_BASE}/parse`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        path,
        language,
        include_directories: includeDirectories,
        exclude_directories: excludeDirectories,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Parse failed");

    const { summary } = data;
    setStatus(
      `Parsed: ${summary.entities_stored} entities, ${summary.relationships_stored} relationships.`,
      "ok"
    );
    await loadGraph();
  } catch (err) {
    setStatus(`Error: ${err.message}`, "err");
    showToast(err.message, "err");
  } finally {
    elBtnParse.disabled = false;
  }
}

async function loadDirectories() {
  const path = elParsePath.value.trim();
  if (!path) { showToast("Please enter a directory path first.", "err"); return; }

  elBtnLoadDirectories.disabled = true;
  elIncludeDirectories.innerHTML = `<div style="color:var(--text-dim);">Loading directories…</div>`;

  try {
    const res = await fetch(`${API_BASE}/directories?path=${encodeURIComponent(path)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Failed to load directories");
    renderIncludeDirectoryOptions(data.directories || []);
    showToast(`Loaded ${data.directories.length} directories.`, "ok");
  } catch (err) {
    elIncludeDirectories.innerHTML = `<div style="color:#ff8b8b;">${escHtml(err.message)}</div>`;
    showToast(err.message, "err");
  } finally {
    elBtnLoadDirectories.disabled = false;
  }
}

function renderIncludeDirectoryOptions(directories) {
  if (!directories.length) {
    elIncludeDirectories.innerHTML = `<div style="color:var(--text-dim);">No subdirectories found.</div>`;
    return;
  }

  elIncludeDirectories.innerHTML = "";
  const tree = buildDirectoryTree(directories);
  const treeRoot = document.createElement("div");
  treeRoot.style.display = "flex";
  treeRoot.style.flexDirection = "column";
  treeRoot.style.gap = "6px";

  Object.keys(tree).sort().forEach((name, idx) => {
    treeRoot.appendChild(renderDirectoryNode(tree[name], name, 0, `dir-root-${idx}`));
  });

  elIncludeDirectories.appendChild(treeRoot);
}

function buildDirectoryTree(directories) {
  const root = {};
  directories.forEach((dirPath) => {
    const parts = dirPath.split("/").filter(Boolean);
    let current = root;
    let fullPath = "";
    parts.forEach((part) => {
      fullPath = fullPath ? `${fullPath}/${part}` : part;
      if (!current[part]) {
        current[part] = { __path: fullPath, __children: {} };
      }
      current = current[part].__children;
    });
  });
  return root;
}

function renderDirectoryNode(node, folderName, level, idSeed) {
  const hasChildren = Object.keys(node.__children).length > 0;
  const wrapper = document.createElement(hasChildren ? "details" : "div");
  wrapper.style.marginLeft = `${level * 12}px`;
  wrapper.style.borderLeft = level > 0 ? "1px solid rgba(255,255,255,0.08)" : "none";
  wrapper.style.paddingLeft = level > 0 ? "8px" : "0";

  const row = document.createElement("div");
  row.style.display = "flex";
  row.style.alignItems = "center";
  row.style.gap = "8px";
  row.style.minHeight = "24px";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.className = "include-dir-checkbox";
  checkbox.id = `include-${idSeed}`;
  checkbox.value = node.__path;

  const label = document.createElement("label");
  label.setAttribute("for", checkbox.id);
  label.textContent = folderName;
  label.title = node.__path;
  label.style.cursor = "pointer";

  row.appendChild(checkbox);
  row.appendChild(label);

  if (!hasChildren) {
    wrapper.appendChild(row);
    return wrapper;
  }

  const summary = document.createElement("summary");
  summary.style.listStyle = "auto";
  summary.style.cursor = "pointer";
  summary.appendChild(row);
  wrapper.appendChild(summary);

  const children = document.createElement("div");
  children.style.display = "flex";
  children.style.flexDirection = "column";
  children.style.gap = "4px";
  children.style.marginTop = "4px";

  Object.keys(node.__children).sort().forEach((childName, idx) => {
    children.appendChild(
      renderDirectoryNode(node.__children[childName], childName, level + 1, `${idSeed}-${idx}`)
    );
  });
  wrapper.appendChild(children);

  checkbox.addEventListener("change", () => {
    const childCheckboxes = children.querySelectorAll(".include-dir-checkbox");
    childCheckboxes.forEach((cb) => { cb.checked = checkbox.checked; });
  });

  return wrapper;
}

function getSelectedIncludeDirectories() {
  return Array.from(document.querySelectorAll(".include-dir-checkbox:checked"))
    .map((el) => el.value.trim())
    .filter(Boolean);
}

function getExcludeDirectoryNames() {
  return (elExcludeInput.value || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

// ─── Load graph ───────────────────────────────────────────────────────────────
async function loadGraph() {
  setStatus("Loading graph…", "loading");
  try {
    const res = await fetch(`${API_BASE}/graph`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const graphData = await res.json();

    if (graphData.nodes.length === 0) {
      setStatus("No entities found. Parse a codebase first.", "info");
      return;
    }

    buildCytoscape(graphData);
    setStatus(`Graph loaded: ${graphData.nodes.length} nodes, ${graphData.edges.length} edges.`, "ok");
  } catch (err) {
    setStatus(`Graph load failed: ${err.message}`, "err");
  }
}

// ─── Mode switching ───────────────────────────────────────────────────────────
elModeBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    elModeBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.mode = btn.dataset.mode;
    clearHighlights(false);
    // Re-apply highlight if a node was active
    if (state.activeNodeId && state.cy) {
      const node = state.cy.getElementById(state.activeNodeId);
      if (node.length > 0) {
        applyTraversalHighlight(node);
        loadRelatedCodeBlocks(node);
      }
    }
  });
});

// ─── Button bindings ──────────────────────────────────────────────────────────
elBtnParse.addEventListener("click", parseCodebase);
elBtnLoadDirectories.addEventListener("click", loadDirectories);
elBtnRefresh.addEventListener("click", loadGraph);
elBtnClose.addEventListener("click", () => { closeDetailPanel(); clearHighlights(); });
elBtnExport.addEventListener("click", exportSelected);
elBtnClearSel.addEventListener("click", () => {
  state.selectedNodes.clear();
  if (state.cy) state.cy.nodes().removeClass("selected-export");
  renderSelectedList();
});

elBtnFit.addEventListener("click", () => { if (state.cy) state.cy.fit(undefined, 40); });
elBtnZoomIn.addEventListener("click", () => { if (state.cy) state.cy.zoom({ level: state.cy.zoom() * 1.3, renderedPosition: { x: state.cy.width() / 2, y: state.cy.height() / 2 } }); });
elBtnZoomOut.addEventListener("click", () => { if (state.cy) state.cy.zoom({ level: state.cy.zoom() / 1.3, renderedPosition: { x: state.cy.width() / 2, y: state.cy.height() / 2 } }); });

// Enter key on path input triggers parse
elParsePath.addEventListener("keydown", (e) => { if (e.key === "Enter") parseCodebase(); });

// ─── Helpers ──────────────────────────────────────────────────────────────────
function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ─── Init ─────────────────────────────────────────────────────────────────────
(async () => {
  // Try to load an existing graph on startup
  await loadGraph();
})();
