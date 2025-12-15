(() => {
  const STORAGE_KEY = "jobAutofill.state.v1";
  const DEFAULT_HOTKEY = "Alt+Shift+F";
  const PANEL_HOTKEY = "Alt+A";

  const DEFAULT_PRESETS = [
    {
      id: "james-potter",
      label: "James Potter",
      hotkey: DEFAULT_HOTKEY,
      fields: {
        fullName: "James Potter",
        firstName: "James",
        lastName: "Potter",
        email: "james.potter@example.com",
        phone: "+1 (555) 240-6620",
        linkedin: "https://www.linkedin.com/in/jamespotter",
        github: "https://github.com/jamespotter",
        website: "https://jamespotter.dev",
        city: "Remote",
        state: "CA",
        country: "USA",
        postalCode: "94105",
        currentRole: "Senior Support Engineer",
        about:
          "Support engineer focused on data platforms, incident response, and customer success. Strong with SQL, Postgres, shell, and API debugging.",
        coverLetter:
          "Hello! I'm interested in the Senior Support Engineer role. I bring 6+ years supporting data products, resolving complex customer issues, and collaborating closely with engineering to improve reliability and documentation. I'd love to help your customers succeed.",
        availability: "2 weeks notice",
        salary: "Open to discuss",
      },
    },
    {
      id: "david-john",
      label: "David John",
      hotkey: DEFAULT_HOTKEY,
      fields: {
        fullName: "David John",
        firstName: "David",
        lastName: "John",
        email: "david.john@example.com",
        phone: "+1 (555) 488-1122",
        linkedin: "https://www.linkedin.com/in/davidjohn",
        github: "https://github.com/davidjohn",
        website: "https://davidjohn.dev",
        city: "Austin",
        state: "TX",
        country: "USA",
        postalCode: "73301",
        currentRole: "Customer Success Engineer",
        about:
          "Customer success engineer with a background in SaaS integrations, observability tooling, and post-sales enablement. Fluent in Python, SQL, and API triage.",
        coverLetter:
          "Hi! I'm applying for the Support/Success Engineer role. I partner closely with customers to diagnose issues, write playbooks, and escalate product improvements. I enjoy translating technical details into clear guidance and ensuring deployments stick.",
        availability: "Immediate",
        salary: "Open",
      },
    },
    {
      id: "minimal",
      label: "Minimal Contact Only",
      hotkey: DEFAULT_HOTKEY,
      fields: {
        fullName: "Taylor Brooks",
        email: "taylor.brooks@example.com",
        phone: "+1 (555) 987-1200",
        linkedin: "https://www.linkedin.com/in/taylorbrooks",
        github: "https://github.com/taylorbrooks",
        website: "https://taylorbrooks.dev",
      },
    },
  ];

  const cssEscape =
    (typeof CSS !== "undefined" && CSS.escape) ||
    ((val) => val.replace(/([ #;?%&,.+*~':"!^$[\]()=>|/@])/g, "\\$1"));

  function normalizeKey(str) {
    return (str || "").toString().toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  function valueAliases(value) {
    const v = (value || "").trim().toLowerCase();
    const aliases = [value];
    if (!v) return aliases;
    if (["usa", "us", "u.s.", "u.s.a", "united states"].includes(v)) {
      aliases.push("United States", "United States of America", "US", "USA", "U.S.", "U.S.A", "America");
    }
    if (["uk", "u.k.", "united kingdom", "great britain"].includes(v)) {
      aliases.push("United Kingdom", "UK", "U.K.", "Great Britain", "Britain", "England");
    }
    return aliases;
  }

  let state = {
    presets: DEFAULT_PRESETS,
    selectedPresetId: DEFAULT_PRESETS[0].id,
    hotkey: DEFAULT_HOTKEY,
    llm: {
      enabled: false,
      apiKey: "",
      model: "gpt-3.5-turbo-0125",
      maxTokens: 220,
    },
  };

  let ui;
  let fieldContainer;
  let presetSelect;
  let presetLabelInput;
  let toastEl;
  let hotkeyInput;
  let hotkeyLabelEl;
  let llmEnableInput;
  let llmKeyInput;
  let llmModelInput;
  let panelOpen = false;
  let initialized = false;
  const llmCache = new Map();

  function parseHotkey(pattern) {
    const parts = (pattern || "")
      .toLowerCase()
      .split("+")
      .map((p) => p.trim())
      .filter(Boolean);
    const result = { alt: false, ctrl: false, shift: false, meta: false, key: null };
    for (const part of parts) {
      if (part === "alt") result.alt = true;
      else if (part === "ctrl" || part === "control") result.ctrl = true;
      else if (part === "shift") result.shift = true;
      else if (part === "meta" || part === "cmd" || part === "command") result.meta = true;
      else result.key = part;
    }
    return result;
  }

  function matchesHotkey(event, pattern) {
    if (!pattern) return false;
    const hk = parseHotkey(pattern);
    if (!hk.key) return false;
    const eventKey = (event.key || "").toLowerCase();
    const codeKey = (event.code || "").replace("Key", "").toLowerCase();
    const keyMatch = eventKey === hk.key || codeKey === hk.key;
    return (
      keyMatch &&
      !!event.altKey === hk.alt &&
      !!event.ctrlKey === hk.ctrl &&
      !!event.shiftKey === hk.shift &&
      !!event.metaKey === hk.meta
    );
  }

  async function loadState() {
    try {
      if (chrome?.storage?.local) {
        const data = await chrome.storage.local.get(STORAGE_KEY);
        if (data && data[STORAGE_KEY]) {
          state = { ...state, ...data[STORAGE_KEY] };
          return;
        }
      }
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        state = { ...state, ...JSON.parse(raw) };
      }
    } catch (err) {
      console.warn("Job Bid Autofill: unable to load saved state", err);
    }
  }

  async function saveState(partial = {}) {
    state = { ...state, ...partial };
    try {
      if (chrome?.storage?.local) {
        await chrome.storage.local.set({ [STORAGE_KEY]: state });
      } else {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      }
    } catch (err) {
      console.warn("Job Bid Autofill: unable to save state", err);
    }
  }

  function getActivePreset() {
    return state.presets.find((p) => p.id === state.selectedPresetId) || state.presets[0];
  }

  function findLabelText(el) {
    if (!el || !(el instanceof HTMLElement)) return "";
    if (el.id) {
      const labelFor = document.querySelector(`label[for="${cssEscape(el.id)}"]`);
      if (labelFor?.innerText) return labelFor.innerText.trim();
    }
    const closestLabel = el.closest("label");
    if (closestLabel?.innerText) return closestLabel.innerText.trim();
    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy) {
      return labelledBy
        .split(" ")
        .map((id) => document.getElementById(id)?.innerText?.trim())
        .filter(Boolean)
        .join(" ");
    }
    return "";
  }

  function isQuestionLike(labels) {
    const combined = labels.join(" ").toLowerCase();
    if (!combined) return false;
    const keywords = [
      "describe",
      "tell us",
      "tell me",
      "introduce",
      "about yourself",
      "why",
      "how",
      "what",
      "please",
      "summary",
      "cover letter",
      "motivation",
      "statement",
      "explain",
    ];
    return combined.includes("?") || keywords.some((k) => combined.includes(k));
  }

  function getQuestionText(fieldMeta) {
    return fieldMeta.labels.join(" ").trim() || "Write a short professional blurb about yourself.";
  }

  function getCandidateFields() {
    const selector =
      "input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=file]), textarea, select, [contenteditable='true'], [role='textbox'], [role='combobox'], [role='listbox'], [aria-haspopup='listbox']";
    const nodes = Array.from(document.querySelectorAll(selector)).filter((el) => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.closest("#job-autofill-root")) return false;
      const rect = el.getBoundingClientRect();
      const isVisible = rect.width > 1 && rect.height > 1;
      return isVisible && !el.disabled;
    });

    return nodes.map((el) => {
      const labels = [];
      if (el.name) labels.push(el.name);
      if (el.id) labels.push(el.id);
      const attrs = ["aria-label", "placeholder", "data-testid", "data-qa", "title"];
      for (const attr of attrs) {
        const val = el.getAttribute(attr);
        if (val) labels.push(val);
      }
      const labelText = findLabelText(el);
      if (labelText) labels.push(labelText);
      return { el, labels };
    });
  }

  function findListboxCandidates(el) {
    const byNodeList = (listbox) => {
      if (!listbox) return [];
      return Array.from(listbox.querySelectorAll("[role='option'], option, li, [data-value]")).filter(
        (n) => n instanceof HTMLElement && (n.textContent || "").trim()
      );
    };

    const listId = el.getAttribute("aria-controls") || el.getAttribute("list");
    const containerCandidates = [];

    const byId =
      (listId && document.getElementById(listId)) ||
      document.querySelector(`[role='listbox'][id='${cssEscape(listId || "")}']`) ||
      document.querySelector(`[role='listbox'][aria-labelledby='${cssEscape(listId || "")}']`);
    if (byId) containerCandidates.push(byId);

    const comboScoped =
      el.closest("[role='combobox'], [aria-haspopup='listbox']")?.querySelector("[role='listbox']");
    if (comboScoped) containerCandidates.push(comboScoped);

    const proximity = () => {
      const candidates = Array.from(
        document.querySelectorAll("[role='listbox'], [role='menu'], ul, ol, div[data-value]")
      );
      if (!candidates.length) return [];
      const elRect = el.getBoundingClientRect();
      const center = { x: elRect.left + elRect.width / 2, y: elRect.top + elRect.height / 2 };
      return candidates
        .map((lb) => {
          const r = lb.getBoundingClientRect();
          const optionNodes = byNodeList(lb);
          const dx = Math.max(0, Math.max(r.left - center.x, center.x - r.right));
          const dy = Math.max(0, Math.max(r.top - center.y, center.y - r.bottom));
          const dist = Math.hypot(dx, dy);
          return { lb, dist, optionNodes, visible: r.width > 5 && r.height > 5 };
        })
        .filter((item) => item.visible && item.dist < 1200 && item.optionNodes.length >= 1)
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 3)
        .map((item) => item.lb);
    };

    const proximityContainers = proximity();
    proximityContainers.forEach((c) => containerCandidates.push(c));

    const deduped = Array.from(new Set(containerCandidates.filter(Boolean)));
    return deduped.flatMap((lb) => byNodeList(lb));
  }

  function collectOptions(el) {
    const options = [];
    const optionNodesFrom = (root) =>
      Array.from(root.querySelectorAll("[role='option'], option, li, [data-value]")).filter(
        (n) => n instanceof HTMLElement && (n.textContent || "").trim()
      );

    if (el instanceof HTMLSelectElement) {
      for (const opt of Array.from(el.options || [])) {
        options.push({ value: opt.value, label: (opt.textContent || "").trim() });
      }
      return options;
    }

    findListboxCandidates(el).forEach((opt) => {
      const val = (opt.getAttribute("data-value") || opt.getAttribute("value") || "").trim();
      const label = (opt.textContent || val || "").trim();
      if (label) options.push({ value: val || label, label });
    });

    return options;
  }

  function scoreKey(labels, key) {
    const normalizedKey = normalizeKey(key);
    let best = 0;
    for (const label of labels) {
      const nl = normalizeKey(label);
      if (!nl) continue;
      if (nl === normalizedKey) best = Math.max(best, 12);
      else if (nl.includes(normalizedKey) || normalizedKey.includes(nl)) best = Math.max(best, 9);
      else if (nl.startsWith(normalizedKey) || normalizedKey.startsWith(nl)) best = Math.max(best, 6);
      else if (nl.indexOf(normalizedKey) >= 0) best = Math.max(best, 4);
    }
    return best;
  }

  function pickKeyForField(fieldMeta, presetFields) {
    const keys = Object.keys(presetFields || {});
    let bestKey = null;
    let bestScore = 0;
    for (const key of keys) {
      const score = scoreKey(fieldMeta.labels, key);
      if (score > bestScore) {
        bestScore = score;
        bestKey = key;
      }
    }
    return bestScore >= 4 ? bestKey : null;
  }

  function setTextValue(el, value) {
    if (el.value !== undefined) {
      el.value = value;
    } else {
      el.textContent = value;
    }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function setSelectValue(select, value) {
    if (!(select instanceof HTMLSelectElement)) return false;
    const normalizedValue = normalizeKey(value);
    let matched = false;
    for (const option of Array.from(select.options)) {
      const optionNorm = normalizeKey(option.value || option.textContent || "");
      if (optionNorm === normalizedValue || optionNorm.includes(normalizedValue) || normalizedValue.includes(optionNorm)) {
        select.value = option.value;
        matched = true;
        break;
      }
    }
    if (!matched && select.options.length) {
      // Fallback to first option if nothing matches and desired value is empty string.
      if (!value) {
        select.value = select.options[0].value;
        matched = true;
      }
    }
    if (matched) {
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return matched;
  }

  function findListboxContainers(el) {
    const containers = [];
    const listId = el.getAttribute("aria-controls") || el.getAttribute("list");
    const byId =
      (listId && document.getElementById(listId)) ||
      document.querySelector(`[role='listbox'][id='${cssEscape(listId || "")}']`) ||
      document.querySelector(`[role='listbox'][aria-labelledby='${cssEscape(listId || "")}']`);
    if (byId) containers.push(byId);

    const comboScoped =
      el.closest("[role='combobox'], [aria-haspopup='listbox']")?.querySelector("[role='listbox']");
    if (comboScoped) containers.push(comboScoped);

    const proximity = () => {
      const candidates = Array.from(
        document.querySelectorAll("[role='listbox'], [role='menu'], ul, ol, div[data-value]")
      );
      if (!candidates.length) return [];
      const elRect = el.getBoundingClientRect();
      const center = { x: elRect.left + elRect.width / 2, y: elRect.top + elRect.height / 2 };
      return candidates
        .map((lb) => {
          const r = lb.getBoundingClientRect();
          const dx = Math.max(0, Math.max(r.left - center.x, center.x - r.right));
          const dy = Math.max(0, Math.max(r.top - center.y, center.y - r.bottom));
          const dist = Math.hypot(dx, dy);
          return { lb, dist, visible: r.width > 5 && r.height > 5 };
        })
        .filter((item) => item.visible && item.dist < 1200)
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 3)
        .map((item) => item.lb);
    };
    proximity().forEach((c) => containers.push(c));

    return Array.from(new Set(containers.filter(Boolean)));
  }

  function filterListboxWithSearch(containers, value) {
    if (!containers?.length) return;
    const searchInputs = containers
      .flatMap((c) =>
        Array.from(
          c.querySelectorAll(
            "input[type='search'], input[role='searchbox'], input[placeholder*='earch'], [contenteditable='true'][role='searchbox']"
          )
        )
      )
      .filter((n) => n instanceof HTMLElement);
    const text = valueAliases(value)[0] || value || "";
    searchInputs.forEach((input) => {
      try {
        input.focus();
        if ("value" in input) input.value = text;
        else input.textContent = text;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      } catch (e) {
        /* ignore */
      }
    });
  }

  function selectFromListbox(el, value) {
    const containers = findListboxContainers(el);
    filterListboxWithSearch(containers, value);
    const options = findListboxCandidates(el);
    if (!options.length) return false;
    const candidates = valueAliases(value);
    let best = null;
    let bestScore = 0;
    options.forEach((opt) => {
      const label = (opt.textContent || "").trim();
      const val = (opt.getAttribute("data-value") || opt.getAttribute("value") || label || "").trim();
      for (const cand of candidates) {
        const score = scoreKey([label, val], cand);
        if (score > bestScore) {
          bestScore = score;
          best = opt;
        }
      }
    });
    if (best && bestScore >= 4) {
      best.click();
      return true;
    }
    return false;
  }

  function flash(el) {
    el.classList.add("job-autofill-highlight");
    setTimeout(() => el.classList.remove("job-autofill-highlight"), 1600);
  }

  async function generateLLMAnswer(question, preset) {
    if (!state.llm?.enabled || !state.llm.apiKey) return null;
    if (llmCache.has(question)) return llmCache.get(question);
    const model = state.llm.model || "gpt-3.5-turbo-0125";
    const body = {
      model,
      max_tokens: state.llm.maxTokens || 220,
      temperature: 0.4,
      messages: [
        {
          role: "system",
          content:
            "You craft concise, professional job application responses. Keep answers 3-6 sentences, avoid markdown, avoid placeholders, stay truthful to the provided profile data.",
        },
        {
          role: "user",
          content: `Question: "${question}"\nProfile data:\n${JSON.stringify(preset.fields || {}, null, 2)}`,
        },
      ],
    };
    try {
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${state.llm.apiKey}`,
        },
        body: JSON.stringify(body),
      });
      if (!resp.ok) {
        console.warn("LLM error", resp.status);
        return null;
      }
      const json = await resp.json();
      const text = json?.choices?.[0]?.message?.content?.trim();
      if (text) llmCache.set(question, text);
      return text || null;
    } catch (err) {
      console.warn("LLM request failed", err);
      return null;
    }
  }

  async function fillWithPreset(preset) {
    if (!preset?.fields) {
      showToast("No preset selected", "warn");
      return;
    }
    const candidates = getCandidateFields();
    let filled = 0;
    for (const field of candidates) {
      const key = pickKeyForField(field, preset.fields);
      const el = field.el;
      let value = key ? preset.fields[key] : undefined;

      const canUseLLM =
        (!value || value.length < 2) &&
        state.llm?.enabled &&
        state.llm.apiKey &&
        (el instanceof HTMLTextAreaElement || el.isContentEditable || el.getAttribute("role") === "textbox") &&
        isQuestionLike(field.labels);

      if (!key && canUseLLM) {
        const question = getQuestionText(field);
        value = await generateLLMAnswer(question, preset);
      }

      if (!key && !value) continue;
      if (el instanceof HTMLSelectElement) {
        const matched = setSelectValue(el, value);
        if (matched) {
          flash(el);
          filled += 1;
        }
        continue;
      }
      if (
        value !== undefined &&
        (el.getAttribute("role") === "combobox" ||
          el.getAttribute("role") === "listbox" ||
          el.getAttribute("aria-haspopup") === "listbox" ||
          el.type === "button")
      ) {
        try {
          el.click();
        } catch (e) {}
        let matched = selectFromListbox(el, value);
        if (!matched) {
          try {
            el.click();
          } catch (e) {}
          matched = selectFromListbox(el, value);
        }
        if (matched) {
          flash(el);
          filled += 1;
          continue;
        }
      }
      if (el instanceof HTMLInputElement) {
        if (["checkbox", "radio", "file"].includes(el.type)) continue;
        if (value === undefined) continue;
        setTextValue(el, value);
        flash(el);
        filled += 1;
        continue;
      }
      if (el instanceof HTMLTextAreaElement) {
        if (value === undefined) continue;
        setTextValue(el, value);
        flash(el);
        filled += 1;
        continue;
      }
      if (el.isContentEditable || el.getAttribute("role") === "textbox") {
        if (value === undefined) continue;
        el.textContent = value;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        flash(el);
        filled += 1;
      }
    }
    showToast(`Filled ${filled} field${filled === 1 ? "" : "s"} with "${preset.label}"`, filled ? "success" : "warn");
  }

  function createRow(key = "", value = "") {
    const row = document.createElement("div");
    row.className = "af-row";
    const keyInput = document.createElement("input");
    keyInput.className = "af-key";
    keyInput.placeholder = "Field key (e.g. email, fullName)";
    keyInput.value = key;

    const valueInput = document.createElement("textarea");
    valueInput.className = "af-value";
    valueInput.placeholder = "Value to inject";
    valueInput.value = value;

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "af-remove";
    removeBtn.textContent = "×";
    removeBtn.title = "Remove field";
    removeBtn.addEventListener("click", () => row.remove());

    row.appendChild(keyInput);
    row.appendChild(valueInput);
    row.appendChild(removeBtn);
    return row;
  }

  function renderFields(preset) {
    fieldContainer.innerHTML = "";
    Object.entries(preset.fields || {}).forEach(([key, val]) => {
      fieldContainer.appendChild(createRow(key, val));
    });
  }

  function renderPresetsDropdown() {
    presetSelect.innerHTML = "";
    state.presets.forEach((preset) => {
      const option = document.createElement("option");
      option.value = preset.id;
      option.textContent = preset.label;
      presetSelect.appendChild(option);
    });
    presetSelect.value = state.selectedPresetId;
    const active = getActivePreset();
    if (presetLabelInput && active) presetLabelInput.value = active.label || "";
  }

  function collectFieldsFromUI() {
    const rows = Array.from(fieldContainer.querySelectorAll(".af-row"));
    const fields = {};
    rows.forEach((row) => {
      const key = row.querySelector(".af-key").value.trim();
      const value = row.querySelector(".af-value").value;
      if (key) fields[key] = value;
    });
    return fields;
  }

  function showToast(message, tone = "info") {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.dataset.tone = tone;
    toastEl.classList.add("visible");
    setTimeout(() => toastEl.classList.remove("visible"), 2200);
  }

  function togglePanel(forceState) {
    const shouldOpen = forceState !== undefined ? forceState : !panelOpen;
    panelOpen = shouldOpen;
    if (!ui) return;
    ui.classList.toggle("open", shouldOpen);
  }

  function handleSave() {
    const active = getActivePreset();
    if (!active) return;
    const updatedPreset = {
      ...active,
      label: presetLabelInput.value.trim() || active.label || "Untitled Profile",
      fields: collectFieldsFromUI(),
    };
    const presets = state.presets.map((p) => (p.id === active.id ? updatedPreset : p));
    const newHotkey = hotkeyInput.value.trim() || DEFAULT_HOTKEY;
    const newLLM = {
      ...state.llm,
      enabled: !!llmEnableInput.checked,
      apiKey: llmKeyInput.value.trim(),
      model: llmModelInput.value.trim() || "gpt-3.5-turbo-0125",
    };
    saveState({ presets, hotkey: newHotkey, selectedPresetId: updatedPreset.id, llm: newLLM });
    if (hotkeyLabelEl) hotkeyLabelEl.textContent = newHotkey;
    renderPresetsDropdown();
    showToast("Saved preset, hotkey, and AI settings", "success");
  }

  async function handleFill() {
    const active = getActivePreset();
    if (!active) {
      showToast("Select a preset first", "warn");
      return;
    }
    await fillWithPreset(active);
  }

  function handleAddField() {
    fieldContainer.appendChild(createRow());
  }

  function collectFieldSummaries() {
    const candidates = getCandidateFields();
    return candidates.map((field, idx) => {
      const el = field.el;
      const tag = (el.tagName || "").toLowerCase();
      const entry = {
        index: idx,
        tag,
        type: el instanceof HTMLInputElement ? el.type : tag === "textarea" ? "textarea" : tag === "select" ? "select" : el.getAttribute("role"),
        name: el.getAttribute("name") || "",
        id: el.id || "",
        role: el.getAttribute("role") || "",
        ariaLabel: el.getAttribute("aria-label") || "",
        placeholder: el.getAttribute("placeholder") || "",
        dataTestId: el.getAttribute("data-testid") || "",
        dataQa: el.getAttribute("data-qa") || "",
        title: el.getAttribute("title") || "",
        labels: field.labels,
        options: collectOptions(el),
      };
      return entry;
    });
  }

  function exportFieldsJson() {
    const data = collectFieldSummaries();
    const json = JSON.stringify({ url: location.href, count: data.length, fields: data }, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "page-fields.json";
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${data.length} field${data.length === 1 ? "" : "s"} to JSON`, "success");
  }

  function handleAddProfile() {
    const newId = `profile-${Date.now()}`;
    const newPreset = {
      id: newId,
      label: `New Profile ${state.presets.length + 1}`,
      hotkey: state.hotkey || DEFAULT_HOTKEY,
      fields: {},
    };
    state.presets = [...state.presets, newPreset];
    state.selectedPresetId = newId;
    renderPresetsDropdown();
    renderFields(newPreset);
    if (presetLabelInput) presetLabelInput.value = newPreset.label;
    saveState({ ...state });
    showToast("Profile added", "success");
  }

  function handleDeleteProfile() {
    if (state.presets.length <= 1) {
      showToast("Keep at least one profile", "warn");
      return;
    }
    const idToDelete = state.selectedPresetId;
    state.presets = state.presets.filter((p) => p.id !== idToDelete);
    if (!state.presets.find((p) => p.id === state.selectedPresetId)) {
      state.selectedPresetId = state.presets[0].id;
    }
    renderPresetsDropdown();
    renderFields(getActivePreset());
    if (presetLabelInput) presetLabelInput.value = getActivePreset().label || "";
    saveState({ ...state });
    showToast("Profile deleted", "success");
  }

  function handleLabelChange() {
    const active = getActivePreset();
    if (!active) return;
    const newLabel = presetLabelInput.value.trim() || "Untitled Profile";
    state.presets = state.presets.map((p) => (p.id === active.id ? { ...p, label: newLabel } : p));
    renderPresetsDropdown();
    saveState({ ...state });
  }

  function buildUI() {
    const host = document.createElement("div");
    host.id = "job-autofill-root";
    document.documentElement.appendChild(host);

    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
      :host, #panel { font-family: "Segoe UI", system-ui, -apple-system, sans-serif; }
      #panel {
        position: fixed;
        bottom: 16px;
        right: 16px;
        width: 360px;
        max-height: 80vh;
        overflow-y: auto;
        border-radius: 14px;
        background: #0f172a;
        color: #e2e8f0;
        box-shadow: 0 14px 40px rgba(15, 23, 42, 0.45), 0 2px 10px rgba(0,0,0,0.3);
        padding: 14px 14px 16px;
        box-sizing: border-box;
        transform: translateY(120%);
        opacity: 0;
        transition: transform 160ms ease, opacity 160ms ease;
        z-index: 2147483646;
        line-height: 1.45;
      }
      #panel.open {
        transform: translateY(0);
        opacity: 1;
      }
      .header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        margin-bottom: 12px;
      }
      .title {
        font-weight: 700;
        letter-spacing: 0.2px;
        font-size: 16px;
      }
      .close-btn {
        background: transparent;
        border: none;
        color: #94a3b8;
        cursor: pointer;
        font-size: 18px;
      }
      .section {
        margin-bottom: 12px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .label {
        display: block;
        font-size: 12px;
        color: #cbd5e1;
        margin-bottom: 2px;
        text-transform: uppercase;
        letter-spacing: 0.4px;
      }
      select, input, textarea {
        width: 100%;
        box-sizing: border-box;
        border-radius: 10px;
        border: 1px solid #1e293b;
        background: #0b1222;
        color: #e2e8f0;
        padding: 8px 10px;
        margin-top: 2px;
      }
      textarea { min-height: 68px; resize: vertical; }
      .actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        align-items: center;
      }
      button.af-primary, button.af-secondary, button.af-ghost {
        border: none;
        border-radius: 10px;
        padding: 8px 10px;
        cursor: pointer;
        font-weight: 600;
      }
      button.af-primary { background: linear-gradient(135deg, #7c3aed, #2563eb); color: white; flex: 1; }
      button.af-secondary { background: #1e293b; color: #e2e8f0; }
      button.af-ghost { background: transparent; color: #e2e8f0; border: 1px solid #1e293b; }
      .af-row {
        display: grid;
        grid-template-columns: 1fr;
        gap: 6px;
        border: 1px solid #1e293b;
        border-radius: 10px;
        padding: 6px;
        background: #0b1222;
        position: relative;
      }
      .af-row .af-remove {
        position: absolute;
        top: 4px;
        right: 4px;
        border: none;
        background: transparent;
        color: #94a3b8;
        cursor: pointer;
        font-size: 16px;
      }
      .af-row + .af-row { margin-top: 6px; }
      .help {
        font-size: 12px;
        color: #94a3b8;
        margin-top: 2px;
        line-height: 1.45;
        word-break: break-word;
      }
      #toast {
        position: fixed;
        bottom: 10px;
        right: 16px;
        background: #0f172a;
        color: #e2e8f0;
        padding: 8px 12px;
        border-radius: 10px;
        border: 1px solid #1e293b;
        box-shadow: 0 8px 20px rgba(15, 23, 42, 0.35);
        opacity: 0;
        transform: translateY(10px);
        transition: opacity 160ms ease, transform 160ms ease;
        pointer-events: none;
      }
      #toast.visible { opacity: 1; transform: translateY(0); }
      #toast[data-tone="warn"] { border-color: #f97316; color: #fed7aa; }
      #toast[data-tone="success"] { border-color: #22c55e; color: #bbf7d0; }
      #toggle {
        position: fixed;
        bottom: 16px;
        right: 16px;
        background: linear-gradient(135deg, #7c3aed, #2563eb);
        color: white;
        border: none;
        border-radius: 999px;
        padding: 10px 14px;
        box-shadow: 0 12px 30px rgba(79, 70, 229, 0.45);
        cursor: pointer;
        z-index: 2147483645;
      }
      .row-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
        align-items: center;
      }
    `;

    const toggle = document.createElement("button");
    toggle.id = "toggle";
    toggle.textContent = "Autofill";
    toggle.addEventListener("click", () => togglePanel());

    const panel = document.createElement("div");
    panel.id = "panel";

    panel.innerHTML = `
      <div class="header">
        <div class="title">Job Bid Autofill</div>
        <button class="close-btn" type="button" aria-label="Close">×</button>
      </div>
      <div class="section">
        <label class="label" for="preset-select">Profile</label>
        <div class="row-grid">
          <select id="preset-select"></select>
          <button class="af-secondary" type="button" id="add-profile">+ Profile</button>
        </div>
        <div class="row-grid">
          <input id="preset-label" placeholder="Profile name" />
          <button class="af-ghost" type="button" id="delete-profile">Delete</button>
        </div>
        <div class="help">Hotkey: <span id="hotkey-label">${state.hotkey || DEFAULT_HOTKEY}</span> (command: ${DEFAULT_HOTKEY}) | Toggle: ${PANEL_HOTKEY}</div>
      </div>
      <div class="section">
        <label class="label">Fill hotkey</label>
        <input id="hotkey-input" placeholder="Alt+Shift+F" />
      </div>
      <div class="section">
        <label class="label">AI assist (for open-ended questions)</label>
        <div class="row-grid">
          <label style="display:flex; align-items:center; gap:6px; color:#cbd5e1; font-size:13px;">
            <input id="llm-enabled" type="checkbox" style="width:auto;" /> Enable
          </label>
          <input id="llm-model" placeholder="gpt-3.5-turbo-0125" />
        </div>
        <input id="llm-key" placeholder="OpenAI API key (starts with sk-...)" type="password" style="margin-top:6px;" />
        <div class="help">If enabled, unanswered text questions (e.g., "Please introduce yourself briefly") are sent with your preset data to the model to draft a reply.</div>
      </div>
      <div class="section">
        <div class="label">Fields (key -> value)</div>
        <div id="field-container"></div>
        <div class="actions" style="margin-top:6px;">
          <button class="af-secondary" type="button" id="add-field">Add field</button>
          <button class="af-ghost" type="button" id="export-fields">Export page fields JSON</button>
          <button class="af-ghost" type="button" id="reset-defaults">Reset to defaults</button>
        </div>
      </div>
      <div class="actions">
        <button class="af-primary" type="button" id="fill-btn">Fill now</button>
        <button class="af-secondary" type="button" id="save-btn">Save</button>
      </div>
    `;

    toastEl = document.createElement("div");
    toastEl.id = "toast";

    shadow.appendChild(style);
    shadow.appendChild(toggle);
    shadow.appendChild(panel);
    shadow.appendChild(toastEl);

    ui = panel;
    fieldContainer = panel.querySelector("#field-container");
    presetSelect = panel.querySelector("#preset-select");
    presetLabelInput = panel.querySelector("#preset-label");
    hotkeyInput = panel.querySelector("#hotkey-input");
    hotkeyLabelEl = panel.querySelector("#hotkey-label");
    llmEnableInput = panel.querySelector("#llm-enabled");
    llmKeyInput = panel.querySelector("#llm-key");
    llmModelInput = panel.querySelector("#llm-model");

    panel.querySelector(".close-btn").addEventListener("click", () => togglePanel(false));
    panel.querySelector("#fill-btn").addEventListener("click", handleFill);
    panel.querySelector("#save-btn").addEventListener("click", handleSave);
    panel.querySelector("#add-field").addEventListener("click", handleAddField);
    panel.querySelector("#export-fields").addEventListener("click", exportFieldsJson);
    panel.querySelector("#reset-defaults").addEventListener("click", resetToDefaults);
    panel.querySelector("#add-profile").addEventListener("click", handleAddProfile);
    panel.querySelector("#delete-profile").addEventListener("click", handleDeleteProfile);
    presetSelect.addEventListener("change", () => {
      state.selectedPresetId = presetSelect.value;
      renderFields(getActivePreset());
      if (presetLabelInput) presetLabelInput.value = getActivePreset().label || "";
      saveState({ selectedPresetId: presetSelect.value });
    });
    presetLabelInput.addEventListener("input", handleLabelChange);
    if (hotkeyLabelEl) hotkeyLabelEl.textContent = state.hotkey || DEFAULT_HOTKEY;
  }

  function resetToDefaults() {
    state.presets = DEFAULT_PRESETS.map((p) => ({ ...p, fields: { ...p.fields } }));
    state.selectedPresetId = state.presets[0].id;
    state.hotkey = DEFAULT_HOTKEY;
    state.llm = { ...state.llm, enabled: false };
    renderPresetsDropdown();
    renderFields(getActivePreset());
    hotkeyInput.value = state.hotkey;
    if (hotkeyLabelEl) hotkeyLabelEl.textContent = state.hotkey;
    if (presetLabelInput) presetLabelInput.value = getActivePreset().label || "";
    saveState({ ...state });
    showToast("Reset to defaults", "success");
  }

  function handleKeydown(event) {
    const host = document.getElementById("job-autofill-root");
    if (host && host.contains(event.target)) return;
    if (matchesHotkey(event, PANEL_HOTKEY)) {
      event.preventDefault();
      togglePanel();
      return;
    }
    const hotkey = (state.hotkey || DEFAULT_HOTKEY).trim();
    if (matchesHotkey(event, hotkey)) {
      event.preventDefault();
      handleFill();
    }
  }

  async function init() {
    if (initialized) return;
    initialized = true;
    await loadState();
    buildUI();
    renderPresetsDropdown();
    renderFields(getActivePreset());
    hotkeyInput.value = state.hotkey || DEFAULT_HOTKEY;
    if (presetLabelInput) presetLabelInput.value = getActivePreset().label || "";
    llmEnableInput.checked = !!state.llm?.enabled;
    llmKeyInput.value = state.llm?.apiKey || "";
    llmModelInput.value = state.llm?.model || "gpt-3.5-turbo-0125";
    document.addEventListener("keydown", handleKeydown, true);
    showToast("Autofill ready", "success");
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "FILL_REQUESTED") {
      handleFill();
    }
    if (message?.type === "TOGGLE_PANEL") {
      togglePanel();
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
