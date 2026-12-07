import type { CsvErrorCode, ExpectedColumnKey, Locale, WarningReasonCode } from '../types/production';

export interface TranslationDictionary {
  readonly appTitle: string;
  readonly appSubtitle: string;
  readonly localBadge: string;
  readonly pinDialogTitle: string;
  readonly pinDialogSubtitle: string;
  readonly pinInputLabel: string;
  readonly pinInputPlaceholder: string;
  readonly pinSubmitButton: string;
  readonly pinCheckingButton: string;
  readonly pinErrorInvalid: string;
  readonly downloadEncryptedButton: string;
  readonly clearLocalCacheButton: string;
  readonly chooseCsvButton: string;
  readonly replaceCsvButton: string;
  readonly loadingFile: string;
  readonly loadedFileLabel: string;
  readonly rowsReadLabel: string;
  readonly warningsCountLabel: string;
  readonly warningsTitle: string;
  readonly warningsToggleShow: string;
  readonly warningsToggleHide: string;
  readonly warningsSubtitle: string;
  readonly rowLabel: string;
  readonly emptyStateTitle: string;
  readonly emptyStateDescription: string;
  readonly emptyStateStep1: string;
  readonly emptyStateStep2: string;
  readonly emptyStateStep3: string;
  readonly emptyStatePrivacy: string;
  readonly filtersTitle: string;
  readonly filterStartDate: string;
  readonly filterEndDate: string;
  readonly filterMachine: string;
  readonly filterMaterial: string;
  readonly allMachines: string;
  readonly allMaterials: string;
  readonly resetFilters: string;
  readonly filteredRowsIndicator: string;
  readonly kpiRecordsTitle: string;
  readonly kpiRecordsSub: string;
  readonly kpiRunsTitle: string;
  readonly kpiRunsSub: string;
  readonly kpiSheetsTitle: string;
  readonly kpiSheetsSub: string;
  readonly kpiItemsTitle: string;
  readonly kpiItemsSub: string;
  readonly kpiRunTimeTitle: string;
  readonly kpiRunTimeSub: string;
  readonly kpiSpeedTitle: string;
  readonly kpiSpeedSub: string;
  readonly kpiSetupsTitle: string;
  readonly kpiSetupsSub: string;
  readonly chartsSectionTitle: string;
  readonly chartMonthlySheetsTitle: string;
  readonly chartMonthlySheetsSubtitle: string;
  readonly chartMonthlyItemsTitle: string;
  readonly chartMonthlyItemsSubtitle: string;
  readonly chartMonthlySpeedTitle: string;
  readonly chartMonthlySpeedSubtitle: string;
  readonly chartRunsByMachineTitle: string;
  readonly chartRunsByMachineSubtitle: string;
  readonly chartSheetsByMaterialTitle: string;
  readonly chartSheetsByMaterialSubtitle: string;
  readonly chartSetupsTitle: string;
  readonly chartSetupsSubtitle: string;
  readonly chartSetupsByMonth: string;
  readonly chartSetupsByMachine: string;
  readonly axisSheets: string;
  readonly axisItems: string;
  readonly axisSpeed: string;
  readonly axisRuns: string;
  readonly axisSetups: string;
  readonly axisMonth: string;
  readonly axisMachine: string;
  readonly axisMaterial: string;
  readonly unitSheets: string;
  readonly unitItems: string;
  readonly unitSheetsPerHour: string;
  readonly unitHours: string;
  readonly unitRuns: string;
  readonly unitCount: string;
  readonly noChartData: string;
  readonly tableTitle: string;
  readonly tableSearchPlaceholder: string;
  readonly tableRowsPerPage: string;
  readonly tableShowingRange: string;
  readonly tablePrevPage: string;
  readonly tableNextPage: string;
  readonly noFilterResultsTitle: string;
  readonly noFilterResultsDescription: string;
  readonly badgeSetupOnly: string;
  readonly unknownValue: string;
  readonly unspecifiedCategory: string;
  readonly timeDisclaimerNote: string;
  readonly footerNotice: string;
  readonly columns: Readonly<Record<ExpectedColumnKey, string>>;
  readonly warningReasons: Readonly<Record<WarningReasonCode, string>>;
  readonly errorMessages: Readonly<Record<CsvErrorCode, string>>;
}

