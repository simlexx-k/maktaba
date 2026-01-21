<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue"
import DataTable from "datatables.net-dt"
import { api } from "@/lib/api"
import { useAuthStore } from "@/stores/auth"

type Course = {
  id: number
  title: string
  class_level?: string | null
}

type Student = {
  id: number
  name: string
  class_level?: string
  student_id?: string
}

type Textbook = {
  id: number
  school_id: number
  course_id: number
  title: string
  serial_number: string
  status: string
  notes?: string | null
}

type Assignment = {
  id: number
  textbook_id: number
  student_id: number
  course_id: number
  class_level?: string | null
  assigned_by: number
  assigned_at: string
  returned_at?: string | null
  status: string
  notes?: string | null
}

const auth = useAuthStore()
const schoolId = computed(() => auth.user?.school_id)

const courses = ref<Course[]>([])
const classLevels = ref<string[]>([])
const students = ref<Student[]>([])
const textbooks = ref<Textbook[]>([])
const inventoryTextbooks = ref<Textbook[]>([])
const assignments = ref<Assignment[]>([])
const loading = ref(false)
const errorMessage = ref("")
const assignmentsLoading = ref(false)
const inventoryLoading = ref(false)
const assignmentsTable = ref<HTMLTableElement | null>(null)
const inventoryTable = ref<HTMLTableElement | null>(null)
let assignmentsDataTable: any = null
let inventoryDataTable: any = null
const assignmentClickHandler = (event: Event) => {
  const target = (event.target as HTMLElement)?.closest<HTMLElement>("[data-action]")
  if (!target) return
  const action = target.dataset.action
  const id = Number(target.dataset.id || 0)
  if (!id) return
  if (action === "return") {
    returnAssignment(id)
    return
  }
  if (action === "edit-assignment") {
    const assignment = assignments.value.find(item => item.id === id)
    if (assignment) openAssignmentEdit(assignment)
  }
}
const inventoryClickHandler = (event: Event) => {
  const target = (event.target as HTMLElement)?.closest<HTMLElement>("[data-action]")
  if (!target) return
  const action = target.dataset.action
  const id = Number(target.dataset.id || 0)
  if (!id) return
  if (action === "edit-book") {
    const book = inventoryTextbooks.value.find(item => item.id === id)
    if (book) openTextbookEdit(book)
  }
}

const textbookForm = ref({
  title: "",
  class_level: "",
  course_id: "",
  serial_number: "",
  status: "available",
  notes: "",
})

const assignmentForm = ref({
  class_level: "",
  course_id: "",
  student_ids: [] as string[],
  textbook_id: "",
  notes: "",
})

const courseMap = computed(() => new Map(courses.value.map(c => [c.id, c])))
const studentMap = computed(() => new Map(students.value.map(s => [s.id, s])))
const textbookMap = computed(() => new Map(textbooks.value.map(t => [t.id, t])))

const textbookCourses = computed(() => {
  const classLevel = textbookForm.value.class_level
  if (!classLevel) return []
  return courses.value.filter(c => c.class_level === classLevel)
})

const assignmentCourses = computed(() => {
  const classLevel = assignmentForm.value.class_level
  if (!classLevel) return []
  return courses.value.filter(c => c.class_level === classLevel)
})

const availableTextbooks = computed(() => {
  const courseId = Number(assignmentForm.value.course_id || 0)
  const classLevel = assignmentForm.value.class_level
  return textbooks.value.filter(t => {
    if (t.status !== "available") return false
    if (courseId && t.course_id !== courseId) return false
    if (classLevel) {
      const course = courseMap.value.get(t.course_id)
      if (!course?.class_level) return false
      if (course.class_level !== classLevel) return false
    }
    return true
  })
})

const escapeCell = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;")

