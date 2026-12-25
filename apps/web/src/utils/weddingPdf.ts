import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { AttireScheduleEntry, Booking, BusinessProfile, Customer, WeddingAttire, WeddingFittingForm } from '../stores/crm'
import { displayAttireStatus, formatDate } from './format'
import {
  drawEditorialBanner,
  drawEditorialFooter,
  drawEditorialKpiStrip,
  loadImageForPdf,
  PDF_PALETTE,
  type LoadedPdfImage,
} from './pdfTheme'

const measurementGroupMeta = [
  { key: 'bride', label: 'Bride', fields: ['LD', 'LPinggang', 'LPanggul', 'LLenganA', 'LLenganB', 'PLengan', 'Others adj', 'Shoes'] },
  { key: 'groom', label: 'Groom', fields: ['LD', 'LLengan', 'LPerut', 'PLengan', 'PCelana', 'LKepala', 'Others adj', 'Shoes'] },
  { key: 'ibu', label: 'Mother', fields: ['LD', 'LLengan', 'PLengan'] },
  { key: 'ayah', label: 'Father', fields: ['LD', 'PLengan', 'PCelana', 'LKepala', 'Slop'] },
  { key: 'kembarMayangCe', label: 'Kembar Mayang (F)', fields: ['LD', 'Slop'] },
  { key: 'kembarMayangCo', label: 'Kembar Mayang (M)', fields: ['LD', 'Slop'] },
  { key: 'terimaTamu', label: 'Guest Greeters', fields: ['List LD'] },
] as const

const getAutoTableFinalY = (doc: jsPDF, fallback: number): number => {
  const last = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
  return last?.finalY ?? fallback
}

const formatMeasureVal = (field: string, raw?: string) => {
  const trimmed = raw?.trim()
  if (!trimmed) return '-'
  if (field === 'Shoes' || field === 'Slop') {
    return /^size\b/i.test(trimmed) ? trimmed : `Size ${trimmed}`
  }
  if (field === 'List LD') {
    return /cm\b/i.test(trimmed) ? trimmed : `${trimmed} cm`
  }
  return /cm\b/i.test(trimmed) ? trimmed : `${trimmed} cm`
}

