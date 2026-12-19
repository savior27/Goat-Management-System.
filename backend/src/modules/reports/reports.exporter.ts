import { deflateRawSync } from 'node:zlib';
import type { ReportsOverviewDto } from './reports.calculator.js';
import type { ReportKey } from './reports.schema.js';

interface ExportTableSection {
  key: Exclude<ReportKey, 'all'>;
  sheetName: string;
  title: string;
  subtitle: string;
  headers: string[];
  rows: Array<Array<string | number | null>>;
}

function fmtNum(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined) return 'Unknown';
  return v.toFixed(digits);
}

export function buildReportSections(
  overview: ReportsOverviewDto,
  reportKey: ReportKey = 'all'
): ExportTableSection[] {
  const { reports, currency } = overview;
  const allSections: ExportTableSection[] = [
    {
      key: 'totalHerdPopulation',
      sheetName: '01_Total_Herd',
      title: '1. Total Herd Population',
      subtitle: `Active On-Farm: ${reports.totalHerdPopulation.activeOnFarmTotal} | Off-Farm: ${reports.totalHerdPopulation.offFarmTotal} | Confirmed DOB: ${reports.totalHerdPopulation.certainty.confirmedDob}, Estimated DOB: ${reports.totalHerdPopulation.certainty.estimatedDob}, Unknown DOB: ${reports.totalHerdPopulation.certainty.unknownDob}`,
      headers: ['Goat Status', 'Count', 'Location Category', 'Notes'],
      rows: reports.totalHerdPopulation.byStatus.map((s) => [
        s.status,
        s.count,
        s.isOnFarm ? 'Active On-Farm' : 'Off-Farm Historical',
        s.isOnFarm ? 'Included in living herd count' : 'Preserved history',
      ]),
    },
    {
      key: 'populationBySex',
      sheetName: '02_By_Sex',
      title: '2. Goat Population by Sex',
      subtitle: `Confirmed Sex: ${reports.populationBySex.confirmedSexTotal} | Unknown Sex: ${reports.populationBySex.unknownSexTotal}`,
      headers: ['Sex', 'Active Count', 'Share (%)', 'Historical Total', 'Certainty'],
      rows: reports.populationBySex.rows.map((r) => [
        r.sex,
        r.activeCount,
        r.sharePct,
        r.historicalTotalCount,
        r.certainty,
      ]),
    },
    {
      key: 'populationByAge',
      sheetName: '03_By_Age',
      title: '3. Goat Population by Age (Confirmed vs Estimated vs Unknown DOB)',
      subtitle: `Active Herd: ${reports.populationByAge.activeTotal} | Confirmed DOB: ${reports.populationByAge.confirmedDobCount} | Estimated DOB: ${reports.populationByAge.estimatedDobCount} | Unknown DOB: ${reports.populationByAge.unknownDobCount}`,
      headers: [
        'Age Bracket',
        'Active Goats',
        'Share (%)',
        'Confirmed DOB',
        'Estimated DOB',
        'Unknown DOB',
      ],
      rows: reports.populationByAge.rows.map((r) => [
        r.bracket,
        r.activeCount,
        r.sharePct,
        r.confirmedDobCount,
        r.estimatedDobCount,
        r.unknownDobCount,
      ]),
    },
    {
      key: 'birthHistory',
      sheetName: '04_Birth_History',
      title: '4. Birth History',
      subtitle: `Kiddings: ${reports.birthHistory.totalKiddings} | Total Kids: ${reports.birthHistory.totalKidsBorn} (Live: ${reports.birthHistory.liveKidsCount}, Stillborn: ${reports.birthHistory.stillbornCount}) | Known Birth Time: ${reports.birthHistory.confirmedBirthTimeCount}, Unknown Time: ${reports.birthHistory.unknownBirthTimeCount}`,
      headers: [
        'Kidding Date',
        'Birth Time',
        'Mother',
        'Sire',
        'Birth Type',
        'Delivery',
        'Total / Live / Stillborn',
        'Certainty',
      ],
      rows: reports.birthHistory.rows.map((r) => [
        r.kiddingDate,
        r.birthTime ?? 'Unknown',
        r.motherTagNumber,
        r.fatherTagNumber ?? 'Unknown / External',
        r.birthType,
        r.deliveryType,
        `${r.totalKidsBorn} / ${r.liveKidsCount} / ${r.stillbornCount}`,
        r.certaintyLabel,
      ]),
    },
    {
      key: 'deathHistory',
      sheetName: '05_Death_History',
      title: '5. Death History',
      subtitle: `Deaths: ${reports.deathHistory.totalDeaths} | Necropsy-Confirmed: ${reports.deathHistory.necropsyConfirmedCount} | Unknown Cause: ${reports.deathHistory.unknownCauseCount} | Estimated Loss: ${fmtNum(reports.deathHistory.totalEstimatedLossEtb)} ${currency}`,
      headers: [
        'Death Date',
        'Goat',
        'Cause Category',
        'Cause Detail',
        'Necropsy',
        `Est. Loss (${currency})`,
        'Certainty',
      ],
      rows: reports.deathHistory.rows.map((r) => [
        r.deathDate,
        r.tagNumber,
        r.causeCategory,
        r.causeDetail ?? 'Not recorded',
        r.necropsyPerformed ? 'Yes' : 'No',
        r.estimatedLossEtb !== null ? r.estimatedLossEtb : 'Unknown',
        r.certaintyLabel,
      ]),
    },
    {
      key: 'pregnancyHistory',
      sheetName: '06_Pregnancy_Hist',
      title: '6. Pregnancy History',
      subtitle: `Checks: ${reports.pregnancyHistory.totalChecks} | Confirmed: ${reports.pregnancyHistory.confirmedCount} | Suspected/Estimated: ${reports.pregnancyHistory.suspectedOrEstimatedCount} | Unknown Method: ${reports.pregnancyHistory.unknownMethodCount}`,
      headers: [
        'Check Date',
        'Doe',
        'Status',
        'Method',
        'Expected Due',
        'Est. Fetus',
        'Certainty',
      ],
      rows: reports.pregnancyHistory.rows.map((r) => [
        r.checkDate,
        r.tagNumber,
        r.status,
        r.confirmationMethod,
        r.expectedKiddingDate ?? 'Unknown',
        r.estimatedFetusCount !== null ? r.estimatedFetusCount : 'Unknown',
        r.certaintyLabel,
      ]),
    },
    {
      key: 'pregnancyLosses',
      sheetName: '07_Preg_Losses',
      title: '7. Pregnancy Losses',
      subtitle: `Total Loss Events: ${reports.pregnancyLosses.totalLossEvents} | Miscarriages: ${reports.pregnancyLosses.miscarriagesCount} | Stillbirths: ${reports.pregnancyLosses.stillbirthsCount} | Neonatal Deaths: ${reports.pregnancyLosses.neonatalDeathsCount}`,
      headers: ['Event Date', 'Loss Type', 'Doe', 'Lost Count', 'Cause / Notes', 'Certainty'],
      rows: reports.pregnancyLosses.rows.map((r) => [
        r.eventDate,
        r.lossType,
        r.tagNumber,
        r.kidsLostCount,
        r.notes ?? 'Unspecified',
        r.certaintyLabel,
      ]),
    },
    {
      key: 'motherReproductivePerformance',
      sheetName: '08_Mother_Perf',
      title: '8. Mother Reproductive Performance',
      subtitle: `Mothers Evaluated: ${reports.motherReproductivePerformance.mothersEvaluatedCount} | Avg Live Kids/Birth: ${reports.motherReproductivePerformance.averageLiveKidsPerBirth} | Live Rate: ${reports.motherReproductivePerformance.overallBirthSuccessRatePct}%`,
      headers: [
        'Doe',
        'Status',
        'Age Certainty',
        'Pregnancies',
        'Births',
        'Kids Born',
        'Live / Surviving',
        'Avg Litter',
        'Live Rate (%)',
      ],
      rows: reports.motherReproductivePerformance.rows.map((r) => [
        r.tagNumber,
        r.status,
        r.ageCertainty,
        r.totalPregnancies,
        r.totalBirths,
        r.totalKidsBorn,
        `${r.liveKidsBorn} / ${r.survivingKids}`,
        r.avgLitterSize,
        r.liveRatePct !== null ? r.liveRatePct : 'N/A',
      ]),
    },
    {
      key: 'kidSurvivalRate',
      sheetName: '09_Kid_Survival',
      title: '9. Kid Survival Rate',
      subtitle: `Kids Born: ${reports.kidSurvivalRate.totalKidsBorn} | Birth Survival: ${reports.kidSurvivalRate.birthSurvivalRatePct}% | Confirmed Overall Survival: ${reports.kidSurvivalRate.overallConfirmedSurvivalRatePct}% | Unlinked Field Records: ${reports.kidSurvivalRate.unlinkedOutcomeCount}`,
      headers: [
        'Kidding Date',
        'Mother',
        'Kid Tag',
        'Sex',
        'Birth Weight (kg)',
        'Birth Status',
        'Current Outcome',
        'Certainty',
      ],
      rows: reports.kidSurvivalRate.rows.map((r) => [
        r.kiddingDate,
        r.motherTagNumber,
        r.kidTagNumber,
        r.sex,
        r.birthWeightKg !== null ? r.birthWeightKg : 'Unknown',
        r.birthStatus,
        r.currentOutcome,
        r.certaintyLabel,
      ]),
    },
    {
      key: 'vaccinationHistory',
      sheetName: '10_Vaccinations',
      title: '10. Vaccination History',
      subtitle: `Doses: ${reports.vaccinationHistory.totalDoses} | Goats Vaccinated: ${reports.vaccinationHistory.uniqueGoatsVaccinated} | Protocol-Scheduled: ${reports.vaccinationHistory.protocolScheduledCount} | Manual: ${reports.vaccinationHistory.unscheduledOrManualCount}`,
      headers: [
        'Date',
        'Goat',
        'Vaccine',
        'Disease Target',
        'Batch #',
        'Next Due',
        `Cost (${currency})`,
        'Certainty',
      ],
      rows: reports.vaccinationHistory.rows.map((r) => [
        r.administeredDate,
        r.tagNumber,
        r.vaccineName,
        r.diseaseTarget,
        r.batchNumber ?? 'Unknown',
        r.nextDueDate ?? 'Not scheduled',
        r.costEtb !== null ? r.costEtb : 'Unpriced',
        r.scheduleCertainty,
      ]),
    },
    {
      key: 'diseaseHistory',
      sheetName: '11_Diseases',
      title: '11. Disease History',
      subtitle: `Total Cases: ${reports.diseaseHistory.totalCases} | Vet-Confirmed: ${reports.diseaseHistory.vetConfirmedDiagnosisCount} | Presumptive/Unconfirmed: ${reports.diseaseHistory.presumptiveOrUndiagnosedCount}`,
      headers: [
        'Date',
        'Goat',
        'Diagnosis',
        'Symptoms',
        'Severity',
        'Status',
        'Quarantine',
        'Certainty',
      ],
      rows: reports.diseaseHistory.rows.map((r) => [
        r.recordedAt,
        r.tagNumber,
        r.diagnosis ?? 'Undiagnosed',
        r.symptomSummary,
        r.severity,
        r.status,
        r.quarantineRequired ? 'Yes' : 'No',
        r.certaintyLabel,
      ]),
    },
    {
      key: 'weightDevelopment',
      sheetName: '12_Weight_Dev',
      title: '12. Weight Development',
      subtitle: `Measurements: ${reports.weightDevelopment.totalMeasurements} | Scale/Tape Measured: ${reports.weightDevelopment.measuredScaleOrTapeCount} | Visual Estimates: ${reports.weightDevelopment.estimatedMethodCount} | Avg ADG: ${reports.weightDevelopment.averageDailyGainGrams ?? 'N/A'} g/d`,
      headers: [
        'Goat',
        'Initial (kg)',
        'Latest (kg)',
        'Gain (kg)',
        'ADG (g/d)',
        'Records',
        'Trend',
        'Certainty',
      ],
      rows: reports.weightDevelopment.individualRows.map((r) => [
        r.tagNumber,
        r.initialWeightKg !== null ? r.initialWeightKg : 'Unknown',
        r.latestWeightKg !== null ? r.latestWeightKg : 'Unknown',
        r.totalGainKg !== null ? r.totalGainKg : 'N/A',
        r.overallAdgGramsPerDay !== null ? r.overallAdgGramsPerDay : 'N/A',
        r.measurementCount,
        r.trend,
        r.certaintyLabel,
      ]),
    },
    {
      key: 'feedingExpenses',
      sheetName: '13_Feeding_Exp',
      title: '13. Feeding Expenses',
      subtitle: `Logs: ${reports.feedingExpenses.totalFeedingLogs} (Priced: ${reports.feedingExpenses.logsWithRecordedCost}, Unpriced: ${reports.feedingExpenses.unpricedLogsCount}) | Log Cost: ${fmtNum(reports.feedingExpenses.totalFeedingLogCostEtb)} ${currency} | Standalone Feed Tx: ${fmtNum(reports.feedingExpenses.standaloneFeedTransactionsEtb)} ${currency}`,
      headers: [
        'Date',
        'Feed / Water Type',
        'Quantity',
        'Unit',
        'Recipient',
        `Recorded Cost (${currency})`,
        'Certainty',
      ],
      rows: reports.feedingExpenses.rows.map((r) => [
        r.feedingDate,
        r.feedType,
        r.quantity,
        r.unit,
        r.targetLabel,
        r.recordedCostEtb !== null ? r.recordedCostEtb : 'Unpriced (0)',
        r.costCertainty,
      ]),
    },
  ];

  if (reports.monthlyExpenses) {
    allSections.push({
      key: 'monthlyExpenses',
      sheetName: '14_Monthly_Exp',
      title: '14. Monthly Expenses',
      subtitle: `Operating Cash Expenses: ${fmtNum(reports.monthlyExpenses.totalCashExpensesEtb)} ${currency} | Capital Investments: ${fmtNum(reports.monthlyExpenses.totalInvestmentsEtb)} ${currency}`,
      headers: [
        'Month',
        `Cash Expenses (${currency})`,
        `Capital Investments (${currency})`,
        `Total Outflows (${currency})`,
        'Transactions',
      ],
      rows: reports.monthlyExpenses.byMonth.map((m) => [
        m.month,
        m.cashExpensesEtb,
        m.investmentsEtb,
        m.totalOutflowsEtb,
        m.transactionCount,
      ]),
    });
  }

  if (reports.annualFinancialPerformance) {
    allSections.push({
      key: 'annualFinancialPerformance',
      sheetName: '15_Annual_Finance',
      title: '15. Annual Financial Performance',
      subtitle: `Total Income: ${fmtNum(reports.annualFinancialPerformance.totalIncomeEtb)} ${currency} | Operating P&L: ${fmtNum(reports.annualFinancialPerformance.operatingProfitLossEtb)} ${currency} (${reports.annualFinancialPerformance.operatingStatus})`,
      headers: [
        'Year',
        `Income (${currency})`,
        `Cash Expenses (${currency})`,
        `Investments (${currency})`,
        `Operating P&L (${currency})`,
        `Net Cash Flow (${currency})`,
        'Transactions',
      ],
      rows: reports.annualFinancialPerformance.years.map((y) => [
        y.year,
        y.incomeEtb,
        y.cashExpensesEtb,
        y.investmentsEtb,
        y.operatingProfitLossEtb,
        y.netCashFlowEtb,
        y.transactionCount,
      ]),
    });
  }

  if (reportKey === 'all') return allSections;
  return allSections.filter((s) => s.key === reportKey);
}