const assignmentRows = computed(() =>
  assignments.value.map((assignment) => {
    const studentName = studentMap.value.get(assignment.student_id)?.name || `Student ${assignment.student_id}`
    const subject = courseMap.value.get(assignment.course_id)?.title || `Course ${assignment.course_id}`
    const serial = textbookMap.value.get(assignment.textbook_id)?.serial_number || "-"
    const actions = [
      assignment.status === "assigned"
        ? `<button class="ghost-button" data-action="return" data-id="${assignment.id}">Mark returned</button>`
        : "",
      `<button class="ghost-button" data-action="edit-assignment" data-id="${assignment.id}">Edit</button>`,
    ]
      .filter(Boolean)
      .join(" ")
    return {
      student: escapeCell(studentName),
      classLevel: escapeCell(assignment.class_level || "-"),
      subject: escapeCell(subject),
      serial: escapeCell(serial),
      status: escapeCell(assignment.status || "-"),
      actions,
    }
  })
)

const inventoryRows = computed(() =>
  inventoryTextbooks.value.map((book) => {
    const subject = courseMap.value.get(book.course_id)?.title || `Course ${book.course_id}`
    return {
      serial: escapeCell(book.serial_number),
      title: escapeCell(book.title),
      subject: escapeCell(subject),
      status: escapeCell(book.status || "-"),
      actions: `<button class="ghost-button" data-action="edit-book" data-id="${book.id}">Edit</button>`,
    }
  })
)

const destroyAssignmentsTable = () => {
  if (assignmentsDataTable) {
    assignmentsDataTable.destroy()
    assignmentsDataTable = null
  }
}

const destroyInventoryTable = () => {
  if (inventoryDataTable) {
    inventoryDataTable.destroy()
    inventoryDataTable = null
  }
}

const initAssignmentsTable = async () => {
  await nextTick()
  if (!assignmentsTable.value) return
  assignmentsDataTable = new DataTable(assignmentsTable.value, {
    data: assignmentRows.value,
    columns: [
      { data: "student" },
      { data: "classLevel" },
      { data: "subject" },
      { data: "serial" },
      { data: "status" },
      { data: "actions", orderable: false },
    ],
    pageLength: 10,
    lengthMenu: [10, 25, 50],
    order: [],
    language: { emptyTable: "No assignments yet." },
  })
}

const initInventoryTable = async () => {
  await nextTick()
  if (!inventoryTable.value) return
  inventoryDataTable = new DataTable(inventoryTable.value, {
    data: inventoryRows.value,
    columns: [
      { data: "serial" },
      { data: "title" },
      { data: "subject" },
      { data: "status" },
      { data: "actions", orderable: false },
    ],
    pageLength: 10,
    lengthMenu: [10, 25, 50],
    order: [],
    language: { emptyTable: "No textbooks yet." },
  })
}

const updateAssignmentsTable = async () => {
  if (!assignmentsTable.value) return
  if (!assignmentsDataTable) {
    await initAssignmentsTable()
    return
  }
  assignmentsDataTable.clear()
  assignmentsDataTable.rows.add(assignmentRows.value)
  assignmentsDataTable.draw(false)
}

const updateInventoryTable = async () => {
  if (!inventoryTable.value) return
  if (!inventoryDataTable) {
    await initInventoryTable()
    return
  }
  inventoryDataTable.clear()
  inventoryDataTable.rows.add(inventoryRows.value)
  inventoryDataTable.draw(false)
}

const filteredStudents = computed(() => {
  const classLevel = assignmentForm.value.class_level
  if (!classLevel) return []
  return students.value.filter(s => s.class_level === classLevel)
})

const refreshLookups = async () => {
  if (!schoolId.value) return
  loading.value = true
  errorMessage.value = ""
  try {
    const [coursesRes, classRes, textbooksRes] = await Promise.all([
      api<Course[]>(`courses/?school_id=${schoolId.value}`),
      api<string[]>("class-levels/available"),
      api<Textbook[]>(`library/textbooks?school_id=${schoolId.value}&skip=0&limit=5000`),
    ])
    courses.value = coursesRes
    classLevels.value = classRes
    textbooks.value = textbooksRes
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "Failed to load library data."
  } finally {
    loading.value = false
  }
}

const refreshAssignments = async () => {
  if (!schoolId.value) return
  assignmentsLoading.value = true
  errorMessage.value = ""
  try {
    assignments.value = await api<Assignment[]>(
      `library/assignments?school_id=${schoolId.value}&skip=0&limit=5000`
    )
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "Failed to load assignments."
  } finally {
    assignmentsLoading.value = false
  }
}

