import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import ExcelJS from "exceljs";
import { StoreService } from "../src/database/store.service";
import {workbookFields, workbookRowId} from "../src/modules/reportes/workbook-fields";
import type { RouteWorkbookRow } from "../src/domain/types";

async function readRows(file:string, tipo:RouteWorkbookRow["tipo"], sheetName:string, headerRow:number) {
  const data = await readFile(file);
  const hash = createHash("sha256").update(data).digest("hex");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(data);
  const sheet = workbook.getWorksheet(sheetName);
  if (!sheet) throw Error("Falta la hoja " + sheetName);
  const headers = sheet.getRow(headerRow);
  if (headers.getCell(1).text.trim() !== "FECHA") throw Error("Encabezado inesperado: "+sheetName);
  const rows:RouteWorkbookRow[]=[];
  sheet.eachRow((row,n)=>{
    if (n<=headerRow || !(row.getCell(1).value instanceof Date)) return;
    const original:Record<string,string|number|null>={};
    headers.eachCell((header,i)=>{
      const cell=row.getCell(i);
      const raw=cell.value;
      const value=raw && typeof raw==="object" && ("formula" in raw || "sharedFormula" in raw) ? raw.result : raw;
      original[header.text]=value instanceof Date ? value.toISOString() :
        typeof value==="number" && /^0{2,}$/.test(cell.numFmt) ? String(value).padStart(cell.numFmt.length,"0") :
        typeof value==="number" || typeof value==="string" ? value : null;
    });
    rows.push({id:workbookRowId(hash,sheetName,n),tipo,rowNumber:n,fields:workbookFields(tipo,original),overrides:{}});
  });
  return rows;
}
async function main(){
  const [ipiales,peru]=process.argv.slice(2);
  if(!ipiales||!peru) throw Error("Indica Ipiales.xlsx y Perú.xlsx.");
  const rows=[...await readRows(ipiales,"IPIALES","IPIALES",3),...await readRows(peru,"PERU","Hoja1",1)];
  const store=new StoreService();
  try {
    await store.onModuleInit();
    const added=await store.repository.mutate(state=>{
      const existing=new Set(state.routeWorkbookRows.map(row=>row.id));
      const fresh=rows.filter(row=>!existing.has(row.id));
      state.routeWorkbookRows.push(...fresh);return fresh.length;
    });
    console.log(JSON.stringify({leidas:rows.length,nuevas:added}));
  }finally{await store.onModuleDestroy();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