/* ------------------------------------------------------------------ */
/* Genuine Multi-Sheet OOXML (.xlsx) Builder                           */
/* ------------------------------------------------------------------ */

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

function colLetters(colIdxZeroBased: number): string {
  let n = colIdxZeroBased + 1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function buildWorksheetXml(
  title: string,
  subtitle: string,
  headers: string[],
  rows: Array<Array<string | number | null>>
): string {
  const xmlRows: string[] = [];

  // Row 1: Title
  xmlRows.push(
    `<row r="1"><c r="A1" t="inlineStr" s="1"><is><t>${escapeXml(title)}</t></is></c></row>`
  );
  // Row 2: Subtitle
  xmlRows.push(
    `<row r="2"><c r="A2" t="inlineStr"><is><t>${escapeXml(subtitle)}</t></is></c></row>`
  );
  // Row 4: Table Headers
  const headerCells = headers
    .map(
      (h, idx) =>
        `<c r="${colLetters(idx)}4" t="inlineStr" s="1"><is><t>${escapeXml(h)}</t></is></c>`
    )
    .join('');
  xmlRows.push(`<row r="4">${headerCells}</row>`);

  // Rows 5+: Data
  const safeRows =
    rows.length > 0 ? rows : [['No matching records for selected filters']];

  safeRows.forEach((row, rIdx) => {
    const rowNum = rIdx + 5;
    const cells = row
      .map((val, cIdx) => {
        const ref = `${colLetters(cIdx)}${rowNum}`;
        if (typeof val === 'number' && Number.isFinite(val)) {
          return `<c r="${ref}"><v>${val}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(val ?? '')}</t></is></c>`;
      })
      .join('');
    xmlRows.push(`<row r="${rowNum}">${cells}</row>`);
  });

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${xmlRows.join('')}</sheetData>
</worksheet>`;
}

function createZipBuffer(
  entries: Array<{ name: string; content: string | Buffer }>
): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const rawBuf = Buffer.isBuffer(entry.content)
      ? entry.content
      : Buffer.from(entry.content, 'utf8');
    const compressed = deflateRawSync(rawBuf);
    const crc = crc32(rawBuf);

    // Local file header (30 bytes + name)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0, 6); // flags
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0x5421, 12); // mod date
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    // Central directory header (46 bytes + name)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x5421, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

export function buildXlsxWorkbookBuffer(
  overview: ReportsOverviewDto,
  reportKey: ReportKey = 'all'
): Buffer {
  const sections = buildReportSections(overview, reportKey);

  const summarySheet = {
    name: '00_Overview',
    xml: buildWorksheetXml(
      `${overview.farmName} - Analytics Export`,
      `As of ${overview.asOfDate} | Date Filter: ${overview.filters.startDate ?? 'All'} to ${overview.filters.endDate ?? 'Present'} | Goat Filter: ${overview.filters.goatLabel ?? 'All Goats'}`,
      ['Metric / Data Certainty Check', 'Value'],
      [
        ['Active On-Farm Goats', overview.dataQualityOverview.totalGoatsEvaluated],
        ['Confirmed Birth Dates', overview.dataQualityOverview.confirmedDobCount],
        ['Estimated Birth Dates', overview.dataQualityOverview.estimatedDobCount],
        ['Unknown Birth Dates', overview.dataQualityOverview.unknownDobCount],
        ['Unknown Sex Goats', overview.dataQualityOverview.unknownSexCount],
        ['Confirmed Pregnancies', overview.dataQualityOverview.confirmedPregnanciesCount],
        [
          'Suspected / Unconfirmed Pregnancies',
          overview.dataQualityOverview.suspectedOrUnconfirmedPregnanciesCount,
        ],
        [
          'Measured Weight Records (Scale/Tape)',
          overview.dataQualityOverview.measuredWeightRecordsCount,
        ],
        [
          'Estimated Weight Records',
          overview.dataQualityOverview.estimatedWeightRecordsCount,
        ],
      ]
    ),
  };

  const sheets = [
    summarySheet,
    ...sections.map((s) => ({
      name: s.sheetName.slice(0, 31).replace(/[\\/*?:\[\]]/g, '_'),
      xml: buildWorksheetXml(s.title, s.subtitle, s.headers, s.rows),
    })),
  ];

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheets
    .map(
      (_s, idx) =>
        `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('\n  ')}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${sheets
      .map(
        (s, idx) =>
          `<sheet name="${escapeXml(s.name)}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`
      )
      .join('\n    ')}
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheets
    .map(
      (_s, idx) =>
        `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`
    )
    .join('\n  ')}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF1B4332"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEEF7F0"/></patternFill></fill>
  </fills>
  <borders count="1">
    <border><left/><right/><top/><bottom/><diagonal/></border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`;

  const zipEntries: Array<{ name: string; content: string }> = [
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { name: 'xl/styles.xml', content: stylesXml },
    ...sheets.map((s, idx) => ({
      name: `xl/worksheets/sheet${idx + 1}.xml`,
      content: s.xml,
    })),
  ];

  return createZipBuffer(zipEntries);
}

/* ------------------------------------------------------------------ */
/* Genuine Multi-Page PDF 1.4 Generator (A4 Landscape)                 */
/* ------------------------------------------------------------------ */

function pdfAscii(text: unknown): string {
  return String(text ?? '')
    .replace(/[–—]/g, '-')
    .replace(/•/g, '*')
    .replace(/×/g, 'x')
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function truncateToFit(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(1, maxChars - 3))}...`;
}