const refreshInventory = async () => {
  if (!schoolId.value) return
  inventoryLoading.value = true
  errorMessage.value = ""
  try {
    inventoryTextbooks.value = await api<Textbook[]>(
      `library/textbooks?school_id=${schoolId.value}&skip=0&limit=5000`
    )
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "Failed to load inventory."
  } finally {
    inventoryLoading.value = false
  }
}

const fetchStudents = async () => {
  if (!schoolId.value) return
  try {
    students.value = await api<Student[]>(
      `students/?school_id=${schoolId.value}&limit=5000`
    )
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "Failed to load students."
  }
}

const createTextbook = async () => {
  if (!schoolId.value) return
  if (
    !textbookForm.value.title ||
    !textbookForm.value.class_level ||
    !textbookForm.value.course_id ||
    !textbookForm.value.serial_number
  ) {
    errorMessage.value = "Fill in title, class level, subject, and serial number."
    return
  }
  errorMessage.value = ""
  try {
    await api<Textbook>("library/textbooks", {
      method: "POST",
      body: {
        school_id: schoolId.value,
        title: textbookForm.value.title,
        course_id: Number(textbookForm.value.course_id),
        serial_number: textbookForm.value.serial_number,
        status: textbookForm.value.status,
        notes: textbookForm.value.notes || null,
      },
    })
    textbookForm.value = {
      title: "",
      class_level: "",
      course_id: "",
      serial_number: "",
      status: "available",
      notes: "",
    }
    await refreshLookups()
    await refreshInventory()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "Failed to create textbook."
  }
}

const assignTextbook = async () => {
  if (!assignmentForm.value.student_ids.length || !assignmentForm.value.textbook_id) {
    errorMessage.value = "Select one or more students and a textbook."
    return
  }
  errorMessage.value = ""
  try {
    const assignments = assignmentForm.value.student_ids.map(studentId => ({
      student_id: Number(studentId),
      textbook_id: Number(assignmentForm.value.textbook_id),
      class_level: assignmentForm.value.class_level || null,
      notes: assignmentForm.value.notes || null,
    }))
    await api<Assignment[]>("library/assignments/bulk", {
      method: "POST",
      body: {
        assignments,
      },
    })
    assignmentForm.value.student_ids = []
    assignmentForm.value.textbook_id = ""
    assignmentForm.value.notes = ""
    await refreshAssignments()
    await refreshLookups()
    await refreshInventory()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "Failed to assign textbook."
  }
}

const returnAssignment = async (assignmentId: number) => {
  errorMessage.value = ""
  try {
    await api<Assignment>(`library/assignments/${assignmentId}/return`, { method: "PATCH", body: {} })
    await refreshAssignments()
    await refreshLookups()
    await refreshInventory()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "Failed to return textbook."
  }
}

const editingTextbook = ref<Textbook | null>(null)
const editTextbookForm = ref({
  title: "",
  serial_number: "",
  status: "available",
  notes: "",
})

const editingAssignment = ref<Assignment | null>(null)
const editAssignmentNotes = ref("")

const openTextbookEdit = (book: Textbook) => {
  editingTextbook.value = book
  editTextbookForm.value = {
    title: book.title,
    serial_number: book.serial_number,
    status: book.status,
    notes: book.notes || "",
  }
}

const openAssignmentEdit = (assignment: Assignment) => {
  editingAssignment.value = assignment
  editAssignmentNotes.value = assignment.notes || ""
}

const saveTextbookEdit = async () => {
  if (!editingTextbook.value) return
  errorMessage.value = ""
  try {
    await api<Textbook>(`library/textbooks/${editingTextbook.value.id}`, {
      method: "PATCH",
      body: {
        title: editTextbookForm.value.title,
        serial_number: editTextbookForm.value.serial_number,
        status: editTextbookForm.value.status,
        notes: editTextbookForm.value.notes || null,
      },
    })
    editingTextbook.value = null
    await refreshLookups()
    await refreshInventory()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "Failed to update textbook."
  }
}

const saveAssignmentEdit = async () => {
  if (!editingAssignment.value) return
  errorMessage.value = ""
  try {
    await api<Assignment>(`library/assignments/${editingAssignment.value.id}`, {
      method: "PATCH",
      body: { notes: editAssignmentNotes.value || null },
    })
    editingAssignment.value = null
    await refreshAssignments()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "Failed to update assignment."
  }
}

