<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  Plus, Search, Shirt, ZoomIn, UploadCloud, LoaderCircle, Save, CalendarHeart,
  Ruler, UsersRound, Download, Trash2, Image as ImageIcon, Pencil,
  CalendarDays, AlertTriangle, ChevronLeft, ChevronRight, ClipboardList, CheckCircle2, RotateCcw,
  ArrowUp, ArrowDown, ArrowUpDown, Eye, X,
} from '@lucide/vue'
import UiModal from '../components/UiModal.vue'
import StatusBadge from '../components/StatusBadge.vue'
import AttireSelect, { type AttireSelectOption } from '../components/AttireSelect.vue'
import SearchSelect from '../components/SearchSelect.vue'
import DataPagination from '../components/DataPagination.vue'
import {
  useCrmStore,
  type AttireCategory,
  type AttireScheduleEntry,
  type AttireStatus,
  type Booking,
  type WeddingAttire,
  type WeddingEventDetail,
  type WeddingFittingForm,
} from '../stores/crm'
import { displayAttireStatus, formatDate, sortAlpha, sortByInputDate, uid } from '../utils/format'
import { uploadImageWithFallback } from '../utils/uploadImage'
import { downloadWeddingAttireReportPdf, generateWeddingFittingPdf } from '../utils/weddingPdf'

const store = useCrmStore()
const portalTab = ref<'inventory' | 'form' | 'database'>('inventory')

const search = ref('')
const category = ref<'All' | AttireCategory>('All')
const status = ref<'All' | AttireStatus>('All')
const attirePage = ref(1)
const attirePageSize = ref(10)
const fittingPage = ref(1)
const fittingPageSize = ref(10)
const showAttireForm = ref(false)
const editingAttireId = ref('')
const showZoom = ref(false)
const zoomedAttire = ref<WeddingAttire | null>(null)
const zoomedCustomPhoto = ref<{ title: string; imageUrl: string } | null>(null)
const uploading = ref(false)
const uploadingSlot = ref('')
const uploadError = ref('')
const photoUploadError = ref('')
const imagePreview = ref('')
const saveMessage = ref('')
const lastSavedBookingId = ref('')
const formError = ref('')
const downloadingPdf = ref(false)
const downloadingSchedulePdf = ref(false)
const brokenImgIds = ref<Record<string, boolean>>({})

const markImgBroken = (id: string) => {
  brokenImgIds.value = { ...brokenImgIds.value, [id]: true }
}

// Calendar modal state per attire
const showCalendarModal = ref(false)
const calendarAttire = ref<WeddingAttire | null>(null)
const calendarYear = ref(2026)
const calendarMonth = ref(10)
const selectedCalendarDate = ref('')

// Floating success window after saving fitting form
const showSaveSuccessModal = ref(false)
const lastSavedSummary = ref('')

// Inline floating edit modal for Tab 3 (Saved Fitting Database)
const showEditFittingModal = ref(false)
const previewOnly = ref(false)
const modalFormError = ref('')

// Date-range PDF report for attire schedule
const scheduleReportFrom = ref('')
const scheduleReportTo = ref('')

const downloadScheduleReport = async () => {
  downloadingSchedulePdf.value = true
  try {
    const periodLabel = scheduleReportFrom.value || scheduleReportTo.value
      ? `${scheduleReportFrom.value || 'Start'} to ${scheduleReportTo.value || 'End'}`
      : 'All Scheduled Dates'
    await store.runWithPdfLoader('Wardrobe Allocation Schedule Report', periodLabel, async () => {
      await downloadWeddingAttireReportPdf({
        fromDate: scheduleReportFrom.value,
        toDate: scheduleReportTo.value,
        bookings: store.bookings,
        customers: store.customers,
        weddingForms: store.weddingForms,
        attireList: store.weddingAttire,
        effectiveStatus: store.effectiveAttireStatus,
        attireSchedule: store.attireSchedule,
        businessProfile: store.businessProfile,
      })
    })
  } finally {
    downloadingSchedulePdf.value = false
  }
}

const softlensQuickChoices = ['Brown', 'Grey'] as const

const measurementGroups = [
  { key: 'bride', label: 'Bride', fields: ['LD', 'LPinggang', 'LPanggul', 'LLenganA', 'LLenganB', 'PLengan', 'Others adj', 'Shoes'] },
  { key: 'groom', label: 'Groom', fields: ['LD', 'LLengan', 'LPerut', 'PLengan', 'PCelana', 'LKepala', 'Others adj', 'Shoes'] },
  { key: 'ibu', label: 'Mother', fields: ['LD', 'LLengan', 'PLengan'] },
  { key: 'ayah', label: 'Father', fields: ['LD', 'PLengan', 'PCelana', 'LKepala', 'Slop'], required: ['LKepala', 'Slop'] },
  { key: 'kembarMayangCe', label: 'Kembar Mayang (F)', fields: ['LD', 'Slop'] },
  { key: 'kembarMayangCo', label: 'Kembar Mayang (M)', fields: ['LD', 'Slop'] },
  { key: 'terimaTamu', label: 'Guest Greeters', fields: ['List LD'] },
]

const createBlankEvent = (number: 1 | 2 | 3): WeddingEventDetail => ({
  number,
  name: '',
  readyTime: '',
  timeNote: '',
  bride: {
    look: '',
    accessories: '',
    shoes: '',
    attireId: '',
    kebayaImageUrl: '',
    jarik: '',
    jarikImageUrl: '',
    lookImageUrl: '',
    footwearImageUrl: '',
    otherRequest: '',
    otherRequestImageUrl: '',
  },
  groom: { look: '', accessories: '', shoes: '', attireId: '' },
})

const blankMeasurements = () => Object.fromEntries(measurementGroups.map((group) => [group.key, Object.fromEntries(group.fields.map((field) => [field, '']))]))
const blankForm = (bookingId = ''): WeddingFittingForm => ({
  id: uid(),
  bookingId,
  measurements: blankMeasurements(),
  events: [createBlankEvent(1)],
  uniforms: {
    domas: '',
    manggolo: '',
    ibuBesan: '',
    bapakBesan: '',
    terimaTamu: '',
    kembarMayangImageUrl: '',
    kembarMayangPiLd: '',
    kembarMayangPiSlop: '',
    kembarMayangPaLd: '',
    kembarMayangPaBlangkon: '',
    kembarMayangPaSlop: '',
    ortuImageUrl: '',
    ortuIbuBesanLd: '',
    ortuJarik: '',
    ortuBapakBesanLd: '',
    ortuBlangkon: '',
    ortuSlop: '',
    softlens: '',
    melati: '',
    henna: '',
    tambahan: '',
  },
  manggoloBlangkon: null,
  manggoloSlop: null,
  vendors: {},
  updatedAt: '',
})

const fittingForm = reactive<WeddingFittingForm>(blankForm())
const editModalForm = reactive<WeddingFittingForm>(blankForm())
const attireForm = reactive({ name: '', category: 'Bride' as AttireCategory, size: '', status: 'Tersedia' as AttireStatus, notes: '', imageUrl: '' })

const localTodayIso = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

const effectiveStatus = (item: WeddingAttire) => store.effectiveAttireStatus(item)

// Card badge status reflects today's active booking or auto H+1 / manual laundry status
const cardTodayStatus = (item: WeddingAttire): AttireStatus => {
  return store.effectiveAttireStatus(item)
}

// Cached per-attire schedules so wardrobe cards don't recompute on every render pass
const scheduleMapByAttire = computed(() => {
  const map = new Map<string, { active: AttireScheduleEntry[]; urgent: AttireScheduleEntry[]; all: AttireScheduleEntry[]; status: AttireStatus }>()
  for (const item of store.weddingAttire) {
    map.set(item.id, {
      active: store.attireSchedule(item.id),
      urgent: store.urgentAttireSchedules(item.id, undefined, 2),
      all: store.attireSchedule(item.id, { includePast: true, includeCancelled: false }),
      status: cardTodayStatus(item),
    })
  }
  return map
})

const attireSummaryCounts = computed(() => {
  let available = 0
  let booked = 0
  let inUse = 0
  let laundry = 0
  for (const item of store.weddingAttire) {
    const st = scheduleMapByAttire.value.get(item.id)?.status ?? effectiveStatus(item)
    if (st === 'Tersedia') available += 1
    else if (st === 'Booked') booked += 1
    else if (st === 'Terpakai') inUse += 1
    else laundry += 1
  }
  return { available, booked, inUse, laundry }
})

const attireSortDir = ref<'asc' | 'desc'>('desc')
const toggleAttireSort = () => {
  attireSortDir.value = attireSortDir.value === 'asc' ? 'desc' : 'asc'
}

const filteredAttire = computed(() => {
  const list = store.weddingAttire.filter((item) => {
    const query = search.value.toLowerCase()
    const eff = scheduleMapByAttire.value.get(item.id)?.status ?? effectiveStatus(item)
    return (!query || item.name.toLowerCase().includes(query) || item.code.toLowerCase().includes(query) || item.size.toLowerCase().includes(query))
      && (category.value === 'All' || item.category === category.value)
      && (status.value === 'All' || eff === status.value)
  })
  return sortByInputDate(list, (i) => i.createdAt, attireSortDir.value)
})

const paginatedAttire = computed(() => {
  const start = (attirePage.value - 1) * attirePageSize.value
  return filteredAttire.value.slice(start, start + attirePageSize.value)
})

watch([search, category, status], () => {
  attirePage.value = 1
})

const categoryFilterOptions = [
  { value: 'All', label: 'All Categories' },
  { value: 'Bride', label: 'Bride' },
  { value: 'Groom', label: 'Groom' },
]

const statusFilterOptions = [
  { value: 'All', label: 'All Statuses' },
  { value: 'Tersedia', label: 'Available' },
  { value: 'Terpakai', label: 'In Use (Event Day)' },
  { value: 'Laundry', label: 'Laundry' },
]

const attireCategoryFormOptions = [
  { value: 'Bride', label: 'Bride' },
  { value: 'Groom', label: 'Groom' },
]

const fittingBookingSelectOptions = computed(() =>
  sortAlpha(fittingBookingOptions.value, (b) => store.customerFor(b.customerId)?.name ?? b.poNumber).map((b) => ({
    value: b.id,
    label: `${b.poNumber} — ${store.customerFor(b.customerId)?.name ?? 'Customer'}`,
    sublabel: formatDate(b.eventDate),
  })),
)

// Hide POs that already have a saved fitting form unless currently editing that specific PO
const filledBookingIds = computed(() => new Set(store.weddingForms.map((f) => f.bookingId)))
const fittingBookingOptions = computed(() =>
  store.bookings.filter(
    (b) => b.status !== 'Dibatalkan' && (!filledBookingIds.value.has(b.id) || fittingForm.bookingId === b.id),
  ),
)

const brideCatalog = computed(() => sortAlpha(store.weddingAttire.filter((item) => item.category === 'Bride'), (i) => i.name))
const groomCatalog = computed(() => sortAlpha(store.weddingAttire.filter((item) => item.category === 'Groom'), (i) => i.name))
const selectedBooking = computed(() => store.bookingFor(fittingForm.bookingId))
const modalEditingBooking = computed(() => store.bookingFor(editModalForm.bookingId))
const savedFormForCurrentBooking = computed(() => store.weddingForms.find((form) => form.bookingId === fittingForm.bookingId))
const lastSavedForm = computed(() => store.weddingForms.find((form) => form.bookingId === lastSavedBookingId.value))
const selectedAttire = (id: string) => store.weddingAttire.find((item) => item.id === id)

const isAttireLockedForBooking = (item: WeddingAttire, targetBooking?: Booking) => {
  if (targetBooking?.eventDate) {
    return store.attireConflictsOnDate(item.id, targetBooking.eventDate, targetBooking.id).length > 0
  }
  return false
}

