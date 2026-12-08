/*
 * Northstar Student Records UI
 * Uses the FastAPI endpoints already present in the supplied backend.
 * To point this UI at a different API host, define window.STUDENT_API_BASE
 * before this file loads. When served by FastAPI, the same-origin default is used.
 */

(() => {
  'use strict';

const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);

const API_BASE = (
    window.STUDENT_API_BASE ||
    (isLocal
        ? "http://127.0.0.1:8000"
        : "https://fastapi-and-postgres-vnif.onrender.com")
).replace(/\/$/, "");

  const state = {
    page: 1,
    limit: 10,
    total: 0,
    students: [],
    visibleStudents: [],
    search: '',
    course: '',
    sortBy: '',
    order: 'asc',
    requestId: 0,
    busy: false,
    modalMode: 'create',
    activeStudent: null,
    lastRefresh: null,
    connected: false,
    previousFocus: null,
  };

  const $ = (id) => document.getElementById(id);
  const elements = {
    sidebar: $('sidebar'), mobileScrim: $('mobileScrim'), menuButton: $('menuButton'),
    apiDocsLink: $('apiDocsLink'),
    sidebarStatus: $('sidebarStatus'), todayLabel: $('todayLabel'), navCount: $('navCount'),
    totalStudents: $('totalStudents'), averageMarks: $('averageMarks'),
    strongPerformers: $('strongPerformers'), courseCount: $('courseCount'),
    gradeDonut: $('gradeDonut'), gradedCount: $('gradedCount'), gradeLegend: $('gradeLegend'),
    topCourse: $('topCourse'), topCourseCount: $('topCourseCount'),
    topStudent: $('topStudent'), topScore: $('topScore'), lastRefresh: $('lastRefresh'),
    searchInput: $('searchInput'), courseFilter: $('courseFilter'), courseOptions: $('courseOptions'),
    sortBy: $('sortBy'), sortOrder: $('sortOrder'), pageSize: $('pageSize'),
    refreshButton: $('refreshButton'), clearFiltersButton: $('clearFiltersButton'),
    exportButton: $('exportButton'), addStudentButton: $('addStudentButton'),
    tableBody: $('studentTableBody'), resultsLabel: $('resultsLabel'), pageLabel: $('pageLabel'),
    previousPage: $('previousPage'), nextPage: $('nextPage'),
    studentModal: $('studentModal'), studentForm: $('studentForm'),
    modalTitle: $('modalTitle'), modalEyebrow: $('modalEyebrow'), modalDescription: $('modalDescription'),
    studentIdField: $('studentIdField'), studentId: $('studentId'), studentName: $('studentName'),
    studentEmail: $('studentEmail'), studentCourse: $('studentCourse'), studentAge: $('studentAge'),
    studentMarks: $('studentMarks'), formError: $('formError'), saveStudentButton: $('saveStudentButton'),
    closeModalButton: $('closeModalButton'), cancelModalButton: $('cancelModalButton'),
    detailModal: $('detailModal'), studentDetailContent: $('studentDetailContent'),
    closeDetailButton: $('closeDetailButton'), detailCloseButton: $('detailCloseButton'),
    detailEditButton: $('detailEditButton'), toastRegion: $('toastRegion'),
  };

  const gradePalette = [
    { grade: 'A+', color: '#65d5ad' },
    { grade: 'A', color: '#83aaff' },
    { grade: 'B+', color: '#9b8cff' },
    { grade: 'B', color: '#6c9ecb' },
    { grade: 'C', color: '#efbb70' },
    { grade: 'F', color: '#e9848c' },
  ];

  const icon = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"></path></svg>',
    alert: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 9v4M12 17h.01"></path><path d="M10.3 3.9 2.5 18a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"></path></svg>',
    eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"></path><circle cx="12" cy="12" r="2.5"></circle></svg>',
    edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5 5 5M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20Z"></path></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3"></path></svg>',
    people: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5"></circle><path d="M2.8 20c.5-3.6 2.6-5.5 6.2-5.5s5.7 1.9 6.2 5.5M16 5.2a3.5 3.5 0 0 1 0 6.7M17.4 14.8c2.2.7 3.4 2.4 3.8 5.2"></path></svg>',
  };

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[char]);
  }

  function initials(name) {
    return String(name || '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase() || '?';
  }

  function gradeForMarks(marks) {
    const score = Number(marks);
    if (score >= 90) return 'A+';
    if (score >= 80) return 'A';
    if (score >= 70) return 'B+';
    if (score >= 60) return 'B';
    if (score >= 50) return 'C';
    return 'F';
  }

  function gradeClass(grade) {
    if (grade === 'A+' || grade === 'A') return 'grade-a';
    if (grade === 'B+' || grade === 'B') return 'grade-b';
    if (grade === 'C') return 'grade-c';
    return 'grade-f';
  }

  function getErrorMessage(payload, fallback = 'Something went wrong. Please try again.') {
    if (payload && Array.isArray(payload.detail)) {
      return payload.detail.map((item) => {
        const location = Array.isArray(item.loc) ? item.loc.slice(1).join(' → ') : '';
        return location ? `${location}: ${item.msg}` : item.msg;
      }).join(' · ');
    }
    if (payload && typeof payload.detail === 'string') return payload.detail;
    if (payload && typeof payload.message === 'string') return payload.message;
    return fallback;
  }

  async function apiRequest(path, options = {}) {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });
    const raw = await response.text();
    let payload = null;
    if (raw) {
      try { payload = JSON.parse(raw); } catch { payload = { detail: raw }; }
    }
    if (!response.ok) {
      const error = new Error(getErrorMessage(payload, `Request failed (${response.status})`));
      error.status = response.status;
      error.payload = payload;
      throw error;
    }
    return payload;
  }

  function setConnection(connected, message) {
    state.connected = connected;
    elements.sidebarStatus.textContent = message || (connected ? 'API connected' : 'API unavailable');
    const dot = document.querySelector('.online-dot');
    if (dot) {
      dot.style.background = connected ? 'var(--green)' : 'var(--red)';
      dot.style.boxShadow = connected ? '0 0 10px rgba(98,214,173,.45)' : '0 0 10px rgba(241,139,145,.4)';
    }
  }

  function showToast(title, message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast${type === 'error' ? ' error' : ''}`;
    const toastIcon = document.createElement('div');
    toastIcon.className = 'toast-icon';
    toastIcon.innerHTML = type === 'error' ? icon.alert : icon.check;
    const copy = document.createElement('div');
    copy.className = 'toast-copy';
    const heading = document.createElement('strong');
    heading.textContent = title;
    const body = document.createElement('span');
    body.textContent = message;
    copy.append(heading, body);
    toast.append(toastIcon, copy);
    elements.toastRegion.appendChild(toast);
    window.setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(6px)';
      window.setTimeout(() => toast.remove(), 220);
    }, 4200);
  }

  function setTableState(kind, message = '') {
    if (kind === 'loading') {
      elements.tableBody.innerHTML = `<tr><td colspan="6"><div class="loading-state"><span class="spinner"></span><span>${escapeHTML(message || 'Loading your student directory')}</span></div></td></tr>`;
      return;
    }
    if (kind === 'error') {
      elements.tableBody.innerHTML = `<tr><td colspan="6"><div class="error-state"><div class="empty-icon">${icon.alert}</div><strong>We couldn't load the records</strong><p>${escapeHTML(message)}</p><button class="inline-retry" data-table-action="retry">Try again</button></div></td></tr>`;
      return;
    }
    elements.tableBody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><div class="empty-icon">${icon.people}</div><strong>${escapeHTML(message || 'No student records found')}</strong><p>Try changing your search or filters, or add a new student record.</p></div></td></tr>`;
  }

  async function loadStudents({ silent = false } = {}) {
    const requestId = ++state.requestId;
    if (!silent) setTableState('loading');
    elements.refreshButton.classList.add('is-loading');
    state.busy = true;

    const params = new URLSearchParams({ page: String(state.page), limit: String(state.limit) });
    if (state.course.trim()) params.set('course', state.course.trim());
    if (state.sortBy) params.set('sort_by', state.sortBy);
    if (state.sortBy) params.set('order', state.order);

    try {
      const data = await apiRequest(`/students?${params.toString()}`);
      if (requestId !== state.requestId) return;
      state.students = Array.isArray(data.students) ? data.students : [];
      state.total = Number(data.total_students) || 0;
      state.page = Number(data.page) || state.page;
      state.limit = Number(data.limit) || state.limit;
      state.lastRefresh = new Date();
      setConnection(true, 'API connected');
      elements.lastRefresh.textContent = state.lastRefresh.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      elements.navCount.textContent = state.total.toLocaleString();
      elements.pageSize.value = String(state.limit);
      applyLocalSearch();
    } catch (error) {
      if (requestId !== state.requestId) return;
      setConnection(false, 'API unavailable');
      elements.resultsLabel.textContent = 'Unable to load student records';
      setTableState('error', error.message);
      updatePagination();
      if (silent) showToast('Connection issue', error.message, 'error');
    } finally {
      if (requestId === state.requestId) {
        state.busy = false;
        elements.refreshButton.classList.remove('is-loading');
      }
    }
  }

  function applyLocalSearch() {
    const search = state.search.trim().toLowerCase();
    state.visibleStudents = state.students.filter((student) => {
      if (!search) return true;
      return [student.id, student.name, student.email, student.course]
        .some((value) => String(value ?? '').toLowerCase().includes(search));
    });
    renderTable();
    renderMetrics();
    updatePagination();
  }

  function renderTable() {
    if (!state.students.length) {
      setTableState('empty', state.course ? 'No students in this course yet' : 'Your directory is looking clear');
      elements.resultsLabel.textContent = state.total ? `No records on page ${state.page}` : 'No student records yet';
      if (state.search) elements.resultsLabel.textContent = 'No matches on this page';
      return;
    }
    if (!state.visibleStudents.length) {
      setTableState('empty', 'No matches on this page');
      elements.resultsLabel.textContent = `0 matching records · ${state.total.toLocaleString()} total`;
      return;
    }

    const rows = state.visibleStudents.map((student, index) => {
      const grade = student.grade || gradeForMarks(student.marks);
      const score = Math.max(0, Math.min(100, Number(student.marks) || 0));
      const tone = index % 4;
      const id = escapeHTML(student.id);
      return `<tr>
        <td><div class="student-identity"><div class="student-avatar tone-${tone}">${escapeHTML(initials(student.name))}</div><div class="student-name-block"><span class="student-name">${escapeHTML(student.name)}</span><span class="student-id">${id}</span></div></div></td>
        <td><span class="course-chip" title="${escapeHTML(student.course)}">${escapeHTML(student.course)}</span></td>
        <td><span class="age-value">${escapeHTML(student.age)}</span></td>
        <td class="marks-cell"><div class="marks-line"><span class="marks-number">${score}</span><span class="marks-track"><span class="marks-fill" style="width:${score}%"></span></span></div></td>
        <td><span class="grade-badge ${gradeClass(grade)}">${escapeHTML(grade)}</span></td>
        <td><div class="row-actions"><button class="row-action" data-action="view" data-id="${id}" title="View student" aria-label="View ${escapeHTML(student.name)}">${icon.eye}</button><button class="row-action" data-action="edit" data-id="${id}" title="Edit student" aria-label="Edit ${escapeHTML(student.name)}">${icon.edit}</button><button class="row-action delete" data-action="delete" data-id="${id}" title="Delete student" aria-label="Delete ${escapeHTML(student.name)}">${icon.trash}</button></div></td>
      </tr>`;
    }).join('');
    elements.tableBody.innerHTML = rows;

    const first = state.total === 0 ? 0 : ((state.page - 1) * state.limit) + 1;
    const last = Math.min((state.page - 1) * state.limit + state.students.length, state.total);
    elements.resultsLabel.textContent = state.search
      ? `${state.visibleStudents.length} matching on this page · ${state.total.toLocaleString()} total`
      : `Showing ${first}–${last} of ${state.total.toLocaleString()} students`;
  }

  function renderMetrics() {
    const students = state.students;
    elements.totalStudents.textContent = state.total.toLocaleString();
    if (!students.length) {
      elements.averageMarks.innerHTML = '—<small>/ 100</small>';
      elements.strongPerformers.textContent = '—';
      elements.courseCount.textContent = '—';
      elements.topCourse.textContent = 'No course data';
      elements.topCourseCount.textContent = '—';
      elements.topStudent.textContent = 'No student data';
      elements.topScore.textContent = '—';
      renderGradeDistribution([]);
      elements.courseOptions.innerHTML = '';
      return;
    }

    const average = students.reduce((sum, student) => sum + Number(student.marks || 0), 0) / students.length;
    const strong = students.filter((student) => Number(student.marks) >= 80).length;
    const courses = new Map();
    students.forEach((student) => courses.set(student.course, (courses.get(student.course) || 0) + 1));
    const topCourse = [...courses.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0];
    const topStudent = [...students].sort((a, b) => Number(b.marks) - Number(a.marks))[0];

    elements.averageMarks.innerHTML = `${average.toFixed(1)}<small>/ 100</small>`;
    elements.strongPerformers.textContent = `${strong} / ${students.length}`;
    elements.courseCount.textContent = String(courses.size);
    elements.topCourse.textContent = topCourse ? topCourse[0] : '—';
    elements.topCourseCount.textContent = topCourse ? `${topCourse[1]} ${topCourse[1] === 1 ? 'student' : 'students'}` : '—';
    elements.topStudent.textContent = topStudent ? topStudent.name : '—';
    elements.topScore.textContent = topStudent ? `${topStudent.marks}/100` : '—';
    elements.courseOptions.innerHTML = [...courses.keys()].sort((a, b) => String(a).localeCompare(String(b)))
      .map((course) => `<option value="${escapeHTML(course)}"></option>`).join('');
    renderGradeDistribution(students);
  }

  function renderGradeDistribution(students) {
    const counts = new Map(gradePalette.map(({ grade }) => [grade, 0]));
    students.forEach((student) => {
      const grade = student.grade || gradeForMarks(student.marks);
      counts.set(grade, (counts.get(grade) || 0) + 1);
    });
    const total = students.length;
    elements.gradedCount.textContent = String(total);
    if (!total) {
      elements.gradeDonut.style.background = 'conic-gradient(#293346 0deg 360deg)';
      elements.gradeLegend.innerHTML = '<div class="legend-empty">No grade data yet</div>';
      return;
    }
    let angle = 0;
    const segments = [];
    gradePalette.forEach(({ grade, color }) => {
      const count = counts.get(grade) || 0;
      if (!count) return;
      const next = angle + (count / total) * 360;
      segments.push(`${color} ${angle}deg ${next}deg`);
      angle = next;
    });
    elements.gradeDonut.style.background = `conic-gradient(${segments.join(', ')})`;
    elements.gradeLegend.innerHTML = gradePalette.filter(({ grade }) => counts.get(grade) > 0).map(({ grade, color }) => `
      <div class="legend-item"><span class="legend-swatch" style="background:${color}"></span><span>${grade}</span><strong>${counts.get(grade)}</strong></div>
    `).join('');
  }

  function updatePagination() {
    const pages = Math.max(1, Math.ceil(state.total / state.limit));
    elements.pageLabel.textContent = `Page ${state.page} of ${pages}`;
    elements.previousPage.disabled = state.page <= 1;
    elements.nextPage.disabled = state.page >= pages;
  }

  function openStudentModal(mode, student = null) {
    state.previousFocus = document.activeElement;
    state.modalMode = mode;
    state.activeStudent = student;
    elements.studentForm.reset();
    elements.formError.hidden = true;
    elements.formError.textContent = '';
    const isEdit = mode === 'edit';
    elements.modalEyebrow.textContent = isEdit ? 'UPDATE RECORD' : 'STUDENT PROFILE';
    elements.modalTitle.textContent = isEdit ? 'Edit student' : 'Add a student';
    elements.modalDescription.textContent = isEdit
      ? 'Make changes to this student’s information. The student ID stays the same.'
      : 'Enter the details below to create a new student record.';
    elements.studentIdField.hidden = isEdit;
    elements.studentId.required = !isEdit;
    elements.studentId.disabled = isEdit;
    elements.saveStudentButton.querySelector('span').textContent = isEdit ? 'Save changes' : 'Save student';

    if (student) {
      elements.studentId.value = student.id ?? '';
      elements.studentName.value = student.name ?? '';
      elements.studentEmail.value = student.email ?? '';
      elements.studentCourse.value = student.course ?? '';
      elements.studentAge.value = student.age ?? '';
      elements.studentMarks.value = student.marks ?? '';
    }

    elements.studentModal.hidden = false;
    document.body.style.overflow = 'hidden';
    window.setTimeout(() => (isEdit ? elements.studentName : elements.studentId).focus(), 40);
  }

  function closeStudentModal() {
    elements.studentModal.hidden = true;
    restoreBodyScrollIfNoModal();
    if (state.previousFocus && typeof state.previousFocus.focus === 'function') state.previousFocus.focus();
  }

  function restoreBodyScrollIfNoModal() {
    if (elements.studentModal.hidden && elements.detailModal.hidden) document.body.style.overflow = '';
  }

  function openStudentDetail(student) {
    state.activeStudent = student;
    state.previousFocus = document.activeElement;
    const grade = student.grade || gradeForMarks(student.marks);
    const score = Math.max(0, Math.min(100, Number(student.marks) || 0));
    elements.studentDetailContent.innerHTML = `
      <div class="detail-profile"><div class="detail-avatar">${escapeHTML(initials(student.name))}</div><div><h2 id="detailTitle">${escapeHTML(student.name)}</h2><p>${escapeHTML(student.id)} <span style="color:#536078">·</span> ${escapeHTML(student.course)}</p></div><span class="grade-badge ${gradeClass(grade)} detail-grade">${escapeHTML(grade)}</span></div>
      <div class="detail-data-grid">
        <div class="detail-data"><span>Email address</span><strong>${escapeHTML(student.email)}</strong></div>
        <div class="detail-data"><span>Age</span><strong>${escapeHTML(student.age)} years</strong></div>
        <div class="detail-data"><span>Course</span><strong>${escapeHTML(student.course)}</strong></div>
        <div class="detail-data"><span>Student ID</span><strong>${escapeHTML(student.id)}</strong></div>
      </div>
      <div class="detail-score"><div class="detail-score-head"><span>Academic performance</span><strong>${score} / 100</strong></div><div class="marks-track"><span class="marks-fill" style="width:${score}%"></span></div></div>
    `;
    elements.detailModal.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeStudentDetail() {
    elements.detailModal.hidden = true;
    restoreBodyScrollIfNoModal();
    if (state.previousFocus && typeof state.previousFocus.focus === 'function') state.previousFocus.focus();
  }

  function setFormError(message) {
    elements.formError.textContent = message;
    elements.formError.hidden = !message;
  }

  async function handleStudentSubmit(event) {
    event.preventDefault();
    if (state.busy) return;
    const payload = {
      name: elements.studentName.value.trim(),
      age: Number(elements.studentAge.value),
      email: elements.studentEmail.value.trim(),
      course: elements.studentCourse.value.trim(),
      marks: Number(elements.studentMarks.value),
    };
    if (state.modalMode === 'create') payload.id = elements.studentId.value.trim();

    const saveLabel = state.modalMode === 'edit' ? 'Save changes' : 'Save student';
    elements.saveStudentButton.disabled = true;
    elements.saveStudentButton.querySelector('span').textContent = 'Saving...';
    setFormError('');
    try {
      if (state.modalMode === 'edit' && state.activeStudent) {
        await apiRequest(`/students/${encodeURIComponent(state.activeStudent.id)}`, {
          method: 'PATCH', body: JSON.stringify(payload),
        });
        closeStudentModal();
        showToast('Student updated', `${payload.name}’s record has been updated.`);
      } else {
        await apiRequest('/students', { method: 'POST', body: JSON.stringify(payload) });
        closeStudentModal();
        showToast('Student added', `${payload.name} has been added to your directory.`);
      }
      await loadStudents({ silent: true });
    } catch (error) {
      setFormError(error.message);
    } finally {
      elements.saveStudentButton.disabled = false;
      elements.saveStudentButton.querySelector('span').textContent = saveLabel;
    }
  }

  async function deleteStudent(student) {
    const confirmed = window.confirm(`Delete ${student.name} (${student.id})? This action cannot be undone.`);
    if (!confirmed) return;
    try {
      await apiRequest(`/students/${encodeURIComponent(student.id)}`, { method: 'DELETE' });
      showToast('Student deleted', `${student.name} has been removed from your records.`);
      const pages = Math.max(1, Math.ceil((state.total - 1) / state.limit));
      if (state.page > pages) state.page = pages;
      await loadStudents({ silent: true });
    } catch (error) {
      showToast('Could not delete student', error.message, 'error');
    }
  }

  function exportCurrentPage() {
    if (!state.visibleStudents.length) {
      showToast('Nothing to export', 'There are no visible student records on this page.', 'error');
      return;
    }
    const columns = ['id', 'name', 'age', 'email', 'course', 'marks', 'grade'];
    const csvCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const rows = [columns.map(csvCell).join(',')];
    state.visibleStudents.forEach((student) => {
      rows.push(columns.map((column) => csvCell(column === 'grade' ? (student.grade || gradeForMarks(student.marks)) : student[column])).join(','));
    });
    const blob = new Blob([`\uFEFF${rows.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `student-records-page-${state.page}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    showToast('Export ready', `${state.visibleStudents.length} visible records exported as CSV.`);
  }

  function resetFilters() {
    state.page = 1;
    state.search = '';
    state.course = '';
    state.sortBy = '';
    state.order = 'asc';
    elements.searchInput.value = '';
    elements.courseFilter.value = '';
    elements.sortBy.value = '';
    elements.sortOrder.value = 'asc';
    loadStudents();
  }

  function closeMobileNavigation() {
    elements.sidebar.classList.remove('open');
    elements.mobileScrim.classList.remove('show');
    elements.menuButton.setAttribute('aria-expanded', 'false');
  }

  function toggleMobileNavigation() {
    const open = !elements.sidebar.classList.contains('open');
    elements.sidebar.classList.toggle('open', open);
    elements.mobileScrim.classList.toggle('show', open);
    elements.menuButton.setAttribute('aria-expanded', String(open));
  }

  function bindEvents() {
    elements.addStudentButton.addEventListener('click', () => openStudentModal('create'));
    elements.closeModalButton.addEventListener('click', closeStudentModal);
    elements.cancelModalButton.addEventListener('click', closeStudentModal);
    elements.studentModal.addEventListener('click', (event) => { if (event.target === elements.studentModal) closeStudentModal(); });
    elements.studentForm.addEventListener('submit', handleStudentSubmit);

    elements.closeDetailButton.addEventListener('click', closeStudentDetail);
    elements.detailCloseButton.addEventListener('click', closeStudentDetail);
    elements.detailModal.addEventListener('click', (event) => { if (event.target === elements.detailModal) closeStudentDetail(); });
    elements.detailEditButton.addEventListener('click', () => {
      const student = state.activeStudent;
      closeStudentDetail();
      if (student) openStudentModal('edit', student);
    });

    elements.tableBody.addEventListener('click', (event) => {
      const button = event.target.closest('[data-action], [data-table-action]');
      if (!button) return;
      const tableAction = button.dataset.tableAction;
      if (tableAction === 'retry') { loadStudents(); return; }
      const student = state.students.find((item) => String(item.id) === button.dataset.id);
      if (!student) return;
      if (button.dataset.action === 'view') openStudentDetail(student);
      if (button.dataset.action === 'edit') openStudentModal('edit', student);
      if (button.dataset.action === 'delete') deleteStudent(student);
    });

    elements.searchInput.addEventListener('input', () => {
      state.search = elements.searchInput.value;
      applyLocalSearch();
    });
    elements.courseFilter.addEventListener('change', () => {
      state.course = elements.courseFilter.value.trim();
      state.page = 1;
      loadStudents();
    });
    elements.courseFilter.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        state.course = elements.courseFilter.value.trim();
        state.page = 1;
        loadStudents();
      }
    });
    elements.sortBy.addEventListener('change', () => {
      state.sortBy = elements.sortBy.value;
      state.order = elements.sortOrder.value;
      state.page = 1;
      loadStudents();
    });
    elements.sortOrder.addEventListener('change', () => {
      state.order = elements.sortOrder.value;
      state.page = 1;
      if (state.sortBy) loadStudents();
    });
    elements.pageSize.addEventListener('change', () => {
      state.limit = Number(elements.pageSize.value) || 10;
      state.page = 1;
      loadStudents();
    });
    elements.previousPage.addEventListener('click', () => {
      if (state.page > 1) { state.page -= 1; loadStudents(); }
    });
    elements.nextPage.addEventListener('click', () => {
      const pages = Math.max(1, Math.ceil(state.total / state.limit));
      if (state.page < pages) { state.page += 1; loadStudents(); }
    });
    elements.refreshButton.addEventListener('click', () => loadStudents({ silent: true }));
    elements.clearFiltersButton.addEventListener('click', resetFilters);
    elements.exportButton.addEventListener('click', exportCurrentPage);

    elements.menuButton.addEventListener('click', toggleMobileNavigation);
    elements.mobileScrim.addEventListener('click', closeMobileNavigation);
    document.querySelectorAll('[data-nav]').forEach((link) => {
      link.addEventListener('click', () => {
        document.querySelectorAll('[data-nav]').forEach((item) => item.classList.toggle('active', item === link));
        closeMobileNavigation();
      });
    });

    document.addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        elements.searchInput.focus();
      }
      if (event.key === 'Escape') {
        if (!elements.studentModal.hidden) closeStudentModal();
        if (!elements.detailModal.hidden) closeStudentDetail();
        closeMobileNavigation();
      }
    });
  }

  function initialize() {
    elements.todayLabel.textContent = new Intl.DateTimeFormat(undefined, {
      weekday: 'short', month: 'short', day: 'numeric',
    }).format(new Date());
    bindEvents();
    elements.apiDocsLink.href = `${API_BASE}/docs`;
    loadStudents();
  }

  initialize();
})();
