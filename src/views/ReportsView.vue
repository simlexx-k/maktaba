<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue"
import DataTable from "datatables.net-dt"
import { api, apiConfig } from "@/lib/api"
import { useAuthStore } from "@/stores/auth"

type Course = {
  id: number
  title: string
  class_level?: string | null
}

type School = {
  name: string
  address?: string | null
  contact_info?: string | null
  contact_email?: string | null
  logo?: string | null
}

type Student = {
  id: number
  name: string
  class_level?: string | null
  student_id?: string
}

type Textbook = {
  id: number
  course_id: number
  title: string
  serial_number: string
  status: string
}

type Assignment = {
  id: number
  textbook_id: number
  student_id: number
  course_id: number
  class_level?: string | null
  assigned_at: string
  returned_at?: string | null
  status: string
}

const auth = useAuthStore()
const schoolId = computed(() => auth.user?.school_id)

const courses = ref<Course[]>([])
const students = ref<Student[]>([])
const classLevels = ref<string[]>([])
const textbooks = ref<Textbook[]>([])
const assignments = ref<Assignment[]>([])
const loading = ref(false)
const errorMessage = ref("")
const lastUpdated = ref<string>("")
const selectedClassLevel = ref("")
const selectedSubjectId = ref("")
const assignmentLineCount = ref(3)
const school = ref<School | null>(null)
const assignmentsByClassTable = ref<HTMLTableElement | null>(null)
const assignmentsBySubjectTable = ref<HTMLTableElement | null>(null)
const inventoryBySubjectTable = ref<HTMLTableElement | null>(null)
const topStudentsTable = ref<HTMLTableElement | null>(null)
let assignmentsByClassDT: any = null
let assignmentsBySubjectDT: any = null
let inventoryBySubjectDT: any = null
let topStudentsDT: any = null

const courseMap = computed(() => new Map(courses.value.map(c => [c.id, c])))
const studentMap = computed(() => new Map(students.value.map(s => [s.id, s])))
const textbookMap = computed(() => new Map(textbooks.value.map(t => [t.id, t])))

const resolveAssignmentClass = (assignment: Assignment) => {
  if (assignment.class_level) return String(assignment.class_level)
  const course = courseMap.value.get(assignment.course_id)
  if (course?.class_level) return String(course.class_level)
  return "Unspecified"
}

const reportSubjects = computed(() => {
  const classLevel = selectedClassLevel.value
  const list = classLevel ? courses.value.filter(c => c.class_level === classLevel) : courses.value
  return [...list].sort((a, b) => (a.title || "").localeCompare(b.title || ""))
})

const filteredTextbooks = computed(() => {
  const classLevel = selectedClassLevel.value
  const subjectId = Number(selectedSubjectId.value || 0)
  return textbooks.value.filter(textbook => {
    if (subjectId && textbook.course_id !== subjectId) return false
    if (!classLevel) return true
    const course = courseMap.value.get(textbook.course_id)
    return course?.class_level === classLevel
  })
})

const availableTextbooksForSheet = computed(() => {
  return filteredTextbooks.value.filter(textbook => textbook.status === "available")
})

const studentsForSerialSheet = computed(() => {
  const classLevel = selectedClassLevel.value
  if (!classLevel) return []
  return students.value
    .filter(student => student.class_level === classLevel)
    .slice()
    .sort((a, b) => (a.name || "").localeCompare(b.name || ""))
})

const activeAssignments = computed(() =>
  assignments.value.filter(a => a.status === "assigned" && !a.returned_at)
)

const activeAssignmentsFiltered = computed(() => {
  const classLevel = selectedClassLevel.value
  const subjectId = Number(selectedSubjectId.value || 0)
  return activeAssignments.value.filter(assignment => {
    if (subjectId && assignment.course_id !== subjectId) return false
    if (!classLevel) return true
    return resolveAssignmentClass(assignment) === classLevel
  })
})

const summaryStats = computed(() => {
  const totalCopies = filteredTextbooks.value.length
  const availableCopies = filteredTextbooks.value.filter(t => t.status === "available").length
  const assignedCopies = filteredTextbooks.value.filter(t => t.status === "assigned").length
  const damagedCopies = filteredTextbooks.value.filter(t => t.status === "damaged").length
  const activeAssignCount = activeAssignmentsFiltered.value.length
  const uniqueStudents = new Set(activeAssignmentsFiltered.value.map(a => a.student_id)).size
  const uniqueBooks = new Set(activeAssignmentsFiltered.value.map(a => a.textbook_id)).size

  return {
    totalCopies,
    availableCopies,
    assignedCopies,
    damagedCopies,
    activeAssignCount,
    uniqueStudents,
    uniqueBooks,
  }
})