const buildAttireOptionsForBooking = (list: WeddingAttire[], targetBooking?: Booking): AttireSelectOption[] =>
  list.map((item) => {
    const eff = effectiveStatus(item)
    if (targetBooking?.eventDate) {
      const conflicts = store.attireConflictsOnDate(item.id, targetBooking.eventDate, targetBooking.id)
      if (conflicts.length) {
        return {
          item,
          statusKind: 'booked',
          statusLabel: `In Use (${conflicts[0]!.customerName} · ${conflicts[0]!.poNumber})`,
          locked: true,
        }
      }
      if (store.effectiveAttireStatus(item, targetBooking.eventDate) === 'Laundry') {
        return {
          item,
          statusKind: 'laundry',
          statusLabel: 'Laundry on this date',
          locked: true,
        }
      }
      if (eff === 'Terpakai' || eff === 'Booked') {
        return {
          item,
          statusKind: 'available',
          statusLabel: 'Available on this date',
          locked: false,
        }
      }
      return {
        item,
        statusKind: 'available',
        statusLabel: 'Available',
        locked: false,
      }
    }

    if (eff === 'Laundry') {
      return {
        item,
        statusKind: 'laundry',
        statusLabel: 'In Laundry today (select PO to check date)',
        locked: true,
      }
    }
    if (eff === 'Terpakai' || eff === 'Booked') {
      return {
        item,
        statusKind: 'available',
        statusLabel: 'Has other schedule (select PO to check date)',
        locked: false,
      }
    }
    return {
      item,
      statusKind: 'available',
      statusLabel: 'Available',
      locked: false,
    }
  })

const brideAttireOptions = computed(() => buildAttireOptionsForBooking(brideCatalog.value, selectedBooking.value))
const groomAttireOptions = computed(() => buildAttireOptionsForBooking(groomCatalog.value, selectedBooking.value))
const modalBrideAttireOptions = computed(() => buildAttireOptionsForBooking(brideCatalog.value, modalEditingBooking.value))
const modalGroomAttireOptions = computed(() => buildAttireOptionsForBooking(groomCatalog.value, modalEditingBooking.value))

const attireSelectionAlert = (attireId: string, targetBooking: Booking | undefined = selectedBooking.value): string => {
  if (!attireId) return ''
  const item = selectedAttire(attireId)
  if (!item) return ''
  const warnings: string[] = []
  if (targetBooking?.eventDate && store.effectiveAttireStatus(item, targetBooking.eventDate) === 'Laundry') {
    warnings.push('This attire is in Laundry on the selected event date.')
  }
  if (targetBooking?.eventDate) {
    const conflicts = store.attireConflictsOnDate(attireId, targetBooking.eventDate, targetBooking.id)
    if (conflicts.length) {
      const c = conflicts[0]!
      warnings.push(`Schedule conflict! Already reserved by ${c.poNumber} (${c.customerName}) on ${formatDate(c.eventDate)}.`)
    }
  }
  return warnings.join(' ')
}

const buildNormalizedForm = (bookingId: string): WeddingFittingForm => {
  const base = blankForm(bookingId)
  const existing = store.weddingForms.find((item) => item.bookingId === bookingId)
  const raw = existing ? JSON.parse(JSON.stringify(existing)) as Partial<WeddingFittingForm> : {}

  const mergedMeasurements: Record<string, Record<string, string>> = {}
  for (const group of measurementGroups) {
    mergedMeasurements[group.key] = {
      ...(base.measurements[group.key] ?? {}),
      ...((raw.measurements && raw.measurements[group.key]) || {}),
    }
  }

  const rawEvents = Array.isArray(raw.events) && raw.events.length ? raw.events : [createBlankEvent(1)]
  const mergedEvents: WeddingEventDetail[] = rawEvents.map((ev, index) => ({
    ...createBlankEvent((index + 1) as 1 | 2 | 3),
    ...ev,
    number: (index + 1) as 1 | 2 | 3,
    timeNote: ev?.timeNote ?? '',
    bride: {
      look: ev?.bride?.look ?? '',
      accessories: ev?.bride?.accessories ?? '',
      shoes: ev?.bride?.shoes ?? '',
      attireId: ev?.bride?.attireId ?? '',
      kebayaImageUrl: ev?.bride?.kebayaImageUrl ?? '',
      jarik: ev?.bride?.jarik ?? '',
      jarikImageUrl: ev?.bride?.jarikImageUrl ?? '',
      lookImageUrl: ev?.bride?.lookImageUrl ?? '',
      footwearImageUrl: ev?.bride?.footwearImageUrl ?? '',
      otherRequest: ev?.bride?.otherRequest ?? ev?.bride?.accessories ?? '',
      otherRequestImageUrl: ev?.bride?.otherRequestImageUrl ?? '',
    },
    groom: {
      look: ev?.groom?.look ?? '',
      accessories: ev?.groom?.accessories ?? '',
      shoes: ev?.groom?.shoes ?? '',
      attireId: ev?.groom?.attireId ?? '',
    },
  }))

  const mergedUniforms: Record<string, string> = { ...base.uniforms, ...(raw.uniforms ?? {}) }
  if (!mergedUniforms.ortuIbuBesanLd && mergedUniforms.ibuBesan) {
    mergedUniforms.ortuIbuBesanLd = mergedUniforms.ibuBesan
  }
  if (!mergedUniforms.ortuBapakBesanLd && mergedUniforms.bapakBesan) {
    mergedUniforms.ortuBapakBesanLd = mergedUniforms.bapakBesan
  }
  if (!mergedUniforms.kembarMayangPaBlangkon && raw.manggoloBlangkon !== null && raw.manggoloBlangkon !== undefined) {
    mergedUniforms.kembarMayangPaBlangkon = String(raw.manggoloBlangkon)
  }
  if (!mergedUniforms.kembarMayangPaSlop && raw.manggoloSlop !== null && raw.manggoloSlop !== undefined) {
    mergedUniforms.kembarMayangPaSlop = String(raw.manggoloSlop)
  }

  return {
    id: raw.id || base.id,
    bookingId: raw.bookingId || bookingId,
    measurements: mergedMeasurements,
    events: mergedEvents,
    uniforms: mergedUniforms,
    manggoloBlangkon: raw.manggoloBlangkon === undefined ? null : raw.manggoloBlangkon,
    manggoloSlop: raw.manggoloSlop === undefined ? null : raw.manggoloSlop,
    vendors: { ...(raw.vendors ?? {}) },
    updatedAt: raw.updatedAt ?? '',
  }
}

const loadBookingIntoForm = (bookingId: string) => {
  formError.value = ''
  Object.assign(fittingForm, buildNormalizedForm(bookingId))
}

watch(() => fittingForm.bookingId, (bookingId, prevId) => {
  if (!bookingId && !prevId) return
  if (bookingId) {
    saveMessage.value = ''
    loadBookingIntoForm(bookingId)
  }
})

// Keep user on Tab 3 (Saved Fitting Database) and edit in a floating popup modal
const editSavedFitting = (bookingId: string) => {
  previewOnly.value = false
  modalFormError.value = ''
  Object.assign(editModalForm, buildNormalizedForm(bookingId))
  showEditFittingModal.value = true
}

const previewSavedFitting = (bookingId: string) => {
  editSavedFitting(bookingId)
  previewOnly.value = true
}

const addEventSectionTo = (target: WeddingFittingForm) => {
  if (target.events.length >= 3) return
  const nextNum = (target.events.length + 1) as 1 | 2 | 3
  target.events.push(createBlankEvent(nextNum))
}

const removeEventSectionFrom = (target: WeddingFittingForm, index: number) => {
  if (index === 0 || target.events.length <= 1) return
  target.events.splice(index, 1)
  target.events.forEach((ev, idx) => {
    ev.number = (idx + 1) as 1 | 2 | 3
  })
}

const openZoom = (item: WeddingAttire) => {
  zoomedCustomPhoto.value = null
  zoomedAttire.value = item
  showZoom.value = true
}

const openPhotoZoom = (title: string, imageUrl?: string) => {
  if (!imageUrl) return
  zoomedAttire.value = null
  zoomedCustomPhoto.value = { title, imageUrl }
  showZoom.value = true
}

const handleFittingPhotoUpload = async (
  event: Event,
  slotKey: string,
  onUploaded: (url: string) => void,
) => {
  const inputEl = event.target as HTMLInputElement
  const file = inputEl.files?.[0]
  if (!file) return
  photoUploadError.value = ''
  uploadingSlot.value = slotKey
  try {
    const result = await uploadImageWithFallback(file, 'wedding-attire')
    onUploaded(result.url)
  } catch (error) {
    photoUploadError.value = error instanceof Error ? error.message : 'Failed to process photo.'
  } finally {
    uploadingSlot.value = ''
    inputEl.value = ''
  }
}

const openCreateAttire = () => {
  editingAttireId.value = ''
  Object.assign(attireForm, { name: '', category: 'Bride', size: '', status: 'Tersedia', notes: '', imageUrl: '' })
  imagePreview.value = ''
  uploadError.value = ''
  showAttireForm.value = true
}

const openEditAttire = (item: WeddingAttire) => {
  editingAttireId.value = item.id
  Object.assign(attireForm, {
    name: item.name,
    category: item.category,
    size: item.size,
    status: item.status,
    notes: item.notes ?? '',
    imageUrl: item.imageUrl ?? '',
  })
  imagePreview.value = item.imageUrl ?? ''
  uploadError.value = ''
  showAttireForm.value = true
}

const handleAttirePhoto = async (event: Event) => {
  const inputEl = event.target as HTMLInputElement
  const file = inputEl.files?.[0]
  if (!file) return
  uploadError.value = ''
  uploading.value = true
  try {
    const result = await uploadImageWithFallback(file, 'wedding-attire')
    attireForm.imageUrl = result.url
    imagePreview.value = result.url
  } catch (error) {
    uploadError.value = error instanceof Error ? error.message : 'Failed to process photo.'
  } finally {
    uploading.value = false
    inputEl.value = ''
  }
}

const submitAttire = () => {
  uploadError.value = ''
  if (!attireForm.name.trim() || !attireForm.size.trim()) {
    uploadError.value = 'Attire name and size are required.'
    return
  }
  const payload = {
    name: attireForm.name.trim(),
    category: attireForm.category,
    size: attireForm.size.trim(),
    status: 'Tersedia' as AttireStatus,
    notes: attireForm.notes.trim() || undefined,
    imageUrl: attireForm.imageUrl || undefined,
  }
  if (editingAttireId.value) {
    store.updateWeddingAttire(editingAttireId.value, payload)
  } else {
    store.addWeddingAttire(payload)
  }
  Object.assign(attireForm, { name: '', category: 'Bride', size: '', status: 'Tersedia', notes: '', imageUrl: '' })
  imagePreview.value = ''
  editingAttireId.value = ''
  showAttireForm.value = false
}

const urgentDayBadgeLabel = (eventDate: string) => {
  const today = localTodayIso()
  const a = new Date(`${today}T00:00:00`)
  const b = new Date(`${eventDate.slice(0, 10)}T00:00:00`)
  const diff = Math.round((b.getTime() - a.getTime()) / 86_400_000)
  if (diff <= 0) return 'Today (Hari-H)'
  if (diff === 1) return 'Tomorrow (H-1)'
  return `H-${diff}`
}

const calendarEntryStatus = (entry: AttireScheduleEntry): 'Cancelled' | 'Completed' | 'In Use' | 'Booked' => {
  if (entry.bookingStatus === 'Dibatalkan') return 'Cancelled'
  const today = localTodayIso()
  if (entry.eventDate < today) return 'Completed'
  if (entry.eventDate === today) return 'In Use'
  return 'Booked'
}

const openAttireCalendar = (item: WeddingAttire) => {
  calendarAttire.value = item
  const upcoming = store.attireSchedule(item.id, { includePast: false, includeCancelled: false })
  if (upcoming.length) {
    const firstDate = new Date(`${upcoming[0]!.eventDate}T00:00:00`)
    calendarYear.value = firstDate.getFullYear()
    calendarMonth.value = firstDate.getMonth()
    selectedCalendarDate.value = upcoming[0]!.eventDate
  } else {
    const now = new Date()
    calendarYear.value = now.getFullYear()
    calendarMonth.value = now.getMonth()
    selectedCalendarDate.value = ''
  }
  showCalendarModal.value = true
}

const calendarMonthLabel = computed(() =>
  new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(new Date(calendarYear.value, calendarMonth.value, 1)),
)

const shiftCalendarMonth = (delta: number) => {
  const next = new Date(calendarYear.value, calendarMonth.value + delta, 1)
  calendarYear.value = next.getFullYear()
  calendarMonth.value = next.getMonth()
}

const calendarScheduleMap = computed(() => {
  const activeMap = new Map<string, AttireScheduleEntry[]>()
  const completedMap = new Map<string, AttireScheduleEntry[]>()
  if (!calendarAttire.value) return { activeMap, completedMap }
  const today = localTodayIso()
  for (const entry of store.attireSchedule(calendarAttire.value.id, { includePast: true, includeCancelled: false })) {
    const targetMap = entry.eventDate < today ? completedMap : activeMap
    const list = targetMap.get(entry.eventDate) ?? []
    list.push(entry)
    targetMap.set(entry.eventDate, list)
  }
  return { activeMap, completedMap }
})