export const TRANSLATIONS: Readonly<Record<Locale, TranslationDictionary>> = {
  bg: {
    appTitle: 'Статистика тиражи',
    appSubtitle: 'Визуализация и анализ на данни от щанцоване',
    localBadge: '100% локално в браузъра',
    pinDialogTitle: 'Достъп до DieCut Stats',
    pinDialogSubtitle: 'Въведете ПИН код за преглед на статистиката.',
    pinInputLabel: 'ПИН код',
    pinInputPlaceholder: 'Въведете ПИН код…',
    pinSubmitButton: 'Отключи',
    pinCheckingButton: 'Проверка…',
    pinErrorInvalid: 'Невалиден ПИН код. Опитайте отново.',
    downloadEncryptedButton: 'Изтегли криптиран (tiraji.enc)',
    clearLocalCacheButton: 'Изчисти локалния кеш',
    chooseCsvButton: 'Избери CSV файл',
    replaceCsvButton: 'Зареди друг CSV файл',
    loadingFile: 'Обработка на CSV файла в браузъра…',
    loadedFileLabel: 'Зареден файл',
    rowsReadLabel: 'Прочетени редове',
    warningsCountLabel: 'Предупреждения',
    warningsTitle: 'Предупреждения при проверка на данните',
    warningsToggleShow: 'Покажи детайли',
    warningsToggleHide: 'Скрий детайли',
    warningsSubtitle: 'Невалидните стойности са запазени като празни/неизвестни и не изкривяват изчисленията.',
    rowLabel: 'Ред',
    emptyStateTitle: 'Заредете CSV файл от таб „Тиражи“',
    emptyStateDescription:
      'Изберете експортиран CSV файл от таблицата „Статистика тиражи“, за да разгледате ключовите показатели, графиките и подробните записи.',
    emptyStateStep1: '1. Отворете Google Sheets документа и изберете таба „Тиражи“.',
    emptyStateStep2: '2. Изберете Файл → Изтегляне → Стойности, разделени със запетая (.csv).',
    emptyStateStep3: '3. Натиснете бутона „Избери CSV файл“ по-горе, за да го заредите локално.',
    emptyStatePrivacy:
      'Поверителност: Файлът се обработва изцяло във Вашия браузър. Никакви данни не се изпращат към сървъри или външни услуги.',
    filtersTitle: 'Филтри',
    filterStartDate: 'От дата',
    filterEndDate: 'До дата',
    filterMachine: 'Машина',
    filterMaterial: 'Материал',
    allMachines: 'Всички машини',
    allMaterials: 'Всички материали',
    resetFilters: 'Изчисти филтрите',
    filteredRowsIndicator: 'Показани записи',
    kpiRecordsTitle: 'Брой записи',
    kpiRecordsSub: 'производствени / само настройка',
    kpiRunsTitle: 'Отчетени тиражи',
    kpiRunsSub: 'Сума от колона „N – Тираж №“',
    kpiSheetsTitle: 'Тиражни листи',
    kpiSheetsSub: 'Общо щанцовани листи',
    kpiItemsTitle: 'Общо изделия',
    kpiItemsSub: 'Изчислено: листи × изделия на лист',
    kpiRunTimeTitle: 'Тиражно време',
    kpiRunTimeSub: 'Нетно тиражно време (отчетно: {reported} ч)',
    kpiSpeedTitle: 'Претеглена скорост',
    kpiSpeedSub: 'Общо листи ÷ общо тиражно време',
    kpiSetupsTitle: 'Настройки от мен',
    kpiSetupsSub: 'Само клетки със стойност ☑',
    chartsSectionTitle: 'Графичен анализ',
    chartMonthlySheetsTitle: 'Месечни тиражни листи',
    chartMonthlySheetsSubtitle: 'Общ брой щанцовани листи по месец',
    chartMonthlyItemsTitle: 'Месечни общо изделия',
    chartMonthlyItemsSubtitle: 'Изчислени изделия (листи × изделия на лист) по месец',
    chartMonthlySpeedTitle: 'Претеглена скорост по месец',
    chartMonthlySpeedSubtitle: 'Общо листи ÷ общо тиражно време за всеки месец',
    chartRunsByMachineTitle: 'Отчетени тиражи по машина',
    chartRunsByMachineSubtitle: 'Разпределение на сумата от „N – Тираж №“ по машина',
    chartSheetsByMaterialTitle: 'Тиражни листи по материал',
    chartSheetsByMaterialSubtitle: 'Сравнение на обема листи по вид материал',
    chartSetupsTitle: 'Настройки от мен (☑)',
    chartSetupsSubtitle: 'Брой отбелязани настройки по избран разрез',
    chartSetupsByMonth: 'По месец',
    chartSetupsByMachine: 'По машина',
    axisSheets: 'Тиражни листи (бр.)',
    axisItems: 'Общо изделия (бр.)',
    axisSpeed: 'Претеглена скорост (листи/час)',
    axisRuns: 'Отчетени тиражи (бр.)',
    axisSetups: 'Настройки от мен (бр.)',
    axisMonth: 'Месец',
    axisMachine: 'Машина',
    axisMaterial: 'Материал',
    unitSheets: 'листи',
    unitItems: 'изделия',
    unitSheetsPerHour: 'листи/час',
    unitHours: 'ч',
    unitRuns: 'тиража',
    unitCount: 'бр.',
    noChartData: 'Няма данни за визуализация при текущите филтри.',
    tableTitle: 'Подробни записи',
    tableSearchPlaceholder: 'Търсене по поръчка №, тираж №, материал или машина…',
    tableRowsPerPage: 'Редове на страница',
    tableShowingRange: 'Показани {from}–{to} от {total}',
    tablePrevPage: 'Предишна',
    tableNextPage: 'Следваща',
    noFilterResultsTitle: 'Няма намерени записи',
    noFilterResultsDescription:
      'Текущата комбинация от период, машина, материал или търсене не връща резултати.',
    badgeSetupOnly: 'Само настройка',
    unknownValue: '—',
    unspecifiedCategory: '(Непосочено)',
    timeDisclaimerNote:
      'Забележка: „Тиражно време“ и „Отчетно време“ са отделни показатели в отчета; разликата между тях не се тълкува автоматично като престой.',
    footerNotice:
      'DieCut Stats v1.0 (React, TypeScript, Vite, Chart.js, PapaParse) | Developers: Svetoslav Georgiev & Gemini Hydrogen.',
    columns: {
      runNumber: 'Тиражи №',
      date: 'Дата',
      orderNumber: 'Поръчка №',
      sheets: 'Тираж (листи)',
      runDuration: 'Тиражно време',
      reportedDuration: 'Отчетно време',
      itemsPerSheet: 'Изделия на лист',
      totalItemsFormula: 'Общо изделия',
      speedFormula: 'Скорост (листи/час)',
      material: 'Материал',
      machine: 'Машина',
      nRunCount: 'N – Тираж №',
      mySetup: 'Настройка от мен',
      waste: 'Отпадна',
      laminate: 'Ламинат',
      palletLoading: 'Палетно зареждане',
    },
    warningReasons: {
      INVALID_DATE: 'Невалиден формат на датата (очаква се ДД/ММ/ГГГГ, ДД.ММ.ГГГГ или ГГГГ-ММ-ДД)',
      INVALID_NUMBER: 'Невалидна числова стойност',
      NEGATIVE_NUMBER: 'Отрицателната числова стойност не е допустима',
      INVALID_DURATION: 'Невалидна продължителност (очаква се ЧЧ:ММ, ЧЧ:ММ:СС или десетични часове)',
      NEGATIVE_DURATION: 'Отрицателната продължителност не е допустима',
      ZERO_DURATION_WITH_SHEETS: 'Има въведени листи, но тиражното време е 0 или празно — скоростта не е изчислена',
      MISSING_ITEMS_PER_SHEET: 'Липсва валидна стойност за „Изделия на лист“ при въведен тираж',
    },
    errorMessages: {
      EMPTY_FILE: 'Избраният CSV файл е празен или не съдържа редове с данни.',
      PARSE_FAILED: 'Възникна грешка при разчитането на CSV структурата.',
      MISSING_REQUIRED_COLUMNS: 'В CSV файла липсват задължителни колони от структурата на таб „Тиражи“.',
      FILE_READ_ERROR: 'Файлът не можа да бъде прочетен от браузъра.',
    },
  },
  en: {
    appTitle: 'DieCut Stats',
    appSubtitle: 'Visualization and analysis of die-cutting',
    localBadge: '100% local in browser',
    pinDialogTitle: 'Access DieCut Stats',
    pinDialogSubtitle: 'Enter a PIN code to view the statistics.',
    pinInputLabel: 'PIN code',
    pinInputPlaceholder: 'Enter PIN code…',
    pinSubmitButton: 'Unlock',
    pinCheckingButton: 'Verifying…',
    pinErrorInvalid: 'Invalid PIN code. Please try again.',
    downloadEncryptedButton: 'Download encrypted (tiraji.enc)',
    clearLocalCacheButton: 'Clear local cache',
    chooseCsvButton: 'Choose CSV file',
    replaceCsvButton: 'Load another CSV file',
    loadingFile: 'Parsing CSV file locally in your browser…',
    loadedFileLabel: 'Loaded file',
    rowsReadLabel: 'Rows read',
    warningsCountLabel: 'Warnings',
    warningsTitle: 'Data validation warnings',
    warningsToggleShow: 'Show details',
    warningsToggleHide: 'Hide details',
    warningsSubtitle: 'Invalid values are preserved as empty/unknown and do not distort calculations.',
    rowLabel: 'Row',
    emptyStateTitle: 'Load a CSV file from the “Тиражи” tab',
    emptyStateDescription:
      'Select an exported CSV file from the “Статистика тиражи” spreadsheet to inspect die-cutting KPIs, interactive charts, and detailed records.',
    emptyStateStep1: '1. Open the Google Sheets file and select the “Тиражи” tab.',
    emptyStateStep2: '2. Click File → Download → Comma-separated values (.csv).',
    emptyStateStep3: '3. Click “Choose CSV file” above to load it locally.',
    emptyStatePrivacy:
      'Privacy: The file is processed entirely inside your browser. No data is uploaded or sent to any external server.',
    filtersTitle: 'Filters',
    filterStartDate: 'From date',
    filterEndDate: 'To date',
    filterMachine: 'Machine',
    filterMaterial: 'Material',
    allMachines: 'All machines',
    allMaterials: 'All materials',
    resetFilters: 'Reset filters',
    filteredRowsIndicator: 'Matching records',
    kpiRecordsTitle: 'Records',
    kpiRecordsSub: 'production / setup-only',
    kpiRunsTitle: 'Reported runs',
    kpiRunsSub: 'Sum of “N – Тираж №” column',
    kpiSheetsTitle: 'Die-cut sheets',
    kpiSheetsSub: 'Total sheets processed',
    kpiItemsTitle: 'Total items',
    kpiItemsSub: 'Calculated: sheets × items per sheet',
    kpiRunTimeTitle: 'Run time',
    kpiRunTimeSub: 'Net run time (reported time: {reported} h)',
    kpiSpeedTitle: 'Weighted speed',
    kpiSpeedSub: 'Total sheets ÷ total run time',
    kpiSetupsTitle: 'My setups',
    kpiSetupsSub: 'Only cells equal to ☑',
    chartsSectionTitle: 'Visual Analytics',
    chartMonthlySheetsTitle: 'Monthly Die-Cut Sheets',
    chartMonthlySheetsSubtitle: 'Total production sheets by month',
    chartMonthlyItemsTitle: 'Monthly Total Items',
    chartMonthlyItemsSubtitle: 'Calculated items (sheets × items per sheet) by month',
    chartMonthlySpeedTitle: 'Weighted Speed by Month',
    chartMonthlySpeedSubtitle: 'Total sheets ÷ total run time per month',
    chartRunsByMachineTitle: 'Reported Runs by Machine',
    chartRunsByMachineSubtitle: 'Distribution of “N – Тираж №” sum by machine',
    chartSheetsByMaterialTitle: 'Die-Cut Sheets by Material',
    chartSheetsByMaterialSubtitle: 'Sheet volume comparison by raw CSV material label',
    chartSetupsTitle: 'My Setups (☑)',
    chartSetupsSubtitle: 'Count of ☑ setup checkmarks by selected dimension',
    chartSetupsByMonth: 'By month',
    chartSetupsByMachine: 'By machine',
    axisSheets: 'Die-cut sheets',
    axisItems: 'Total items',
    axisSpeed: 'Weighted speed (sheets/h)',
    axisRuns: 'Reported runs',
    axisSetups: 'My setups (count)',
    axisMonth: 'Month',
    axisMachine: 'Machine',
    axisMaterial: 'Material',
    unitSheets: 'sheets',
    unitItems: 'items',
    unitSheetsPerHour: 'sheets/h',
    unitHours: 'h',
    unitRuns: 'runs',
    unitCount: 'pcs',
    noChartData: 'No data available to chart for the active filters.',
    tableTitle: 'Detailed Records',
    tableSearchPlaceholder: 'Search by order #, run #, material, or machine…',
    tableRowsPerPage: 'Rows per page',
    tableShowingRange: 'Showing {from}–{to} of {total}',
    tablePrevPage: 'Previous',
    tableNextPage: 'Next',
    noFilterResultsTitle: 'No matching records',
    noFilterResultsDescription:
      'The selected date range, machine, material, or search query returned zero records.',
    badgeSetupOnly: 'Setup only',
    unknownValue: '—',
    unspecifiedCategory: '(Unspecified)',
    timeDisclaimerNote:
      'Note: “Run time” and “Reported time” are distinct indicators; their difference is not automatically interpreted as downtime.',
    footerNotice:
      'DieCut Stats v1.0 (React, TypeScript, Vite, Chart.js, PapaParse) | Developers: Svetoslav Georgiev & Gemini Hydrogen.',
    columns: {
      runNumber: 'Run # (Тиражи №)',
      date: 'Date (Дата)',
      orderNumber: 'Order # (Поръчка №)',
      sheets: 'Sheets (Тираж листи)',
      runDuration: 'Run time (Тиражно време)',
      reportedDuration: 'Reported time (Отчетно време)',
      itemsPerSheet: 'Items/sheet (Изделия на лист)',
      totalItemsFormula: 'Total items (Общо изделия)',
      speedFormula: 'Speed (Скорост)',
      material: 'Material (Материал)',
      machine: 'Machine (Машина)',
      nRunCount: 'N – Run # (N – Тираж №)',
      mySetup: 'My setup (Настройка от мен)',
      waste: 'Waste (Отпадна)',
      laminate: 'Laminate (Ламинат)',
      palletLoading: 'Pallet loading (Палетно зареждане)',
    },
    warningReasons: {
      INVALID_DATE: 'Invalid date format (expected DD/MM/YYYY, DD.MM.YYYY, or YYYY-MM-DD)',
      INVALID_NUMBER: 'Invalid numeric value',
      NEGATIVE_NUMBER: 'Negative numeric values are not allowed',
      INVALID_DURATION: 'Invalid duration format (expected HH:MM, HH:MM:SS, or decimal hours)',
      NEGATIVE_DURATION: 'Negative duration values are not allowed',
      ZERO_DURATION_WITH_SHEETS: 'Sheets are present but run time is 0 or empty — speed was not calculated',
      MISSING_ITEMS_PER_SHEET: 'Missing valid “Items per sheet” value on a row with production sheets',
    },
    errorMessages: {
      EMPTY_FILE: 'The selected CSV file is empty or contains no data rows.',
      PARSE_FAILED: 'An error occurred while parsing the CSV structure.',
      MISSING_REQUIRED_COLUMNS: 'The CSV file is missing required columns from the “Тиражи” sheet structure.',
      FILE_READ_ERROR: 'The file could not be read by the browser.',
    },
  },
};