const loadAll = async () => {
  await refreshLookups()
  await fetchStudents()
  await refreshAssignments()
  await refreshInventory()
}

onMounted(() => {
  loadAll()
  if (assignmentsTable.value) {
    assignmentsTable.value.addEventListener("click", assignmentClickHandler)
  }
  if (inventoryTable.value) {
    inventoryTable.value.addEventListener("click", inventoryClickHandler)
  }
})

onUnmounted(() => {
  destroyAssignmentsTable()
  destroyInventoryTable()
  if (assignmentsTable.value) {
    assignmentsTable.value.removeEventListener("click", assignmentClickHandler)
  }
  if (inventoryTable.value) {
    inventoryTable.value.removeEventListener("click", inventoryClickHandler)
  }
})

watch(() => textbookForm.value.class_level, () => {
  textbookForm.value.course_id = ""
})
watch(() => assignmentForm.value.class_level, () => {
  assignmentForm.value.course_id = ""
  assignmentForm.value.student_ids = []
  assignmentForm.value.textbook_id = ""
})
watch(assignmentRows, () => {
  updateAssignmentsTable()
})
watch(inventoryRows, () => {
  updateInventoryTable()
})
watch(schoolId, (id, prev) => {
  if (!id || id === prev) return
  loadAll()
})
</script>

