(function () {
  const TYPE_META = {
    buff: { label: "強化 Buff", icon: "🟢", cls: "badge-buff", deltaCls: "delta-new-buff" },
    nerf: { label: "削弱 Nerf", icon: "🔴", cls: "badge-nerf", deltaCls: "delta-new-nerf" },
    adjust: { label: "調整 Adjust", icon: "🟡", cls: "badge-adjust", deltaCls: "delta-new-adjust" },
    rework: { label: "重製 Rework", icon: "🟣", cls: "badge-rework", deltaCls: "delta-new-adjust" },
    new: { label: "新增 New", icon: "🔵", cls: "badge-new", deltaCls: "delta-new-buff" },
    fix: { label: "修復／優化 Fix", icon: "🔧", cls: "badge-fix", deltaCls: "delta-new-adjust" },
  };

  const RARITY_CLS = {
    "天使": "r-angel",
    "惡魔": "r-demon",
    "惡魔套裝": "r-demonset",
    "英雄": "r-hero",
    "邪惡": "r-evil",
    "稀有": "r-rare",
    "傳說": "r-legend",
    "神話": "r-mythic",
    "遺物": "r-relic",
    "符文之語": "r-rw",
  };

  const state = {
    data: null,
    sheet: "ALL",
    hero: "ALL",
    type: "ALL",
    query: "",
    lang: "both", // both | zh | en
    onlyWithRef: false,
    expandAll: false,
  };

  const $ = (id) => document.getElementById(id);

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function highlight(text, q) {
    const safe = esc(text);
    if (!q) return safe;
    const terms = q.trim().split(/\s+/).filter((t) => t.length >= 1);
    if (!terms.length) return safe;
    const pattern = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
    return safe.replace(new RegExp(`(${pattern})`, "gi"), '<mark class="hl">$1</mark>');
  }

  function skillSpriteStyle(sprite, atlas, boxSize) {
    if (!sprite || !atlas) return "";
    const [sx, sy, sw, sh] = sprite;
    const k = boxSize / sw;
    const bgW = (atlas.w * k).toFixed(2);
    const bgH = (atlas.h * k).toFixed(2);
    const bgX = (-sx * k).toFixed(2);
    const bgY = (-sy * k).toFixed(2);
    return `background-image:url('${esc(atlas.url)}');background-size:${bgW}px ${bgH}px;background-position:${bgX}px ${bgY}px;width:${boxSize}px;height:${boxSize}px;`;
  }

  function buildHeadingMap(entries) {
    const map = {};
    for (const e of entries) {
      if (e.is_heading) {
        map[`${e.sheet}::${e.header}`] = e.zh;
      }
    }
    return map;
  }

  function renderHeader() {
    const meta = state.data.meta;
    $("syncTime").textContent = meta.synced_at;
    $("refUpdated").textContent = meta.reference_updated;
    $("sheetLink").href = meta.sheet_url;
    $("totalChangesBadge").textContent = `${meta.total_changes} 條改動`;
    $("matchedStatsBadge").textContent = `已比對 ${meta.stats.matched_items} 件裝備／遺物 · ${meta.stats.matched_skills} 條技能`;

    const ct = meta.stats.change_types || {};
    const statsHtml = [
      { key: "ALL", label: "全部改動", val: meta.total_changes, cls: "" },
      { key: "buff", label: "🟢 強化 Buff", val: ct.buff || 0, cls: "stat-buff" },
      { key: "nerf", label: "🔴 削弱 Nerf", val: ct.nerf || 0, cls: "stat-nerf" },
      { key: "adjust", label: "🟡 調整", val: ct.adjust || 0, cls: "stat-adjust" },
      { key: "rework", label: "🟣 重製", val: ct.rework || 0, cls: "stat-rework" },
      { key: "new", label: "🔵 新增", val: ct.new || 0, cls: "stat-new" },
      { key: "fix", label: "🔧 修復／優化", val: ct.fix || 0, cls: "stat-fix" },
    ]
      .map(
        (s) => `
      <div class="stat-card ${s.cls} ${state.type === s.key ? "active" : ""}" data-type="${s.key}">
        <span class="stat-label">${s.label}</span>
        <span class="stat-val">${s.val}</span>
      </div>`
      )
      .join("");
    $("statsStrip").innerHTML = statsHtml;
    $("statsStrip").querySelectorAll(".stat-card").forEach((el) => {
      el.addEventListener("click", () => {
        const t = el.dataset.type;
        state.type = state.type === t && t !== "ALL" ? "ALL" : t;
        renderAll();
      });
    });
  }

  function renderTabs() {
    const tabs = [{ id: "ALL", title: "全部分頁", count: state.data.meta.total_changes }, ...state.data.sheets];
    $("sheetTabs").innerHTML = tabs
      .map(
        (t) => `
      <button class="tab-btn ${state.sheet === t.id ? "active" : ""}" data-sheet="${esc(t.id)}">
        <span>${esc(t.title)}</span>
        <span class="tab-count">${t.count}</span>
      </button>`
      )
      .join("");
    $("sheetTabs").querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.sheet = btn.dataset.sheet;
        if (state.sheet !== "Classes" && state.sheet !== "ALL") {
          state.hero = "ALL";
        }
        renderAll();
      });
    });
  }

  function renderHeroBar() {
    const wrap = $("heroBarWrap");
    if (state.sheet !== "Classes" && state.sheet !== "ALL") {
      wrap.style.display = "none";
      return;
    }
    wrap.style.display = "block";
    const heroes = state.data.heroes;
    $("heroGrid").innerHTML =
      `<button class="hero-chip ${state.hero === "ALL" ? "active" : ""}" data-hero="ALL">
         <div class="hero-chip-info">
           <div class="hero-chip-name">⚔️ 全部 24 職業</div>
           <div class="hero-chip-sub">顯示所有職業改動</div>
         </div>
       </button>` +
      heroes
        .map(
          (h) => `
        <button class="hero-chip ${state.hero === h.en ? "active" : ""}" data-hero="${esc(h.en)}" title="${esc(h.zh)} (${esc(h.en)})">
          <img src="${esc(h.portrait)}" alt="${esc(h.zh)}" loading="lazy" onerror="this.style.visibility='hidden'">
          <div class="hero-chip-info">
            <div class="hero-chip-name">${esc(h.zh)}</div>
            <div class="hero-chip-sub">
              <span>${h.count}條</span>
              ${h.buffs ? `<span class="c-buff">+${h.buffs}</span>` : ""}
              ${h.nerfs ? `<span class="c-nerf">-${h.nerfs}</span>` : ""}
            </div>
          </div>
        </button>`
        )
        .join("");

    $("heroGrid").querySelectorAll(".hero-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const h = btn.dataset.hero;
        if (h === "ALL") {
          state.hero = "ALL";
        } else {
          state.hero = state.hero === h ? "ALL" : h;
          if (state.hero !== "ALL") state.sheet = "Classes";
        }
        renderAll();
      });
    });
  }

  function filterEntries() {
    const q = state.query.trim().toLowerCase();
    const terms = q ? q.split(/\s+/).filter(Boolean) : [];
    return state.data.entries.filter((e) => {
      if (e.is_heading) return false;
      if (state.sheet !== "ALL" && e.sheet !== state.sheet) return false;
      if (state.hero !== "ALL" && e.header !== state.hero) return false;
      if (state.type !== "ALL" && e.change_type !== state.type) return false;
      if (state.onlyWithRef && (!e.refs || e.refs.length === 0)) return false;

      if (terms.length > 0) {
        const refText = (e.refs || [])
          .map((r) => [r.zh, r.en, ...(r.stats || []), ...(r.scaling || []), ...(r.subskills || []).map((s) => s.zh + " " + s.en)].join(" "))
          .join(" ");
        const hay = [
          e.zh,
          e.en,
          e.header,
          e.sheet_title,
          e.hero ? `${e.hero.zh} ${e.hero.en}` : "",
          refText,
        ]
          .join(" ")
          .toLowerCase();
        for (const t of terms) {
          if (!hay.includes(t)) return false;
        }
      }
      return true;
    });
  }

  function renderIconCol(entry) {
    const atlas = state.data.atlas;
    const ref = entry.refs && entry.refs[0];

    if (ref && (ref.kind === "item" || ref.kind === "relic" || ref.kind === "runeword")) {
      const rCls = RARITY_CLS[ref.rarity] || "";
      const tierHtml = ref.tier ? `<span class="tier-badge t-${esc(ref.tier)}">${esc(ref.tier)}</span>` : "";
      return `
        <div class="icon-col">
          <div class="icon-frame ${rCls}" title="${esc(ref.zh)} (${esc(ref.en)})">
            ${ref.icon ? `<img src="${esc(ref.icon)}" alt="${esc(ref.zh)}" loading="lazy" onerror="this.style.display='none'">` : `<span>📦</span>`}
          </div>
          ${tierHtml}
        </div>`;
    }

    if (ref && ref.kind === "skill" && ref.sprite) {
      return `
        <div class="icon-col">
          <div class="icon-frame" title="${esc(ref.zh)} (${esc(ref.en)})">
            <div class="skill-sprite" style="${skillSpriteStyle(ref.sprite, atlas, 44)}"></div>
          </div>
          ${ref.element ? `<span class="tier-badge">${esc(ref.element)}</span>` : ""}
        </div>`;
    }

    if (entry.hero) {
      return `
        <div class="icon-col">
          <div class="icon-frame" title="${esc(entry.hero.zh)}">
            <img src="${esc(entry.hero.portrait)}" alt="${esc(entry.hero.zh)}" loading="lazy" onerror="this.style.display='none'">
          </div>
        </div>`;
    }
    return "";
  }

  function renderComparison(entry) {
    if (!entry.refs || entry.refs.length === 0) return "";
    const atlas = state.data.atlas;
    const tm = TYPE_META[entry.change_type] || TYPE_META.adjust;
    const isOpen = state.expandAll ? "open" : "";

    const leftCards = entry.refs
      .map((r) => {
        if (r.kind === "item" || r.kind === "relic" || r.kind === "runeword") {
          const metaBits = [r.rarity, r.tier ? `${r.tier} 階` : "", r.slot, r.level ? `需求 Lv.${r.level}` : ""].filter(Boolean).join(" · ");
          const runesHtml =
            r.runes && r.runes.length
              ? `<div class="rune-row">${r.runes
                  .map((rn) => `<span class="rune-chip"><img src="${esc(rn.icon)}" alt="${esc(rn.name)}">${esc(rn.name)}</span>`)
                  .join("")}</div>`
              : "";
          const statsHtml =
            r.stats && r.stats.length
              ? `<ul class="stat-list">${r.stats.slice(0, 10).map((s) => `<li>${esc(s)}</li>`).join("")}</ul>`
              : `<div class="cmp-entity-meta">（現行站內無詳細詞條數值）</div>`;
          return `
            <div class="cmp-entity-head">
              <div>
                <div class="cmp-entity-name">${esc(r.zh)} <span class="cmp-entity-meta">(${esc(r.en)})</span></div>
                <div class="cmp-entity-meta">${esc(metaBits)}</div>
              </div>
            </div>
            ${runesHtml}
            ${statsHtml}
            <a class="ext-link" href="${esc(r.url)}" target="_blank" rel="noopener">前往 herosiegedata.com 查看完整圖鑑 ↗</a>`;
        } else {
          // Skill
          const metaBits = [
            r.element ? `屬性：${r.element}` : "",
            r.cooldown ? `冷卻：${r.cooldown}s` : "",
          ]
            .filter(Boolean)
            .join(" · ");
          const scHtml =
            r.scaling && r.scaling.length
              ? `<ul class="stat-list">${r.scaling.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>`
              : "";
          const syHtml =
            r.synergies && r.synergies.length
              ? `<div class="cmp-entity-meta" style="margin-top:6px;">協同加成：${esc(r.synergies.join("、"))}</div>`
              : "";
          const subHtml =
            r.subskills && r.subskills.length
              ? r.subskills
                  .map(
                    (sb) => `
                  <div class="subskill-box">
                    <strong>子技能節點：${esc(sb.zh)}（${esc(sb.en)}）</strong> · 上限 ${sb.max} 點<br>
                    <span>${esc(sb.desc)}</span>
                    ${sb.effects ? `<div style="color:var(--gold);margin-top:3px;">現行每點效果：${esc(sb.effects)}</div>` : ""}
                  </div>`
                  )
                  .join("")
              : "";
          return `
            <div class="cmp-entity-head">
              ${r.sprite ? `<div class="skill-sprite" style="${skillSpriteStyle(r.sprite, atlas, 32)}"></div>` : ""}
              <div>
                <div class="cmp-entity-name">${esc(r.zh)} <span class="cmp-entity-meta">(${esc(r.en)})</span></div>
                <div class="cmp-entity-meta">${esc(metaBits)}</div>
              </div>
            </div>
            ${r.desc ? `<div style="font-size:12.5px;color:#cfc4b0;margin-bottom:4px;">${esc(r.desc)}</div>` : ""}
            ${scHtml}
            ${syHtml}
            ${subHtml}
            <a class="ext-link" href="${esc(r.url)}" target="_blank" rel="noopener">前往 herosiegedata.com 查看職業技能樹 ↗</a>`;
        }
      })
      .join('<hr style="border:none;border-top:1px solid var(--border);margin:10px 0;">');

    const deltasHtml =
      entry.deltas && entry.deltas.length
        ? `<div style="display:flex;flex-direction:column;gap:6px;margin-bottom:8px;">
            ${entry.deltas
              .map(
                (dl) => `
              <div class="delta-pill" style="justify-content:space-between;width:100%;">
                <span style="color:var(--muted);font-family:inherit;">${esc(dl.context || "數值變化")}</span>
                <span>
                  <span class="delta-old">${esc(dl.before)}</span>
                  <span class="delta-arrow"> → </span>
                  <span class="${tm.deltaCls}">${esc(dl.after)}</span>
                </span>
              </div>`
              )
              .join("")}
          </div>`
        : "";

    const primaryRef = entry.refs[0];
    const toggleLabel =
      primaryRef.kind === "skill"
        ? `📊 S10 現行技能對照：${primaryRef.zh}`
        : `📊 S10 現行裝備對照：${primaryRef.zh}`;

    return `
      <button class="cmp-toggle" type="button" data-cmp-btn="${entry.id}">
        <span>${esc(toggleLabel)}</span>
        <span class="cmp-arrow">${state.expandAll ? "▲ 收合" : "▼ 展開對比"}</span>
      </button>
      <div class="cmp-box ${isOpen}" id="cmp-${entry.id}">
        <div class="cmp-grid">
          <div class="cmp-col">
            <div class="cmp-col-title">
              <span>現行版本（S10 · herosiegedata.com）</span>
              <span style="font-weight:400;color:var(--muted);">2026-11-22</span>
            </div>
            ${leftCards}
          </div>
          <div class="cmp-col">
            <div class="cmp-col-title">
              <span>下個版本（S11 改動方向）</span>
              <span class="badge ${tm.cls}">${tm.icon} ${tm.label}</span>
            </div>
            ${deltasHtml}
            <div style="font-size:13.2px;color:#efe7d8;margin-bottom:6px;">${esc(entry.zh)}</div>
            <div style="font-size:12px;color:var(--muted);">${esc(entry.en)}</div>
          </div>
        </div>
      </div>`;
  }

  function renderEntries() {
    const list = filterEntries();
    const q = state.query.trim();
    const headingMap = buildHeadingMap(state.data.entries);

    // Results summary & active filter pills
    $("resultCount").textContent = `顯示 ${list.length} / ${state.data.meta.total_changes} 條改動`;
    const pills = [];
    if (state.sheet !== "ALL") {
      const sh = state.data.sheets.find((s) => s.id === state.sheet);
      pills.push(`<span class="filter-tag" data-clear="sheet">分頁：${esc(sh ? sh.title : state.sheet)} ✕</span>`);
    }
    if (state.hero !== "ALL") {
      const hr = state.data.heroes.find((h) => h.en === state.hero);
      pills.push(`<span class="filter-tag" data-clear="hero">職業：${esc(hr ? hr.zh : state.hero)} ✕</span>`);
    }
    if (state.type !== "ALL") {
      pills.push(`<span class="filter-tag" data-clear="type">類型：${esc(TYPE_META[state.type].label)} ✕</span>`);
    }
    if (state.onlyWithRef) {
      pills.push(`<span class="filter-tag" data-clear="ref">僅看有 S10 對照 ✕</span>`);
    }
    if (q) {
      pills.push(`<span class="filter-tag" data-clear="query">關鍵字：${esc(q)} ✕</span>`);
    }
    $("activeFilters").innerHTML = pills.join("");
    $("activeFilters").querySelectorAll(".filter-tag").forEach((el) => {
      el.addEventListener("click", () => {
        const c = el.dataset.clear;
        if (c === "sheet") { state.sheet = "ALL"; state.hero = "ALL"; }
        if (c === "hero") state.hero = "ALL";
        if (c === "type") state.type = "ALL";
        if (c === "ref") { state.onlyWithRef = false; $("onlyRefChk").checked = false; }
        if (c === "query") { state.query = ""; $("searchInput").value = ""; }
        renderAll();
      });
    });

    const container = $("resultsContainer");
    container.className = `lang-${state.lang}`;

    if (list.length === 0) {
      container.innerHTML = `<div class="empty-state">找不到符合條件的更新項目，試試切換分頁或清空搜尋關鍵字！</div>`;
      return;
    }

    // Group entries by (sheet, header) preserving original order
    const groups = [];
    const groupIdx = new Map();
    for (const e of list) {
      const key = `${e.sheet}::${e.header}`;
      if (!groupIdx.has(key)) {
        groupIdx.set(key, groups.length);
        groups.push({
          key,
          sheet: e.sheet,
          sheet_title: e.sheet_title,
          header: e.header,
          heading_zh: headingMap[key] || (e.header || e.sheet_title),
          hero: e.hero,
          items: [],
        });
      }
      groups[groupIdx.get(key)].items.push(e);
    }

    container.innerHTML = groups
      .map((g) => {
        const heroBanner = g.hero
          ? `<img class="hero-portrait" src="${esc(g.hero.portrait)}" alt="${esc(g.hero.zh)}" loading="lazy" onerror="this.style.display='none'">`
          : "";
        const heroLink = g.hero
          ? `<a class="btn" style="padding:4px 9px;font-size:12px;" href="${esc(g.hero.url)}" target="_blank" rel="noopener">技能樹圖鑑 ↗</a>`
          : "";

        const cardsHtml = g.items
          .map((e) => {
            if (e.is_notice) {
              return `
                <div class="notice-card">
                  <div><strong>📢 公告</strong>：${highlight(e.zh, q)}</div>
                  <div class="en-text">${highlight(e.en, q)}</div>
                </div>`;
            }
            const tm = TYPE_META[e.change_type] || TYPE_META.adjust;
            const deltasInline = (e.deltas || [])
              .slice(0, 2)
              .map(
                (dl) => `
              <span class="delta-pill">
                <span class="delta-old">${esc(dl.before)}</span>
                <span class="delta-arrow">→</span>
                <span class="${tm.deltaCls}">${esc(dl.after)}</span>
              </span>`
              )
              .join("");

            const refTag =
              e.refs && e.refs.length
                ? `<span class="badge badge-cat">🔗 ${esc(e.refs[0].zh)}</span>`
                : "";

            return `
              <article class="patch-card type-${esc(e.change_type)}">
                <div class="card-main">
                  ${renderIconCol(e)}
                  <div class="content-col">
                    <div class="card-badges">
                      <span class="badge ${tm.cls}">${tm.icon} ${tm.label}</span>
                      ${refTag}
                      ${deltasInline}
                    </div>
                    <div class="zh-line">${highlight(e.zh, q)}</div>
                    <div class="en-line"><strong>EN:</strong> ${highlight(e.en, q)}</div>
                    ${renderComparison(e)}
                  </div>
                </div>
              </article>`;
          })
          .join("");

        return `
          <section class="section-group">
            <div class="section-banner">
              <div class="section-banner-left">
                ${heroBanner}
                <div>
                  <div class="section-title">${esc(g.heading_zh)}</div>
                  <div class="section-sub">${esc(g.sheet_title)} · ${g.items.length} 條改動</div>
                </div>
              </div>
              ${heroLink}
            </div>
            <div class="cards-list">${cardsHtml}</div>
          </section>`;
      })
      .join("");

    // Bind comparison drawers
    container.querySelectorAll("[data-cmp-btn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-cmp-btn");
        const box = document.getElementById(`cmp-${id}`);
        if (!box) return;
        const open = box.classList.toggle("open");
        const arrow = btn.querySelector(".cmp-arrow");
        if (arrow) arrow.textContent = open ? "▲ 收合" : "▼ 展開對比";
      });
    });
  }

  function renderChangelog() {
    const list = state.data.changelog || [];
    $("changelogBody").innerHTML = list
      .map(
        (c) => `
      <div class="cl-entry">
        <div class="cl-date">📅 ${esc(c.date)} — ${esc(c.title)}</div>
        <ul>${(c.items || []).map((it) => `<li>${esc(it)}</li>`).join("")}</ul>
      </div>`
      )
      .join("");
  }

  function renderAll() {
    renderHeader();
    renderTabs();
    renderHeroBar();
    renderEntries();
    $("clearSearch").classList.toggle("show", state.query.length > 0);
  }

  function bindControls() {
    let timer = null;
    $("searchInput").addEventListener("input", (ev) => {
      clearTimeout(timer);
      const val = ev.target.value;
      timer = setTimeout(() => {
        state.query = val;
        renderAll();
      }, 120);
    });
    $("clearSearch").addEventListener("click", () => {
      state.query = "";
      $("searchInput").value = "";
      $("searchInput").focus();
      renderAll();
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "/" && document.activeElement !== $("searchInput")) {
        ev.preventDefault();
        $("searchInput").focus();
      } else if (ev.key === "Escape") {
        if ($("changelogModal").classList.contains("open")) {
          $("changelogModal").classList.remove("open");
        } else if (document.activeElement === $("searchInput")) {
          state.query = "";
          $("searchInput").value = "";
          renderAll();
        }
      }
    });

    $("langGroup").querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.lang = btn.dataset.lang;
        $("langGroup").querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === btn));
        $("resultsContainer").className = `lang-${state.lang}`;
      });
    });

    $("onlyRefChk").addEventListener("change", (ev) => {
      state.onlyWithRef = ev.target.checked;
      renderAll();
    });
    $("expandAllChk").addEventListener("change", (ev) => {
      state.expandAll = ev.target.checked;
      renderEntries();
    });

    $("changelogBtn").addEventListener("click", () => $("changelogModal").classList.add("open"));
    $("closeModal").addEventListener("click", () => $("changelogModal").classList.remove("open"));
    $("changelogModal").addEventListener("click", (ev) => {
      if (ev.target === $("changelogModal")) $("changelogModal").classList.remove("open");
    });

    const toTop = $("toTop");
    window.addEventListener("scroll", () => {
      toTop.classList.toggle("show", window.scrollY > 420);
    }, { passive: true });
    toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

  async function init() {
    bindControls();
    try {
      const resp = await fetch("./data/patch_data.json?t=" + Date.now());
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      state.data = await resp.json();
      renderChangelog();
      renderAll();
    } catch (err) {
      $("resultsContainer").innerHTML = `<div class="empty-state">載入資料失敗：${esc(err.message)}</div>`;
    }
  }

  init();
})();
