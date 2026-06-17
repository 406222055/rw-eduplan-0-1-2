const state = {
  teachers: [],
  classes: [],
  schedules: [],
  assignments: [],
  submissions: [],
  progress: [],
  studentSummary: [],
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

function toast(message) {
  const node = $("#toast");
  node.textContent = message;
  node.classList.add("show");
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => node.classList.remove("show"), 2200);
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "请求失败");
  return data;
}

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function fillSelects() {
  const classOptions = state.classes
    .map((item) => `<option value="${item.id}">${item.name}</option>`)
    .join("");
  const teacherOptions = state.teachers
    .map((item) => `<option value="${item.id}">${item.name} · ${item.subject}</option>`)
    .join("");
  $$('select[name="classId"]').forEach((node) => {
    node.innerHTML = classOptions;
  });
  $$('select[name="teacherId"]').forEach((node) => {
    node.innerHTML = teacherOptions;
  });
  $('select[name="assignmentId"]').innerHTML = state.assignments
    .map((item) => `<option value="${item.id}">${item.title} · ${item.className}</option>`)
    .join("");
}

function renderSummary(summary) {
  const items = [
    ["班级", summary.classCount],
    ["排课", summary.scheduleCount],
    ["作业", summary.assignmentCount],
    ["待批改", summary.pendingReview],
    ["平均分", summary.averageScore],
    ["需关注", summary.attentionCount],
  ];
  $("#summary").innerHTML = items
    .map(([label, value]) => `<article class="metric"><span>${label}</span><strong>${value}</strong></article>`)
    .join("");
}

function formatDateTime(value) {
  return value ? value.replace("T", " ") : "";
}

function renderSchedules() {
  $("#scheduleList").innerHTML = state.schedules
    .map(
      (item) => `
      <article class="item">
        <div>
          <h3>${item.title}</h3>
          <div class="meta">
            <span>${item.className}</span>
            <span>${item.teacherName}</span>
            <span>${item.room}</span>
            <span>${formatDateTime(item.startsAt)} - ${formatDateTime(item.endsAt)}</span>
          </div>
        </div>
        <span class="pill">已排课</span>
      </article>
    `,
    )
    .join("");
}

function renderAssignments() {
  $("#assignmentList").innerHTML = state.assignments
    .map(
      (item) => `
      <article class="item">
        <div>
          <h3>${item.title}</h3>
          <p>${item.description}</p>
          <div class="meta">
            <span>${item.className}</span>
            <span>${item.teacherName}</span>
            <span>截止 ${item.dueDate}</span>
          </div>
        </div>
        <span class="pill warning">已发布</span>
      </article>
    `,
    )
    .join("");
}

function renderSubmissions() {
  $("#submissionList").innerHTML = state.submissions
    .map((item) => {
      const reviewed = item.status === "reviewed";
      return `
        <article class="item">
          <div>
            <h3>${item.studentName} · ${item.assignmentTitle}</h3>
            <p>${item.content}</p>
            <div class="meta">
              <span>提交 ${new Date(item.submittedAt).toLocaleString("zh-CN")}</span>
              ${reviewed ? `<span>得分 ${item.score}</span><span>${item.feedback || "无评语"}</span>` : ""}
            </div>
          </div>
          ${
            reviewed
              ? '<span class="pill">已批改</span>'
              : `<form class="review-form" data-id="${item.id}">
                  <label>分数<input name="score" type="number" min="0" max="100" required /></label>
                  <label>评语<input name="feedback" placeholder="给学生的反馈" /></label>
                  <button type="submit">批改</button>
                </form>`
          }
        </article>
      `;
    })
    .join("");
}

