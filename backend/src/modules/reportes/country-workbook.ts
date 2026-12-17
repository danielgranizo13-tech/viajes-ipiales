import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { DOMParser, XMLSerializer, type Element } from "@xmldom/xmldom";
import JSZip from "jszip";
import { workbookLayout, type RouteReportFields, type RouteReportKind } from "@transporte/shared/route-report";
import type { AppState } from "../../domain/types";
import { workbookRowId } from "./workbook-fields";

export const countryLayouts = {
  IPIALES: {
    file: "Ipiales.xlsx", sheet: "IPIALES", header: 3, last: "U", originalRows: 661,
    hash: "e6b1334b3da64e8062d9fdd28c863108477d934781aee566ec79d1cbb2eb6daa",
    ...workbookLayout.IPIALES,
  },
  PERU: {
    file: "Perú.xlsx", sheet: "Hoja1", header: 1, last: "J", originalRows: 532,
    hash: "655c087ea6f06a85bb372058de928f13b34982358c0d71415c12746e0e7bc9be",
    ...workbookLayout.PERU,
  },
};

type ExportRow = { id: string; fields: RouteReportFields };
const xml = new XMLSerializer();
const parseXml = (data: string) => new DOMParser().parseFromString(data, "application/xml");
const spreadsheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
function putValue(cell: Element, key: string, fields: RouteReportFields, number: number, kind: RouteReportKind) {
  const doc = cell.ownerDocument!;
  while (cell.firstChild) cell.removeChild(cell.firstChild);
  cell.removeAttribute("t");
  let value = fields[key];
  if (value === "" || value == null) return;
  if (key === "fecha") value = Date.parse(String(value) + "T00:00:00Z") / 86400000 + 25569;
  if (kind === "IPIALES" && (key === "cxcTci" || key === "mes" && Number(value) === Number(String(fields.fecha).slice(5,7)))) {
    const formula = doc.createElementNS(spreadsheet, "f");
    formula.textContent = key === "mes" ? `MONTH(A${number})` : `J${number}+K${number}+L${number}`;
    cell.appendChild(formula);
  }
  if (typeof value === "number") {
    const v = doc.createElementNS(spreadsheet, "v"); v.textContent = String(value); cell.appendChild(v);
  } else {
    cell.setAttribute("t", "inlineStr");
    const is = doc.createElementNS(spreadsheet, "is"), t = doc.createElementNS(spreadsheet, "t");
    t.textContent = value; is.appendChild(t); cell.appendChild(is);
  }
}