const calendarCells = computed(() => {
  const firstOfMonth = new Date(calendarYear.value, calendarMonth.value, 1)
  const startOffset = (firstOfMonth.getDay() + 6) % 7
  const daysInMonth = new Date(calendarYear.value, calendarMonth.value + 1, 0).getDate()
  const cells: Array<{ key: string; day: number | null; iso: string; count: number; completedCount: number }> = []
  for (let i = 0; i < startOffset; i += 1) {
    cells.push({ key: `pad-${i}`, day: null, iso: '', count: 0, completedCount: 0 })
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const mm = String(calendarMonth.value + 1).padStart(2, '0')
    const dd = String(d).padStart(2, '0')
    const iso = `${calendarYear.value}-${mm}-${dd}`
    cells.push({
      key: iso,
      day: d,
      iso,
      count: calendarScheduleMap.value.activeMap.get(iso)?.length ?? 0,
      completedCount: calendarScheduleMap.value.completedMap.get(iso)?.length ?? 0,
    })
  }
  return cells
})

const selectedDateBookings = computed(() => {
  if (!calendarAttire.value) return []
  const upcoming = store.attireSchedule(calendarAttire.value.id, { includePast: false, includeCancelled: false })
  if (!selectedCalendarDate.value) return upcoming
  const today = localTodayIso()
  if (selectedCalendarDate.value < today) return []
  const matching = upcoming.filter((item) => item.eventDate === selectedCalendarDate.value)
  return matching
})

const selectedDateIsCompleted = computed(() => {
  if (!calendarAttire.value || !selectedCalendarDate.value) return false
  return (calendarScheduleMap.value.completedMap.get(selectedCalendarDate.value)?.length ?? 0) > 0
})

const validateFittingTarget = (
  target: WeddingFittingForm,
  targetBooking: Booking | undefined,
  opts: { scrollOnMeasurementError?: boolean; isEditModal?: boolean } = {},
): string | null => {
  if (!target.bookingId) return 'Please select a PO Number before saving the fitting form.'
  const existingForm = opts.isEditModal
    ? store.weddingForms.find((f) => f.bookingId === target.bookingId)
    : undefined

  for (let i = 0; i < target.events.length; i += 1) {
    const ev = target.events[i]!
    const prevEv = existingForm?.events?.[i]
    for (const [roleKey, roleLabel, id] of [['bride', 'Bride', ev.bride.attireId], ['groom', 'Groom', ev.groom.attireId]] as const) {
      if (!id) continue
      const item = selectedAttire(id)
      const prevId = roleKey === 'bride' ? prevEv?.bride?.attireId : prevEv?.groom?.attireId
      const unchangedInEdit = opts.isEditModal && prevId === id
      if (item && !unchangedInEdit && isAttireLockedForBooking(item, targetBooking)) {
        return `${roleLabel} attire "${item.name}" in Session ${ev.number} is currently ${displayAttireStatus(effectiveStatus(item))} and locked for this schedule.`
      }
      if (item && unchangedInEdit && targetBooking?.eventDate && store.attireConflictsOnDate(item.id, targetBooking.eventDate, targetBooking.id).length > 0) {
        return `${roleLabel} attire "${item.name}" in Session ${ev.number} has a schedule conflict on ${formatDate(targetBooking.eventDate)}.`
      }
    }
  }
  if (!opts.isEditModal) {
    for (const group of measurementGroups) {
      for (const required of group.required ?? []) {
        if (!target.measurements[group.key]?.[required]?.trim()) {
          if (opts.scrollOnMeasurementError) {
            document.getElementById('size-chart')?.scrollIntoView({ behavior: 'smooth' })
          }
          return `${required} in ${group.label} section is required.`
        }
      }
    }
  }
  target.manggoloBlangkon = target.manggoloBlangkon === null || (target.manggoloBlangkon as unknown) === ''
    ? null
    : Math.max(0, Number(target.manggoloBlangkon))
  target.manggoloSlop = target.manggoloSlop === null || (target.manggoloSlop as unknown) === ''
    ? null
    : Math.max(0, Number(target.manggoloSlop))
  return null
}

