import * as XLSX from 'xlsx';

/** Builds the workbook bytes: one sheet per person. Column widths keep week cells readable in Sheets and Excel. */
export function workbookBytes(sheets: { name: string; rows: (string | number)[][] }[]): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(s.rows);
    ws['!cols'] = [{ wch: 5 }, { wch: 42 }, { wch: 12 }, { wch: 10 }, { wch: 12 }, ...Array.from({ length: 8 }, () => ({ wch: 22 }))];
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  }
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}