export function buildPdfReportBuffer(
  overview: ReportsOverviewDto,
  reportKey: ReportKey = 'all'
): Buffer {
  const sections = buildReportSections(overview, reportKey);
  const pageW = 842;
  const pageH = 595;
  const margin = 34;
  const usableW = pageW - margin * 2;

  const pages: string[][] = [];
  let cmds: string[] = [];
  let y = pageH - margin;

  const startNewPage = () => {
    if (cmds.length > 0) pages.push(cmds);
    cmds = [];
    // Top banner bar
    cmds.push('0.106 0.263 0.196 rg');
    cmds.push(`${margin} ${pageH - 52} ${usableW} 28 re f`);
    cmds.push('1 1 1 rg');
    cmds.push(
      `BT /F2 11 Tf ${margin + 10} ${pageH - 42} Td (${pdfAscii(`${overview.farmName} - Farm Analytics Report`)}) Tj ET`
    );
    cmds.push(
      `BT /F1 8 Tf ${pageW - margin - 245} ${pageH - 41} Td (${pdfAscii(`As of ${overview.asOfDate} | Filter: ${overview.filters.goatLabel ?? 'All Goats'}`)}) Tj ET`
    );
    y = pageH - 68;
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < margin + 18) {
      startNewPage();
    }
  };

  startNewPage();

  // Filter & Certainty overview block
  const dq = overview.dataQualityOverview;
  cmds.push('0.933 0.969 0.941 rg');
  cmds.push(`${margin} ${y - 30} ${usableW} 30 re f`);
  cmds.push('0.075 0.165 0.122 rg');
  cmds.push(
    `BT /F2 8.5 Tf ${margin + 8} ${y - 12} Td (${pdfAscii(`Date Range: ${overview.filters.startDate ?? 'All Time'} to ${overview.filters.endDate ?? overview.asOfDate}  |  Goat Scope: ${overview.filters.goatLabel ?? 'All Herd'}  |  Currency: ${overview.currency}`)}) Tj ET`
  );
  cmds.push(
    `BT /F1 8 Tf ${margin + 8} ${y - 24} Td (${pdfAscii(`Certainty Breakdown -> DOB Confirmed: ${dq.confirmedDobCount}, Estimated: ${dq.estimatedDobCount}, Unknown: ${dq.unknownDobCount} | Unknown Sex: ${dq.unknownSexCount} | Pregnancies Confirmed: ${dq.confirmedPregnanciesCount}, Suspected/Unknown: ${dq.suspectedOrUnconfirmedPregnanciesCount}`)}) Tj ET`
  );
  y -= 42;

  for (const sec of sections) {
    ensureSpace(64);
    cmds.push('0.106 0.263 0.196 rg');
    cmds.push(`BT /F2 10.5 Tf ${margin} ${y} Td (${pdfAscii(sec.title)}) Tj ET`);
    y -= 13;
    cmds.push('0.329 0.384 0.353 rg');
    cmds.push(
      `BT /F1 8 Tf ${margin} ${y} Td (${pdfAscii(truncateToFit(sec.subtitle, 145))}) Tj ET`
    );
    y -= 14;

    const colCount = Math.max(1, sec.headers.length);
    const colW = usableW / colCount;
    const maxCharsPerCell = Math.max(8, Math.floor(colW / 4.8));

    const drawHeaderRow = () => {
      cmds.push('0.91 0.94 0.91 rg');
      cmds.push(`${margin} ${y - 14} ${usableW} 15 re f`);
      cmds.push('0.075 0.165 0.122 rg');
      sec.headers.forEach((h, idx) => {
        const x = margin + idx * colW + 4;
        cmds.push(
          `BT /F2 7.5 Tf ${x.toFixed(1)} ${y - 10} Td (${pdfAscii(truncateToFit(h, maxCharsPerCell))}) Tj ET`
        );
      });
      y -= 16;
    };

    drawHeaderRow();

    const rowsToPrint =
      sec.rows.length > 0
        ? sec.rows.slice(0, 80)
        : [['No records matching the selected filters']];

    rowsToPrint.forEach((row, rIdx) => {
      if (y - 15 < margin + 18) {
        startNewPage();
        cmds.push('0.106 0.263 0.196 rg');
        cmds.push(
          `BT /F2 9.5 Tf ${margin} ${y} Td (${pdfAscii(`${sec.title} (cont.)`)}) Tj ET`
        );
        y -= 14;
        drawHeaderRow();
      }
      if (rIdx % 2 === 1) {
        cmds.push('0.975 0.98 0.97 rg');
        cmds.push(`${margin} ${y - 12} ${usableW} 13 re f`);
      }
      cmds.push('0.09 0.13 0.11 rg');
      row.forEach((cell, cIdx) => {
        const x = margin + cIdx * colW + 4;
        const txt = cell === null || cell === undefined ? '-' : String(cell);
        cmds.push(
          `BT /F1 7.2 Tf ${x.toFixed(1)} ${y - 9} Td (${pdfAscii(truncateToFit(txt, maxCharsPerCell))}) Tj ET`
        );
      });
      y -= 13;
    });

    if (sec.rows.length > 80) {
      ensureSpace(14);
      cmds.push('0.45 0.45 0.45 rg');
      cmds.push(
        `BT /F1 7.2 Tf ${margin} ${y - 6} Td (${pdfAscii(`... ${sec.rows.length - 80} additional rows omitted from PDF preview; export Excel (.xlsx) for complete raw dataset.`)}) Tj ET`
      );
      y -= 14;
    }

    y -= 12;
  }

  if (cmds.length > 0) pages.push(cmds);

  // Add page numbers & assemble PDF objects
  const totalPages = pages.length;
  const objects: string[] = [];

  // Object 1: Catalog, Object 2: Pages, Object 3: Helvetica, Object 4: Helvetica-Bold
  const pageObjNumbers: number[] = [];
  let nextObjNum = 5;

  const pageEntries = pages.map((pageCmds, idx) => {
    const footer = [
      '0.45 0.45 0.45 rg',
      `BT /F1 7.5 Tf ${margin} 18 Td (${pdfAscii(`Agaro Goat Farm Management System (AGFMS) - Generated ${overview.generatedAt.slice(0, 10)}`)}) Tj ET`,
      `BT /F1 7.5 Tf ${pageW - margin - 65} 18 Td (${pdfAscii(`Page ${idx + 1} of ${totalPages}`)}) Tj ET`,
    ];
    const streamStr = [...pageCmds, ...footer].join('\n');
    const pageObjNum = nextObjNum;
    const contentObjNum = nextObjNum + 1;
    nextObjNum += 2;
    pageObjNumbers.push(pageObjNum);
    return { pageObjNum, contentObjNum, streamStr };
  });

  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageObjNumbers.map((n) => `${n} 0 R`).join(' ')}] /Count ${totalPages} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';

  for (const p of pageEntries) {
    objects[p.pageObjNum] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${p.contentObjNum} 0 R >>`;
    const byteLen = Buffer.byteLength(p.streamStr, 'latin1');
    objects[p.contentObjNum] =
      `<< /Length ${byteLen} >>\nstream\n${p.streamStr}\nendstream`;
  }

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];

  for (let i = 1; i < objects.length; i += 1) {
    offsets[i] = Buffer.byteLength(pdf, 'latin1');
    pdf += `${i} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'latin1');
}
