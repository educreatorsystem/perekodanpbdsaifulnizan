const DATA_SHEET_ID = "1LD2AS6dBVRs6tGJLmqH0tHsDvtpUyH4DCzDm6mD7AtM";

const SHEET_URLS = {
  students:
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vS8wdd5WsrIoZxRHtHO8q7hqxyiQi64tYKVluuu_vit4DvvBDMCyvlXoK6bmja6P6UdAbhx48aZcEno/pub?gid=1626540029&single=true&output=csv",
  standards:
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vS8wdd5WsrIoZxRHtHO8q7hqxyiQi64tYKVluuu_vit4DvvBDMCyvlXoK6bmja6P6UdAbhx48aZcEno/pub?gid=0&single=true&output=csv",
  skills:
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vS8wdd5WsrIoZxRHtHO8q7hqxyiQi64tYKVluuu_vit4DvvBDMCyvlXoK6bmja6P6UdAbhx48aZcEno/pub?gid=429299684&single=true&output=csv",
};

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyFIKiy6c2QaQDxYIZ3ViRuV99nJrCTuPt0EyLYTjod_ctpPqr-kj5DjTC_2AcgId6a/exec";
const STORAGE_KEY = "perekodan-pbd-records";
let records = [];
let currentSelections = {};
let appData = {
  classes: {},
  subjects: [],
  skills: [],
};

const el = {
  saveStatus: document.querySelector("#saveStatus"),
  tabs: document.querySelectorAll(".tab-button"),
  recordTab: document.querySelector("#recordTab"),
  dashboardTab: document.querySelector("#dashboardTab"),
  individualTab: document.querySelector("#individualTab"),
  recordForm: document.querySelector("#recordForm"),
  recordDate: document.querySelector("#recordDate"),
  subjectSelect: document.querySelector("#subjectSelect"),
  contentSelect: document.querySelector("#contentSelect"),
  skillSelect: document.querySelector("#skillSelect"),
  classSelect: document.querySelector("#classSelect"),
  learningCheckboxes: document.querySelector("#learningCheckboxes"),
  studentRows: document.querySelector("#studentRows"),
  recordSummary: document.querySelector("#recordSummary"),
  filterClass: document.querySelector("#filterClass"),
  filterSubject: document.querySelector("#filterSubject"),
  filterContent: document.querySelector("#filterContent"),
  filterLearning: document.querySelector("#filterLearning"),
  filterStart: document.querySelector("#filterStart"),
  filterEnd: document.querySelector("#filterEnd"),
  resetFilters: document.querySelector("#resetFilters"),
  analysisHead: document.querySelector("#analysisHead"),
  analysisBody: document.querySelector("#analysisBody"),
  individualClass: document.querySelector("#individualClass"),
  individualAssessment: document.querySelector("#individualAssessment"),
  individualStudent: document.querySelector("#individualStudent"),
  resetIndividual: document.querySelector("#resetIndividual"),
  individualSlipContent: document.querySelector("#individualSlipContent"),
  statusModal: document.querySelector("#statusModal"),
  statusLoader: document.querySelector("#statusLoader"),
  statusTitle: document.querySelector("#statusTitle"),
  statusMessage: document.querySelector("#statusMessage"),
  statusClose: document.querySelector("#statusClose"),
};

async function init() {
  el.recordDate.value = getTodayMalaysia();
  bindEvents();
  setStatus("Memuat naik data daripada Google Sheet...", false);
  await loadSheetData();
  await loadRecordData();
  populateSubjectOptions();
  populateClassOptions();
  syncDependentFields();
  renderStudents();
  renderFilters();
  renderDashboard();
  renderIndividualFilters();
  renderIndividualSlip();
}

function bindEvents() {
  el.tabs.forEach((button) => {
    button.addEventListener("click", () => switchTab(button.dataset.tab));
  });

  el.subjectSelect.addEventListener("change", () => {
    syncDependentFields();
    currentSelections = {};
    renderStudents();
  });

  el.contentSelect.addEventListener("change", () => {
    syncDependentFields();
    currentSelections = {};
    renderStudents();
  });

  el.classSelect.addEventListener("change", () => {
    currentSelections = {};
    renderStudents();
  });

  document.querySelectorAll("[data-bulk-tp]").forEach((button) => {
    button.addEventListener("click", () => applyBulkTp(button.dataset.bulkTp));
  });

  el.recordForm.addEventListener("submit", saveRecordBatch);

  [el.filterClass, el.filterSubject, el.filterContent, el.filterLearning, el.filterStart, el.filterEnd].forEach((field) => {
    field.addEventListener("input", renderDashboard);
  });

  el.resetFilters.addEventListener("click", () => {
    el.filterClass.value = "all";
    el.filterSubject.value = "all";
    el.filterContent.value = "all";
    el.filterLearning.value = "all";
    el.filterStart.value = "";
    el.filterEnd.value = "";
    renderDashboard();
  });

  [el.individualClass, el.individualAssessment].forEach((field) => {
    field.addEventListener("input", () => {
      renderIndividualFilters();
      renderIndividualSlip();
    });
  });

  el.individualStudent.addEventListener("input", renderIndividualSlip);

  el.resetIndividual.addEventListener("click", () => {
    el.individualClass.value = "";
    el.individualAssessment.value = "all";
    renderIndividualFilters();
    el.individualStudent.value = "";
    renderIndividualSlip();
  });

  el.statusClose.addEventListener("click", hideStatusPopup);
}