<template>
  <section class="page">
    <div>
      <div class="tag">Library</div>
      <h1 class="page-title">Textbook Assignments</h1>
      <p class="page-subtitle">
        Assign serialised textbooks to students in a class, tracked by subject.
      </p>
    </div>

    <div v-if="errorMessage" class="card muted">{{ errorMessage }}</div>
    <div v-if="loading" class="card muted">Loading library data…</div>

    <div class="card card-grid">
      <div class="label">Add textbook copy</div>
      <div class="card-grid cols-3">
        <div class="form-field">
          <label class="label" for="book-title">Title</label>
          <input id="book-title" class="input" v-model="textbookForm.title" placeholder="e.g. Modern Biology" />
        </div>
        <div class="form-field">
          <label class="label" for="book-class">Class level</label>
          <select id="book-class" class="input" v-model="textbookForm.class_level">
            <option value="">Select class</option>
            <option v-for="level in classLevels" :key="level" :value="level">
              {{ level }}
            </option>
          </select>
        </div>
        <div class="form-field">
          <label class="label" for="book-course">Subject</label>
          <select id="book-course" class="input" v-model="textbookForm.course_id">
            <option v-if="!textbookForm.class_level" value="">Select class level first</option>
            <option v-else value="">Select subject</option>
            <option v-for="course in textbookCourses" :key="course.id" :value="course.id">
              {{ course.title }}
            </option>
          </select>
        </div>
      </div>
      <div class="card-grid cols-3">
        <div class="form-field">
          <label class="label" for="book-serial">Serial number</label>
          <input id="book-serial" class="input" v-model="textbookForm.serial_number" placeholder="SN-00192" />
        </div>
        <div class="form-field">
          <label class="label" for="book-status">Status</label>
          <select id="book-status" class="input" v-model="textbookForm.status">
            <option value="available">Available</option>
            <option value="assigned">Assigned</option>
            <option value="damaged">Damaged</option>
          </select>
        </div>
        <div class="form-field">
          <label class="label" for="book-notes">Notes</label>
          <input id="book-notes" class="input" v-model="textbookForm.notes" placeholder="Optional notes" />
        </div>
      </div>
      <button class="primary-button" type="button" @click="createTextbook">Save textbook</button>
    </div>

    <div class="card card-grid">
      <div class="label">Assign textbook</div>
      <div class="card-grid cols-3">
        <div class="form-field">
          <label class="label" for="assign-class">Class level</label>
          <select id="assign-class" class="input" v-model="assignmentForm.class_level">
            <option value="">Select class</option>
            <option v-for="level in classLevels" :key="level" :value="level">
              {{ level }}
            </option>
          </select>
        </div>
        <div class="form-field">
          <label class="label" for="assign-course">Subject</label>
          <select id="assign-course" class="input" v-model="assignmentForm.course_id">
            <option v-if="!assignmentForm.class_level" value="">Select class level first</option>
            <option v-else value="">All subjects</option>
            <option v-for="course in assignmentCourses" :key="course.id" :value="course.id">
              {{ course.title }}
            </option>
          </select>
        </div>
        <div class="form-field">
          <label class="label">Students</label>
          <div class="checkbox-list">
            <div v-if="filteredStudents.length === 0" class="muted">
              Select a class level to load students.
            </div>
            <label v-for="student in filteredStudents" :key="student.id" class="checkbox-item">
              <input
                type="checkbox"
                :value="String(student.id)"
                v-model="assignmentForm.student_ids"
              />
              <span>
                {{ student.name }} {{ student.student_id ? `(${student.student_id})` : "" }}
              </span>
            </label>
          </div>
          <div class="muted">
            {{ assignmentForm.student_ids.length }} selected
          </div>
        </div>
      </div>
      <div class="card-grid cols-3">
        <div class="form-field">
          <label class="label" for="assign-textbook">Textbook serial</label>
          <select id="assign-textbook" class="input" v-model="assignmentForm.textbook_id">
            <option value="">Select textbook</option>
            <option v-for="book in availableTextbooks" :key="book.id" :value="book.id">
              {{ book.serial_number }} — {{ book.title }}
            </option>
          </select>
        </div>
        <div class="form-field">
          <label class="label" for="assign-notes">Notes</label>
          <input id="assign-notes" class="input" v-model="assignmentForm.notes" placeholder="Optional notes" />
        </div>
      </div>
      <button class="primary-button" type="button" @click="assignTextbook">Assign textbook</button>
    </div>

    <div class="card card-grid">
      <div class="label">Current assignments</div>
      <div v-if="assignmentsLoading" class="text-sm text-muted-foreground">Loading assignments…</div>
      <table ref="assignmentsTable" class="display data-table">
        <thead>
          <tr>
            <th>Student</th>
            <th>Class</th>
            <th>Subject</th>
            <th>Serial</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody></tbody>
      </table>
    </div>

    <div class="card card-grid">
      <div class="label">Inventory</div>
      <div v-if="inventoryLoading" class="text-sm text-muted-foreground">Loading inventory…</div>
      <table ref="inventoryTable" class="display data-table">
        <thead>
          <tr>
            <th>Serial</th>
            <th>Title</th>
            <th>Subject</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody></tbody>
      </table>
    </div>

    <div v-if="editingTextbook" class="modal-overlay" @click="editingTextbook = null">
      <div class="modal-card" @click.stop>
        <div class="modal-header">Edit textbook</div>
        <div class="modal-body">
          <div class="form-field">
            <label class="label">Title</label>
            <input class="input" v-model="editTextbookForm.title" />
          </div>
          <div class="form-field">
            <label class="label">Serial number</label>
            <input class="input" v-model="editTextbookForm.serial_number" />
          </div>
          <div class="form-field">
            <label class="label">Status</label>
            <select class="input" v-model="editTextbookForm.status">
              <option value="available">Available</option>
              <option value="assigned">Assigned</option>
              <option value="damaged">Damaged</option>
            </select>
          </div>
          <div class="form-field">
            <label class="label">Notes</label>
            <input class="input" v-model="editTextbookForm.notes" />
          </div>
        </div>
        <div class="modal-actions">
          <button class="ghost-button" type="button" @click="editingTextbook = null">Cancel</button>
          <button class="primary-button" type="button" @click="saveTextbookEdit">Save</button>
        </div>
      </div>
    </div>

    <div v-if="editingAssignment" class="modal-overlay" @click="editingAssignment = null">
      <div class="modal-card" @click.stop>
        <div class="modal-header">Edit assignment notes</div>
        <div class="modal-body">
          <div class="form-field">
            <label class="label">Notes</label>
            <input class="input" v-model="editAssignmentNotes" placeholder="Optional notes" />
          </div>
        </div>
        <div class="modal-actions">
          <button class="ghost-button" type="button" @click="editingAssignment = null">Cancel</button>
          <button class="primary-button" type="button" @click="saveAssignmentEdit">Save</button>
        </div>
      </div>
    </div>
  </section>
</template>