const saveForm = () => {
  formError.value = ''
  saveMessage.value = ''
  const err = validateFittingTarget(fittingForm, selectedBooking.value, { scrollOnMeasurementError: true })
  if (err) {
    formError.value = err
    return
  }

  const savedPo = selectedBooking.value?.poNumber ?? 'PO'
  const savedCustomerName = selectedBooking.value ? (store.customerFor(selectedBooking.value.customerId)?.name ?? '') : ''
  const savedBookingId = fittingForm.bookingId
  store.saveWeddingForm(JSON.parse(JSON.stringify(fittingForm)) as WeddingFittingForm)
  lastSavedBookingId.value = savedBookingId
  lastSavedSummary.value = `${savedPo}${savedCustomerName ? ` — ${savedCustomerName}` : ''}`
  saveMessage.value = `Fitting form for ${savedPo} saved to Fitting Database. The form has been reset for your next entry.`

  Object.assign(fittingForm, blankForm(''))
  showSaveSuccessModal.value = true
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const saveEditModalForm = () => {
  modalFormError.value = ''
  const err = validateFittingTarget(editModalForm, modalEditingBooking.value, { isEditModal: true })
  if (err) {
    modalFormError.value = err
    return
  }
  store.saveWeddingForm(JSON.parse(JSON.stringify(editModalForm)) as WeddingFittingForm)
  lastSavedBookingId.value = editModalForm.bookingId
  showEditFittingModal.value = false
}

const downloadSavedPdf = async (targetForm?: WeddingFittingForm) => {
  formError.value = ''
  const formToExport = targetForm ?? savedFormForCurrentBooking.value ?? lastSavedForm.value
  const booking = formToExport ? store.bookingFor(formToExport.bookingId) : undefined
  if (!formToExport || !booking) {
    formError.value = 'Please save the fitting form before downloading the PDF.'
    return
  }
  downloadingPdf.value = true
  try {
    const customer = store.customerFor(booking.customerId)
    await store.runWithPdfLoader(
      `Wedding Fitting Form — ${booking.poNumber}`,
      `${customer?.name ?? 'Customer'} · ${formatDate(booking.eventDate)}`,
      async () => {
        await generateWeddingFittingPdf({
          form: formToExport,
          booking,
          attireList: store.weddingAttire,
          businessProfile: store.businessProfile,
        })
      },
    )
  } catch (error) {
    formError.value = error instanceof Error ? error.message : 'Failed to generate PDF.'
  } finally {
    downloadingPdf.value = false
  }
}

const fittingDbView = ref<'active' | 'archive'>('active')
const fittingCustomerSortDir = ref<'none' | 'asc' | 'desc'>('none')
const toggleFittingCustomerSort = () => {
  fittingCustomerSortDir.value = fittingCustomerSortDir.value === 'none' ? 'asc' : fittingCustomerSortDir.value === 'asc' ? 'desc' : 'none'
}

const isFittingArchived = (booking?: { status?: string; eventDate?: string }) => {
  if (!booking) return false
  if (booking.status === 'Selesai') return true
  if (booking.eventDate && booking.eventDate < localTodayIso()) return true
  return false
}

const fittingList = computed(() => {
  const list = store.weddingForms.map((form) => {
    const booking = store.bookingFor(form.bookingId)
    const customer = booking ? store.customerFor(booking.customerId) : undefined
    const archived = isFittingArchived(booking)
    return { form, booking, customer, archived }
  })
  if (fittingCustomerSortDir.value === 'none') return list
  return sortByInputDate(list, (row) => row.form.updatedAt, fittingCustomerSortDir.value)
})

const activeFittingList = computed(() => fittingList.value.filter((row) => !row.archived))
const archivedFittingList = computed(() => fittingList.value.filter((row) => row.archived))
const visibleFittingList = computed(() =>
  fittingDbView.value === 'archive' ? archivedFittingList.value : activeFittingList.value,
)

watch(fittingDbView, () => {
  fittingPage.value = 1
})

const paginatedFittingList = computed(() => {
  const start = (fittingPage.value - 1) * fittingPageSize.value
  return visibleFittingList.value.slice(start, start + fittingPageSize.value)
})
</script>

<template>
  <div class="page-stack wedding-page">
    <section class="page-heading">
      <div><span class="eyebrow">Workspace</span><h2>Wedding Wardrobe Portal</h2><p>Manage bridal attire inventory, client fitting forms, and saved wardrobe allocation schedules separately.</p></div>
      <div class="heading-actions">
        <button class="primary-button" @click="openCreateAttire"><Plus :size="18" />Add Attire</button>
      </div>
    </section>

    <section class="portal-tabs-bar">
      <div class="segmented-tabs">
        <button :class="{ active: portalTab === 'inventory' }" @click="portalTab = 'inventory'">
          1. Wardrobe Inventory &amp; Calendar ({{ store.weddingAttire.length }})
        </button>
        <button :class="{ active: portalTab === 'form' }" @click="portalTab = 'form'">
          2. Fitting Form Entry
        </button>
        <button :class="{ active: portalTab === 'database' }" @click="portalTab = 'database'">
          3. Saved Fitting Database ({{ store.weddingForms.length }})
        </button>
      </div>
    </section>

    <!-- TAB 1: WARDROBE INVENTORY -->
    <section v-if="portalTab === 'inventory'" class="panel attire-catalog-panel">
      <header class="wedding-section-head">
        <div>
          <span class="section-number">01</span>
          <div>
            <span class="eyebrow">Wardrobe inventory &amp; schedule</span>
            <h3>Bride &amp; Groom Attire</h3>
            <p>Status otomatis mengikuti tanggal acara: <strong>In Use</strong> pada hari acara, <strong>Laundry</strong> pada H+1, dan <strong>Available</strong> saat busana tidak dipakai.</p>
          </div>
        </div>
        <div class="attire-summary">
          <span><i class="dot-available" />{{ attireSummaryCounts.available }} Available</span>
          <span><i class="dot-booked" style="background:#d97706" />{{ attireSummaryCounts.inUse }} In Use</span>
          <span><i class="dot-laundry" />{{ attireSummaryCounts.laundry }} Laundry</span>
        </div>
      </header>

      <div class="attire-toolbar">
        <label class="table-search"><Search :size="17" /><input v-model="search" placeholder="Search attire name, code, or size" /></label>
        <button type="button" class="soft-button" title="Urutkan tanggal input" @click="toggleAttireSort">
          <ArrowUp v-if="attireSortDir === 'asc'" :size="14" /><ArrowDown v-else :size="14" />Tanggal Input
        </button>
        <div class="filter-row attire-filter-selects">
          <SearchSelect v-model="category" :options="categoryFilterOptions" search-placeholder="Category…" aria-label="Filter attire category" />
          <SearchSelect v-model="status" :options="statusFilterOptions" search-placeholder="Status…" aria-label="Filter attire status" />
        </div>
      </div>

      <div class="attire-report-bar">
        <div class="attire-report-info">
          <Download :size="18" />
          <div>
            <strong>Wardrobe Allocation Schedule Report (PDF)</strong>
            <span>Export client wardrobe usage with real attire photos from Start Date to End Date.</span>
          </div>
        </div>
        <div class="attire-report-controls">
          <label>
            <span>From Date</span>
            <input v-model="scheduleReportFrom" type="date" aria-label="Schedule from date" />
          </label>
          <label>
            <span>To Date</span>
            <input v-model="scheduleReportTo" type="date" aria-label="Schedule to date" />
          </label>
          <button
            v-if="scheduleReportFrom || scheduleReportTo"
            type="button"
            class="soft-button"
            title="Clear date filter"
            @click="scheduleReportFrom = ''; scheduleReportTo = ''"
          >
            <RotateCcw :size="14" />Reset
          </button>
          <button type="button" class="primary-button" :disabled="downloadingSchedulePdf" @click="downloadScheduleReport">
            <Download :size="16" />{{ downloadingSchedulePdf ? 'Generating PDF…' : 'Download PDF Report' }}
          </button>
        </div>
      </div>

      <div class="attire-grid">
        <article v-for="item in paginatedAttire" :key="item.id" class="attire-card">
          <button class="attire-photo" :class="`attire-${item.category.toLowerCase()}`" @click="openZoom(item)">
            <img v-if="item.imageUrl" :src="item.imageUrl" :alt="item.name" loading="lazy" decoding="async" />
            <span v-else><Shirt :size="34" /><small>{{ item.category }}</small></span>
            <i><ZoomIn :size="15" />Zoom</i>
          </button>
          <div class="attire-card-body">
            <div>
              <span>{{ item.code }}</span>
              <StatusBadge :label="displayAttireStatus(scheduleMapByAttire.get(item.id)?.status ?? effectiveStatus(item))" />
            </div>
            <div class="attire-title-row">
              <h4>{{ item.name }}</h4>
              <button type="button" class="icon-button attire-edit-btn" title="Edit attire / photo" @click="openEditAttire(item)">
                <Pencil :size="14" />
              </button>
            </div>
            <p>{{ item.category }} · Size <strong>{{ item.size }}</strong></p>

            <div class="attire-schedule-box">
              <button type="button" class="soft-button attire-calendar-btn" @click="openAttireCalendar(item)">
                <CalendarDays :size="14" />Calendar ({{ (scheduleMapByAttire.get(item.id)?.active ?? []).length }})
              </button>
            </div>

            <div
              v-if="scheduleMapByAttire.get(item.id)?.status === 'Laundry' && (scheduleMapByAttire.get(item.id)?.urgent.length || scheduleMapByAttire.get(item.id)?.active.length)"
              class="attire-laundry-warning"
            >
              <AlertTriangle :size="13" />
              <span v-if="scheduleMapByAttire.get(item.id)?.urgent.length">
                {{ urgentDayBadgeLabel(scheduleMapByAttire.get(item.id)!.urgent[0]!.eventDate) }} · Will be worn by {{ scheduleMapByAttire.get(item.id)!.urgent[0]!.customerName }}
              </span>
              <span v-else>
                In Laundry ({{ (scheduleMapByAttire.get(item.id)?.active ?? []).length }} upcoming)
              </span>
            </div>

            <span class="attire-auto-status">Status otomatis berdasarkan tanggal acara</span>
          </div>
        </article>
        <button class="attire-add-card" @click="openCreateAttire"><Plus :size="25" /><strong>Add New Attire</strong><span>Upload wardrobe photo and size</span></button>
      </div>
      <DataPagination v-model:current-page="attirePage" v-model:page-size="attirePageSize" :total-items="filteredAttire.length" />
    </section>

    <!-- TAB 2: FITTING FORM ENTRY -->
    <template v-else-if="portalTab === 'form'">
      <div v-if="saveMessage" class="fitting-saved-banner">
        <div class="fitting-saved-copy">
          <CheckCircle2 :size="20" />
          <div>
            <strong>{{ saveMessage }}</strong>
            <span>You can download the saved fitting PDF or inspect all submissions in Tab 3 (Saved Fitting Database).</span>
          </div>
        </div>
        <div class="fitting-saved-actions">
          <button
            v-if="lastSavedForm"
            type="button"
            class="soft-button"
            :disabled="downloadingPdf"
            @click="downloadSavedPdf(lastSavedForm)"
          >
            <Download :size="15" />Download PDF
          </button>
          <button type="button" class="primary-button" @click="portalTab = 'database'">
            View Saved Forms
          </button>
        </div>
      </div>

      <section id="booking-context" class="booking-context panel">
        <div class="booking-context-icon"><CalendarHeart :size="23" /></div>
        <div>
          <span class="eyebrow">Fitting Form Entry</span>
          <h3>Select a PO booking to complete</h3>
          <p v-if="selectedBooking">
            Event: <strong>{{ formatDate(selectedBooking.eventDate) }}</strong> · Venue: <strong>{{ selectedBooking.location }}</strong>
          </p>
          <p v-else>Only POs without an existing fitting record are listed here. Saved POs are managed under Saved Fitting Database.</p>
        </div>
        <label class="is-required">
          <span>PO Number / Customer ({{ fittingBookingOptions.length }} pending) *</span>
          <SearchSelect
            v-model="fittingForm.bookingId"
            :options="fittingBookingSelectOptions"
            required
            placeholder="Select PO booking"
            search-placeholder="Search PO or customer…"
          />
        </label>
      </section>

      <div v-if="selectedBooking" class="fitting-entry-fields">
      <section id="size-chart" class="panel fitting-panel">
        <header class="wedding-section-head"><div><span class="section-number">02</span><div><span class="eyebrow">Size chart</span><h3>Body Measurements <small>cm</small></h3><p>Enter measurements recorded during fitting. Fields marked * are required.</p></div></div><Ruler :size="23" /></header>
        <div class="measurement-grid">
          <article v-for="group in measurementGroups" :key="group.key" class="measurement-card">
            <h4>{{ group.label }}</h4>
            <div><label v-for="field in group.fields" :key="field"><span>{{ field }}<b v-if="group.required?.includes(field)">*</b></span><input v-model="fittingForm.measurements[group.key]![field]" :placeholder="field === 'Shoes' || field === 'Slop' ? 'Size' : '0'" /></label></div>
          </article>
        </div>
      </section>

      <section class="panel event-details-panel">
        <header class="wedding-section-head">
          <div>
            <span class="section-number">03</span>
            <div>
              <span class="eyebrow">Sessions &amp; wardrobe</span>
              <h3>Event Sessions &amp; Attire Selection</h3>
              <p>Assign Bride &amp; Groom wardrobe pieces directly from the catalog per wedding session.</p>
            </div>
          </div>
        </header>
        <div class="event-detail-list">
          <article v-for="(event, index) in fittingForm.events" :key="event.number" class="event-detail-card">
            <header>
              <div class="event-card-title">
                <span>Session {{ event.number }}</span>
                <strong>{{ event.name || 'Untitled session' }}</strong>
              </div>
              <button
                v-if="index > 0"
                type="button"
                class="event-remove-button"
                title="Remove this session"
                @click="removeEventSectionFrom(fittingForm, index)"
              >
                <Trash2 :size="14" />Remove Session {{ event.number }}
              </button>
            </header>

            <div class="event-basic-fields event-basic-fields--three">
              <label>
                <span>Session Name</span>
                <input v-model="event.name" placeholder="e.g. Akad Nikah / Reception / Ngunduh Mantu" />
              </label>
              <label>
                <span>Ready Time</span>
                <input v-model="event.readyTime" type="time" />
              </label>
              <label>
                <span>Time Note</span>
                <input v-model="event.timeNote" type="text" placeholder="e.g. Ready 04:00 AM / Morning" />
              </label>
            </div>

            <div class="couple-detail-grid couple-detail-grid--stacked">
              <section class="couple-detail-card bride-visual-card">
                <div class="couple-card-head">
                  <h4>Bride</h4>
                  <span class="couple-card-sub">Kebaya, Jarik, Look Hijab/Hairdo, Footwear &amp; Request Lain (dengan foto)</span>
                </div>

                <div class="bride-visual-grid">
                  <!-- 1. Kebaya yang dipilih -->
                  <div class="bride-visual-item">
                    <span class="attire-field-label">1. Kebaya yang Dipilih</span>
                    <div class="fitting-photo-slot">
                      <button
                        v-if="event.bride.kebayaImageUrl || (selectedAttire(event.bride.attireId)?.imageUrl && !brokenImgIds[event.bride.attireId])"
                        type="button"
                        class="fitting-photo-preview"
                        title="Zoom foto kebaya"
                        @click="openPhotoZoom(selectedAttire(event.bride.attireId)?.name || 'Kebaya Bride', event.bride.kebayaImageUrl || selectedAttire(event.bride.attireId)?.imageUrl)"
                      >
                        <img
                          :src="event.bride.kebayaImageUrl || selectedAttire(event.bride.attireId)?.imageUrl"
                          :alt="selectedAttire(event.bride.attireId)?.name || 'Kebaya'"
                          loading="lazy"
                          decoding="async"
                          @error="!event.bride.kebayaImageUrl && markImgBroken(event.bride.attireId)"
                        />
                      </button>
                      <span v-else class="fitting-photo-empty"><Shirt :size="20" /><small>Foto Kebaya</small></span>
                      <div class="fitting-photo-actions">
                        <label class="fitting-photo-upload-btn">
                          <LoaderCircle v-if="uploadingSlot === `form-ev-${event.number}-kebaya`" class="spin" :size="13" />
                          <UploadCloud v-else :size="13" />
                          <span>{{ event.bride.kebayaImageUrl ? 'Ganti Foto' : 'Upload Foto' }}</span>
                          <input type="file" accept="image/jpeg,image/png,image/webp" @change="handleFittingPhotoUpload($event, `form-ev-${event.number}-kebaya`, (url) => { event.bride.kebayaImageUrl = url })" />
                        </label>
                        <button v-if="event.bride.kebayaImageUrl" type="button" class="fitting-photo-remove-btn" title="Hapus foto kustom" @click="event.bride.kebayaImageUrl = ''"><X :size="13" /></button>
                      </div>
                    </div>
                    <AttireSelect
                      v-model="event.bride.attireId"
                      :options="brideAttireOptions"
                      placeholder="Pilih Kebaya dari katalog"
                    />
                    <small v-if="selectedAttire(event.bride.attireId)" class="bride-item-meta">{{ selectedAttire(event.bride.attireId)?.code }} · Size {{ selectedAttire(event.bride.attireId)?.size }}</small>
                    <div v-if="attireSelectionAlert(event.bride.attireId)" class="attire-inline-alert">
                      <AlertTriangle :size="13" />
                      <span>{{ attireSelectionAlert(event.bride.attireId) }}</span>
                    </div>
                  </div>

                  <!-- 2. Jarik yang dipilih -->
                  <div class="bride-visual-item">
                    <span class="attire-field-label">2. Jarik yang Dipilih</span>
                    <div class="fitting-photo-slot">
                      <button
                        v-if="event.bride.jarikImageUrl"
                        type="button"
                        class="fitting-photo-preview"
                        title="Zoom foto jarik"
                        @click="openPhotoZoom('Jarik Bride', event.bride.jarikImageUrl)"
                      >
                        <img :src="event.bride.jarikImageUrl" alt="Jarik Bride" loading="lazy" decoding="async" />
                      </button>
                      <span v-else class="fitting-photo-empty"><ImageIcon :size="20" /><small>Foto Jarik</small></span>
                      <div class="fitting-photo-actions">
                        <label class="fitting-photo-upload-btn">
                          <LoaderCircle v-if="uploadingSlot === `form-ev-${event.number}-jarik`" class="spin" :size="13" />
                          <UploadCloud v-else :size="13" />
                          <span>{{ event.bride.jarikImageUrl ? 'Ganti Foto' : 'Upload Foto' }}</span>
                          <input type="file" accept="image/jpeg,image/png,image/webp" @change="handleFittingPhotoUpload($event, `form-ev-${event.number}-jarik`, (url) => { event.bride.jarikImageUrl = url })" />
                        </label>
                        <button v-if="event.bride.jarikImageUrl" type="button" class="fitting-photo-remove-btn" title="Hapus foto" @click="event.bride.jarikImageUrl = ''"><X :size="13" /></button>
                      </div>
                    </div>
                    <input v-model="event.bride.jarik" placeholder="Motif / nama jarik" />
                  </div>

                  <!-- 3. Look Hijab / Hairdo -->
                  <div class="bride-visual-item">
                    <span class="attire-field-label">3. Look Hijab / Hairdo</span>
                    <div class="fitting-photo-slot">
                      <button
                        v-if="event.bride.lookImageUrl"
                        type="button"
                        class="fitting-photo-preview"
                        title="Zoom foto look hijab/hairdo"
                        @click="openPhotoZoom('Look Hijab / Hairdo', event.bride.lookImageUrl)"
                      >
                        <img :src="event.bride.lookImageUrl" alt="Look Hijab / Hairdo" loading="lazy" decoding="async" />
                      </button>
                      <span v-else class="fitting-photo-empty"><ImageIcon :size="20" /><small>Foto Look</small></span>
                      <div class="fitting-photo-actions">
                        <label class="fitting-photo-upload-btn">
                          <LoaderCircle v-if="uploadingSlot === `form-ev-${event.number}-look`" class="spin" :size="13" />
                          <UploadCloud v-else :size="13" />
                          <span>{{ event.bride.lookImageUrl ? 'Ganti Foto' : 'Upload Foto' }}</span>
                          <input type="file" accept="image/jpeg,image/png,image/webp" @change="handleFittingPhotoUpload($event, `form-ev-${event.number}-look`, (url) => { event.bride.lookImageUrl = url })" />
                        </label>
                        <button v-if="event.bride.lookImageUrl" type="button" class="fitting-photo-remove-btn" title="Hapus foto" @click="event.bride.lookImageUrl = ''"><X :size="13" /></button>
                      </div>
                    </div>
                    <input v-model="event.bride.look" placeholder="Detail look hijab / hairdo" />
                  </div>

                  <!-- 4. Footwear -->
                  <div class="bride-visual-item">
                    <span class="attire-field-label">4. Footwear</span>
                    <div class="fitting-photo-slot">
                      <button
                        v-if="event.bride.footwearImageUrl"
                        type="button"
                        class="fitting-photo-preview"
                        title="Zoom foto footwear"
                        @click="openPhotoZoom('Footwear Bride', event.bride.footwearImageUrl)"
                      >
                        <img :src="event.bride.footwearImageUrl" alt="Footwear Bride" loading="lazy" decoding="async" />
                      </button>
                      <span v-else class="fitting-photo-empty"><ImageIcon :size="20" /><small>Foto Footwear</small></span>
                      <div class="fitting-photo-actions">
                        <label class="fitting-photo-upload-btn">
                          <LoaderCircle v-if="uploadingSlot === `form-ev-${event.number}-footwear`" class="spin" :size="13" />
                          <UploadCloud v-else :size="13" />
                          <span>{{ event.bride.footwearImageUrl ? 'Ganti Foto' : 'Upload Foto' }}</span>
                          <input type="file" accept="image/jpeg,image/png,image/webp" @change="handleFittingPhotoUpload($event, `form-ev-${event.number}-footwear`, (url) => { event.bride.footwearImageUrl = url })" />
                        </label>
                        <button v-if="event.bride.footwearImageUrl" type="button" class="fitting-photo-remove-btn" title="Hapus foto" @click="event.bride.footwearImageUrl = ''"><X :size="13" /></button>
                      </div>
                    </div>
                    <input v-model="event.bride.shoes" placeholder="Sepatu / heels / size" />
                  </div>

                  <!-- 5. Request Lain -->
                  <div class="bride-visual-item">
                    <span class="attire-field-label">5. Request Lain</span>
                    <div class="fitting-photo-slot">
                      <button
                        v-if="event.bride.otherRequestImageUrl"
                        type="button"
                        class="fitting-photo-preview"
                        title="Zoom foto request lain"
                        @click="openPhotoZoom('Request Lain Bride', event.bride.otherRequestImageUrl)"
                      >
                        <img :src="event.bride.otherRequestImageUrl" alt="Request Lain Bride" loading="lazy" decoding="async" />
                      </button>
                      <span v-else class="fitting-photo-empty"><ImageIcon :size="20" /><small>Foto Request</small></span>
                      <div class="fitting-photo-actions">
                        <label class="fitting-photo-upload-btn">
                          <LoaderCircle v-if="uploadingSlot === `form-ev-${event.number}-request`" class="spin" :size="13" />
                          <UploadCloud v-else :size="13" />
                          <span>{{ event.bride.otherRequestImageUrl ? 'Ganti Foto' : 'Upload Foto' }}</span>
                          <input type="file" accept="image/jpeg,image/png,image/webp" @change="handleFittingPhotoUpload($event, `form-ev-${event.number}-request`, (url) => { event.bride.otherRequestImageUrl = url })" />
                        </label>
                        <button v-if="event.bride.otherRequestImageUrl" type="button" class="fitting-photo-remove-btn" title="Hapus foto" @click="event.bride.otherRequestImageUrl = ''"><X :size="13" /></button>
                      </div>
                    </div>
                    <input v-model="event.bride.otherRequest" placeholder="Aksesoris / veil / catatan" />
                  </div>
                </div>
                <p v-if="photoUploadError" class="form-error">{{ photoUploadError }}</p>
              </section>

              <section class="couple-detail-card">
                <h4>Groom</h4>
                <div class="couple-span-2">
                  <span class="attire-field-label">Select Groom Attire (Catalog)</span>
                  <AttireSelect
                    v-model="event.groom.attireId"
                    :options="groomAttireOptions"
                    placeholder="Select Groom attire from catalog"
                  />
                </div>

                <div class="selected-outfit couple-span-2" :class="{ empty: !event.groom.attireId }">
                  <button
                    v-if="selectedAttire(event.groom.attireId)?.imageUrl && !brokenImgIds[event.groom.attireId]"
                    type="button"
                    class="selected-outfit-thumb"
                    title="Zoom attire photo"
                    @click="openZoom(selectedAttire(event.groom.attireId)!)"
                  >
                    <img
                      :src="selectedAttire(event.groom.attireId)?.imageUrl"
                      :alt="selectedAttire(event.groom.attireId)?.name"
                      loading="lazy"
                      decoding="async"
                      @error="markImgBroken(event.groom.attireId)"
                    />
                  </button>
                  <span v-else class="selected-outfit-placeholder"><Shirt :size="20" /></span>
                  <div>
                    <strong>{{ selectedAttire(event.groom.attireId)?.name ?? 'No attire selected' }}</strong>
                    <small>{{ selectedAttire(event.groom.attireId) ? `${selectedAttire(event.groom.attireId)?.code} · Size ${selectedAttire(event.groom.attireId)?.size}` : 'Attire name and preview photo appear automatically once selected' }}</small>
                  </div>
                </div>

                <div v-if="attireSelectionAlert(event.groom.attireId)" class="attire-inline-alert couple-span-2">
                  <AlertTriangle :size="14" />
                  <span>{{ attireSelectionAlert(event.groom.attireId) }}</span>
                </div>

                <label><span>Look</span><input v-model="event.groom.look" placeholder="Groom styling details" /></label>
                <label><span>Accessories</span><input v-model="event.groom.accessories" placeholder="Blangkon / keris / pins" /></label>
                <label class="couple-span-2"><span>Footwear</span><input v-model="event.groom.shoes" placeholder="Shoes / slop" /></label>
              </section>
            </div>
          </article>

          <div v-if="fittingForm.events.length < 3" class="add-event-row">
            <button type="button" class="outline-button add-event-button" @click="addEventSectionTo(fittingForm)">
              <Plus :size="16" />Add Session
            </button>
          </div>
        </div>
      </section>

      <section class="panel wedding-mini-form">
        <header class="wedding-section-head">
          <div>
            <span class="section-number">04</span>
            <div>
              <span class="eyebrow">Family &amp; extras</span>
              <h3>Family Uniforms &amp; Extras</h3>
              <p>Foto baju yang dipilih beserta rincian ukuran Kembar Mayang (Domas &amp; Manggolo) dan Orang Tua &amp; Besan.</p>
            </div>
          </div>
          <UsersRound :size="21" />
        </header>

        <div class="family-cards-grid">
          <article class="family-photo-card">
            <h4>Kembar Mayang (Domas &amp; Manggolo)</h4>
            <div class="family-photo-card-body">
              <div class="family-photo-col">
                <span class="attire-field-label">Foto Baju yang Dipilih</span>
                <div class="fitting-photo-slot fitting-photo-slot--tall">
                  <button
                    v-if="fittingForm.uniforms.kembarMayangImageUrl"
                    type="button"
                    class="fitting-photo-preview"
                    title="Zoom foto baju Kembar Mayang"
                    @click="openPhotoZoom('Baju Kembar Mayang', fittingForm.uniforms.kembarMayangImageUrl)"
                  >
                    <img :src="fittingForm.uniforms.kembarMayangImageUrl" alt="Foto baju Kembar Mayang" loading="lazy" decoding="async" />
                  </button>
                  <span v-else class="fitting-photo-empty"><Shirt :size="24" /><small>No Photo</small></span>
                  <div class="fitting-photo-actions">
                    <label class="fitting-photo-upload-btn">
                      <LoaderCircle v-if="uploadingSlot === 'form-km-photo'" class="spin" :size="13" />
                      <UploadCloud v-else :size="13" />
                      <span>{{ fittingForm.uniforms.kembarMayangImageUrl ? 'Ganti Foto' : 'Upload Foto' }}</span>
                      <input type="file" accept="image/jpeg,image/png,image/webp" @change="handleFittingPhotoUpload($event, 'form-km-photo', (url) => { fittingForm.uniforms.kembarMayangImageUrl = url })" />
                    </label>
                    <button v-if="fittingForm.uniforms.kembarMayangImageUrl" type="button" class="fitting-photo-remove-btn" title="Hapus foto" @click="fittingForm.uniforms.kembarMayangImageUrl = ''"><X :size="13" /></button>
                  </div>
                </div>
              </div>
              <div class="family-fields-col">
                <label><span>LD Kembar Mayang Pi</span><input v-model="fittingForm.uniforms.kembarMayangPiLd" placeholder="e.g. 92, 96 cm" /></label>
                <label><span>Size Slop (Pi)</span><input v-model="fittingForm.uniforms.kembarMayangPiSlop" placeholder="e.g. 38, 39" /></label>
                <label><span>LD Kembar Mayang Pa</span><input v-model="fittingForm.uniforms.kembarMayangPaLd" placeholder="e.g. 104, 108 cm" /></label>
                <label><span>Size Blangkon</span><input v-model="fittingForm.uniforms.kembarMayangPaBlangkon" placeholder="e.g. 7, 8" /></label>
                <label><span>Size Slop (Pa)</span><input v-model="fittingForm.uniforms.kembarMayangPaSlop" placeholder="e.g. 42, 43" /></label>
              </div>
            </div>
          </article>

          <article class="family-photo-card">
            <h4>Orang Tua &amp; Besan</h4>
            <div class="family-photo-card-body">
              <div class="family-photo-col">
                <span class="attire-field-label">Foto Baju yang Dipilih</span>
                <div class="fitting-photo-slot fitting-photo-slot--tall">
                  <button
                    v-if="fittingForm.uniforms.ortuImageUrl"
                    type="button"
                    class="fitting-photo-preview"
                    title="Zoom foto baju Orang Tua & Besan"
                    @click="openPhotoZoom('Baju Orang Tua & Besan', fittingForm.uniforms.ortuImageUrl)"
                  >
                    <img :src="fittingForm.uniforms.ortuImageUrl" alt="Foto baju Orang Tua & Besan" loading="lazy" decoding="async" />
                  </button>
                  <span v-else class="fitting-photo-empty"><Shirt :size="24" /><small>No Photo</small></span>
                  <div class="fitting-photo-actions">
                    <label class="fitting-photo-upload-btn">
                      <LoaderCircle v-if="uploadingSlot === 'form-ortu-photo'" class="spin" :size="13" />
                      <UploadCloud v-else :size="13" />
                      <span>{{ fittingForm.uniforms.ortuImageUrl ? 'Ganti Foto' : 'Upload Foto' }}</span>
                      <input type="file" accept="image/jpeg,image/png,image/webp" @change="handleFittingPhotoUpload($event, 'form-ortu-photo', (url) => { fittingForm.uniforms.ortuImageUrl = url })" />
                    </label>
                    <button v-if="fittingForm.uniforms.ortuImageUrl" type="button" class="fitting-photo-remove-btn" title="Hapus foto" @click="fittingForm.uniforms.ortuImageUrl = ''"><X :size="13" /></button>
                  </div>
                </div>
              </div>
              <div class="family-fields-col">
                <label><span>LD Ibu &amp; Besan</span><input v-model="fittingForm.uniforms.ortuIbuBesanLd" placeholder="e.g. Ibu 100 cm / Besan 104 cm" /></label>
                <label><span>Jarik</span><input v-model="fittingForm.uniforms.ortuJarik" placeholder="Motif / keterangan jarik" /></label>
                <label><span>LD Bapak &amp; Besan</span><input v-model="fittingForm.uniforms.ortuBapakBesanLd" placeholder="e.g. Bapak 110 cm / Besan 112 cm" /></label>
                <label><span>Size Blangkon</span><input v-model="fittingForm.uniforms.ortuBlangkon" placeholder="e.g. 7, 8" /></label>
                <label><span>Size Slop</span><input v-model="fittingForm.uniforms.ortuSlop" placeholder="e.g. 42, 43" /></label>
              </div>
            </div>
          </article>
        </div>
      </section>

      <section class="panel wedding-mini-form">
        <header class="wedding-section-head">
          <div>
            <span class="section-number">05</span>
            <div>
              <span class="eyebrow">Additional items</span>
              <h3>Others</h3>
              <p>Softlens, Melati, dan tambahan lainnya.</p>
            </div>
          </div>
        </header>
        <div class="others-field-grid">
          <label>
            <span class="softlens-label-row">
              <span>Softlens</span>
              <span class="quick-choice-group">
                <button
                  v-for="choice in softlensQuickChoices"
                  :key="choice"
                  type="button"
                  class="quick-choice-pill"
                  :class="{ active: fittingForm.uniforms.softlens === choice }"
                  @click="fittingForm.uniforms.softlens = choice"
                >{{ choice }}</button>
              </span>
            </span>
            <input v-model="fittingForm.uniforms.softlens" placeholder="Brown / Grey" />
          </label>
          <label>
            <span>Melati</span>
            <input v-model="fittingForm.uniforms.melati" placeholder="Detail melati / fresh jasmine" />
          </label>
          <label>
            <span>Tambahan Lain</span>
            <input v-model="fittingForm.uniforms.tambahan" placeholder="Catatan atau tambahan lainnya" />
          </label>
        </div>
      </section>

      <section class="wedding-save-bar">
        <div>
          <strong>{{ selectedBooking ? `${selectedBooking.poNumber} · ${store.customerFor(selectedBooking.customerId)?.name}` : 'No PO booking selected yet' }}</strong>
          <span>Saves to Fitting Database and clears the form for your next entry.</span>
        </div>
        <p v-if="formError" class="form-error">{{ formError }}</p>
        <div class="wedding-save-actions">
          <button
            v-if="savedFormForCurrentBooking"
            type="button"
            class="secondary-button wedding-pdf-button"
            :disabled="downloadingPdf"
            @click="downloadSavedPdf(savedFormForCurrentBooking)"
          >
            <Download :size="17" />{{ downloadingPdf ? 'Generating PDF…' : 'Download PDF' }}
          </button>
          <button class="primary-button" @click="saveForm"><Save :size="17" />Save Fitting Form</button>
        </div>
      </section>
      </div>
      <p v-else class="panel fitting-po-required">Pilih PO terlebih dahulu untuk mengisi fitting form.</p>
    </template>

    <!-- TAB 3: SAVED FITTING DATABASE -->
    <section v-else class="panel fitting-db-panel">
      <header class="wedding-section-head">
        <div>
          <span class="section-number">DB</span>
          <div>
            <span class="eyebrow">Saved fitting records</span>
            <h3>Customer Fitting Form Database</h3>
            <p>Active fitting records automatically move to <strong>Arsip</strong> once the event is completed or past its date.</p>
          </div>
        </div>
        <button type="button" class="primary-button" @click="portalTab = 'form'">
          <Plus :size="17" />Fill New Fitting Form
        </button>
      </header>
      <div class="table-toolbar" style="padding-top: 12px;">
        <div class="segmented-tabs">
          <button type="button" :class="{ active: fittingDbView === 'active' }" @click="fittingDbView = 'active'">
            Active Fitting ({{ activeFittingList.length }})
          </button>
          <button type="button" :class="{ active: fittingDbView === 'archive' }" @click="fittingDbView = 'archive'">
            Arsip / Selesai ({{ archivedFittingList.length }})
          </button>
        </div>
      </div>
      <div class="data-table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>PO Number</th>
              <th>Customer</th>
              <th>Event Date &amp; Venue</th>
              <th>Sessions &amp; Assigned Wardrobe</th>
              <th><button type="button" class="th-sort-btn" :class="{ 'is-active': fittingCustomerSortDir !== 'none' }" title="Urutkan tanggal input" @click="toggleFittingCustomerSort">
                <span>Updated</span><ArrowUp v-if="fittingCustomerSortDir === 'asc'" :size="14" class="sort-icon" /><ArrowDown v-else-if="fittingCustomerSortDir === 'desc'" :size="14" class="sort-icon" /><ArrowUpDown v-else :size="13" class="sort-icon is-idle" />
              </button></th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in paginatedFittingList"
              :key="row.form.id"
              class="order-row-selectable"
              @click="editSavedFitting(row.form.bookingId)"
            >
              <td><strong class="mono-code">{{ row.booking?.poNumber ?? '-' }}</strong></td>
              <td>
                <strong>{{ row.customer?.name ?? '-' }}</strong>
                <span v-if="row.booking?.status === 'Dibatalkan'" class="subtle-line">Status: Cancelled</span>
              </td>
              <td>
                <strong>{{ row.booking?.eventDate ? formatDate(row.booking.eventDate) : '-' }}</strong>
                <span class="subtle-line">{{ row.booking?.location ?? '-' }}</span>
              </td>
              <td>
                <div class="fitting-attire-pills">
                  <span v-for="ev in row.form.events" :key="ev.number" class="item-pill">
                    Session {{ ev.number }}:
                    {{ selectedAttire(ev.bride.attireId)?.name || '—' }} / {{ selectedAttire(ev.groom.attireId)?.name || '—' }}
                  </span>
                </div>
              </td>
              <td>{{ row.form.updatedAt ? formatDate(row.form.updatedAt.slice(0, 10)) : '-' }}</td>
              <td>
                <div class="row-actions" @click.stop>
                  <button type="button" class="icon-button" title="Edit fitting form" @click="editSavedFitting(row.form.bookingId)">
                    <Pencil :size="15" />
                  </button>
                  <button type="button" class="icon-button" title="Lihat fitting form" aria-label="Lihat fitting form" @click="previewSavedFitting(row.form.bookingId)">
                    <Eye :size="15" />
                  </button>
                  <button type="button" class="icon-button" title="Download Fitting PDF" @click="downloadSavedPdf(row.form)">
                    <Download :size="15" />
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!visibleFittingList.length">
              <td colspan="6">
                <div class="empty-state">
                  <ClipboardList :size="26" />
                  <strong>{{ fittingDbView === 'archive' ? 'Belum ada arsip fitting' : 'No active fitting forms saved yet' }}</strong>
                  <span>{{ fittingDbView === 'archive' ? 'Data fitting otomatis berpindah ke sini setelah acara selesai atau tanggal acara berlalu.' : 'Open Tab "2. Fitting Form Entry" to complete a customer\'s fitting details.' }}</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <DataPagination v-model:current-page="fittingPage" v-model:page-size="fittingPageSize" :total-items="visibleFittingList.length" />
    </section>

    <UiModal :open="showAttireForm" :title="editingAttireId ? 'Edit Attire' : 'Add New Attire'" description="Complete wardrobe details and upload photo for catalog and PDF reports." wide @close="showAttireForm = false">
      <form class="form-grid" @submit.prevent="submitAttire">
        <label class="is-required"><span>Attire Name *</span><input v-model="attireForm.name" placeholder="e.g. Kebaya Sekar Arum Putih" /></label>
        <label class="is-required"><span>Category *</span><SearchSelect v-model="attireForm.category" :options="attireCategoryFormOptions" required search-placeholder="Search category…" /></label>
        <label class="is-required"><span>Size *</span><input v-model="attireForm.size" placeholder="S / M / L / Custom" /></label>
        <label class="span-2 is-optional"><span>Notes <em class="opt-tag">Optional</em></span><textarea v-model="attireForm.notes" rows="2" placeholder="Color, fabric, full set accessories, or condition notes" /></label>
        <div class="span-2 attire-upload-block">
          <span class="upload-field-label">Attire Photo</span>
          <label class="upload-zone">
            <img v-if="imagePreview" :src="imagePreview" alt="Attire preview" />
            <div v-else><UploadCloud :size="25" /><strong>Click to choose JPG, PNG, or WebP photo</strong><span>Max 5 MB (rendered inside PDF reports)</span></div>
            <input type="file" accept="image/jpeg,image/png,image/webp" @change="handleAttirePhoto" />
          </label>
          <button v-if="imagePreview" type="button" class="soft-button remove-photo-btn" @click="imagePreview = ''; attireForm.imageUrl = ''">
            Remove photo
          </button>
        </div>
        <p v-if="uploading" class="upload-state span-2"><LoaderCircle class="spin" :size="16" />Processing image…</p>
        <p v-if="uploadError" class="form-error span-2">{{ uploadError }}</p>
        <div class="modal-actions span-2">
          <button type="button" class="secondary-button" @click="showAttireForm = false">Cancel</button>
          <button class="primary-button" :disabled="uploading">{{ editingAttireId ? 'Save Changes' : 'Save Attire' }}</button>
        </div>
      </form>
    </UiModal>

    <UiModal :open="showZoom" :title="zoomedCustomPhoto ? zoomedCustomPhoto.title : 'Attire Details'" @close="showZoom = false">
      <div v-if="zoomedAttire" class="attire-zoom"><div :class="`attire-${zoomedAttire.category.toLowerCase()}`"><img v-if="zoomedAttire.imageUrl" :src="zoomedAttire.imageUrl" :alt="zoomedAttire.name" /><ImageIcon v-else :size="48" /></div><h3>{{ zoomedAttire.name }}</h3><p>{{ zoomedAttire.code }} · {{ zoomedAttire.category }} · Size {{ zoomedAttire.size }}</p><StatusBadge :label="displayAttireStatus(effectiveStatus(zoomedAttire))" /><span>{{ zoomedAttire.notes || 'No wardrobe notes yet.' }}</span></div>
      <div v-else-if="zoomedCustomPhoto" class="attire-zoom"><div class="attire-bride"><img :src="zoomedCustomPhoto.imageUrl" :alt="zoomedCustomPhoto.title" /></div><h3>{{ zoomedCustomPhoto.title }}</h3></div>
    </UiModal>

    <UiModal :open="showCalendarModal" :title="calendarAttire ? `Attire Calendar — ${calendarAttire.name}` : 'Attire Calendar'" description="Reserved dates are synced automatically from the Fitting Database by customer event date." wide @close="showCalendarModal = false">
      <div v-if="calendarAttire" class="attire-calendar-modal">
        <div class="attire-calendar-nav">
          <button type="button" class="icon-button" @click="shiftCalendarMonth(-1)"><ChevronLeft :size="16" /></button>
          <strong>{{ calendarMonthLabel }}</strong>
          <button type="button" class="icon-button" @click="shiftCalendarMonth(1)"><ChevronRight :size="16" /></button>
        </div>
        <div class="attire-calendar-weekdays">
          <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
        </div>
        <div class="attire-calendar-grid">
          <button
            v-for="cell in calendarCells"
            :key="cell.key"
            type="button"
            class="calendar-day-cell"
            :class="{
              'is-empty': !cell.day,
              'is-booked': cell.count > 0,
              'is-completed': cell.count === 0 && cell.completedCount > 0,
              'is-selected': cell.iso && cell.iso === selectedCalendarDate,
            }"
            :disabled="!cell.day"
            @click="cell.iso && (selectedCalendarDate = selectedCalendarDate === cell.iso ? '' : cell.iso)"
          >
            <template v-if="cell.day">
              <span>{{ cell.day }}</span>
              <i v-if="cell.count > 0">{{ cell.count }}</i>
              <CheckCircle2 v-else-if="cell.completedCount > 0" :size="15" aria-label="Completed" />
            </template>
          </button>
        </div>
        <div class="calendar-legend">
          <span><i class="dot-cal-booked" />Booked / Upcoming</span>
          <span><i class="dot-cal-completed" />Completed (Sudah Lewat · Tidak Masuk Antrean)</span>
        </div>

        <div class="attire-calendar-events">
          <h4>
            {{ selectedCalendarDate ? `Schedule on ${formatDate(selectedCalendarDate)}` : 'Upcoming Scheduled Events for This Attire' }}
          </h4>
          <div v-if="selectedDateBookings.length" class="calendar-event-list">
            <article v-for="entry in selectedDateBookings" :key="`${entry.bookingId}-${entry.eventNumber}`" class="calendar-event-item">
              <div>
                <strong class="mono-code">{{ entry.poNumber }}</strong> · <strong>{{ entry.customerName }}</strong>
                <span>{{ formatDate(entry.eventDate) }} · {{ entry.eventLocation }}</span>
              </div>
              <div class="calendar-event-badges">
                <span class="item-pill">{{ entry.eventName }} ({{ entry.role }})</span>
                <span class="calendar-status-pill" :class="`is-${calendarEntryStatus(entry).toLowerCase().replace(/\s+/g, '-')}`">
                  {{ calendarEntryStatus(entry) }}
                </span>
              </div>
            </article>
          </div>
          <p v-else-if="selectedDateIsCompleted" class="calendar-empty-note" style="color: #1f6642; border-color: #6ab58d; background: #e5f5ec;">
            Tanggal ini sudah selesai (Completed) dan sudah dilepas dari daftar booking kalender — busana siap dipakai lagi.
          </p>
          <p v-else class="calendar-empty-note">No upcoming reservations in the Fitting Database for this attire.</p>
        </div>
      </div>
      <div class="modal-actions"><button class="primary-button" @click="showCalendarModal = false">Close</button></div>
    </UiModal>

    <UiModal :open="showSaveSuccessModal" title="Fitting Form Saved Successfully" description="Fitting record has been saved to Fitting Database and the form has been cleared." @close="showSaveSuccessModal = false">
      <div class="save-success-modal-body">
        <div class="save-success-icon"><CheckCircle2 :size="30" /></div>
        <strong>{{ lastSavedSummary || 'Fitting Form Saved' }}</strong>
        <p>You can immediately download the fitting form PDF, view all saved forms, or continue filling another PO.</p>
      </div>
      <div class="modal-actions">
        <button
          v-if="lastSavedForm"
          type="button"
          class="secondary-button"
          :disabled="downloadingPdf"
          @click="downloadSavedPdf(lastSavedForm)"
        >
          <Download :size="16" />Download PDF
        </button>
        <button
          type="button"
          class="secondary-button"
          @click="showSaveSuccessModal = false; portalTab = 'database'"
        >
          View Saved List
        </button>
        <button type="button" class="primary-button" @click="showSaveSuccessModal = false">
          OK, New Entry
        </button>
      </div>
    </UiModal>

    <UiModal
      :open="showEditFittingModal"
      :title="modalEditingBooking ? `${previewOnly ? 'Lihat' : 'Edit'} Fitting Form — ${modalEditingBooking.poNumber}` : 'Fitting Form'"
      :description="modalEditingBooking ? `${store.customerFor(modalEditingBooking.customerId)?.name ?? '-'} · Event: ${formatDate(modalEditingBooking.eventDate)} · ${modalEditingBooking.location}` : 'Update saved fitting measurements, sessions, uniforms, and vendors.'"
      wide
      @close="showEditFittingModal = false"
    >
      <fieldset class="fitting-preview-fieldset" :disabled="previewOnly">
      <div class="fitting-modal-body">
        <section class="panel fitting-panel">
          <header class="wedding-section-head">
            <div>
              <span class="section-number">01</span>
              <div>
                <span class="eyebrow">Size chart</span>
                <h3>Body Measurements <small>cm</small></h3>
                <p>Enter measurements recorded during fitting. Fields marked * are required.</p>
              </div>
            </div>
            <Ruler :size="21" />
          </header>
          <div class="measurement-grid">
            <article v-for="group in measurementGroups" :key="group.key" class="measurement-card">
              <h4>{{ group.label }}</h4>
              <div>
                <label v-for="field in group.fields" :key="field">
                  <span>{{ field }}<b v-if="group.required?.includes(field)">*</b></span>
                  <input v-model="editModalForm.measurements[group.key]![field]" :placeholder="field === 'Shoes' || field === 'Slop' ? 'Size' : '0'" />
                </label>
              </div>
            </article>
          </div>
        </section>

        <section class="panel event-details-panel">
          <header class="wedding-section-head">
            <div>
              <span class="section-number">02</span>
              <div>
                <span class="eyebrow">Sessions &amp; wardrobe</span>
                <h3>Event Sessions &amp; Attire Selection</h3>
                <p>Assign Bride &amp; Groom wardrobe pieces directly from the catalog per wedding session.</p>
              </div>
            </div>
            <Shirt :size="21" />
          </header>
          <div class="event-detail-list">
            <article v-for="(event, index) in editModalForm.events" :key="event.number" class="event-detail-card">
              <header>
                <div class="event-card-title">
                  <span>Session {{ event.number }}</span>
                  <strong>{{ event.name || 'Untitled session' }}</strong>
                </div>
                <button
                  v-if="index > 0"
                  type="button"
                  class="event-remove-button"
                  title="Remove this session"
                  @click="removeEventSectionFrom(editModalForm, index)"
                >
                  <Trash2 :size="14" />Remove Session {{ event.number }}
                </button>
              </header>

              <div class="event-basic-fields event-basic-fields--three">
                <label>
                  <span>Session Name</span>
                  <input v-model="event.name" placeholder="e.g. Akad Nikah / Reception / Ngunduh Mantu" />
                </label>
                <label>
                  <span>Ready Time</span>
                  <input v-model="event.readyTime" type="time" />
                </label>
                <label>
                  <span>Time Note</span>
                  <input v-model="event.timeNote" type="text" placeholder="e.g. Ready 04:00 AM / Morning" />
                </label>
              </div>

              <div class="couple-detail-grid couple-detail-grid--stacked">
                <section class="couple-detail-card bride-visual-card">
                  <div class="couple-card-head">
                    <h4>Bride</h4>
                    <span class="couple-card-sub">Kebaya, Jarik, Look Hijab/Hairdo, Footwear &amp; Request Lain (dengan foto)</span>
                  </div>

                  <div class="bride-visual-grid">
                    <!-- 1. Kebaya yang dipilih -->
                    <div class="bride-visual-item">
                      <span class="attire-field-label">1. Kebaya yang Dipilih</span>
                      <div class="fitting-photo-slot">
                        <button
                          v-if="event.bride.kebayaImageUrl || (selectedAttire(event.bride.attireId)?.imageUrl && !brokenImgIds[event.bride.attireId])"
                          type="button"
                          class="fitting-photo-preview"
                          title="Zoom foto kebaya"
                          @click="openPhotoZoom(selectedAttire(event.bride.attireId)?.name || 'Kebaya Bride', event.bride.kebayaImageUrl || selectedAttire(event.bride.attireId)?.imageUrl)"
                        >
                          <img
                            :src="event.bride.kebayaImageUrl || selectedAttire(event.bride.attireId)?.imageUrl"
                            :alt="selectedAttire(event.bride.attireId)?.name || 'Kebaya'"
                            loading="lazy"
                            decoding="async"
                            @error="!event.bride.kebayaImageUrl && markImgBroken(event.bride.attireId)"
                          />
                        </button>
                        <span v-else class="fitting-photo-empty"><Shirt :size="20" /><small>Foto Kebaya</small></span>
                        <div class="fitting-photo-actions">
                          <label class="fitting-photo-upload-btn">
                            <LoaderCircle v-if="uploadingSlot === `modal-ev-${event.number}-kebaya`" class="spin" :size="13" />
                            <UploadCloud v-else :size="13" />
                            <span>{{ event.bride.kebayaImageUrl ? 'Ganti Foto' : 'Upload Foto' }}</span>
                            <input type="file" accept="image/jpeg,image/png,image/webp" @change="handleFittingPhotoUpload($event, `modal-ev-${event.number}-kebaya`, (url) => { event.bride.kebayaImageUrl = url })" />
                          </label>
                          <button v-if="event.bride.kebayaImageUrl" type="button" class="fitting-photo-remove-btn" title="Hapus foto kustom" @click="event.bride.kebayaImageUrl = ''"><X :size="13" /></button>
                        </div>
                      </div>
                      <AttireSelect
                        v-model="event.bride.attireId"
                        :options="modalBrideAttireOptions"
                        placeholder="Pilih Kebaya dari katalog"
                      />
                      <small v-if="selectedAttire(event.bride.attireId)" class="bride-item-meta">{{ selectedAttire(event.bride.attireId)?.code }} · Size {{ selectedAttire(event.bride.attireId)?.size }}</small>
                      <div v-if="attireSelectionAlert(event.bride.attireId, modalEditingBooking)" class="attire-inline-alert">
                        <AlertTriangle :size="13" />
                        <span>{{ attireSelectionAlert(event.bride.attireId, modalEditingBooking) }}</span>
                      </div>
                    </div>

                    <!-- 2. Jarik yang dipilih -->
                    <div class="bride-visual-item">
                      <span class="attire-field-label">2. Jarik yang Dipilih</span>
                      <div class="fitting-photo-slot">
                        <button
                          v-if="event.bride.jarikImageUrl"
                          type="button"
                          class="fitting-photo-preview"
                          title="Zoom foto jarik"
                          @click="openPhotoZoom('Jarik Bride', event.bride.jarikImageUrl)"
                        >
                          <img :src="event.bride.jarikImageUrl" alt="Jarik Bride" loading="lazy" decoding="async" />
                        </button>
                        <span v-else class="fitting-photo-empty"><ImageIcon :size="20" /><small>Foto Jarik</small></span>
                        <div class="fitting-photo-actions">
                          <label class="fitting-photo-upload-btn">
                            <LoaderCircle v-if="uploadingSlot === `modal-ev-${event.number}-jarik`" class="spin" :size="13" />
                            <UploadCloud v-else :size="13" />
                            <span>{{ event.bride.jarikImageUrl ? 'Ganti Foto' : 'Upload Foto' }}</span>
                            <input type="file" accept="image/jpeg,image/png,image/webp" @change="handleFittingPhotoUpload($event, `modal-ev-${event.number}-jarik`, (url) => { event.bride.jarikImageUrl = url })" />
                          </label>
                          <button v-if="event.bride.jarikImageUrl" type="button" class="fitting-photo-remove-btn" title="Hapus foto" @click="event.bride.jarikImageUrl = ''"><X :size="13" /></button>
                        </div>
                      </div>
                      <input v-model="event.bride.jarik" placeholder="Motif / nama jarik" />
                    </div>

                    <!-- 3. Look Hijab / Hairdo -->
                    <div class="bride-visual-item">
                      <span class="attire-field-label">3. Look Hijab / Hairdo</span>
                      <div class="fitting-photo-slot">
                        <button
                          v-if="event.bride.lookImageUrl"
                          type="button"
                          class="fitting-photo-preview"
                          title="Zoom foto look hijab/hairdo"
                          @click="openPhotoZoom('Look Hijab / Hairdo', event.bride.lookImageUrl)"
                        >
                          <img :src="event.bride.lookImageUrl" alt="Look Hijab / Hairdo" loading="lazy" decoding="async" />
                        </button>
                        <span v-else class="fitting-photo-empty"><ImageIcon :size="20" /><small>Foto Look</small></span>
                        <div class="fitting-photo-actions">
                          <label class="fitting-photo-upload-btn">
                            <LoaderCircle v-if="uploadingSlot === `modal-ev-${event.number}-look`" class="spin" :size="13" />
                            <UploadCloud v-else :size="13" />
                            <span>{{ event.bride.lookImageUrl ? 'Ganti Foto' : 'Upload Foto' }}</span>
                            <input type="file" accept="image/jpeg,image/png,image/webp" @change="handleFittingPhotoUpload($event, `modal-ev-${event.number}-look`, (url) => { event.bride.lookImageUrl = url })" />
                          </label>
                          <button v-if="event.bride.lookImageUrl" type="button" class="fitting-photo-remove-btn" title="Hapus foto" @click="event.bride.lookImageUrl = ''"><X :size="13" /></button>
                        </div>
                      </div>
                      <input v-model="event.bride.look" placeholder="Detail look hijab / hairdo" />
                    </div>

                    <!-- 4. Footwear -->
                    <div class="bride-visual-item">
                      <span class="attire-field-label">4. Footwear</span>
                      <div class="fitting-photo-slot">
                        <button
                          v-if="event.bride.footwearImageUrl"
                          type="button"
                          class="fitting-photo-preview"
                          title="Zoom foto footwear"
                          @click="openPhotoZoom('Footwear Bride', event.bride.footwearImageUrl)"
                        >
                          <img :src="event.bride.footwearImageUrl" alt="Footwear Bride" loading="lazy" decoding="async" />
                        </button>
                        <span v-else class="fitting-photo-empty"><ImageIcon :size="20" /><small>Foto Footwear</small></span>
                        <div class="fitting-photo-actions">
                          <label class="fitting-photo-upload-btn">
                            <LoaderCircle v-if="uploadingSlot === `modal-ev-${event.number}-footwear`" class="spin" :size="13" />
                            <UploadCloud v-else :size="13" />
                            <span>{{ event.bride.footwearImageUrl ? 'Ganti Foto' : 'Upload Foto' }}</span>
                            <input type="file" accept="image/jpeg,image/png,image/webp" @change="handleFittingPhotoUpload($event, `modal-ev-${event.number}-footwear`, (url) => { event.bride.footwearImageUrl = url })" />
                          </label>
                          <button v-if="event.bride.footwearImageUrl" type="button" class="fitting-photo-remove-btn" title="Hapus foto" @click="event.bride.footwearImageUrl = ''"><X :size="13" /></button>
                        </div>
                      </div>
                      <input v-model="event.bride.shoes" placeholder="Sepatu / heels / size" />
                    </div>

                    <!-- 5. Request Lain -->
                    <div class="bride-visual-item">
                      <span class="attire-field-label">5. Request Lain</span>
                      <div class="fitting-photo-slot">
                        <button
                          v-if="event.bride.otherRequestImageUrl"
                          type="button"
                          class="fitting-photo-preview"
                          title="Zoom foto request lain"
                          @click="openPhotoZoom('Request Lain Bride', event.bride.otherRequestImageUrl)"
                        >
                          <img :src="event.bride.otherRequestImageUrl" alt="Request Lain Bride" loading="lazy" decoding="async" />
                        </button>
                        <span v-else class="fitting-photo-empty"><ImageIcon :size="20" /><small>Foto Request</small></span>
                        <div class="fitting-photo-actions">
                          <label class="fitting-photo-upload-btn">
                            <LoaderCircle v-if="uploadingSlot === `modal-ev-${event.number}-request`" class="spin" :size="13" />
                            <UploadCloud v-else :size="13" />
                            <span>{{ event.bride.otherRequestImageUrl ? 'Ganti Foto' : 'Upload Foto' }}</span>
                            <input type="file" accept="image/jpeg,image/png,image/webp" @change="handleFittingPhotoUpload($event, `modal-ev-${event.number}-request`, (url) => { event.bride.otherRequestImageUrl = url })" />
                          </label>
                          <button v-if="event.bride.otherRequestImageUrl" type="button" class="fitting-photo-remove-btn" title="Hapus foto" @click="event.bride.otherRequestImageUrl = ''"><X :size="13" /></button>
                        </div>
                      </div>
                      <input v-model="event.bride.otherRequest" placeholder="Aksesoris / veil / catatan" />
                    </div>
                  </div>
                </section>

                <section class="couple-detail-card">
                  <h4>Groom</h4>
                  <div class="couple-span-2">
                    <span class="attire-field-label">Select Groom Attire (Catalog)</span>
                    <AttireSelect
                      v-model="event.groom.attireId"
                      :options="modalGroomAttireOptions"
                      placeholder="Select Groom attire from catalog"
                    />
                  </div>
                  <div class="selected-outfit couple-span-2" :class="{ empty: !event.groom.attireId }">
                    <button
                      v-if="selectedAttire(event.groom.attireId)?.imageUrl && !brokenImgIds[event.groom.attireId]"
                      type="button"
                      class="selected-outfit-thumb"
                      title="Zoom attire photo"
                      @click="openZoom(selectedAttire(event.groom.attireId)!)"
                    >
                      <img
                        :src="selectedAttire(event.groom.attireId)?.imageUrl"
                        :alt="selectedAttire(event.groom.attireId)?.name"
                        loading="lazy"
                        decoding="async"
                        @error="markImgBroken(event.groom.attireId)"
                      />
                    </button>
                    <span v-else class="selected-outfit-placeholder"><Shirt :size="20" /></span>
                    <div>
                      <strong>{{ selectedAttire(event.groom.attireId)?.name ?? 'No attire selected' }}</strong>
                      <small>{{ selectedAttire(event.groom.attireId) ? `${selectedAttire(event.groom.attireId)?.code} · Size ${selectedAttire(event.groom.attireId)?.size}` : 'Attire name and preview photo appear automatically once selected' }}</small>
                    </div>
                  </div>
                  <div v-if="attireSelectionAlert(event.groom.attireId, modalEditingBooking)" class="attire-inline-alert couple-span-2">
                    <AlertTriangle :size="14" />
                    <span>{{ attireSelectionAlert(event.groom.attireId, modalEditingBooking) }}</span>
                  </div>
                  <label><span>Look</span><input v-model="event.groom.look" placeholder="Groom styling details" /></label>
                  <label><span>Accessories</span><input v-model="event.groom.accessories" placeholder="Blangkon / keris / pins" /></label>
                  <label class="couple-span-2"><span>Footwear</span><input v-model="event.groom.shoes" placeholder="Shoes / slop" /></label>
                </section>
              </div>
            </article>

            <div v-if="editModalForm.events.length < 3" class="add-event-row">
              <button type="button" class="outline-button add-event-button" @click="addEventSectionTo(editModalForm)">
                <Plus :size="16" />Add Session
              </button>
            </div>
          </div>
        </section>

        <section class="panel wedding-mini-form">
          <header class="wedding-section-head">
            <div>
              <span class="section-number">03</span>
              <div>
                <span class="eyebrow">Family &amp; extras</span>
                <h3>Family Uniforms &amp; Extras</h3>
                <p>Foto baju yang dipilih beserta rincian ukuran Kembar Mayang (Domas &amp; Manggolo) dan Orang Tua &amp; Besan.</p>
              </div>
            </div>
            <UsersRound :size="21" />
          </header>
          <div class="family-cards-grid">
            <article class="family-photo-card">
              <h4>Kembar Mayang (Domas &amp; Manggolo)</h4>
              <div class="family-photo-card-body">
                <div class="family-photo-col">
                  <span class="attire-field-label">Foto Baju yang Dipilih</span>
                  <div class="fitting-photo-slot fitting-photo-slot--tall">
                    <button
                      v-if="editModalForm.uniforms.kembarMayangImageUrl"
                      type="button"
                      class="fitting-photo-preview"
                      title="Zoom foto baju Kembar Mayang"
                      @click="openPhotoZoom('Baju Kembar Mayang', editModalForm.uniforms.kembarMayangImageUrl)"
                    >
                      <img :src="editModalForm.uniforms.kembarMayangImageUrl" alt="Foto baju Kembar Mayang" loading="lazy" decoding="async" />
                    </button>
                    <span v-else class="fitting-photo-empty"><Shirt :size="24" /><small>No Photo</small></span>
                    <div class="fitting-photo-actions">
                      <label class="fitting-photo-upload-btn">
                        <LoaderCircle v-if="uploadingSlot === 'modal-km-photo'" class="spin" :size="13" />
                        <UploadCloud v-else :size="13" />
                        <span>{{ editModalForm.uniforms.kembarMayangImageUrl ? 'Ganti Foto' : 'Upload Foto' }}</span>
                        <input type="file" accept="image/jpeg,image/png,image/webp" @change="handleFittingPhotoUpload($event, 'modal-km-photo', (url) => { editModalForm.uniforms.kembarMayangImageUrl = url })" />
                      </label>
                      <button v-if="editModalForm.uniforms.kembarMayangImageUrl" type="button" class="fitting-photo-remove-btn" title="Hapus foto" @click="editModalForm.uniforms.kembarMayangImageUrl = ''"><X :size="13" /></button>
                    </div>
                  </div>
                </div>
                <div class="family-fields-col">
                  <label><span>LD Kembar Mayang Pi</span><input v-model="editModalForm.uniforms.kembarMayangPiLd" placeholder="e.g. 92, 96 cm" /></label>
                  <label><span>Size Slop (Pi)</span><input v-model="editModalForm.uniforms.kembarMayangPiSlop" placeholder="e.g. 38, 39" /></label>
                  <label><span>LD Kembar Mayang Pa</span><input v-model="editModalForm.uniforms.kembarMayangPaLd" placeholder="e.g. 104, 108 cm" /></label>
                  <label><span>Size Blangkon</span><input v-model="editModalForm.uniforms.kembarMayangPaBlangkon" placeholder="e.g. 7, 8" /></label>
                  <label><span>Size Slop (Pa)</span><input v-model="editModalForm.uniforms.kembarMayangPaSlop" placeholder="e.g. 42, 43" /></label>
                </div>
              </div>
            </article>

            <article class="family-photo-card">
              <h4>Orang Tua &amp; Besan</h4>
              <div class="family-photo-card-body">
                <div class="family-photo-col">
                  <span class="attire-field-label">Foto Baju yang Dipilih</span>
                  <div class="fitting-photo-slot fitting-photo-slot--tall">
                    <button
                      v-if="editModalForm.uniforms.ortuImageUrl"
                      type="button"
                      class="fitting-photo-preview"
                      title="Zoom foto baju Orang Tua & Besan"
                      @click="openPhotoZoom('Baju Orang Tua & Besan', editModalForm.uniforms.ortuImageUrl)"
                    >
                      <img :src="editModalForm.uniforms.ortuImageUrl" alt="Foto baju Orang Tua & Besan" loading="lazy" decoding="async" />
                    </button>
                    <span v-else class="fitting-photo-empty"><Shirt :size="24" /><small>No Photo</small></span>
                    <div class="fitting-photo-actions">
                      <label class="fitting-photo-upload-btn">
                        <LoaderCircle v-if="uploadingSlot === 'modal-ortu-photo'" class="spin" :size="13" />
                        <UploadCloud v-else :size="13" />
                        <span>{{ editModalForm.uniforms.ortuImageUrl ? 'Ganti Foto' : 'Upload Foto' }}</span>
                        <input type="file" accept="image/jpeg,image/png,image/webp" @change="handleFittingPhotoUpload($event, 'modal-ortu-photo', (url) => { editModalForm.uniforms.ortuImageUrl = url })" />
                      </label>
                      <button v-if="editModalForm.uniforms.ortuImageUrl" type="button" class="fitting-photo-remove-btn" title="Hapus foto" @click="editModalForm.uniforms.ortuImageUrl = ''"><X :size="13" /></button>
                    </div>
                  </div>
                </div>
                <div class="family-fields-col">
                  <label><span>LD Ibu &amp; Besan</span><input v-model="editModalForm.uniforms.ortuIbuBesanLd" placeholder="e.g. Ibu 100 cm / Besan 104 cm" /></label>
                  <label><span>Jarik</span><input v-model="editModalForm.uniforms.ortuJarik" placeholder="Motif / keterangan jarik" /></label>
                  <label><span>LD Bapak &amp; Besan</span><input v-model="editModalForm.uniforms.ortuBapakBesanLd" placeholder="e.g. Bapak 110 cm / Besan 112 cm" /></label>
                  <label><span>Size Blangkon</span><input v-model="editModalForm.uniforms.ortuBlangkon" placeholder="e.g. 7, 8" /></label>
                  <label><span>Size Slop</span><input v-model="editModalForm.uniforms.ortuSlop" placeholder="e.g. 42, 43" /></label>
                </div>
              </div>
            </article>
          </div>
        </section>

        <section class="panel wedding-mini-form">
          <header class="wedding-section-head">
            <div>
              <span class="section-number">04</span>
              <div>
                <span class="eyebrow">Additional items</span>
                <h3>Others</h3>
                <p>Softlens, Melati, dan tambahan lainnya.</p>
              </div>
            </div>
        </header>
          <div class="others-field-grid">
            <label>
              <span class="softlens-label-row">
                <span>Softlens</span>
                <span class="quick-choice-group">
                  <button
                    v-for="choice in softlensQuickChoices"
                    :key="choice"
                    type="button"
                    class="quick-choice-pill"
                    :class="{ active: editModalForm.uniforms.softlens === choice }"
                    @click="editModalForm.uniforms.softlens = choice"
                  >{{ choice }}</button>
                </span>
              </span>
              <input v-model="editModalForm.uniforms.softlens" placeholder="Brown / Grey" />
            </label>
            <label>
              <span>Melati</span>
              <input v-model="editModalForm.uniforms.melati" placeholder="Detail melati / fresh jasmine" />
            </label>
            <label>
              <span>Tambahan Lain</span>
              <input v-model="editModalForm.uniforms.tambahan" placeholder="Catatan atau tambahan lainnya" />
            </label>
          </div>
        </section>
      </div>

      </fieldset>
      <p v-if="modalFormError" class="form-error" role="alert">{{ modalFormError }}</p>
      <div class="modal-actions fitting-modal-actions">
        <button
          type="button"
          class="secondary-button"
          :disabled="downloadingPdf"
          @click="downloadSavedPdf(editModalForm)"
        >
          <Download :size="16" />Download PDF
        </button>
        <button type="button" class="secondary-button" @click="showEditFittingModal = false">{{ previewOnly ? 'Close' : 'Cancel' }}</button>
        <button v-if="!previewOnly" type="button" class="primary-button" @click="saveEditModalForm"><Save :size="16" />Save Changes</button>
      </div>
    </UiModal>
  </div>
</template>