async function loadSheetData() {
  try {
    const [studentCsv, standardCsv, skillCsv] = await Promise.all([
      fetchCsv(SHEET_URLS.students),
      fetchCsv(SHEET_URLS.standards),
      fetchCsv(SHEET_URLS.skills),
    ]);

    appData = {
      classes: buildClasses(studentCsv),
      subjects: buildSubjects(standardCsv),
      skills: buildSkills(skillCsv),
    };

    if (!Object.keys(appData.classes).length || !appData.subjects.length || !appData.skills.length) {
      throw new Error("Data Google Sheet tidak lengkap.");
    }

    setStatus("Data Google Sheet berjaya dimuat naik.", false);
  } catch (error) {
    console.error(error);
    appData = { classes: {}, subjects: [], skills: [] };
    setStatus("Data Google Sheet gagal dimuat naik. Semak pautan publish CSV.", true);
  }
}

async function loadRecordData() {
  if (!APPS_SCRIPT_URL) {
    records = normalizeRecords(loadLocalRecords());
    return;
  }

  try {
    const response = await fetch(`${APPS_SCRIPT_URL}?action=list&ts=${Date.now()}`, {
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Rekod gagal dimuat: ${response.status}`);

    const payload = await response.json();
    records = normalizeRecords(Array.isArray(payload.records) ? payload.records : []);
    saveLocalRecords();
    setStatus("Rekod Google Sheet berjaya dimuat naik.", false);
  } catch (error) {
    console.error(error);
    records = normalizeRecords(loadLocalRecords());
    setStatus("Rekod Google Sheet gagal dimuat. Paparan menggunakan salinan setempat.", true);
  }
}

async function fetchCsv(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`CSV gagal dimuat: ${response.status}`);
  return parseCsv(await response.text());
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"' && inQuotes && next === '"') {
      value += '"';
      index += 1;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      row.push(value.trim());
      value = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(value.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      value = "";
    } else {
      value += char;
    }
  }

  row.push(value.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function withoutHeader(rows, headerLabels) {
  const first = rows[0] || [];
  const hasHeader = headerLabels.every((label, index) => normalize(first[index]) === normalize(label));
  return hasHeader ? rows.slice(1) : rows;
}

function buildClasses(rows) {
  const classes = {};
  withoutHeader(rows, ["KELAS", "NAMA MURID"]).forEach(([className, student]) => {
    if (!className || !student) return;
    if (!classes[className]) classes[className] = [];
    if (!classes[className].includes(student)) classes[className].push(student);
  });
  return classes;
}

function buildSubjects(rows) {
  const subjects = new Map();
  withoutHeader(rows, ["SUBJEK", "STANDARD KANDUNGAN", "STANDARD PEMBELAJARAN"]).forEach(
    ([subjectName, contentText, learningText]) => {
      if (!subjectName || !contentText || !learningText) return;
      if (!subjects.has(subjectName)) {
        subjects.set(subjectName, { name: subjectName, contents: new Map() });
      }

      const subject = subjects.get(subjectName);
      if (!subject.contents.has(contentText)) {
        const contentParts = splitStandardText(contentText);
        subject.contents.set(contentText, {
          id: `${subjectName}|${contentText}`,
          raw: contentText,
          code: contentParts.code,
          title: contentParts.title,
          learning: new Map(),
        });
      }

      const learningParts = splitStandardText(learningText);
      subject.contents.get(contentText).learning.set(learningText, {
        raw: learningText,
        code: learningParts.code,
        title: learningParts.title,
      });
    },
  );

  return [...subjects.values()].map((subject) => ({
    ...subject,
    contents: [...subject.contents.values()].map((content) => ({
      ...content,
      learning: [...content.learning.values()],
    })),
  }));
}

function buildSkills(rows) {
  return unique(withoutHeader(rows, ["KEMAHIRAN"]).map(([skill]) => skill).filter(Boolean));
}

function populateSubjectOptions() {
  el.subjectSelect.innerHTML = appData.subjects.length
    ? appData.subjects.map((subject) => `<option value="${escapeAttr(subject.name)}">${escapeHtml(subject.name)}</option>`).join("")
    : '<option value="">Tiada data subjek</option>';
}

function populateClassOptions() {
  el.classSelect.innerHTML =
    '<option value="">Pilih kelas</option>' +
    Object.keys(appData.classes)
      .map((className) => `<option value="${escapeAttr(className)}">${escapeHtml(className)}</option>`)
      .join("");
}

function syncDependentFields() {
  const previousContent = el.contentSelect.value;
  const contents = getSubjectContents();
  el.contentSelect.innerHTML = contents.length
    ? contents.map((content) => `<option value="${escapeAttr(content.id)}">${escapeHtml(content.raw)}</option>`).join("")
    : '<option value="">Tiada Standard Kandungan</option>';
  if (previousContent && contents.some((content) => content.id === previousContent)) {
    el.contentSelect.value = previousContent;
  }

  const content = getSelectedContent();
  el.skillSelect.innerHTML = appData.skills.length
    ? appData.skills.map((skill) => `<option value="${escapeAttr(skill)}">${escapeHtml(skill)}</option>`).join("")
    : '<option value="">Tiada kemahiran</option>';

  el.learningCheckboxes.innerHTML = content?.learning?.length
    ? content.learning
    .map(
      (item, index) => `
        <label class="check-card">
          <input type="checkbox" value="${escapeAttr(item.raw)}" ${index === 0 ? "checked" : ""} />
          <span><strong>${escapeHtml(item.code)}</strong><small>${escapeHtml(item.title)}</small></span>
        </label>
      `,
    )
    .join("")
    : '<p class="empty-state">Tiada Standard Pembelajaran untuk pilihan ini.</p>';
}

function getSelectedSubject() {
  return appData.subjects.find((subject) => subject.name === el.subjectSelect.value) || appData.subjects[0];
}

function getSubjectContents() {
  return getSelectedSubject()?.contents || [];
}

function getSelectedContent() {
  return getSubjectContents().find((content) => content.id === el.contentSelect.value) || getSubjectContents()[0];
}

function getSelectedLearning() {
  const content = getSelectedContent();
  const checked = [...el.learningCheckboxes.querySelectorAll("input:checked")].map((input) => input.value);
  return content?.learning?.filter((item) => checked.includes(item.raw)) || [];
}

function renderStudents() {
  const className = el.classSelect.value;
  const students = appData.classes[className] || [];

  if (!students.length) {
    el.studentRows.innerHTML = '<tr><td colspan="9" class="empty-state">Pilih kelas untuk memaparkan senarai murid.</td></tr>';
    updateRecordSummary();
    return;
  }

  el.studentRows.innerHTML = students
    .map(
      (name, index) => `
        <tr>
          <td>${index + 1}</td>
          <td class="student-name">${escapeHtml(name)}</td>
          <td colspan="7">
            <div class="tp-options" data-student="${escapeAttr(name)}">
              ${["1", "2", "3", "4", "5", "6", "TD"]
                .map((tp) => `<button type="button" class="tp-button ${tp === "TD" ? "td" : ""}" data-tp="${tp}">${tp === "TD" ? "TD" : `TP ${tp}`}</button>`)
                .join("")}
            </div>
          </td>
        </tr>
      `,
    )
    .join("");

  el.studentRows.querySelectorAll(".tp-button").forEach((button) => {
    button.addEventListener("click", () => {
      const student = button.closest(".tp-options").dataset.student;
      currentSelections[student] = button.dataset.tp;
      renderTpSelection(student);
      updateRecordSummary();
    });
  });

  updateRecordSummary();
}

function renderTpSelection(student) {
  const row = el.studentRows.querySelector(`[data-student="${CSS.escape(student)}"]`);
  row.querySelectorAll(".tp-button").forEach((button) => {
    button.classList.toggle("selected", button.dataset.tp === currentSelections[student]);
  });
}

function applyBulkTp(tp) {
  const students = appData.classes[el.classSelect.value] || [];
  students.forEach((student) => {
    currentSelections[student] = tp;
    renderTpSelection(student);
  });
  updateRecordSummary();
}

function updateRecordSummary() {
  const students = appData.classes[el.classSelect.value] || [];
  const selected = students.filter((student) => currentSelections[student]).length;
  el.recordSummary.textContent = students.length
    ? `${selected}/${students.length} murid telah ditetapkan TP.`
    : "Tiada murid dipilih.";
}

async function saveRecordBatch(event) {
  event.preventDefault();
  const learning = getSelectedLearning();
  const students = appData.classes[el.classSelect.value] || [];

  if (!students.length || !learning.length) {
    setStatus("Sila pilih kelas dan sekurang-kurangnya satu Standard Pembelajaran.", true);
    showStatusPopup("error", "Tidak Dapat Menyimpan", "Sila pilih kelas dan sekurang-kurangnya satu Standard Pembelajaran.");
    return;
  }

  const missing = students.filter((student) => !currentSelections[student]);
  if (missing.length) {
    setStatus("Lengkapkan TP atau TD untuk semua murid sebelum menyimpan.", true);
    showStatusPopup("error", "Tidak Dapat Menyimpan", "Lengkapkan TP atau TD untuk semua murid sebelum menyimpan.");
    return;
  }

  const content = getSelectedContent();
  const timestamp = new Date().toISOString();
  const nextRecords = [];

  students.forEach((student) => {
    learning.forEach((standard) => {
      nextRecords.push({
        id: `${el.classSelect.value}|${student}|${el.subjectSelect.value}|${content.raw}|${standard.raw}`,
        timestamp,
        date: el.recordDate.value,
        student,
        subject: el.subjectSelect.value,
        theme: el.subjectSelect.value,
        pentaksiran: el.subjectSelect.value,
        assessment: el.subjectSelect.value,
        contentCode: content.code,
        contentTitle: content.title,
        contentRaw: content.raw,
        learningCode: standard.code,
        learningTitle: standard.title,
        learningRaw: standard.raw,
        skill: el.skillSelect.value,
        className: el.classSelect.value,
        tp: currentSelections[student],
      });
    });
  });

  setStatus("Menyimpan rekod...", false);
  showStatusPopup("loading", "Menyimpan Rekod", `${nextRecords.length} rekod sedang dihantar ke Google Sheet.`);
  const saved = await saveRecordBatchToStore(nextRecords);
  if (!saved) {
    showStatusPopup("error", "Simpanan Gagal", "Rekod gagal disimpan ke Google Sheet. Semak sambungan dan akses Apps Script.");
    return;
  }

  currentSelections = {};
  renderStudents();
  renderFilters();
  renderDashboard();
  renderIndividualFilters();
  renderIndividualSlip();
  setStatus("Rekod berjaya disimpan dan dikemaskini.", false);
  showStatusPopup("success", "Rekod Berjaya Disimpan", `${nextRecords.length} rekod telah disimpan dan dashboard dikemaskini.`);
}

async function saveRecordBatchToStore(nextRecords) {
  if (!APPS_SCRIPT_URL) {
    mergeRecords(nextRecords);
    saveLocalRecords();
    return true;
  }

  try {
    await fetch(APPS_SCRIPT_URL, {
      body: JSON.stringify({
        action: "saveRecords",
        records: nextRecords,
      }),
      method: "POST",
      mode: "no-cors",
    });
    mergeRecords(nextRecords);
    saveLocalRecords();
    return true;
  } catch (error) {
    console.error(error);
    setStatus("Rekod gagal disimpan ke Google Sheet. Semak URL Apps Script dan akses Web App.", true);
    return false;
  }
}

function mergeRecords(nextRecords) {
  normalizeRecords(nextRecords).forEach((nextRecord) => {
    const existingIndex = records.findIndex((record) => record.id === nextRecord.id);
    if (existingIndex >= 0) {
      records[existingIndex] = nextRecord;
    } else {
      records.push(nextRecord);
    }
  });
}

function setStatus(message, isError) {
  el.saveStatus.textContent = message;
  el.saveStatus.style.borderColor = isError ? "#fecdd3" : "#b9d6de";
  el.saveStatus.style.background = isError ? "#fff1f2" : "#e8f3f6";
  el.saveStatus.style.color = isError ? "#9f1239" : "#0f4657";
}

function showStatusPopup(type, title, message) {
  el.statusModal.hidden = false;
  el.statusModal.dataset.type = type;
  el.statusTitle.textContent = title;
  el.statusMessage.textContent = message;
  el.statusLoader.hidden = type !== "loading";
  el.statusClose.hidden = type === "loading";
}

function hideStatusPopup() {
  el.statusModal.hidden = true;
}

function switchTab(tab) {
  el.tabs.forEach((button) => button.classList.toggle("active", button.dataset.tab === tab));
  el.recordTab.classList.toggle("active", tab === "record");
  el.dashboardTab.classList.toggle("active", tab === "dashboard");
  el.individualTab.classList.toggle("active", tab === "individual");

  if (tab === "dashboard") {
    loadRecordData().then(() => {
      renderFilters();
      renderDashboard();
    });
  }

  if (tab === "individual") {
    loadRecordData().then(() => {
      renderIndividualFilters();
      renderIndividualSlip();
    });
  }
}

function renderFilters() {
  const selected = {
    className: el.filterClass.value || "all",
    subject: el.filterSubject.value || "all",
    content: el.filterContent.value || "all",
    learning: el.filterLearning.value || "all",
  };
  const classes = unique(records.map((record) => record.className)).sort(naturalSort);
  const subjects = unique(records.map(getRecordSubject)).sort(naturalSort);
  const contents = unique(
    records.map((record) => `${getRecordSubject(record)}|${record.contentRaw || `${record.contentCode} ${record.contentTitle}`}`),
  ).sort(naturalSort);
  const learning = unique(records.map((record) => `${record.learningCode}|${record.learningTitle}`));

  el.filterClass.innerHTML = buildOptionHtml("Semua Kelas", classes.map((className) => [className, className]));
  el.filterSubject.innerHTML = buildOptionHtml("Semua Subjek", subjects.map((subject) => [subject, subject]));
  el.filterContent.innerHTML = buildOptionHtml(
    "Semua Standard Kandungan",
    contents.map((value) => {
      const [subject, content] = value.split("|");
      return [value, `${content} (${subject})`];
    }),
  );
  el.filterLearning.innerHTML =
    '<option value="all">Semua Standard Pembelajaran</option>' +
    learning
      .map((value) => {
        const [code, title] = value.split("|");
        return `<option value="${code}">${code} ${title}</option>`;
      })
      .join("");

  restoreFilterValue(el.filterClass, selected.className);
  restoreFilterValue(el.filterSubject, selected.subject);
  restoreFilterValue(el.filterContent, selected.content);
  restoreFilterValue(el.filterLearning, selected.learning);
}

function renderDashboard() {
  const filtered = getFilteredRecords();
  const learningColumns = getLearningColumns(filtered);
  const rows = groupByStudentAndContent(filtered);

  if (!filtered.length) {
    el.analysisHead.innerHTML = "";
    el.analysisBody.innerHTML = '<tr><td class="empty-state">Belum ada rekod untuk tapisan semasa.</td></tr>';
    return;
  }

  el.analysisHead.innerHTML = `
    <tr>
      <th>Nama Murid</th>
      <th>Kelas</th>
      <th>Standard Kandungan</th>
      ${learningColumns
        .map((column) => `<th class="sp-header">${column.code}<small>${column.skill}</small></th>`)
        .join("")}
      <th>Purata TP</th>
    </tr>
  `;

  el.analysisBody.innerHTML = rows
    .map(({ student, className, contentLabel, standardsByCode }) => {
      const numericTp = learningColumns
        .map((column) => standardsByCode[column.code]?.tp)
        .filter((tp) => tp && tp !== "TD")
        .map(Number);
      return `
        <tr>
          <td><strong>${student}</strong></td>
          <td>${className}</td>
          <td class="standard-cell">${contentLabel}</td>
          ${learningColumns.map((column) => renderTpCell(standardsByCode[column.code])).join("")}
          <td class="average-cell">${formatAverage(average(numericTp))}</td>
        </tr>
      `;
    })
    .join("");
}

function getFilteredRecords() {
  return records.filter((record) => {
    const recordSubject = getRecordSubject(record);
    const recordContent = `${recordSubject}|${record.contentRaw || `${record.contentCode} ${record.contentTitle}`}`;
    if (el.filterClass.value !== "all" && record.className !== el.filterClass.value) return false;
    if (el.filterSubject.value !== "all" && recordSubject !== el.filterSubject.value) return false;
    if (el.filterContent.value !== "all" && recordContent !== el.filterContent.value) return false;
    if (el.filterLearning.value !== "all" && record.learningCode !== el.filterLearning.value) return false;
    if (el.filterStart.value && record.date < el.filterStart.value) return false;
    if (el.filterEnd.value && record.date > el.filterEnd.value) return false;
    return true;
  });
}

function groupByStudentAndContent(source) {
  const grouped = new Map();
  source.forEach((record) => {
    const key = `${record.student}|${record.className}|${record.contentCode}`;
    if (!grouped.has(key)) {
      grouped.set(key, {
        student: record.student,
        className: record.className,
        contentLabel: `<strong>${record.contentCode} ${record.contentTitle}</strong><small>${record.skill}</small>`,
        standardsByCode: {},
      });
    }
    grouped.get(key).standardsByCode[record.learningCode] = record;
  });
  return [...grouped.values()].sort(
    (a, b) => a.student.localeCompare(b.student) || a.contentLabel.localeCompare(b.contentLabel),
  );
}

function getLearningColumns(source) {
  const columns = new Map();
  source.forEach((record) => {
    if (!columns.has(record.learningCode)) {
      columns.set(record.learningCode, {
        code: record.learningCode,
        skill: record.skill,
      });
    }
  });
  return [...columns.values()].sort((a, b) => naturalSort(a.code, b.code));
}

function renderTpCell(record) {
  if (!record) return '<td class="tp-cell">-</td>';
  const markClass = record.tp === "TD" ? "td-mark" : "";
  return `
    <td class="tp-cell ${markClass}">
      ${record.tp === "TD" ? "TD" : `TP ${record.tp}`}
      <span class="tp-date">${formatShortDate(record.date)}</span>
    </td>
  `;
}


function renderIndividualFilters() {
  const selected = {
    className: el.individualClass.value || "",
    assessment: el.individualAssessment.value || "all",
    student: el.individualStudent.value || "",
  };

  const classOptions = unique([...Object.keys(appData.classes), ...records.map((record) => record.className)]).sort(naturalSort);
  el.individualClass.innerHTML =
    '<option value="">Pilih kelas</option>' +
    classOptions.map((className) => `<option value="${escapeAttr(className)}">${escapeHtml(className)}</option>`).join("");
  restoreSelectValue(el.individualClass, selected.className, "");

  const assessmentSource = records.filter((record) => !el.individualClass.value || record.className === el.individualClass.value);
  const assessments = unique(assessmentSource.map(getRecordAssessment)).sort(naturalSort);
  el.individualAssessment.innerHTML =
    '<option value="all">Semua Pentaksiran</option>' +
    assessments
      .map((assessment) => `<option value="${escapeAttr(assessment)}">${escapeHtml(assessment)}</option>`)
      .join("");
  restoreSelectValue(el.individualAssessment, selected.assessment, "all");

  renderIndividualStudentOptions(selected.student);
}

function renderIndividualStudentOptions(previousStudent = "") {
  const className = el.individualClass.value;
  const assessment = el.individualAssessment.value;
  const source = records.filter((record) => {
    if (className && record.className !== className) return false;
    if (assessment !== "all" && getRecordAssessment(record) !== assessment) return false;
    return true;
  });
  const students = unique(source.map((record) => record.student)).sort(naturalSort);

  el.individualStudent.innerHTML =
    '<option value="">Pilih murid</option>' +
    students.map((student) => `<option value="${escapeAttr(student)}">${escapeHtml(student)}</option>`).join("");
  restoreSelectValue(el.individualStudent, previousStudent, "");
}

function renderIndividualSlip() {
  const className = el.individualClass.value;
  const assessment = el.individualAssessment.value;
  const student = el.individualStudent.value;

  if (!records.length) {
    el.individualSlipContent.innerHTML = '<div class="empty-state">Belum ada rekod disimpan untuk menjana slip individu.</div>';
    return;
  }

  if (!className || !student) {
    el.individualSlipContent.innerHTML = '<div class="empty-state">Pilih kelas dan nama murid untuk memaparkan slip individu.</div>';
    return;
  }

  const slipRecords = getIndividualSlipRecords(className, assessment, student);

  if (!slipRecords.length) {
    el.individualSlipContent.innerHTML = '<div class="empty-state">Tiada rekod TP ditemui untuk pilihan ini.</div>';
    return;
  }

  const numericTp = slipRecords
    .map((record) => record.tp)
    .filter((tp) => tp && tp !== "TD")
    .map(Number)
    .filter((tp) => !Number.isNaN(tp));
  const averageTp = average(numericTp);
  const counts = countTpValues(slipRecords);
  const assessmentLabel = assessment === "all" ? "Semua Pentaksiran" : assessment;
  const dateRange = getRecordDateRange(slipRecords);

  el.individualSlipContent.innerHTML = `
    <article class="slip-card">
      <div class="slip-header">
        <div>
          <p class="eyebrow">Slip Individu PBD</p>
          <h2>${escapeHtml(student)}</h2>
          <p class="slip-subtitle">${escapeHtml(className)} • ${escapeHtml(assessmentLabel)}</p>
        </div>
        <div class="slip-stamp">
          <span>Tarikh Rekod</span>
          <strong>${escapeHtml(dateRange)}</strong>
        </div>
      </div>

      <div class="slip-kpi-grid">
        <article>
          <span>Jumlah SP</span>
          <strong>${slipRecords.length}</strong>
        </article>
        <article>
          <span>Purata TP</span>
          <strong>${formatAverage(averageTp)}</strong>
        </article>
        <article>
          <span>TP Tertinggi</span>
          <strong>${numericTp.length ? Math.max(...numericTp) : "-"}</strong>
        </article>
        <article>
          <span>TP Terendah</span>
          <strong>${numericTp.length ? Math.min(...numericTp) : "-"}</strong>
        </article>
      </div>

      <div class="slip-tp-strip" aria-label="Ringkasan tahap penguasaan">
        ${["1", "2", "3", "4", "5", "6", "TD"]
          .map((tp) => `<span class="tp-count tp-${tp}">${tp === "TD" ? "TD" : `TP ${tp}`}: <strong>${counts[tp] || 0}</strong></span>`)
          .join("")}
      </div>

      <div class="slip-table-wrap">
        <table class="slip-table">
          <thead>
            <tr>
              <th>Bil</th>
              <th>Standard Kandungan</th>
              <th>Standard Pembelajaran</th>
              <th>TP</th>
              <th>Tarikh</th>
            </tr>
          </thead>
          <tbody>
            ${slipRecords.map(renderSlipRow).join("")}
          </tbody>
        </table>
      </div>
    </article>
  `;
}

function getIndividualSlipRecords(className, assessment, student) {
  return records
    .filter((record) => {
      if (record.className !== className) return false;
      if (record.student !== student) return false;
      if (assessment !== "all" && getRecordAssessment(record) !== assessment) return false;
      return true;
    })
    .sort(
      (a, b) =>
        naturalSort(getRecordAssessment(a), getRecordAssessment(b)) ||
        naturalSort(a.contentCode, b.contentCode) ||
        naturalSort(a.learningCode, b.learningCode) ||
        naturalSort(a.date, b.date),
    );
}

function renderSlipRow(record, index) {
  const assessment = getRecordAssessment(record);
  const contentText = `${record.contentCode} ${record.contentTitle}`.trim() || record.contentRaw || "-";
  const learningText = `${record.learningCode} ${record.learningTitle}`.trim() || record.learningRaw || "-";
  const skillText = record.skill ? ` • ${record.skill}` : "";
  return `
    <tr>
      <td class="slip-no">${index + 1}</td>
      <td class="slip-standard"><strong>${escapeHtml(contentText)}</strong><small>${escapeHtml(assessment)}${escapeHtml(skillText)}</small></td>
      <td class="slip-learning"><strong>${escapeHtml(record.learningCode || "-")}</strong><small>${escapeHtml(record.learningTitle || learningText)}</small></td>
      <td class="slip-tp">${renderSlipTpBadge(record.tp)}</td>
      <td class="slip-date">${escapeHtml(formatDisplayDate(record.date))}</td>
    </tr>
  `;
}

function renderSlipTpBadge(tp) {
  const value = String(tp || "-");
  const badgeClass = value === "TD" ? "tp-TD" : `tp-${value}`;
  return `<span class="slip-tp-badge ${badgeClass}">${value === "TD" ? "TD" : `TP ${escapeHtml(value)}`}</span>`;
}

function printIndividualSlip() {
  const source = el.individualSlipContent;
  const slip = source?.querySelector(".slip-card");
  if (!slip) {
    alert("Sila pilih kelas dan murid yang mempunyai rekod TP sebelum mencetak slip.");
    return;
  }

  const rowCount = slip.querySelectorAll("tbody tr").length;
  const densityClass = rowCount >= 22 ? "slip-ultra-compact" : rowCount >= 14 ? "slip-compact" : "";
  const printedAt = new Intl.DateTimeFormat("ms-MY", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
  }).format(new Date());

  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    alert("Popup cetakan disekat. Sila benarkan popup untuk mencetak slip.");
    return;
  }

  printWindow.document.write(`
    <!doctype html>
    <html lang="ms">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Slip Individu PBD</title>
        <style>
          * { box-sizing: border-box; }
          body { margin: 0; background: #ffffff; color: #172033; font-family: Arial, Helvetica, sans-serif; font-size: 9px; line-height: 1.18; }
          .print-page { width: 210mm; min-height: 297mm; margin: 0 auto; padding: 8mm; background: #ffffff; }
          .print-note { border-bottom: 1px solid #cbd5e1; color: #64748b; font-size: 7px; margin-bottom: 5px; padding-bottom: 4px; text-align: right; }
          .slip-card { border: 0; box-shadow: none; padding: 0; }
          .slip-header { align-items: center; border: 1px solid #0f766e; border-radius: 8px; display: flex; justify-content: space-between; gap: 10px; margin-bottom: 5px; padding: 7px 8px; }
          .eyebrow { color: #0f766e; font-size: 7px; font-weight: 800; letter-spacing: .04em; margin: 0 0 2px; text-transform: uppercase; }
          .slip-header h2 { font-size: 15px; line-height: 1.05; margin: 0; text-transform: uppercase; }
          .slip-subtitle { color: #475569; font-size: 8px; font-weight: 700; margin: 2px 0 0; }
          .slip-stamp { border-left: 1px solid #cbd5e1; min-width: 34mm; padding-left: 8px; text-align: right; }
          .slip-stamp span { color: #64748b; display: block; font-size: 7px; }
          .slip-stamp strong { display: block; font-size: 8px; }
          .slip-kpi-grid { display: grid; gap: 4px; grid-template-columns: repeat(4, 1fr); margin-bottom: 5px; }
          .slip-kpi-grid article { border: 1px solid #cbd5e1; border-radius: 6px; padding: 5px; }
          .slip-kpi-grid span { color: #64748b; display: block; font-size: 7px; }
          .slip-kpi-grid strong { display: block; font-size: 12px; margin-top: 1px; }
          .slip-tp-strip { display: grid; gap: 3px; grid-template-columns: repeat(7, 1fr); margin-bottom: 5px; }
          .tp-count { border: 1px solid #cbd5e1; border-radius: 999px; font-size: 7px; font-weight: 800; padding: 3px 4px; text-align: center; }
          table { border-collapse: collapse; table-layout: fixed; width: 100%; }
          th, td { border: .6px solid #cbd5e1; font-size: 7.4px; line-height: 1.12; overflow-wrap: anywhere; padding: 3px 4px; vertical-align: top; }
          th { background: #edf7f6; font-size: 7px; font-weight: 900; text-transform: uppercase; }
          th:first-child, td:first-child { text-align: center; width: 7mm; }
          th:nth-child(2), td:nth-child(2) { width: 54mm; }
          th:nth-child(4), td:nth-child(4) { text-align: center; width: 15mm; }
          th:nth-child(5), td:nth-child(5) { text-align: center; width: 18mm; }
          small { color: #64748b; display: block; font-size: 6.4px; line-height: 1.08; margin-top: 1px; }
          .slip-tp-badge { border: 1px solid #cbd5e1; border-radius: 999px; display: inline-block; font-size: 7px; font-weight: 900; padding: 2px 4px; white-space: nowrap; }
          .tp-TD { color: #be123c; }
          .slip-compact th, .slip-compact td { font-size: 6.8px; padding: 2.3px 3px; }
          .slip-compact small { font-size: 5.8px; }
          .slip-ultra-compact th, .slip-ultra-compact td { font-size: 6px; line-height: 1.05; padding: 1.6px 2.2px; }
          .slip-ultra-compact small { font-size: 5px; }
          .slip-ultra-compact .slip-header { padding: 5px 7px; }
          .slip-ultra-compact .slip-kpi-grid article { padding: 3px 4px; }
          @media print {
            @page { size: A4 portrait; margin: 6mm; }
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .print-page { margin: 0; min-height: auto; padding: 0; width: auto; }
            tr, td, th { break-inside: avoid; page-break-inside: avoid; }
          }
        </style>
      </head>
      <body>
        <main class="print-page ${densityClass}">
          <div class="print-note">Dicetak: ${printedAt}</div>
          ${source.innerHTML}
        </main>
      </body>
    </html>
  `);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

function countTpValues(source) {
  return source.reduce((result, record) => {
    const tp = String(record.tp || "-");
    result[tp] = (result[tp] || 0) + 1;
    return result;
  }, {});
}

function getRecordDateRange(source) {
  const dates = unique(source.map((record) => record.date).filter(Boolean)).sort(naturalSort);
  if (!dates.length) return "-";
  if (dates.length === 1) return formatDisplayDate(dates[0]);
  return `${formatDisplayDate(dates[0])} - ${formatDisplayDate(dates[dates.length - 1])}`;
}

function printReport() {
  const source = document.querySelector(".print-content");
  const table = source?.querySelector(".analysis-table");
  const rowCount = table?.querySelectorAll("tbody tr")?.length || 0;
  const columnCount = table?.querySelectorAll("thead th")?.length || 0;
  const densityClass = columnCount >= 10 || rowCount >= 28 ? "ultra-compact" : columnCount >= 7 || rowCount >= 18 ? "compact" : "normal";
  const pageOrientation = columnCount >= 8 ? "landscape" : "portrait";
  const printedAt = new Intl.DateTimeFormat("ms-MY", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
  }).format(new Date());

  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    alert("Popup cetakan disekat. Sila benarkan popup untuk mencetak laporan.");
    return;
  }

  printWindow.document.write(`
    <!doctype html>
    <html lang="ms">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Laporan PEREKODAN PBD</title>
        <style>
          * { box-sizing: border-box; }
          html { background: #ffffff; }
          body {
            margin: 0;
            background: #ffffff;
            color: #18212f;
            font-family: Arial, Helvetica, sans-serif;
            font-size: 10px;
            line-height: 1.25;
          }
          .print-page {
            width: ${pageOrientation === "landscape" ? "297mm" : "210mm"};
            min-height: ${pageOrientation === "landscape" ? "210mm" : "297mm"};
            margin: 0 auto;
            background: #ffffff;
            padding: 8mm;
          }
          .print-title {
            align-items: center;
            border-bottom: 1px solid #cbd5e1;
            display: flex;
            justify-content: space-between;
            gap: 10px;
            margin-bottom: 6px;
            padding-bottom: 6px;
          }
          .print-title h2 { font-size: 13px; line-height: 1.1; margin: 0; text-transform: uppercase; }
          .print-title p { color: #64748b; font-size: 8px; margin: 0; text-align: right; }
          .table-wrap, .report-table-wrap { border: 0; border-radius: 0; overflow: visible; }
          table { border-collapse: collapse; table-layout: fixed; width: 100%; }
          th, td {
            border: 0.6px solid #cbd5e1;
            font-size: 8.2px;
            line-height: 1.15;
            overflow-wrap: anywhere;
            padding: 3px 4px;
            text-align: left;
            vertical-align: top;
          }
          th {
            background: #edf2f5;
            color: #111827;
            font-size: 7.8px;
            font-weight: 800;
            text-transform: uppercase;
          }
          th:first-child, td:first-child { width: 18%; }
          th:nth-child(2), td:nth-child(2) { width: 8%; }
          th:nth-child(3), td:nth-child(3) { width: 22%; }
          th:last-child, td:last-child { width: 7%; }
          small, .tp-date {
            color: #64748b;
            display: block;
            font-size: 6.8px;
            line-height: 1.1;
            margin-top: 1px;
          }
          .standard-cell strong { display: inline; font-size: 8px; }
          .standard-cell small { display: block; }
          .tp-cell, .average-cell { font-weight: 800; text-align: center; white-space: nowrap; }
          .td-mark { color: #be123c; }
          .empty-state { color: #64748b; padding: 10px; text-align: center; }
          .compact th, .compact td { font-size: 7.2px; padding: 2.4px 3px; }
          .compact th { font-size: 6.8px; }
          .compact small, .compact .tp-date { font-size: 5.8px; }
          .compact .standard-cell strong { font-size: 7px; }
          .ultra-compact th, .ultra-compact td { font-size: 6.4px; line-height: 1.08; padding: 1.8px 2.4px; }
          .ultra-compact th { font-size: 6px; }
          .ultra-compact small, .ultra-compact .tp-date { font-size: 5.2px; }
          .ultra-compact .standard-cell strong { font-size: 6.2px; }
          .ultra-compact th:first-child, .ultra-compact td:first-child { width: 16%; }
          .ultra-compact th:nth-child(2), .ultra-compact td:nth-child(2) { width: 7%; }
          .ultra-compact th:nth-child(3), .ultra-compact td:nth-child(3) { width: 20%; }
          .ultra-compact th:last-child, .ultra-compact td:last-child { width: 6%; }
          @media print {
            @page { size: A4 ${pageOrientation}; margin: 6mm; }
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .print-page { margin: 0; padding: 0; width: auto; min-height: auto; }
            thead { display: table-header-group; }
            tr, td, th { break-inside: avoid; page-break-inside: avoid; }
          }
        </style>
      </head>
      <body>
        <main class="print-page ${densityClass}">
          <div class="print-title">
            <div>
              <h2>Laporan Analisis PBD</h2>
            </div>
            <p>Dicetak: ${printedAt}<br />Paparan: ${rowCount} baris, ${columnCount} lajur</p>
          </div>
          ${source.innerHTML}
        </main>
      </body>
    </html>
  `);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

function saveLocalRecords() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function loadLocalRecords() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function buildOptionHtml(allLabel, options) {
  return (
    `<option value="all">${escapeHtml(allLabel)}</option>` +
    options.map(([value, label]) => `<option value="${escapeAttr(value)}">${escapeHtml(label)}</option>`).join("")
  );
}

function restoreFilterValue(select, value) {
  select.value = [...select.options].some((option) => option.value === value) ? value : "all";
}

function getRecordSubject(record) {
  return record.subject || record.theme || "Tanpa Subjek";
}

function getRecordAssessment(record) {
  return record.pentaksiran || record.assessment || record.subject || record.theme || "Tanpa Pentaksiran";
}

function restoreSelectValue(select, value, fallback = "") {
  select.value = [...select.options].some((option) => option.value === value) ? value : fallback;
}

function normalizeRecords(source) {
  return source.map((record) => ({
    ...record,
    contentCode: String(record.contentCode || ""),
    date: normalizeRecordDate(record.date),
    learningCode: String(record.learningCode || ""),
    pentaksiran: String(record.pentaksiran || record.assessment || record.subject || record.theme || ""),
    assessment: String(record.assessment || record.pentaksiran || record.subject || record.theme || ""),
    tp: String(record.tp || ""),
  }));
}

function normalizeRecordDate(value) {
  if (!value) return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
  }).format(date);
}

function normalize(value) {
  return String(value || "")
    .trim()
    .toUpperCase();
}

function splitStandardText(value) {
  const text = String(value || "").trim();
  const match = text.match(/^(\d+(?:\.\d+)*)(?:\s+(.+))?$/);
  return {
    code: match ? match[1] : text,
    title: match && match[2] ? match[2] : text,
  };
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttr(value) {
  return escapeHtml(value);
}

function average(values) {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function formatAverage(value) {
  return value ? value.toFixed(2) : "-";
}

function formatShortDate(value) {
  const date = new Date(`${value}T00:00:00`);
  return `${date.getDate()}/${date.getMonth() + 1}`;
}

function formatDisplayDate(value) {
  if (!value) return "-";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ms-MY", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function getTodayMalaysia() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
  })
    .formatToParts(new Date())
    .reduce((result, part) => {
      result[part.type] = part.value;
      return result;
    }, {});

  return `${parts.year}-${parts.month}-${parts.day}`;
}

function naturalSort(a, b) {
  return a.localeCompare(b, undefined, { numeric: true });
}

window.printReport = printReport;
window.printIndividualSlip = printIndividualSlip;
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