const inventoryBySubject = computed(() => {
  const map = new Map<number, { title: string; total: number; available: number; assigned: number; damaged: number }>()
  for (const textbook of filteredTextbooks.value) {
    const course = courseMap.value.get(textbook.course_id)
    const title = course?.title || `Course ${textbook.course_id}`
    const entry = map.get(textbook.course_id) || {
      title,
      total: 0,
      available: 0,
      assigned: 0,
      damaged: 0,
    }
    entry.total += 1
    if (textbook.status === "available") entry.available += 1
    if (textbook.status === "assigned") entry.assigned += 1
    if (textbook.status === "damaged") entry.damaged += 1
    map.set(textbook.course_id, entry)
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total)
})

const assignmentsByClass = computed(() => {
  const map = new Map<string, { classLevel: string; assignments: number; students: number; books: number }>()
  for (const assignment of activeAssignmentsFiltered.value) {
    const classLevel = resolveAssignmentClass(assignment)
    const entry = map.get(classLevel) || {
      classLevel,
      assignments: 0,
      students: 0,
      books: 0,
      _students: new Set<number>(),
      _books: new Set<number>(),
    }
    entry.assignments += 1
    entry._students.add(assignment.student_id)
    entry._books.add(assignment.textbook_id)
    map.set(classLevel, entry)
  }
  const classOrder = new Map(classLevels.value.map((level, index) => [level, index]))
  return Array.from(map.values())
    .map(entry => ({
      classLevel: entry.classLevel,
      assignments: entry.assignments,
      students: entry._students.size,
      books: entry._books.size,
    }))
    .sort((a, b) => {
      const orderA = classOrder.get(a.classLevel) ?? 999
      const orderB = classOrder.get(b.classLevel) ?? 999
      return orderA - orderB
    })
})

const assignmentsBySubject = computed(() => {
  const map = new Map<number, { title: string; assignments: number; students: number; books: number }>()
  for (const assignment of activeAssignmentsFiltered.value) {
    const course = courseMap.value.get(assignment.course_id)
    const title = course?.title || `Course ${assignment.course_id}`
    const entry = map.get(assignment.course_id) || {
      title,
      assignments: 0,
      students: 0,
      books: 0,
      _students: new Set<number>(),
      _books: new Set<number>(),
    }
    entry.assignments += 1
    entry._students.add(assignment.student_id)
    entry._books.add(assignment.textbook_id)
    map.set(assignment.course_id, entry)
  }
  return Array.from(map.values())
    .map(entry => ({
      title: entry.title,
      assignments: entry.assignments,
      students: entry._students.size,
      books: entry._books.size,
    }))
    .sort((a, b) => b.assignments - a.assignments)
})