export const buildWeddingFittingPdfDoc = async (params: {
  form: WeddingFittingForm
  booking: Booking
  attireList: WeddingAttire[]
  businessProfile?: BusinessProfile
}) => {
  const { form, booking, attireList, businessProfile } = params
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const marginX = 14
  const contentWidth = pageWidth - marginX * 2
  const bottomLimit = pageHeight - 16

  const findAttire = (id?: string) => attireList.find((item) => item.id === id)

  const ensureSpace = (currentY: number, needed: number): number => {
    if (currentY + needed > bottomLimit) {
      doc.addPage()
      return 16
    }
    return currentY
  }

  const drawSectionHeading = (currentY: number, title: string, minFollowingSpace = 16): number => {
    const y = ensureSpace(currentY, minFollowingSpace)
    doc.setFillColor(...PDF_PALETTE.goldDark)
    doc.rect(marginX, y, 3, 6, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10.5)
    doc.setTextColor(...PDF_PALETTE.ink)
    doc.text(title, marginX + 6, y + 4.7)
    doc.setDrawColor(...PDF_PALETTE.border)
    doc.line(marginX, y + 7.5, marginX + contentWidth, y + 7.5)
    return y + 10.5
  }

  const eventDateText = formatDate(booking.eventDate, { day: '2-digit', month: 'long', year: 'numeric' })
  let y = drawEditorialBanner(doc, {
    marginX,
    docTitle: 'WEDDING FITTING FORM',
    docSubtitle: `PURCHASE ORDER · ${booking.poNumber}`,
    rightMetaTop: eventDateText,
    rightMetaBottom: (booking.location || '-').slice(0, 42),
    businessProfile,
  })

  // Event & Venue bar
  doc.setFontSize(9)
  const locationLines = doc.splitTextToSize(booking.location || '-', contentWidth - 40) as string[]
  const infoBoxHeight = 14 + Math.max(1, locationLines.length) * 4.5
  doc.setFillColor(...PDF_PALETTE.ivory)
  doc.setDrawColor(...PDF_PALETTE.border)
  doc.roundedRect(marginX, y, contentWidth, infoBoxHeight, 2.2, 2.2, 'FD')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(...PDF_PALETTE.goldDark)
  doc.text('Event Date:', marginX + 4.5, y + 6)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...PDF_PALETTE.ink)
  doc.text(`${eventDateText}${booking.eventTime ? ` at ${booking.eventTime}` : ''}`, marginX + 30, y + 6)

  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...PDF_PALETTE.goldDark)
  doc.text('Event Venue:', marginX + 4.5, y + 11.5)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...PDF_PALETTE.ink)
  doc.text(locationLines, marginX + 30, y + 11.5)

  y += infoBoxHeight + 6

  // 1. Size Chart
  y = drawSectionHeading(y, '1. Size Chart & Measurements', 30)

  const pairColGap = 6
  const pairTableWidth = (contentWidth - pairColGap) / 2

  const renderGroupTable = (
    group: (typeof measurementGroupMeta)[number],
    startX: number,
    startY: number,
    width: number,
  ): number => {
    const body = group.fields.map((field) => [
      field,
      formatMeasureVal(field, form.measurements[group.key]?.[field]),
    ])
    autoTable(doc, {
      startY,
      margin: { left: startX, right: pageWidth - (startX + width), bottom: 16 },
      tableWidth: width,
      head: [[group.label, 'Measurement']],
      body,
      theme: 'grid',
      rowPageBreak: 'avoid',
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: 1.9,
        textColor: [38, 33, 29],
        lineColor: PDF_PALETTE.border,
        overflow: 'linebreak',
        valign: 'middle',
      },
      headStyles: {
        fillColor: PDF_PALETTE.espressoSoft,
        textColor: PDF_PALETTE.cream,
        fontStyle: 'bold',
        fontSize: 8.2,
      },
      columnStyles: {
        0: { cellWidth: width * 0.48, fontStyle: 'bold', fillColor: PDF_PALETTE.ivory },
        1: { cellWidth: width * 0.52, halign: 'right' },
      },
    })
    return getAutoTableFinalY(doc, startY)
  }

  const pairs: Array<[(typeof measurementGroupMeta)[number], (typeof measurementGroupMeta)[number]]> = [
    [measurementGroupMeta[0], measurementGroupMeta[1]],
    [measurementGroupMeta[2], measurementGroupMeta[3]],
    [measurementGroupMeta[4], measurementGroupMeta[5]],
  ]

  for (const [leftGroup, rightGroup] of pairs) {
    const neededRows = Math.max(leftGroup.fields.length, rightGroup.fields.length) + 1
    y = ensureSpace(y, neededRows * 6.5 + 4)
    const pairStartY = y
    const leftEndY = renderGroupTable(leftGroup, marginX, pairStartY, pairTableWidth)
    const rightEndY = renderGroupTable(rightGroup, marginX + pairTableWidth + pairColGap, pairStartY, pairTableWidth)
    y = Math.max(leftEndY, rightEndY) + 4
  }

  const terimaTamuGroup = measurementGroupMeta[6]
  y = ensureSpace(y, 18)
  y = renderGroupTable(terimaTamuGroup, marginX, y, contentWidth) + 7

  const drawPhotoBox = (
    boxX: number,
    boxY: number,
    boxW: number,
    boxH: number,
    img: LoadedPdfImage | null,
  ) => {
    doc.setFillColor(242, 236, 227)
    doc.setDrawColor(...PDF_PALETTE.border)
    doc.roundedRect(boxX, boxY, boxW, boxH, 1.5, 1.5, 'FD')

    if (img) {
      const scale = Math.min((boxW - 2) / img.width, (boxH - 2) / img.height)
      const drawW = img.width * scale
      const drawH = img.height * scale
      const drawX = boxX + (boxW - drawW) / 2
      const drawY = boxY + (boxH - drawH) / 2
      doc.addImage(img.dataUrl, img.format, drawX, drawY, drawW, drawH)
    } else {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7)
      doc.setTextColor(125, 118, 110)
      doc.text('No Photo', boxX + boxW / 2, boxY + boxH / 2 + 1, { align: 'center' })
    }
  }

  const drawPhotoListCard = (params: {
    x: number
    y: number
    width: number
    height: number
    title: string
    img: LoadedPdfImage | null
    imgBoxW: number
    imgBoxH: number
    wrappedRows: Array<{ lines: string[]; gapAfter?: number }>
    fontSize?: number
    lineHeight?: number
  }) => {
    const {
      x,
      y: cardY,
      width,
      height,
      title,
      img,
      imgBoxW,
      imgBoxH,
      wrappedRows,
      fontSize = 8,
      lineHeight = 4.1,
    } = params

    doc.setFillColor(...PDF_PALETTE.ivory)
    doc.setDrawColor(...PDF_PALETTE.border)
    doc.roundedRect(x, cardY, width, height, 2, 2, 'FD')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.4)
    doc.setTextColor(...PDF_PALETTE.goldDark)
    doc.text(title, x + 3.5, cardY + 5.5)

    const boxX = x + 3.5
    const boxY = cardY + 8
    drawPhotoBox(boxX, boxY, imgBoxW, imgBoxH, img)

    let cursorY = cardY + 11
    const textStartX = boxX + imgBoxW + 3.8
    doc.setFontSize(fontSize)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...PDF_PALETTE.ink)
    for (const row of wrappedRows) {
      for (const line of row.lines) {
        doc.text(line, textStartX, cursorY)
        cursorY += lineHeight
      }
      cursorY += row.gapAfter ?? 1.2
    }
  }

  // 2. Events & Attire Selection (with Real Attire Photos)
  y = drawSectionHeading(y, '2. Event Sessions & Selected Attire', 52)

  for (const event of form.events) {
    const brideAttire = findAttire(event.bride.attireId)
    const groomAttire = findAttire(event.groom.attireId)
    const [
      brideKebayaImg,
      brideJarikImg,
      brideLookImg,
      brideFootwearImg,
      brideRequestImg,
      groomImg,
    ] = await Promise.all([
      loadImageForPdf(event.bride.kebayaImageUrl || brideAttire?.imageUrl),
      loadImageForPdf(event.bride.jarikImageUrl),
      loadImageForPdf(event.bride.lookImageUrl),
      loadImageForPdf(event.bride.footwearImageUrl),
      loadImageForPdf(event.bride.otherRequestImageUrl),
      loadImageForPdf(groomAttire?.imageUrl),
    ])

    // Prepare Bride 5-tile visual card (full width)
    const bridePadX = 3.5
    const brideTileGap = 3
    const brideTileW = (contentWidth - bridePadX * 2 - brideTileGap * 4) / 5
    const bridePhotoH = 33
    const brideCaptionLineH = 3.5

    const brideTiles = [
      {
        label: 'Kebaya',
        img: brideKebayaImg,
        value: brideAttire ? `${brideAttire.name} (${brideAttire.code} · Size ${brideAttire.size})` : 'Not assigned yet',
      },
      {
        label: 'Jarik',
        img: brideJarikImg,
        value: event.bride.jarik?.trim() || '-',
      },
      {
        label: 'Look Hijab / Hairdo',
        img: brideLookImg,
        value: event.bride.look?.trim() || '-',
      },
      {
        label: 'Footwear',
        img: brideFootwearImg,
        value: event.bride.shoes?.trim() || '-',
      },
      {
        label: 'Request Lain',
        img: brideRequestImg,
        value: event.bride.otherRequest?.trim() || event.bride.accessories?.trim() || '-',
      },
    ].map((tile) => {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.2)
      const lines = doc.splitTextToSize(tile.value, brideTileW - 1) as string[]
      return { ...tile, lines }
    })

    const maxBrideCaptionLines = Math.max(1, ...brideTiles.map((t) => t.lines.length))
    const brideCardHeight = 8.5 + 4.5 + bridePhotoH + 3.2 + maxBrideCaptionLines * brideCaptionLineH + 2.5

    // Prepare Groom card (same layout as before: photo on left, details on right)
    const groomImgW = 28
    const groomImgH = 36
    const groomTextW = contentWidth - 3.5 - groomImgW - 3.8 - 4
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    const groomRawRows = [
      `Attire: ${groomAttire ? `${groomAttire.name} (${groomAttire.code} · Size ${groomAttire.size})` : 'Not assigned yet'}`,
      `Look: ${event.groom.look?.trim() || '-'}`,
      `Accessories: ${event.groom.accessories?.trim() || '-'}`,
      `Footwear: ${event.groom.shoes?.trim() || '-'}`,
    ]
    const groomWrapped = groomRawRows.map((text) => ({
      lines: doc.splitTextToSize(text, groomTextW) as string[],
      gapAfter: 1.4,
    }))
    const groomTextHeight = groomWrapped.reduce((sum, r) => sum + r.lines.length * 4.3 + r.gapAfter, 0)
    const groomCardHeight = Math.max(groomImgH + 2, groomTextHeight + 2) + 11.5

    const eventHeaderHeight = 14
    const totalEventBlockHeight = eventHeaderHeight + 2.5 + brideCardHeight + 3 + groomCardHeight + 4
    y = ensureSpace(y, Math.min(totalEventBlockHeight, eventHeaderHeight + 2.5 + brideCardHeight + 4))

    // Session Header
    doc.setFillColor(...PDF_PALETTE.espressoSoft)
    doc.roundedRect(marginX, y, contentWidth, eventHeaderHeight, 2, 2, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.setTextColor(...PDF_PALETTE.ivory)
    const titleStr = `Session ${event.number}${event.name?.trim() ? ` — ${event.name.trim()}` : ''}`
    doc.text(titleStr, marginX + 4, y + 5.5)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.2)
    doc.setTextColor(225, 205, 173)
    const timePart = `Ready Time: ${event.readyTime?.trim() || '-'}`
    const notePart = event.timeNote?.trim() ? `Time Note: ${event.timeNote.trim()}` : 'Time Note: -'
    const timeLine = doc.splitTextToSize(`${timePart}   |   ${notePart}`, contentWidth - 8)
    doc.text(timeLine[0] ?? timePart, marginX + 4, y + 10.8)

    // Draw BRIDE 5-photo card
    const brideCardY = y + eventHeaderHeight + 2.5
    doc.setFillColor(...PDF_PALETTE.ivory)
    doc.setDrawColor(...PDF_PALETTE.border)
    doc.roundedRect(marginX, brideCardY, contentWidth, brideCardHeight, 2, 2, 'FD')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.4)
    doc.setTextColor(...PDF_PALETTE.goldDark)
    doc.text('BRIDE', marginX + bridePadX, brideCardY + 5.5)

    brideTiles.forEach((tile, idx) => {
      const tileX = marginX + bridePadX + idx * (brideTileW + brideTileGap)
      const labelY = brideCardY + 10.5
      const photoY = brideCardY + 12.2

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7.4)
      doc.setTextColor(...PDF_PALETTE.ink)
      doc.text(tile.label, tileX + brideTileW / 2, labelY, { align: 'center' })

      drawPhotoBox(tileX, photoY, brideTileW, bridePhotoH, tile.img)

      let captionY = photoY + bridePhotoH + 3.4
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.2)
      doc.setTextColor(...PDF_PALETTE.ink)
      for (const line of tile.lines) {
        doc.text(line, tileX + brideTileW / 2, captionY, { align: 'center' })
        captionY += brideCaptionLineH
      }
    })

    // Draw GROOM card below BRIDE card
    const groomCardY = ensureSpace(brideCardY + brideCardHeight + 3, groomCardHeight + 4)
    drawPhotoListCard({
      x: marginX,
      y: groomCardY,
      width: contentWidth,
      height: groomCardHeight,
      title: 'GROOM',
      img: groomImg,
      imgBoxW: groomImgW,
      imgBoxH: groomImgH,
      wrappedRows: groomWrapped,
      fontSize: 8,
      lineHeight: 4.3,
    })

    y = groomCardY + groomCardHeight + 5
  }

  // 3. Family Uniforms & Extras (2-column card format matching above: photo on left, list on right)
  const [kembarMayangImg, ortuImg] = await Promise.all([
    loadImageForPdf(form.uniforms.kembarMayangImageUrl),
    loadImageForPdf(form.uniforms.ortuImageUrl),
  ])

  const famCardGap = 6
  const famCardW = (contentWidth - famCardGap) / 2
  const famImgW = 28
  const famImgH = 36
  const famTextW = famCardW - 3.5 - famImgW - 3.8 - 3.5

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.8)

  const kmPaBlangkon = form.uniforms.kembarMayangPaBlangkon?.trim()
    || (form.manggoloBlangkon !== null && form.manggoloBlangkon !== undefined ? String(form.manggoloBlangkon) : '-')
  const kmPaSlop = form.uniforms.kembarMayangPaSlop?.trim()
    || (form.manggoloSlop !== null && form.manggoloSlop !== undefined ? String(form.manggoloSlop) : '-')

  const kmWrapped = [
    { text: `LD Kembar Mayang Pi: ${form.uniforms.kembarMayangPiLd?.trim() || '-'}`, gapAfter: 1.0 },
    { text: `Size Slop: ${form.uniforms.kembarMayangPiSlop?.trim() || '-'}`, gapAfter: 2.2 },
    { text: `LD Kembar Mayang Pa: ${form.uniforms.kembarMayangPaLd?.trim() || '-'}`, gapAfter: 1.0 },
    { text: `Size Blangkon: ${kmPaBlangkon}`, gapAfter: 1.0 },
    { text: `Size Slop: ${kmPaSlop}`, gapAfter: 1.0 },
  ].map((row) => ({
    lines: doc.splitTextToSize(row.text, famTextW) as string[],
    gapAfter: row.gapAfter,
  }))

  const ortuWrapped = [
    { text: `LD Ibu & Besan: ${form.uniforms.ortuIbuBesanLd?.trim() || form.uniforms.ibuBesan?.trim() || '-'}`, gapAfter: 1.2 },
    { text: `Jarik: ${form.uniforms.ortuJarik?.trim() || '-'}`, gapAfter: 2.2 },
    { text: `LD Bapak & Besan: ${form.uniforms.ortuBapakBesanLd?.trim() || form.uniforms.bapakBesan?.trim() || '-'}`, gapAfter: 1.2 },
    { text: `Size Blangkon: ${form.uniforms.ortuBlangkon?.trim() || '-'}`, gapAfter: 1.2 },
    { text: `Size Slop: ${form.uniforms.ortuSlop?.trim() || '-'}`, gapAfter: 1.0 },
  ].map((row) => ({
    lines: doc.splitTextToSize(row.text, famTextW) as string[],
    gapAfter: row.gapAfter,
  }))

  const calcTextH = (rows: Array<{ lines: string[]; gapAfter: number }>) =>
    rows.reduce((sum, r) => sum + r.lines.length * 4.0 + r.gapAfter, 0)

  const famCardHeight = Math.max(famImgH + 2, calcTextH(kmWrapped) + 2, calcTextH(ortuWrapped) + 2) + 11.5

  y = drawSectionHeading(y + 1, '3. Family Uniforms & Extras', famCardHeight + 14)

  const famCardsY = y
  drawPhotoListCard({
    x: marginX,
    y: famCardsY,
    width: famCardW,
    height: famCardHeight,
    title: 'KEMBAR MAYANG (DOMAS & MANGGOLO)',
    img: kembarMayangImg,
    imgBoxW: famImgW,
    imgBoxH: famImgH,
    wrappedRows: kmWrapped,
    fontSize: 7.8,
    lineHeight: 4.0,
  })

  drawPhotoListCard({
    x: marginX + famCardW + famCardGap,
    y: famCardsY,
    width: famCardW,
    height: famCardHeight,
    title: 'ORANG TUA & BESAN',
    img: ortuImg,
    imgBoxW: famImgW,
    imgBoxH: famImgH,
    wrappedRows: ortuWrapped,
    fontSize: 7.8,
    lineHeight: 4.0,
  })

  y = famCardsY + famCardHeight + 6

  // 4. Others (replaces Partner Wedding Vendors)
  y = drawSectionHeading(y, '4. Others', 36)
  const othersRows: Array<[string, string]> = [
    ['Softlens', form.uniforms.softlens?.trim() || '-'],
    ['Melati', form.uniforms.melati?.trim() || '-'],
    ['Tambahan Lain', form.uniforms.tambahan?.trim() || '-'],
  ]

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 16 },
    tableWidth: contentWidth,
    head: [['Others', 'Details / Notes']],
    body: othersRows,
    theme: 'grid',
    rowPageBreak: 'avoid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 2.2,
      textColor: [38, 33, 29],
      lineColor: PDF_PALETTE.border,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: PDF_PALETTE.espressoSoft,
      textColor: PDF_PALETTE.cream,
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 52, fontStyle: 'bold', fillColor: PDF_PALETTE.ivory },
      1: { cellWidth: contentWidth - 52 },
    },
  })

  drawEditorialFooter(doc, {
    marginX,
    showPageNumbers: true,
    framed: true,
  })

  return doc
}

