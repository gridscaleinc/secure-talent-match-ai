const JSZip = require("jszip");
const mammoth = require("mammoth");
const { DOMParser } = require("@xmldom/xmldom");

function xmlText(node) {
  return node ? [...node.childNodes].map((child) => child.nodeType === 3 ? child.nodeValue : xmlText(child)).join("") : "";
}

function xmlChildrenByName(node, localName) {
  return [...node.childNodes].filter((child) => child.nodeType === 1 && child.localName === localName);
}

function spreadsheetColumnIndex(cellRef) {
  const letters = String(cellRef || "").match(/^[A-Z]+/i)?.[0] || "";
  return [...letters.toUpperCase()].reduce((total, letter) => total * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

async function extractXlsxText(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const parser = new DOMParser();
  const sharedStringsFile = zip.file("xl/sharedStrings.xml");
  const sharedStrings = [];
  if (sharedStringsFile) {
    const sharedXml = parser.parseFromString(await sharedStringsFile.async("text"), "application/xml");
    for (const item of [...sharedXml.getElementsByTagName("si")]) sharedStrings.push(xmlText(item));
  }
  const worksheetPath = zip.file("xl/worksheets/sheet1.xml")
    ? "xl/worksheets/sheet1.xml"
    : Object.keys(zip.files).find((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name));
  if (!worksheetPath) return "";
  const sheetXml = parser.parseFromString(await zip.file(worksheetPath).async("text"), "application/xml");
  return [...sheetXml.getElementsByTagName("row")].map((row) => {
    const values = [];
    for (const cell of xmlChildrenByName(row, "c")) {
      const columnIndex = spreadsheetColumnIndex(cell.getAttribute("r"));
      const type = cell.getAttribute("t");
      const valueNode = xmlChildrenByName(cell, "v")[0];
      const inlineNode = xmlChildrenByName(cell, "is")[0];
      const rawValue = type === "inlineStr" ? xmlText(inlineNode) : xmlText(valueNode);
      values[columnIndex < 0 ? values.length : columnIndex] = type === "s" ? sharedStrings[Number(rawValue)] || "" : rawValue;
    }
    return values.filter(Boolean).join(" ");
  }).filter(Boolean).join("\n");
}

async function parseResumeFile({ fileName, buffer }) {
  const data = Buffer.from(buffer);
  if (/\.(txt|md|csv|json)$/i.test(fileName)) {
    return { ok: true, fileName, text: data.toString("utf8"), parser: "text" };
  }
  if (/\.docx$/i.test(fileName)) {
    const result = await mammoth.extractRawText({ buffer: data });
    return { ok: true, fileName, text: result.value || "", parser: "mammoth-docx" };
  }
  if (/\.xlsx$/i.test(fileName)) {
    return { ok: true, fileName, text: await extractXlsxText(data), parser: "xlsx-xml" };
  }
  return { ok: false, fileName, text: "", parser: "unsupported", message: "対応形式は txt, md, csv, json, docx, xlsx です。" };
}

module.exports = {
  parseResumeFile,
};