const topStudents = computed(() => {
  const map = new Map<number, number>()
  for (const assignment of activeAssignmentsFiltered.value) {
    map.set(assignment.student_id, (map.get(assignment.student_id) || 0) + 1)
  }
  return Array.from(map.entries())
    .map(([studentId, count]) => {
      const student = studentMap.value.get(studentId)
      return {
        studentId,
        name: student?.name || `Student ${studentId}`,
        code: student?.student_id || "",
        count,
      }
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
})

const escapeCell = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;")

const assignmentsByClassRows = computed(() =>
  assignmentsByClass.value.map(row => ({
    classLevel: escapeCell(row.classLevel || "-"),
    assignments: row.assignments,
    students: row.students,
    books: row.books,
  }))
)

const assignmentsBySubjectRows = computed(() =>
  assignmentsBySubject.value.map(row => ({
    subject: escapeCell(row.title || "-"),
    assignments: row.assignments,
    students: row.students,
    books: row.books,
  }))
)

const inventoryBySubjectRows = computed(() =>
  inventoryBySubject.value.map(row => ({
    subject: escapeCell(row.title || "-"),
    total: row.total,
    available: row.available,
    damaged: row.damaged,
  }))
)

const topStudentsRows = computed(() =>
  topStudents.value.map(row => ({
    student: escapeCell(row.name),
    code: escapeCell(row.code || "-"),
    count: row.count,
  }))
)

const destroyReportsTables = () => {
  if (assignmentsByClassDT) assignmentsByClassDT.destroy()
  if (assignmentsBySubjectDT) assignmentsBySubjectDT.destroy()
  if (inventoryBySubjectDT) inventoryBySubjectDT.destroy()
  if (topStudentsDT) topStudentsDT.destroy()
  assignmentsByClassDT = null
  assignmentsBySubjectDT = null
  inventoryBySubjectDT = null
  topStudentsDT = null
}

const initAssignmentsByClass = async () => {
  await nextTick()
  if (!assignmentsByClassTable.value) return
  assignmentsByClassDT = new DataTable(assignmentsByClassTable.value, {
    data: assignmentsByClassRows.value,
    columns: [
      { data: "classLevel" },
      { data: "assignments" },
      { data: "students" },
      { data: "books" },
    ],
    pageLength: 8,
    lengthMenu: [8, 16, 25],
    order: [],
    language: { emptyTable: "No active assignments for this view." },
  })
}

const initAssignmentsBySubject = async () => {
  await nextTick()
  if (!assignmentsBySubjectTable.value) return
  assignmentsBySubjectDT = new DataTable(assignmentsBySubjectTable.value, {
    data: assignmentsBySubjectRows.value,
    columns: [
      { data: "subject" },
      { data: "assignments" },
      { data: "students" },
      { data: "books" },
    ],
    pageLength: 8,
    lengthMenu: [8, 16, 25],
    order: [],
    language: { emptyTable: "No active assignments for this view." },
  })
}

const initInventoryBySubject = async () => {
  await nextTick()
  if (!inventoryBySubjectTable.value) return
  inventoryBySubjectDT = new DataTable(inventoryBySubjectTable.value, {
    data: inventoryBySubjectRows.value,
    columns: [
      { data: "subject" },
      { data: "total" },
      { data: "available" },
      { data: "damaged" },
    ],
    pageLength: 8,
    lengthMenu: [8, 16, 25],
    order: [],
    language: { emptyTable: "No textbooks found for this view." },
  })
}

const initTopStudents = async () => {
  await nextTick()
  if (!topStudentsTable.value) return
  topStudentsDT = new DataTable(topStudentsTable.value, {
    data: topStudentsRows.value,
    columns: [
      { data: "student" },
      { data: "code" },
      { data: "count" },
    ],
    pageLength: 6,
    lengthMenu: [6, 12, 20],
    order: [],
    language: { emptyTable: "No active assignments for this view." },
  })
}

const updateAssignmentsByClass = async () => {
  if (!assignmentsByClassTable.value) return
  if (!assignmentsByClassDT) {
    await initAssignmentsByClass()
    return
  }
  assignmentsByClassDT.clear()
  assignmentsByClassDT.rows.add(assignmentsByClassRows.value)
  assignmentsByClassDT.draw(false)
}

const updateAssignmentsBySubject = async () => {
  if (!assignmentsBySubjectTable.value) return
  if (!assignmentsBySubjectDT) {
    await initAssignmentsBySubject()
    return
  }
  assignmentsBySubjectDT.clear()
  assignmentsBySubjectDT.rows.add(assignmentsBySubjectRows.value)
  assignmentsBySubjectDT.draw(false)
}

const updateInventoryBySubject = async () => {
  if (!inventoryBySubjectTable.value) return
  if (!inventoryBySubjectDT) {
    await initInventoryBySubject()
    return
  }
  inventoryBySubjectDT.clear()
  inventoryBySubjectDT.rows.add(inventoryBySubjectRows.value)
  inventoryBySubjectDT.draw(false)
}

const updateTopStudents = async () => {
  if (!topStudentsTable.value) return
  if (!topStudentsDT) {
    await initTopStudents()
    return
  }
  topStudentsDT.clear()
  topStudentsDT.rows.add(topStudentsRows.value)
  topStudentsDT.draw(false)
}

const formatDate = (value: string) => {
  if (!value) return "-"
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleDateString()
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;")

const resolveLogoUrl = () => {
  const logo = school.value?.logo
  if (!logo) return ""
  if (/^https?:\/\//i.test(logo)) return logo
  const originBase = apiConfig.BACKEND_API_ORIGIN || ""
  const apiBase = apiConfig.API_BASE || ""
  const apiUrl = apiConfig.API_BASE_URL || ""
  const rawBase = originBase || apiBase || apiUrl
  const trimmedBase = rawBase.replace(/\/+$/, "").replace(/\/api$/, "")
  const trimmedLogo = String(logo).replace(/^\/+/, "")
  if (!trimmedBase) return trimmedLogo
  return `${trimmedBase}/${trimmedLogo}`
}

const buildPrintHtml = () => {
  const classLabel = selectedClassLevel.value || "All classes"
  const subjectLabel = selectedSubjectId.value
    ? courseMap.value.get(Number(selectedSubjectId.value))?.title || "Selected subject"
    : "All subjects"
  const generatedBy = auth.user?.full_name || auth.user?.username || "User"
  const timestamp = new Date().toLocaleString()
  const schoolName = school.value?.name || "School"
  const logoUrl = resolveLogoUrl()

  const classOrder = new Map(classLevels.value.map((level, index) => [level, index]))
  const grouped = new Map<string, Map<string, Assignment[]>>()
  for (const assignment of activeAssignmentsFiltered.value) {
    const classLevel = resolveAssignmentClass(assignment)
    const courseTitle = courseMap.value.get(assignment.course_id)?.title || `Course ${assignment.course_id}`
    const classGroup = grouped.get(classLevel) || new Map<string, Assignment[]>()
    const subjectList = classGroup.get(courseTitle) || []
    subjectList.push(assignment)
    classGroup.set(courseTitle, subjectList)
    grouped.set(classLevel, classGroup)
  }

  const classEntries = Array.from(grouped.entries()).sort((a, b) => {
    const orderA = classOrder.get(a[0]) ?? 999
    const orderB = classOrder.get(b[0]) ?? 999
    return orderA - orderB
  })

  const sections = classEntries
    .map(([classLevel, subjectMap]) => {
      const subjectEntries = Array.from(subjectMap.entries()).sort((a, b) => a[0].localeCompare(b[0]))
      const subjectHtml = subjectEntries
        .map(([subject, rows]) => {
          const sortedRows = [...rows].sort((a, b) => {
            const nameA = studentMap.value.get(a.student_id)?.name || ""
            const nameB = studentMap.value.get(b.student_id)?.name || ""
            return nameA.localeCompare(nameB)
          })
          const rowHtml = sortedRows
            .map((assignment, index) => {
              const student = studentMap.value.get(assignment.student_id)
              const textbook = textbookMap.value.get(assignment.textbook_id)
              const studentName = student?.name || `Student ${assignment.student_id}`
              const studentCode = student?.student_id || "-"
              const serial = textbook?.serial_number || "-"
              const title = textbook?.title || "-"
              const status = assignment.status || "-"
              const assignedAt = formatDate(assignment.assigned_at)
              const statusClass =
                status === "assigned" ? "badge assigned" : status === "returned" ? "badge returned" : "badge other"
              return `
                <tr>
                  <td>${index + 1}</td>
                  <td>${escapeHtml(studentName)}</td>
                  <td>${escapeHtml(studentCode)}</td>
                  <td>${escapeHtml(serial)}</td>
                  <td>${escapeHtml(title)}</td>
                  <td><span class="${statusClass}">${escapeHtml(status)}</span></td>
                  <td>${escapeHtml(assignedAt)}</td>
                </tr>
              `
            })
            .join("")
          return `
            <div class="section">
              <div class="section-head">
                <h3>${escapeHtml(subject)}</h3>
                <div class="section-meta">${rows.length} record${rows.length === 1 ? "" : "s"}</div>
              </div>
              <table class="report-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Student</th>
                    <th>Student ID</th>
                    <th>Serial</th>
                    <th>Title</th>
                    <th>Status</th>
                    <th>Assigned</th>
                  </tr>
                </thead>
                <tbody>
                  ${rowHtml || `<tr><td colspan="7" class="empty">No active assignments for this subject.</td></tr>`}
                </tbody>
              </table>
            </div>
          `
        })
        .join("")
      return `
        <div class="class-block">
          <div class="class-title">
            <div class="class-pill">Class</div>
            <h2>${escapeHtml(classLevel)}</h2>
          </div>
          ${subjectHtml || "<p>No active assignments for this class.</p>"}
        </div>
      `
    })
    .join("")

  const emptyState =
    activeAssignmentsFiltered.value.length === 0
      ? "<p>No active assignments for the selected filters.</p>"
      : sections

  return `
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Textbook Records</title>
        <style>
          @page { margin: 18mm; }
          * { box-sizing: border-box; }
          body { font-family: "Manrope", "Segoe UI", Arial, sans-serif; margin: 0; color: #0f172a; background: #f8fafc; }
          .report {
            padding: 24px;
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 16px;
          }
          .report-header {
            display: flex;
            justify-content: space-between;
            gap: 16px;
            border-bottom: 2px solid #e2e8f0;
            padding-bottom: 12px;
            margin-bottom: 16px;
          }
          .brand {
            display: flex;
            gap: 12px;
            align-items: center;
          }
          .logo {
            width: 42px;
            height: 42px;
            border-radius: 12px;
            background: linear-gradient(135deg, #0ea5a4, #f97316);
          }
          .logo-img {
            width: 42px;
            height: 42px;
            border-radius: 12px;
            object-fit: cover;
            border: 1px solid #e2e8f0;
          }
          h1 { margin: 0; font-size: 22px; font-weight: 700; }
          .subtitle { font-size: 12px; color: #64748b; margin-top: 4px; }
          h2 { margin: 0; font-size: 18px; }
          h3 { margin: 0; font-size: 14px; color: #0f766e; }
          .meta {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
            gap: 8px;
            font-size: 12px;
            color: #475569;
          }
          .meta strong { color: #0f172a; }
          .class-block { margin-top: 20px; }
          .class-title {
            display: flex;
            align-items: center;
            gap: 8px;
            margin-bottom: 10px;
          }
          .class-pill {
            font-size: 10px;
            text-transform: uppercase;
            letter-spacing: 0.12em;
            color: #0f766e;
            background: rgba(14, 165, 164, 0.12);
            padding: 4px 8px;
            border-radius: 999px;
            font-weight: 600;
          }
          .section { margin-bottom: 18px; padding: 12px; border: 1px solid #e2e8f0; border-radius: 12px; }
          .section-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px; }
          .section-meta { font-size: 11px; color: #94a3b8; }
          .report-table { width: 100%; border-collapse: collapse; }
          th, td { padding: 6px 8px; font-size: 11px; border-bottom: 1px solid #e2e8f0; }
          th { text-transform: uppercase; letter-spacing: 0.08em; font-size: 9px; color: #64748b; text-align: left; }
          tbody tr:nth-child(even) { background: #f8fafc; }
          .empty { text-align: center; color: #94a3b8; padding: 10px; }
          .badge { display: inline-flex; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; }
          .badge.assigned { background: rgba(34, 197, 94, 0.15); color: #15803d; }
          .badge.returned { background: rgba(248, 113, 113, 0.12); color: #b91c1c; }
          .badge.other { background: rgba(59, 130, 246, 0.12); color: #1d4ed8; }
          .footer {
            margin-top: 24px;
            padding-top: 10px;
            border-top: 1px solid #e2e8f0;
            text-align: center;
            font-size: 11px;
            color: #94a3b8;
          }
          @media print { .no-print { display: none; } }
        </style>
      </head>
      <body>
        <div class="report">
          <div class="report-header">
            <div class="brand">
              ${logoUrl ? `<img class="logo-img" src="${escapeHtml(logoUrl)}" alt="School logo" />` : `<div class="logo"></div>`}
              <div>
                <h1>${escapeHtml(schoolName)}</h1>
                <div class="subtitle">Textbook records report</div>
              </div>
            </div>
            <div class="meta">
              <div><strong>Class:</strong> ${escapeHtml(classLabel)}</div>
              <div><strong>Subject:</strong> ${escapeHtml(subjectLabel)}</div>
              <div><strong>Generated by:</strong> ${escapeHtml(generatedBy)}</div>
              <div><strong>Generated at:</strong> ${escapeHtml(timestamp)}</div>
              ${school.value?.address ? `<div><strong>Address:</strong> ${escapeHtml(String(school.value.address))}</div>` : ""}
              ${school.value?.contact_email ? `<div><strong>Email:</strong> ${escapeHtml(String(school.value.contact_email))}</div>` : ""}
              ${school.value?.contact_info ? `<div><strong>Phone:</strong> ${escapeHtml(String(school.value.contact_info))}</div>` : ""}
            </div>
          </div>
          ${emptyState}
          <footer class="footer">Maktaba - Powered by ShuleYangu Systems.</footer>
        </div>
      </body>
    </html>
  `
}

const handlePrint = () => {
  const win = window.open("", "_blank", "width=1100,height=900")
  if (!win) return
  win.document.open()
  win.document.write(buildPrintHtml())
  win.document.close()
  win.focus()
  setTimeout(() => {
    win.print()
  }, 300)
}

const buildAssignmentSheetHtml = () => {
  const classLabel = selectedClassLevel.value
  const subjectId = Number(selectedSubjectId.value || 0)
  const subjectLabel = courseMap.value.get(subjectId)?.title || "Subject"
  const generatedBy = auth.user?.full_name || auth.user?.username || "User"
  const timestamp = new Date().toLocaleString()
  const schoolName = school.value?.name || "School"
  const logoUrl = resolveLogoUrl()
  const lines = Math.max(1, Math.min(8, Number(assignmentLineCount.value || 3)))

  const rows = availableTextbooksForSheet.value
    .map((book, index) => {
      const lineRows = Array.from({ length: lines })
        .map(() => `<div class="line"></div>`)
        .join("")
      return `
        <tr>
          <td>${index + 1}</td>
          <td>${escapeHtml(book.serial_number)}</td>
          <td>${escapeHtml(book.title)}</td>
          <td>
            <div class="lines">${lineRows}</div>
          </td>
        </tr>
      `
    })
    .join("")

  const emptyState = `<tr><td colspan="4" class="empty">No available textbooks for this class and subject.</td></tr>`

  return `
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Textbook Assignment Sheet</title>
        <style>
          * { box-sizing: border-box; }
          body { font-family: "Manrope", "Segoe UI", Arial, sans-serif; margin: 0; color: #0f172a; background: #f8fafc; }
          .sheet { max-width: 960px; margin: 24px auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 24px; }
          .header { display: flex; align-items: center; justify-content: space-between; gap: 16px; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; }
          .brand { display: flex; align-items: center; gap: 12px; }
          .logo { width: 42px; height: 42px; border-radius: 12px; background: linear-gradient(135deg, #0ea5a4, #f97316); }
          .logo-img { width: 42px; height: 42px; border-radius: 12px; object-fit: cover; border: 1px solid #e2e8f0; }
          h1 { margin: 0; font-size: 20px; }
          .subtitle { font-size: 12px; color: #64748b; margin-top: 4px; }
          .meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 6px; font-size: 12px; color: #475569; margin-top: 12px; }
          .note { margin-top: 10px; font-size: 12px; color: #64748b; }
          table { width: 100%; border-collapse: collapse; margin-top: 16px; }
          th, td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; font-size: 12px; vertical-align: top; }
          th { text-transform: uppercase; letter-spacing: 0.08em; font-size: 10px; color: #64748b; text-align: left; }
          tbody tr:nth-child(even) { background: #f8fafc; }
          .lines { display: grid; gap: 8px; }
          .line { border-bottom: 1px dashed #94a3b8; height: 18px; }
          .empty { text-align: center; color: #94a3b8; padding: 16px; }
          .footer { margin-top: 20px; padding-top: 10px; border-top: 1px solid #e2e8f0; text-align: center; font-size: 11px; color: #94a3b8; }
          @media print { body { background: #fff; } .sheet { border: none; box-shadow: none; } }
        </style>
      </head>
      <body>
        <div class="sheet">
          <div class="header">
            <div class="brand">
              ${logoUrl ? `<img class="logo-img" src="${escapeHtml(logoUrl)}" alt="School logo" />` : `<div class="logo"></div>`}
              <div>
                <h1>${escapeHtml(schoolName)} — Textbook Assignment Sheet</h1>
                <div class="subtitle">Use this form to capture student assignments for later entry.</div>
              </div>
            </div>
            <div class="meta">
              <div><strong>Class:</strong> ${escapeHtml(classLabel)}</div>
              <div><strong>Subject:</strong> ${escapeHtml(subjectLabel)}</div>
              <div><strong>Generated by:</strong> ${escapeHtml(generatedBy)}</div>
              <div><strong>Generated at:</strong> ${escapeHtml(timestamp)}</div>
            </div>
          </div>
          <div class="note">Write student name/ID on each line. One textbook can be assigned to multiple students.</div>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Serial</th>
                <th>Title</th>
                <th>Assigned students</th>
              </tr>
            </thead>
            <tbody>
              ${rows || emptyState}
            </tbody>
          </table>
          <div class="footer">Maktaba - Poweredd by ShuleYangu Systems.</div>
        </div>
      </body>
    </html>
  `
}

const handlePrintAssignmentSheet = () => {
  if (!selectedClassLevel.value || !selectedSubjectId.value) {
    errorMessage.value = "Select a class level and subject before printing the assignment sheet."
    return
  }
  const win = window.open("", "_blank", "width=1100,height=900")
  if (!win) return
  win.document.open()
  win.document.write(buildAssignmentSheetHtml())
  win.document.close()
  win.focus()
  setTimeout(() => {
    win.print()
  }, 300)
}

const buildStudentSerialSheetHtml = () => {
  const classLabel = selectedClassLevel.value
  const subjectId = Number(selectedSubjectId.value || 0)
  const subjectLabel = courseMap.value.get(subjectId)?.title || "Subject"
  const generatedBy = auth.user?.full_name || auth.user?.username || "User"
  const timestamp = new Date().toLocaleString()
  const schoolName = school.value?.name || "School"
  const logoUrl = resolveLogoUrl()

  const rows = studentsForSerialSheet.value
    .map((student, index) => {
      const studentCode = student.student_id || "-"
      return `
        <tr>
          <td>${index + 1}</td>
          <td>
            <div class="student-name">${escapeHtml(student.name)}</div>
            <div class="student-id">${escapeHtml(studentCode)}</div>
          </td>
          <td class="serial-cell">
            <div class="serial-line"></div>
          </td>
        </tr>
      `
    })
    .join("")

  const emptyState = `<tr><td colspan="3" class="empty">No students found for this class level.</td></tr>`

  return `
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Textbook Serial Capture Sheet</title>
        <style>
          * { box-sizing: border-box; }
          body { font-family: "Manrope", "Segoe UI", Arial, sans-serif; margin: 0; color: #0f172a; background: #f8fafc; }
          .sheet { max-width: 960px; margin: 24px auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 24px; }
          .header { display: flex; align-items: center; justify-content: space-between; gap: 16px; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; }
          .brand { display: flex; align-items: center; gap: 12px; }
          .logo { width: 42px; height: 42px; border-radius: 12px; background: linear-gradient(135deg, #0ea5a4, #f97316); }
          .logo-img { width: 42px; height: 42px; border-radius: 12px; object-fit: cover; border: 1px solid #e2e8f0; }
          h1 { margin: 0; font-size: 20px; }
          .subtitle { font-size: 12px; color: #64748b; margin-top: 4px; }
          .meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 6px; font-size: 12px; color: #475569; margin-top: 12px; }
          .note { margin-top: 10px; font-size: 12px; color: #64748b; }
          table { width: 100%; border-collapse: collapse; margin-top: 16px; }
          th, td { padding: 10px 10px; border-bottom: 1px solid #e2e8f0; font-size: 12px; vertical-align: top; }
          th { text-transform: uppercase; letter-spacing: 0.08em; font-size: 10px; color: #64748b; text-align: left; }
          tbody tr:nth-child(even) { background: #f8fafc; }
          .student-name { font-weight: 600; }
          .student-id { font-size: 11px; color: #64748b; margin-top: 2px; }
          .serial-cell { width: 220px; }
          .serial-line { border-bottom: 1px dashed #94a3b8; height: 20px; }
          .empty { text-align: center; color: #94a3b8; padding: 16px; }
          .footer { margin-top: 20px; padding-top: 10px; border-top: 1px solid #e2e8f0; text-align: center; font-size: 11px; color: #94a3b8; }
          @media print { body { background: #fff; } .sheet { border: none; box-shadow: none; } }
        </style>
      </head>
      <body>
        <div class="sheet">
          <div class="header">
            <div class="brand">
              ${logoUrl ? `<img class="logo-img" src="${escapeHtml(logoUrl)}" alt="School logo" />` : `<div class="logo"></div>`}
              <div>
                <h1>${escapeHtml(schoolName)} — Serial Capture Sheet</h1>
                <div class="subtitle">Record issued textbook serial numbers for this class.</div>
              </div>
            </div>
            <div class="meta">
              <div><strong>Class:</strong> ${escapeHtml(classLabel)}</div>
              <div><strong>Subject:</strong> ${escapeHtml(subjectLabel)}</div>
              <div><strong>Generated by:</strong> ${escapeHtml(generatedBy)}</div>
              <div><strong>Generated at:</strong> ${escapeHtml(timestamp)}</div>
            </div>
          </div>
          <div class="note">Write the assigned textbook serial number next to each student. Use one row per student.</div>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Student</th>
                <th>Textbook serial number</th>
              </tr>
            </thead>
            <tbody>
              ${rows || emptyState}
            </tbody>
          </table>
          <div class="footer">Maktaba - Powered by ShuleYangu Systems.</div>
        </div>
      </body>
    </html>
  `
}

const handlePrintStudentSerialSheet = () => {
  if (!selectedClassLevel.value || !selectedSubjectId.value) {
    errorMessage.value = "Select a class level and subject before printing the serial capture sheet."
    return
  }
  const win = window.open("", "_blank", "width=1100,height=900")
  if (!win) return
  win.document.open()
  win.document.write(buildStudentSerialSheetHtml())
  win.document.close()
  win.focus()
  setTimeout(() => {
    win.print()
  }, 300)
}

const loadReports = async () => {
  if (!schoolId.value) return
  loading.value = true
  errorMessage.value = ""
  try {
    const [coursesRes, classRes, textbooksRes, assignmentsRes] = await Promise.all([
      api<Course[]>(`courses/?school_id=${schoolId.value}`),
      api<string[]>("class-levels/available"),
      api<Textbook[]>(`library/textbooks?school_id=${schoolId.value}`),
      api<Assignment[]>(`library/assignments?school_id=${schoolId.value}`),
    ])
    courses.value = coursesRes
    classLevels.value = classRes
    textbooks.value = textbooksRes
    assignments.value = assignmentsRes

    try {
      school.value = await api<School>(`schools/${schoolId.value}`)
    } catch {
      school.value = null
    }
    try {
      students.value = await api<Student[]>(`students/?school_id=${schoolId.value}`)
    } catch {
      students.value = []
    }
    lastUpdated.value = new Date().toLocaleString()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "Failed to load reports."
  } finally {
    loading.value = false
  }
}

onMounted(loadReports)
onUnmounted(destroyReportsTables)
watch(() => selectedClassLevel.value, () => {
  selectedSubjectId.value = ""
})
watch(assignmentsByClassRows, () => { updateAssignmentsByClass() })
watch(assignmentsBySubjectRows, () => { updateAssignmentsBySubject() })
watch(inventoryBySubjectRows, () => { updateInventoryBySubject() })
watch(topStudentsRows, () => { updateTopStudents() })
</script>

<template>
  <section class="page">
    <div class="page-header">
      <div>
        <div class="tag">Reports</div>
        <h1 class="page-title">Library reports</h1>
        <p class="page-subtitle">
          Track textbook inventory, active assignments, and demand by class and subject.
        </p>
      </div>
      <div class="report-actions">
        <button class="primary-button" type="button" @click="handlePrint">Print PDF</button>
        <button class="ghost-button" type="button" @click="handlePrintAssignmentSheet">Print Assignment Sheet</button>
        <button class="ghost-button" type="button" @click="handlePrintStudentSerialSheet">Print Serial Capture Sheet</button>
        <button class="ghost-button" type="button" @click="loadReports">Refresh</button>
        <div class="muted" v-if="lastUpdated">Updated {{ lastUpdated }}</div>
      </div>
    </div>

    <div v-if="errorMessage" class="card muted">{{ errorMessage }}</div>
    <div v-if="loading" class="card muted">Loading reports…</div>

    <div class="card filters">
      <div class="form-field">
        <label class="label" for="report-class">Filter by class level</label>
        <select id="report-class" class="input" v-model="selectedClassLevel">
          <option value="">All classes</option>
          <option v-for="level in classLevels" :key="level" :value="level">
            {{ level }}
          </option>
        </select>
      </div>
      <div class="form-field">
        <label class="label" for="report-subject">Filter by subject</label>
        <select id="report-subject" class="input" v-model="selectedSubjectId">
          <option value="">All subjects</option>
          <option v-for="subject in reportSubjects" :key="subject.id" :value="String(subject.id)">
            {{ subject.title }}
          </option>
        </select>
      </div>
      <div class="form-field">
        <label class="label" for="report-lines">Lines per textbook</label>
        <input
          id="report-lines"
          class="input"
          type="number"
          min="1"
          max="8"
          v-model="assignmentLineCount"
        />
      </div>
    </div>

    <div class="stat-grid">
      <div class="card stat-card">
        <div class="stat-label">Total copies</div>
        <div class="stat-value">{{ summaryStats.totalCopies }}</div>
      </div>
      <div class="card stat-card">
        <div class="stat-label">Available copies</div>
        <div class="stat-value">{{ summaryStats.availableCopies }}</div>
      </div>
      <div class="card stat-card">
        <div class="stat-label">Assigned copies</div>
        <div class="stat-value">{{ summaryStats.assignedCopies }}</div>
      </div>
      <div class="card stat-card">
        <div class="stat-label">Damaged copies</div>
        <div class="stat-value">{{ summaryStats.damagedCopies }}</div>
      </div>
      <div class="card stat-card">
        <div class="stat-label">Active assignments</div>
        <div class="stat-value">{{ summaryStats.activeAssignCount }}</div>
      </div>
      <div class="card stat-card">
        <div class="stat-label">Students holding books</div>
        <div class="stat-value">{{ summaryStats.uniqueStudents }}</div>
      </div>
    </div>

    <div class="report-grid">
      <div class="card">
        <div class="label">Assignments by class level</div>
        <table ref="assignmentsByClassTable" class="display data-table">
          <thead>
            <tr>
              <th>Class level</th>
              <th>Assignments</th>
              <th>Students</th>
              <th>Books</th>
            </tr>
          </thead>
          <tbody></tbody>
        </table>
      </div>

      <div class="card">
        <div class="label">Assignments by subject</div>
        <table ref="assignmentsBySubjectTable" class="display data-table">
          <thead>
            <tr>
              <th>Subject</th>
              <th>Assignments</th>
              <th>Students</th>
              <th>Books</th>
            </tr>
          </thead>
          <tbody></tbody>
        </table>
      </div>

      <div class="card">
        <div class="label">Inventory by subject</div>
        <table ref="inventoryBySubjectTable" class="display data-table">
          <thead>
            <tr>
              <th>Subject</th>
              <th>Total</th>
              <th>Available</th>
              <th>Damaged</th>
            </tr>
          </thead>
          <tbody></tbody>
        </table>
      </div>

      <div class="card">
        <div class="label">Top students holding books</div>
        <table ref="topStudentsTable" class="display data-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Student ID</th>
              <th>Active books</th>
            </tr>
          </thead>
          <tbody></tbody>
        </table>
      </div>
    </div>
  </section>
</template>