function renderProgress() {
  $("#progressList").innerHTML = state.progress
    .map((item) => {
      const percent = Math.min(100, Math.round((item.completedLessons / item.totalLessons) * 100));
      return `
        <article class="item">
          <div>
            <h3>${item.studentName} · ${item.courseName}</h3>
            <p>${item.note || "暂无备注"}</p>
            <div class="meta">
              <span>${item.className}</span>
              <span>${item.completedLessons}/${item.totalLessons} 课时</span>
              <span>掌握度 ${item.mastery}%</span>
            </div>
          </div>
          <div>
            <span class="pill ${item.risk === "attention" ? "danger" : ""}">
              ${item.risk === "attention" ? "需关注" : "正常"}
            </span>
            <div class="progress-bar" aria-label="课时进度"><span style="width:${percent}%"></span></div>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderStudentSummary() {
  const students = state.studentSummary;
  if (!students || students.length === 0) {
    $("#studentSummaryBody").innerHTML = '<tr><td colspan="7" class="empty-row">暂无学生数据</td></tr>';
    $("#studentSummaryFoot").innerHTML = "";
    return;
  }

  const bodyRows = [];
  const footRows = [];

  students.forEach((student) => {
    const isAttention = student.risk === "attention";
    const submissions = student.submissions || [];
    const progressList = student.progress || [];

    const items = [
      ...submissions.map((s) => ({ ...s, kind: "submission" })),
      ...progressList.map((p) => ({ ...p, kind: "progress" })),
    ].sort((a, b) => {
      const dateA = a.submittedAt || a.updatedAt || "";
      const dateB = b.submittedAt || b.updatedAt || "";
      return dateA.localeCompare(dateB);
    });

    if (items.length === 0) {
      bodyRows.push(`
        <tr class="${isAttention ? "risk-row" : ""}">
          <td class="student-cell">
            <span class="student-name">${student.studentName}</span>
            ${isAttention ? '<span class="pill danger small">需关注</span>' : ""}
          </td>
          <td>${student.className || "-"}</td>
          <td colspan="5" class="muted">暂无记录</td>
        </tr>
      `);
    } else {
      items.forEach((item, idx) => {
        if (item.kind === "submission") {
          const isReviewed = item.status === "reviewed";
          bodyRows.push(`
            <tr class="${isAttention ? "risk-row" : ""}">
              ${idx === 0 ? `
                <td class="student-cell" rowspan="${items.length}">
                  <span class="student-name">${student.studentName}</span>
                  ${isAttention ? '<span class="pill danger small">需关注</span>' : ""}
                </td>
                <td rowspan="${items.length}">${student.className || "-"}</td>
              ` : ""}
              <td><span class="type-tag submission-tag">作业</span></td>
              <td>${item.title}</td>
              <td class="score-cell">${isReviewed ? item.score : '<span class="muted">待批改</span>'}</td>
              <td>
                <span class="pill ${isReviewed ? "" : "warning"}">
                  ${isReviewed ? "已批改" : "待批改"}
                </span>
              </td>
              <td class="time-cell">
                ${item.reviewedAt ? new Date(item.reviewedAt).toLocaleString("zh-CN") : '<span class="muted">-</span>'}
              </td>
            </tr>
          `);
        } else {
          const percent = Math.min(
            100,
            Math.round((item.completedLessons / item.totalLessons) * 100),
          );
          bodyRows.push(`
            <tr class="progress-item ${isAttention ? "risk-row" : ""}">
              ${idx === 0 ? `
                <td class="student-cell" rowspan="${items.length}">
                  <span class="student-name">${student.studentName}</span>
                  ${isAttention ? '<span class="pill danger small">需关注</span>' : ""}
                </td>
                <td rowspan="${items.length}">${student.className || "-"}</td>
              ` : ""}
              <td><span class="type-tag progress-tag">进度</span></td>
              <td>
                <div>${item.courseName}</div>
                <div class="meta small">${item.completedLessons}/${item.totalLessons} 课时 · ${item.note || "暂无备注"}</div>
              </td>
              <td class="mastery-cell">
                <div class="mastery-value">${item.mastery}%</div>
                <div class="progress-bar small"><span style="width:${percent}%"></span></div>
              </td>
              <td>
                <span class="pill ${item.mastery < 60 ? "danger" : ""}">
                  掌握度 ${item.mastery}%
                </span>
              </td>
              <td class="time-cell">
                ${new Date(item.updatedAt).toLocaleString("zh-CN")}
              </td>
            </tr>
          `);
        }
      });
    }

    footRows.push(`
      <tr class="avg-row">
        <td class="student-cell">
          <span class="student-name">${student.studentName}</span>
          ${isAttention ? '<span class="pill danger small">需关注</span>' : ""}
        </td>
        <td>${student.className || "-"}</td>
        <td colspan="2" class="avg-label">
          已批改 ${student.reviewedCount || 0} / 共提交 ${student.totalSubmissions || 0}
          ${progressList.length ? ` · 学习进度 ${progressList.length} 项` : ""}
        </td>
        <td class="avg-score" colspan="3">
          平均分：<strong>${student.reviewedCount ? student.averageScore : "—"}</strong>
          ${student.reviewedCount ? "" : '<span class="muted small">(暂无已批改作业)</span>'}
        </td>
      </tr>
    `);
  });

  $("#studentSummaryBody").innerHTML = bodyRows.join("");
  $("#studentSummaryFoot").innerHTML = footRows.join("");
}

function render(data) {
  Object.assign(state, data);
  renderSummary(data.summary);
  fillSelects();
  renderSchedules();
  renderAssignments();
  renderSubmissions();
  renderProgress();
  renderStudentSummary();
}

async function load() {
  const [overview, summary] = await Promise.all([
    request("/api/overview"),
    request("/api/student-summary"),
  ]);
  render({ ...overview, studentSummary: summary.students });
}

async function submitForm(form, url, successText) {
  try {
    await request(url, { method: "POST", body: JSON.stringify(formData(form)) });
    form.reset();
    await load();
    toast(successText);
  } catch (error) {
    toast(error.message);
  }
}

function bindTabs() {
  $$(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      $$(".tab").forEach((node) => node.classList.remove("active"));
      $$(".panel").forEach((node) => node.classList.remove("active"));
      tab.classList.add("active");
      $(`#${tab.dataset.tab}Panel`).classList.add("active");
    });
  });
}

function bindForms() {
  $("#scheduleForm").addEventListener("submit", (event) => {
    event.preventDefault();
    submitForm(event.currentTarget, "/api/schedules", "排课已保存");
  });
  $("#assignmentForm").addEventListener("submit", (event) => {
    event.preventDefault();
    submitForm(event.currentTarget, "/api/assignments", "作业已发布");
  });
  $("#submissionForm").addEventListener("submit", (event) => {
    event.preventDefault();
    submitForm(event.currentTarget, "/api/submissions", "作业已提交");
  });
  $("#progressForm").addEventListener("submit", (event) => {
    event.preventDefault();
    submitForm(event.currentTarget, "/api/progress", "进度已更新");
  });
  $("#submissionList").addEventListener("submit", async (event) => {
    if (!event.target.classList.contains("review-form")) return;
    event.preventDefault();
    try {
      await request(`/api/submissions/${event.target.dataset.id}`, {
        method: "PATCH",
        body: JSON.stringify(formData(event.target)),
      });
      await load();
      toast("批改已保存");
    } catch (error) {
      toast(error.message);
    }
  });
  $("#refreshBtn").addEventListener("click", async () => {
    await load();
    toast("数据已刷新");
  });
}

bindTabs();
bindForms();
load().catch((error) => toast(error.message));