/** Use private sample workbooks only for the dataset imported from their exact contents. */
export async function originalCountryWorkbook(state: AppState, kind: RouteReportKind, rows: ExportRow[]) {
  const layout = countryLayouts[kind];
  const originals = new Map(state.routeWorkbookRows.filter(r => r.tipo === kind && r.id === workbookRowId(layout.hash, layout.sheet, r.rowNumber)).map(r => [r.id,r]));
  if (originals.size !== layout.originalRows) return null;
  const batches = new Map(state.importBatches.map(b => [b.id,b]));
  const linked = new Map<string,string>();
  for (const r of state.importRecords) {
    const b = batches.get(r.batchId);
    if (b) linked.set(r.tripId, workbookRowId(b.sha256,b.sheetName,r.rowNumber));
  }
  const byNumber = new Map<number, ExportRow>();
  const additions: ExportRow[] = [];
  for (const row of rows) {
    const original = originals.get(linked.get(row.id) ?? row.id);
    if (original) byNumber.set(original.rowNumber,row);
    else additions.push(row);
  }
  if (byNumber.size !== originals.size) return null;
  let buffer: Buffer;
  try {
    buffer = await readFile(resolve(process.env.APP_DATA_DIR || resolve(__dirname, "../../../data"), "plantillas", layout.file));
  } catch (cause) { if ((cause as NodeJS.ErrnoException).code === "ENOENT") return null; throw cause; }
  if (createHash("sha256").update(buffer).digest("hex") !== layout.hash) return null;
  const zip = await JSZip.loadAsync(buffer);
  const getXml = async (path: string) => parseXml(await zip.file(path)!.async("string"));
  const put = (path: string, doc: ReturnType<typeof parseXml>) => zip.file(path, xml.serializeToString(doc));
  const path = "xl/worksheets/sheet3.xml";
  const doc = await getXml(path);
  const data = doc.getElementsByTagName("sheetData")[0];
  const originalData = Array.from(data.getElementsByTagName("row"));
  const pattern = originalData.find(r => Number(r.getAttribute("r")) === layout.header + 1)!;
  const style = new Map(Array.from(pattern.getElementsByTagName("c")).map(c => [c.getAttribute("r")!.replace(/\d/g,""), c.getAttribute("s")]));
  let last = layout.header;
  function updateRow(row: Element, n: number, fields: RouteReportFields, base?: RouteReportFields) {
    const cells = new Map(Array.from(row.getElementsByTagName("c")).map(c => [c.getAttribute("r")!.replace(/\d/g,""), c]));
    layout.keys.forEach((key, i) => {
      if (base && fields[key] === base[key]) return;
      const col = String.fromCharCode(65 + i);
      let cell = cells.get(col);
      if (!cell) {
        cell = doc.createElementNS(spreadsheet,"c"); cell.setAttribute("r",col+n);
        const s = style.get(col); if (s) cell.setAttribute("s",s);
        row.insertBefore(cell, Array.from(row.getElementsByTagName("c")).find(c => c.getAttribute("r")!.replace(/\d/g,"") > col) ?? null);
      }
      putValue(cell, key, fields, n, kind);
    });
  }
  for (const row of originalData) {
    const n = Number(row.getAttribute("r"));
    row.removeAttribute("hidden");
    if (n <= layout.header) continue;
    const record = byNumber.get(n);
    if (!record) { data.removeChild(row); continue; }
    last = Math.max(last,n);
    updateRow(row,n,record.fields,originals.get(workbookRowId(layout.hash,layout.sheet,n))!.fields);
  }
  for (const record of additions) {
    const row = doc.createElementNS(spreadsheet,"row"); row.setAttribute("r",String(++last));
    data.appendChild(row); updateRow(row,last,record.fields);
  }
  const ref = `A${layout.header}:${layout.last}${last}`;
  const filter = doc.getElementsByTagName("autoFilter")[0];
  filter.setAttribute("ref",ref); while(filter.firstChild) filter.removeChild(filter.firstChild);
  doc.getElementsByTagName("sheetPr")[0]?.removeAttribute("filterMode");
  doc.getElementsByTagName("dimension")[0].setAttribute("ref",`A1:${layout.last}${last}`);
  const view = doc.getElementsByTagName("sheetView")[0]; view.setAttribute("topLeftCell","A1");view.setAttribute("tabSelected","1");
  for(const sel of Array.from(view.getElementsByTagName("selection"))) {sel.setAttribute("activeCell","A1");sel.setAttribute("sqref","A1");}
  if(kind === "IPIALES") for(const c of Array.from(originalData[0].getElementsByTagName("c"))) {
    if(["V1","W1"].includes(c.getAttribute("r")!)) c.parentNode?.removeChild(c);
  }
  put(path,doc);
  for (const auxiliary of ["xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml"]) {
    const aux = await getXml(auxiliary);
    aux.getElementsByTagName("sheetView")[0]?.removeAttribute("tabSelected");
    if (kind === "PERU" && auxiliary.endsWith("sheet1.xml")) {
      // The source contains two adjacent alliance rosters. This download is Peru only.
      for (const cell of Array.from(aux.getElementsByTagName("c"))) {
        if (!/^[A-E]\d+$/.test(cell.getAttribute("r")!)) cell.parentNode?.removeChild(cell);
      }
      const merges = aux.getElementsByTagName("mergeCells")[0];
      for (const merge of Array.from(merges.getElementsByTagName("mergeCell"))) {
        if (!/^[A-E]\d+:[A-E]\d+$/.test(merge.getAttribute("ref")!)) merges.removeChild(merge);
      }
      merges.setAttribute("count", String(merges.getElementsByTagName("mergeCell").length));
      for (const sort of Array.from(aux.getElementsByTagName("sortState"))) sort.parentNode?.removeChild(sort);
    }
    put(auxiliary,aux);
  }
  const workbook = await getXml("xl/workbook.xml");
  workbook.getElementsByTagName("workbookView")[0]?.setAttribute("activeTab","2");
  workbook.getElementsByTagName("calcPr")[0]?.setAttribute("fullCalcOnLoad","1");
  for(const name of Array.from(workbook.getElementsByTagName("definedName"))) {
    if(name.getAttribute("name")==="_xlnm._FilterDatabase") name.textContent = layout.sheet+"!$A$"+layout.header+":$"+layout.last+"$"+last;
  }
  put("xl/workbook.xml",workbook);
  const cachePath="xl/pivotCache/pivotCacheDefinition1.xml", cache=await getXml(cachePath);
  cache.documentElement!.setAttribute("refreshOnLoad","1");
  cache.getElementsByTagName("worksheetSource")[0].setAttribute("ref",ref); put(cachePath,cache);
  // Excel rebuilds the dependency chain after edited and appended rows.
  zip.remove("xl/calcChain.xml");
  for (const [part,tag,attr] of [["xl/_rels/workbook.xml.rels","Relationship","Target"],["[Content_Types].xml","Override","PartName"]]) {
    const partDoc=await getXml(part);
    for (const e of Array.from(partDoc.getElementsByTagName(tag))) if(e.getAttribute(attr)?.endsWith("calcChain.xml")) e.parentNode?.removeChild(e);
    put(part,partDoc);
  }
  return zip.generateAsync({type:"nodebuffer",compression:"DEFLATE"});
}