export const generateWeddingFittingPdf = async (params: {
  form: WeddingFittingForm
  booking: Booking
  attireList: WeddingAttire[]
  businessProfile?: BusinessProfile
}) => {
  const doc = await buildWeddingFittingPdfDoc(params)
  doc.save(`Fitting-Form-${params.booking.poNumber}.pdf`)
}

export interface WeddingAttireReportInput {
  fromDate?: string
  toDate?: string
  bookings: Booking[]
  customers: Customer[]
  weddingForms: WeddingFittingForm[]
  attireList: WeddingAttire[]
  effectiveStatus: (attire: WeddingAttire) => string
  attireSchedule: (attireId: string, opts?: { includePast?: boolean }) => AttireScheduleEntry[]
  businessProfile?: BusinessProfile
}

export const buildWeddingAttireReportPdfDoc = async (input: WeddingAttireReportInput): Promise<jsPDF> => {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const marginX = 12
  const contentWidth = pageWidth - marginX * 2

  const fromDate = input.fromDate?.trim() || ''
  const toDate = input.toDate?.trim() || ''

  const localNow = new Date()
  const todayIso = `${localNow.getFullYear()}-${String(localNow.getMonth() + 1).padStart(2, '0')}-${String(localNow.getDate()).padStart(2, '0')}`

  const findCustomer = (id: string) => input.customers.find((c) => c.id === id)
  const findAttire = (id?: string) => (id ? input.attireList.find((a) => a.id === id) : undefined)

  // Preload all unique attire thumbnails once
  const imageCache = new Map<string, LoadedPdfImage | null>()
  await Promise.all(
    input.attireList.map(async (att) => {
      if (att.imageUrl) {
        imageCache.set(att.id, await loadImageForPdf(att.imageUrl))
      }
    }),
  )

  interface ScheduleRow {
    eventDate: string
    poNumber: string
    customerName: string
    customerPhone: string
    location: string
    eventLabel: string
    role: string
    attireId?: string
    attireLabel: string
    statusLabel: string
  }

  const rows: ScheduleRow[] = []
  const sortedBookings = [...input.bookings]
    .filter((b) => (!fromDate || b.eventDate >= fromDate) && (!toDate || b.eventDate <= toDate))
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate))

  for (const booking of sortedBookings) {
    const customer = findCustomer(booking.customerId)
    const customerName = customer?.name || '-'
    const customerPhone = customer?.phone || ''
    const form = input.weddingForms.find((f) => f.bookingId === booking.id)
    const statusLabel =
      booking.status === 'Dibatalkan'
        ? 'Cancelled'
        : booking.eventDate < todayIso
          ? 'Completed'
          : booking.eventDate === todayIso
            ? 'In Use'
            : 'Booked'

    if (form?.events?.length) {
      let hasAssignedAttire = false
      for (const [i, ev] of form.events.entries()) {
        const eventTitle = `Session ${ev.number || i + 1}${ev.name ? ` · ${ev.name}` : ''}${ev.readyTime ? ` (${ev.readyTime})` : ''}`
        const pushRole = (attireId: string | undefined, role: 'Bride' | 'Groom') => {
          const att = findAttire(attireId)
          if (!att) return
          hasAssignedAttire = true
          rows.push({
            eventDate: booking.eventDate,
            poNumber: booking.poNumber,
            customerName,
            customerPhone,
            location: booking.location || '-',
            eventLabel: eventTitle,
            role,
            attireId: att.id,
            attireLabel: `${att.name}\n${att.code} · Size ${att.size}`,
            statusLabel,
          })
        }
        pushRole(ev.bride.attireId, 'Bride')
        pushRole(ev.groom.attireId, 'Groom')
      }
      if (!hasAssignedAttire) {
        rows.push({
          eventDate: booking.eventDate,
          poNumber: booking.poNumber,
          customerName,
          customerPhone,
          location: booking.location || '-',
          eventLabel: 'Fitting Saved',
          role: 'Unassigned',
          attireLabel: 'No wardrobe selected',
          statusLabel,
        })
      }
    } else {
      rows.push({
        eventDate: booking.eventDate,
        poNumber: booking.poNumber,
        customerName,
        customerPhone,
        location: booking.location || '-',
        eventLabel: 'PO Event',
        role: 'Fitting Pending',
        attireLabel: 'Fitting form not filled',
        statusLabel,
      })
    }
  }

  const periodLabel = fromDate || toDate
    ? `${fromDate ? formatDate(fromDate) : 'Start'} to ${toDate ? formatDate(toDate) : 'Latest'}`
    : 'All Scheduled Dates'

  let cursorY = drawEditorialBanner(doc, {
    marginX,
    docTitle: 'WARDROBE SCHEDULE REPORT',
    docSubtitle: 'WEDDING ATTIRE ALLOCATION & STOCK STATUS',
    rightMetaTop: periodLabel,
    rightMetaBottom: `${rows.length} schedule entries · Printed ${formatDate(todayIso)}`,
    businessProfile: input.businessProfile,
  })

  const bookedCount = input.attireList.filter((a) => input.effectiveStatus(a) === 'Booked').length
  const inUseCount = input.attireList.filter((a) => input.effectiveStatus(a) === 'Terpakai').length
  const availableCount = input.attireList.filter((a) => input.effectiveStatus(a) === 'Tersedia').length
  const laundryCount = input.attireList.filter((a) => input.effectiveStatus(a) === 'Laundry').length

  cursorY = drawEditorialKpiStrip(doc, cursorY, marginX, contentWidth, [
    { label: 'Total Wardrobe Pieces', value: `${input.attireList.length} Attire`, accent: 'espresso' },
    { label: 'Available Today', value: `${availableCount} Pieces`, accent: 'success' },
    { label: 'Booked (Upcoming)', value: `${bookedCount} Pieces`, accent: 'info' },
    { label: 'In Use (Event Day)', value: `${inUseCount} Pieces`, accent: 'warning' },
    { label: 'In Laundry', value: `${laundryCount} Pieces`, accent: 'danger' },
  ])

  const tableBody = rows.length
    ? rows.map((row, idx) => [
        String(idx + 1),
        '',
        formatDate(row.eventDate),
        row.poNumber,
        row.customerPhone ? `${row.customerName}\n${row.customerPhone}` : row.customerName,
        row.location,
        row.attireLabel,
        `${row.role}\n${row.eventLabel}`,
        row.statusLabel,
      ])
    : [['-', '', '-', '-', 'No wardrobe schedule entries found for the selected date range.', '-', '-', '-', '-']]

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX, bottom: 16 },
    tableWidth: contentWidth,
    head: [['No.', 'Photo', 'Event Date', 'PO No.', 'Customer', 'Venue', 'Selected Attire', 'Role & Session', 'Status']],
    body: tableBody,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.2,
      minCellHeight: rows.length ? 15 : 10,
      textColor: PDF_PALETTE.ink,
      lineColor: PDF_PALETTE.border,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: PDF_PALETTE.espressoSoft,
      textColor: PDF_PALETTE.cream,
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [251, 249, 245],
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 16, halign: 'center' },
      2: { cellWidth: 23 },
      3: { cellWidth: 26, fontStyle: 'bold' },
      4: { cellWidth: 37 },
      5: { cellWidth: 42 },
      6: { cellWidth: 50, fontStyle: 'bold' },
      7: { cellWidth: 44 },
      8: { cellWidth: 26, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (hookData) => {
      if (hookData.section !== 'body' || hookData.column.index !== 8) return
      const val = String(hookData.cell.raw ?? '')
      if (val === 'Booked') {
        hookData.cell.styles.fillColor = PDF_PALETTE.infoBg
        hookData.cell.styles.textColor = PDF_PALETTE.infoFg
      } else if (val === 'In Use') {
        hookData.cell.styles.fillColor = PDF_PALETTE.warningBg
        hookData.cell.styles.textColor = PDF_PALETTE.warningFg
      } else if (val === 'Completed') {
        hookData.cell.styles.fillColor = PDF_PALETTE.successBg
        hookData.cell.styles.textColor = PDF_PALETTE.successFg
      } else if (val.includes('Cancel') || val.includes('Laundry')) {
        hookData.cell.styles.fillColor = PDF_PALETTE.dangerBg
        hookData.cell.styles.textColor = PDF_PALETTE.dangerFg
      }
    },
    didDrawCell: (hookData) => {
      if (hookData.section !== 'body' || hookData.column.index !== 1) return
      const row = rows[hookData.row.index]
      if (!row?.attireId) return
      const img = imageCache.get(row.attireId)
      if (!img) return
      const box = Math.min(hookData.cell.width - 3, hookData.cell.height - 2.4, 12.5)
      const x = hookData.cell.x + (hookData.cell.width - box) / 2
      const y = hookData.cell.y + (hookData.cell.height - box) / 2
      try {
        doc.addImage(img.dataUrl, img.format, x, y, box, box)
      } catch {
        // Ignore broken image frames
      }
    },
  })

  // Section 2: Current Wardrobe Inventory Status with Photos
  let nextY = getAutoTableFinalY(doc, cursorY) + 10
  if (nextY > pageHeight - 50) {
    doc.addPage()
    nextY = 16
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.setTextColor(...PDF_PALETTE.ink)
  doc.text('Current Wardrobe Inventory & Upcoming Reservations', marginX, nextY)

  const summaryRows = input.attireList.map((att, idx) => {
    const activeSchedules = input.attireSchedule(att.id)
    const nextSchedule = activeSchedules[0]
    return [
      String(idx + 1),
      '',
      att.code,
      att.name,
      att.category,
      att.size,
      displayAttireStatus(input.effectiveStatus(att)),
      nextSchedule
        ? `${activeSchedules.length} active reservation(s) · Next: ${formatDate(nextSchedule.eventDate)} (${nextSchedule.customerName})`
        : 'No upcoming bookings',
    ]
  })

  autoTable(doc, {
    startY: nextY + 3,
    margin: { left: marginX, right: marginX, bottom: 16 },
    tableWidth: contentWidth,
    head: [['No.', 'Photo', 'Code', 'Attire Name', 'Category', 'Size', 'Status Today', 'Reservation Summary']],
    body: summaryRows.length ? summaryRows : [['-', '', '-', 'No wardrobe attire items yet', '-', '-', '-', '-']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.2,
      minCellHeight: input.attireList.length ? 15 : 10,
      textColor: PDF_PALETTE.ink,
      lineColor: PDF_PALETTE.border,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: PDF_PALETTE.espressoSoft,
      textColor: PDF_PALETTE.cream,
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [251, 249, 245],
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 16, halign: 'center' },
      2: { cellWidth: 23, fontStyle: 'bold' },
      3: { cellWidth: 54, fontStyle: 'bold' },
      4: { cellWidth: 22, halign: 'center' },
      5: { cellWidth: 18, halign: 'center' },
      6: { cellWidth: 28, halign: 'center', fontStyle: 'bold' },
      7: { cellWidth: contentWidth - 170 },
    },
    didParseCell: (hookData) => {
      if (hookData.section !== 'body' || hookData.column.index !== 6) return
      const val = String(hookData.cell.raw ?? '')
      if (val === 'Available') {
        hookData.cell.styles.fillColor = PDF_PALETTE.successBg
        hookData.cell.styles.textColor = PDF_PALETTE.successFg
      } else if (val === 'Booked') {
        hookData.cell.styles.fillColor = PDF_PALETTE.infoBg
        hookData.cell.styles.textColor = PDF_PALETTE.infoFg
      } else if (val === 'In Use') {
        hookData.cell.styles.fillColor = PDF_PALETTE.warningBg
        hookData.cell.styles.textColor = PDF_PALETTE.warningFg
      } else if (val === 'Laundry') {
        hookData.cell.styles.fillColor = PDF_PALETTE.dangerBg
        hookData.cell.styles.textColor = PDF_PALETTE.dangerFg
      }
    },
    didDrawCell: (hookData) => {
      if (hookData.section !== 'body' || hookData.column.index !== 1) return
      const att = input.attireList[hookData.row.index]
      if (!att) return
      const img = imageCache.get(att.id)
      if (!img) return
      const box = Math.min(hookData.cell.width - 3, hookData.cell.height - 2.4, 12.5)
      const x = hookData.cell.x + (hookData.cell.width - box) / 2
      const y = hookData.cell.y + (hookData.cell.height - box) / 2
      try {
        doc.addImage(img.dataUrl, img.format, x, y, box, box)
      } catch {
        // Ignore broken image frames
      }
    },
  })

  drawEditorialFooter(doc, {
    marginX,
    showPageNumbers: true,
    framed: true,
  })

  return doc
}

export const downloadWeddingAttireReportPdf = async (input: WeddingAttireReportInput) => {
  const doc = await buildWeddingAttireReportPdfDoc(input)
  const slug = input.fromDate || input.toDate ? `${input.fromDate || 'start'}-to-${input.toDate || 'end'}` : 'all'
  doc.save(`Wardrobe-Schedule-Report-${slug}.pdf`)
}
