import type { CsvErrorCode, DieComplexity, ExpectedColumnKey, Locale, WarningReasonCode } from '../types/production';

export interface TranslationDictionary {
  readonly appTitle: string;
  readonly appSubtitle: string;
  readonly appSubtitlePlanning: string;
  readonly appSubtitleData: string;
  readonly appSubtitleEntry: string;
  readonly localBadge: string;
  readonly pinDialogTitle: string;
  readonly pinDialogSubtitle: string;
  readonly pinInputLabel: string;
  readonly pinInputPlaceholder: string;
  readonly pinSubmitButton: string;
  readonly pinCheckingButton: string;
  readonly pinErrorInvalid: string;
  readonly pinErrorUnavailable: string;
  readonly logoutButton: string;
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
  readonly filterDateRangeTooltip: string;
  readonly filterStartDate: string;
  readonly filterEndDate: string;
  readonly openCalendarButtonLabel: string;
  readonly calendarPrevMonthLabel: string;
  readonly calendarNextMonthLabel: string;
  readonly filterMachine: string;
  readonly filterMaterial: string;
  readonly filterProcess: string;
  readonly filterOperator: string;
  readonly filterShift: string;
  readonly filterNewDie: string;
  readonly filterPertinax: string;
  readonly allMachines: string;
  readonly allMaterials: string;
  readonly allProcesses: string;
  readonly allOperators: string;
  readonly allShifts: string;
  readonly shift1: string;
  readonly shift2: string;
  readonly allNewDieStates: string;
  readonly allPertinaxStates: string;
  readonly indicatorTrue: string;
  readonly indicatorFalse: string;
  readonly resetFilters: string;
  readonly filteredRowsIndicator: string;
  readonly mainNavigationLabel: string;
  readonly analyticsTab: string;
  readonly planningTab: string;
  readonly navData: string;
  readonly navEntry: string;
  readonly planningJobName: string;
  readonly dieNumberLabel: string;
  readonly dieNumberPlaceholder: string;
  readonly dieComplexityLabel: string;
  readonly dieComplexityLabels: Readonly<Record<DieComplexity, string>>;
  readonly planningMachine: string;
  readonly planningMaterial: string;
  readonly planningSheets: string;
  readonly planningItemsPerSheet: string;
  readonly planningNewDie: string;
  readonly planningNewDieHelp: string;
  readonly planningPertinax: string;
  readonly planningLaminate: string;
  readonly planningPalletLoading: string;
  readonly planningWaste: string;
  readonly planningFlagsLabel: string;
  readonly planningSetupTime: string;
  readonly planningRunTime: string;
  readonly planningExpectedTotalTime: string;
  readonly planningEstimateTitle: string;
  readonly planningExactMatchInfo: string;
  readonly planningSetupBucketInfo: string;
  readonly planningSetupBucketUsed: string;
  readonly planningOptimisticTime: string;
  readonly planningConservativeTime: string;
  readonly planningForecastSpeed: string;
  readonly planningTotalPieces: string;
  readonly planningConfidenceLevel: string;
  readonly planningConfidenceExact: string;
  readonly planningConfidenceCore: string;
  readonly planningConfidenceMaterial: string;
  readonly planningConfidenceMachine: string;
  readonly planningConfidenceNone: string;
  readonly planningMachineComparison: string;
  readonly planningReferenceRuns: string;
  readonly planningAddToPlan: string;
  readonly planningQueueTitle: string;
  readonly planningShiftLengthHours: string;
  readonly planningTotalHours: string;
  readonly planningShiftsNeeded: string;
  readonly planningClearPlan: string;
  readonly planningAddToShiftPlan: string;
  readonly planningShiftPlanTitle: string;
  readonly planningTotalSheets: string;
  readonly planningTotalSetupHours: string;
  readonly planningTotalRunHours: string;
  readonly planningPlannedTotalHours: string;
  readonly planningMatchedRunCount: string;
  readonly planningMatchedSetupCount: string;
  readonly planningCurrentMachine: string;
  readonly planningFastestMachine: string;
  readonly planningRemoveItem: string;
  readonly planningMoveUp: string;
  readonly planningMoveDown: string;
  readonly planningEmptyQueue: string;
  readonly planningEmptyComparison: string;
  readonly planningNoReferenceRuns: string;
  readonly planningLoading: string;
  readonly analyticsChartsLoading: string;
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
  readonly kpiNewDieTitle: string;
  readonly kpiNewDieSub: string;
  readonly kpiPertinaxTitle: string;
  readonly kpiPertinaxSub: string;
  readonly kpiMachineProcessTitle: string;
  readonly kpiMachineProcessSub: string;
  readonly kpiSetupsTitle: string;
  readonly kpiSetupsSub: string;
  readonly kpiSetupRatioTitle: string;
  readonly kpiSetupAverageLabel: string;
  readonly kpiSetupCountLabel: string;
  readonly kpiHoursUnit: string;
  readonly kpiTotalSetupTimeLabel: string;
  readonly kpiTotalRunTimeLabel: string;
  readonly chartsSectionTitle: string;
  readonly chartMonthlySheetsTitle: string;
  readonly chartMonthlySheetsSubtitle: string;
  readonly chartMonthlyItemsTitle: string;
  readonly chartMonthlyItemsSubtitle: string;
  readonly chartMonthlySpeedTitle: string;
  readonly chartRunsByMachineTitle: string;
  readonly chartSheetsByMaterialTitle: string;
  readonly chartSetupsTitle: string;
  readonly chartSetupsByMonth: string;
  readonly chartSetupsByMachine: string;
  readonly chartSetupAnalysisTitle: string;
  readonly chartSetupAnalysisByMonth: string;
  readonly chartSetupAnalysisByMachine: string;
  readonly chartFactorImpactTitle: string;
  readonly chartItemsPerSheetSpeedTitle: string;
  readonly chartDieComplexityImpactTitle: string;
  readonly chartItemsPerSheetBucketOneTwo: string;
  readonly chartItemsPerSheetBucketThreeEight: string;
  readonly chartItemsPerSheetBucketNinePlus: string;
  readonly factorImpactPalletLoading: string;
  readonly factorImpactLaminate: string;
  readonly factorImpactWaste: string;
  readonly factorWithoutPalletLoading: string;
  readonly factorWithPalletLoading: string;
  readonly factorWithoutLaminate: string;
  readonly factorWithLaminate: string;
  readonly factorWithoutWaste: string;
  readonly factorWithWaste: string;
  readonly factorImpactWithoutFactor: string;
  readonly factorImpactWithFactor: string;
  readonly tooltipWeightedSpeed: string;
  readonly tooltipProductionRuns: string;
  readonly tooltipTotalSheets: string;
  readonly tooltipSpeedChange: string;
  readonly noRecords: string;
  readonly chartCurrentMonthNote: string;
  readonly axisSheets: string;
  readonly axisItems: string;
  readonly axisSpeed: string;
  readonly axisRuns: string;
  readonly axisSetups: string;
  readonly axisSetupToRunRatio: string;
  readonly axisAverageSetupMinutes: string;
  readonly tooltipSetupToRunRatio: string;
  readonly tooltipAverageSetup: string;
  readonly tooltipTotalSetupTime: string;
  readonly tooltipMeasuredSetups: string;
  readonly axisMonth: string;
  readonly axisMachine: string;
  readonly axisMaterial: string;
  readonly unitSheets: string;
  readonly unitItems: string;
  readonly unitSheetsPerHour: string;
  readonly unitSheetsPerHourShort: string;
  readonly unitHours: string;
  readonly unitRuns: string;
  readonly unitCount: string;
  readonly noChartData: string;
  readonly tableTitle: string;
  readonly tableActions: string;
  readonly editRecord: string;
  readonly deleteRecord: string;
  readonly exportCsvButton: string;
  readonly exportCsvTooltip: string;
  readonly uploadCsvButton: string;
  readonly uploadingCsv: string;
  readonly importSummaryTitle: string;
  readonly importParsedRows: string;
  readonly importInsertedRows: string;
  readonly importSkippedRows: string;
  readonly importWarningCount: string;
  readonly importDateRange: string;
  readonly importTotalSheets: string;
  readonly importRunHours: string;
  readonly importWeightedSpeed: string;
  readonly importDuplicate: string;
  readonly importUploadError: string;
  readonly manualRunTitle: string;
  readonly manualRunDate: string;
  readonly manualRunSubmit: string;
  readonly manualRunSaving: string;
  readonly productionRunSaved: string;
  readonly productionRunsSaved: string;
  readonly closeNotification: string;
  readonly manualRunError: string;
  readonly manualRunOperator: string;
  readonly manualRunShift: string;
  readonly manualRunNotes: string;
  readonly manualRunSelect: string;
  readonly manualRunNotSpecified: string;
  readonly manualRunReset: string;
  readonly manualRunNotesPlaceholder: string;
  readonly editRunHeading: string;
  readonly editDialogTitle: string;
  readonly deleteDialogTitle: string;
  readonly deleteWarning: string;
  readonly deleteConfirm: string;
  readonly duplicateRunDialogTitle: string;
  readonly duplicateRunWarning: string;
  readonly duplicateRunConfirm: string;
  readonly deleteError: string;
  readonly deletingRecordLabel: string;
  readonly updateError: string;
  readonly recordsRefreshError: string;
  readonly saveChanges: string;
  readonly savingChanges: string;
  readonly cancel: string;
  readonly closeDialog: string;
  readonly historicalIndicatorUnknown: string;
  readonly entrySectionBasic: string;
  readonly entrySectionQuantities: string;
  readonly entrySectionTechnical: string;
  readonly entryPreviewTotal: string;
  readonly entryPreviewItemsUnit: string;
  readonly entryPreviewSpeedUnit: string;
  readonly clockHoursPlaceholder: string;
  readonly clockMinutesPlaceholder: string;
  readonly clockHoursLabel: string;
  readonly clockMinutesLabel: string;
  readonly manualRunNewDie: string;
  readonly manualRunPertinax: string;
  readonly tableSearchPlaceholder: string;
  readonly tableSearchPlaceholderGuest: string;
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
  readonly footerNoticePrefix: string;
  readonly footerNoticeSuffix: string;
  readonly columns: Readonly<Record<ExpectedColumnKey, string>>;
  readonly warningReasons: Readonly<Record<WarningReasonCode, string>>;
  readonly errorMessages: Readonly<Record<CsvErrorCode, string>>;
}

export const TRANSLATIONS: Readonly<Record<Locale, TranslationDictionary>> = {
  bg: {
    appSubtitleData: 'Заредени записи от щанцоване',
    appSubtitleEntry: 'Сканиране, ръчно въвеждане и импорт от CSV',
    navData: 'Данни',
    navEntry: 'Въвеждане',
    appTitle: 'DieCut Stats',
    appSubtitle: 'Визуализация и анализ на данни от щанцоване',
    appSubtitlePlanning: 'Естимация и график за щанцоване',
    localBadge: '100% локално в браузъра',
   pinDialogTitle: 'Достъп до DieCut Stats',
    pinDialogSubtitle: 'Въведете парола за преглед на статистиката.',
    pinInputLabel: 'Парола',
    pinInputPlaceholder: 'Въведете парола…',
    pinSubmitButton: 'Отключи',
    pinCheckingButton: 'Проверка…',
    pinErrorInvalid: 'Невалидна парола. Опитайте отново.',
    pinErrorUnavailable: 'Сървърът не отговаря. Проверете връзката и опитайте отново.',
    logoutButton: 'Изход',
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
    filterDateRangeTooltip: 'За избор са активни само датите в диапазона на заредените данни.',
    filterStartDate: 'От дата',
    filterEndDate: 'До дата',
    openCalendarButtonLabel: 'Избери дата от календар',
    calendarPrevMonthLabel: 'Предишен месец',
    calendarNextMonthLabel: 'Следващ месец',
    filterMachine: 'Машина',
    filterMaterial: 'Материал',
    filterProcess: 'Процес',
    filterOperator: 'Оператор',
    filterShift: 'Смяна',
    filterNewDie: 'Нова щанца',
    filterPertinax: 'Пертинакс',
    allMachines: 'Всички машини',
    allMaterials: 'Всички материали',
    allProcesses: 'Всички процеси',
    allOperators: 'Всички оператори',
    allShifts: 'Всички смени',
    shift1: '1-ва смяна',
    shift2: '2-ра смяна',
    allNewDieStates: 'Всички щанци',
    allPertinaxStates: 'Всички стойности',
    indicatorTrue: 'Да',
    indicatorFalse: 'Не',
    resetFilters: 'Изчисти филтрите',
    filteredRowsIndicator: 'Показани записи',
    mainNavigationLabel: 'Основна навигация',
    analyticsTab: 'Анализи',
    planningTab: 'Планинг',
    planningJobName: 'Поръчка / описание',
    dieNumberLabel: 'Щанца №',
    dieNumberPlaceholder: 'напр. К4128',
    dieComplexityLabel: 'Сложност',
    dieComplexityLabels: { standard: 'Стандартна', complex: 'Сложна' },
    planningMachine: 'Машина',
    planningMaterial: 'Материал',
    planningSheets: 'Тиражни листи',
    planningItemsPerSheet: 'Изделия на лист',
    planningNewDie: 'Нова щанца',
    planningNewDieHelp: 'Щанца, карана досега само на цилиндър-щанца, но не и на плоска щанца (SH-1060SE), се въвежда като „Нова щанца“.',
    planningPertinax: 'Пертинакс',
    planningLaminate: 'Ламинат',
    planningPalletLoading: 'Палетно зареждане',
    planningWaste: 'Отпадна',
    planningFlagsLabel: 'Технологични отметки',
    planningSetupTime: 'Време за настройка',
    planningRunTime: 'Тиражно време',
    planningExpectedTotalTime: 'Общо очаквано време',
    planningEstimateTitle: 'Естимация на тиража',
    planningExactMatchInfo:
      'В базата има исторически тиражи, които съвпадат по всички избрани параметри.',
    planningSetupBucketInfo:
      'Времето за настройка използва исторически стойности за контрабигове и подготовка на гнезда. При поне 3 записа първо се търси групата изделия на лист (1–2, 3–8, 9+) за избрания материал, после за машината; при недостиг се използват настройките за материала или общите за машината.',
    planningSetupBucketUsed: 'Група изделия на лист за настройката',
    planningOptimisticTime: 'Оптимистично време',
    planningConservativeTime: 'Консервативно време',
    planningForecastSpeed: 'Прогнозна скорост',
    planningTotalPieces: 'Общо изделия',
    planningConfidenceLevel: 'Ниво на достоверност на данните',
    planningConfidenceExact: 'Точно съвпадение',
    planningConfidenceCore: 'Основно съвпадение',
    planningConfidenceMaterial: 'Съвпадение по материал',
    planningConfidenceMachine: 'Съвпадение по машина',
    planningConfidenceNone: 'Няма исторически данни',
    planningMachineComparison: 'Сравнение между машините',
    planningReferenceRuns: 'Референтни исторически тиражи',
    planningAddToPlan: 'Добави в плана',
    planningQueueTitle: 'Опашка поръчки',
    planningShiftLengthHours: 'Продължителност на смяна',
    planningTotalHours: 'Общо часове',
    planningShiftsNeeded: 'Нужни смени',
    planningClearPlan: 'Изчисти плана',
    planningAddToShiftPlan: 'План график щанцоване',
    planningShiftPlanTitle: 'План график щанцоване',
    planningTotalSheets: 'Общо листи',
    planningTotalSetupHours: 'Общо време за настройка',
    planningTotalRunHours: 'Общо тиражно време',
    planningPlannedTotalHours: 'Общо планирано време',
    planningMatchedRunCount: 'Исторически тиражи в базата',
    planningMatchedSetupCount: 'Исторически настройки в базата',
    planningCurrentMachine: 'Избрана машина',
    planningFastestMachine: 'Най-бърза',
    planningRemoveItem: 'Премахни поръчката',
    planningMoveUp: 'Премести нагоре',
    planningMoveDown: 'Премести надолу',
    planningEmptyQueue: 'Все още няма поръчки в плана.',
    planningEmptyComparison: 'Няма валидни производствени записи за сравнение.',
    planningNoReferenceRuns: 'Няма референтни тиражи за тази оценка.',
    planningLoading: 'Зареждане на планинга…',
    analyticsChartsLoading: 'Зареждане на графичния анализ…',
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
    kpiNewDieTitle: 'Нови щанци',
    kpiNewDieSub: 'Да: {true} · Не: {false} · Неизвестни: {unknown}',
    kpiPertinaxTitle: 'Тиражи с пертинакс',
    kpiPertinaxSub: 'Да: {true} · Не: {false} · Неизвестни: {unknown}',
    kpiMachineProcessTitle: 'Машини и процеси',
    kpiMachineProcessSub: '{machines} машини · {processes} процеса',
    kpiSetupsTitle: 'Настройки от мен',
    kpiSetupsSub: 'Само клетки със стойност ☑',
    kpiSetupRatioTitle: 'Настройки / Тираж',
    kpiSetupAverageLabel: 'Средна настройка',
    kpiSetupCountLabel: ' бр.',
    kpiHoursUnit: 'ч.',
    kpiTotalSetupTimeLabel: 'Настройки',
    kpiTotalRunTimeLabel: 'Тираж',
    chartsSectionTitle: 'Графичен анализ',
    chartMonthlySheetsTitle: 'Месечни тиражни листи',
    chartMonthlySheetsSubtitle: 'Общ брой щанцовани листи по месец',
    chartMonthlyItemsTitle: 'Месечни общо изделия',
    chartMonthlyItemsSubtitle: 'Изчислени изделия (листи × изделия на лист) по месец',
    chartMonthlySpeedTitle: 'Претеглена скорост по месец',
    chartRunsByMachineTitle: 'Отчетени тиражи по машина',
    chartSheetsByMaterialTitle: 'Тиражни листи по материал',
    chartSetupsTitle: 'Настройки от мен',
    chartSetupsByMonth: 'По месец',
    chartSetupsByMachine: 'По машина',
    chartSetupAnalysisTitle: 'Анализ на настройките',
    chartSetupAnalysisByMonth: 'По месец',
    chartSetupAnalysisByMachine: 'По машина',
    chartFactorImpactTitle: 'Влияние на факторите върху скоростта',
    chartItemsPerSheetSpeedTitle: 'Скорост според брой изделия на лист',
    chartDieComplexityImpactTitle: 'Влияние на сложността на щанцата (SH-1060SE)',
    chartItemsPerSheetBucketOneTwo: '1–2 изделия',
    chartItemsPerSheetBucketThreeEight: '3–8 изделия',
    chartItemsPerSheetBucketNinePlus: '9+ изделия',
    factorImpactPalletLoading: 'Палетно зареждане',
    factorImpactLaminate: 'Ламинат',
    factorImpactWaste: 'Отпадна',
    factorWithoutPalletLoading: 'Без палетно зареждане',
    factorWithPalletLoading: 'С палетно зареждане',
    factorWithoutLaminate: 'Без ламинат',
    factorWithLaminate: 'С ламинат',
    factorWithoutWaste: 'Без отпадна',
    factorWithWaste: 'С отпадна',
    factorImpactWithoutFactor: 'Без фактор',
    factorImpactWithFactor: 'С фактор',
    tooltipWeightedSpeed: 'Претеглена скорост',
    tooltipProductionRuns: 'Производствени записи',
    tooltipTotalSheets: 'Общо листи',
    tooltipSpeedChange: 'Промяна',
    noRecords: 'Няма записи',
    chartCurrentMonthNote: '(текущ месец)',
    axisSheets: 'Тиражни листи (бр.)',
    axisItems: 'Общо изделия (бр.)',
    axisSpeed: 'Претеглена скорост (листи/час)',
    axisRuns: 'Отчетени тиражи (бр.)',
    axisSetups: 'Настройки от мен (бр.)',
    axisSetupToRunRatio: 'Дял на настройките спрямо тиражното време (%)',
    axisAverageSetupMinutes: 'Средно време за настройка (минути)',
    tooltipSetupToRunRatio: 'Дял на настройките спрямо тиражното време',
    tooltipAverageSetup: 'Средно време за настройка',
    tooltipTotalSetupTime: 'Общо време за настройка',
    tooltipMeasuredSetups: 'Измерени настройки',
    axisMonth: 'Месец',
    axisMachine: 'Машина',
    axisMaterial: 'Материал',
    unitSheets: 'листи',
    unitItems: 'изделия',
    unitSheetsPerHour: 'листи/час',
    unitSheetsPerHourShort: 'л/ч',
    unitHours: 'ч',
    unitRuns: 'тиража',
    unitCount: 'бр.',
    noChartData: 'Няма данни за визуализация при текущите филтри.',
    tableTitle: 'Регистър на тиражите',
    tableActions: 'Действия',
    editRecord: 'Редактирай',
    deleteRecord: 'Изтрий',
    exportCsvButton: 'Експорт CSV',
    exportCsvTooltip: 'Експортирай {count} записа в CSV (съвместим с Excel)',
    uploadCsvButton: 'Импортирай CSV',
    uploadingCsv: 'Импортиране на CSV…',
    importSummaryTitle: 'Резултат от импорта',
    importParsedRows: 'Разчетени редове',
    importInsertedRows: 'Добавени редове',
    importSkippedRows: 'Пропуснати редове',
    importWarningCount: 'Предупреждения',
    importDateRange: 'Период',
    importTotalSheets: 'Общо листи',
    importRunHours: 'Тиражни часове',
    importWeightedSpeed: 'Претеглена скорост',
    importDuplicate: 'Този файл вече е импортиран.',
    importUploadError: 'CSV файлът не можа да бъде импортиран. Проверете формата и опитайте отново.',
    manualRunTitle: 'Ръчно въвеждане на тираж',
    manualRunDate: 'Дата',
    manualRunSubmit: 'Запиши тиража',
    manualRunSaving: 'Записване…',
    productionRunSaved: 'Тиражът е записан успешно.',
    productionRunsSaved: 'Успешно записани {count} тиража.',
    closeNotification: 'Затвори известието',
    manualRunError: 'Тиражът не можа да бъде записан. Проверете въведените данни.',
    manualRunOperator: 'Оператор',
    manualRunShift: 'Смяна',
    manualRunNotes: 'Бележки',
    manualRunSelect: '— Избери —',
    manualRunNotSpecified: '— Не е посочено —',
    manualRunReset: 'Изчисти формата',
    manualRunNotesPlaceholder: 'Опционално: особености по тиража или причини за забавяне',
    editRunHeading: 'Редактиране на тираж',
    editDialogTitle: 'Редактиране на Тираж № {runNumber}',
    deleteDialogTitle: 'Изтриване на тираж',
    deleteWarning: 'Това действие е необратимо. Записът ще бъде изтрит окончателно.',
    deleteConfirm: 'Изтрий записа',
    duplicateRunDialogTitle: 'Възможен дублиращ се тираж',
    duplicateRunWarning: 'Вече съществува запис със същата Дата, Поръчка № и Оператор. Искате ли да запишете нов тираж въпреки това?',
    duplicateRunConfirm: 'Запиши въпреки това',
    deleteError: 'Записът не можа да бъде изтрит. Опитайте отново.',
    deletingRecordLabel: 'Изтриване…',
    updateError: 'Промените не можаха да бъдат записани. Проверете въведените данни.',
    recordsRefreshError: 'Записът е променен, но списъкът не можа да се обнови.',
    saveChanges: 'Запази промените',
    savingChanges: 'Записване…',
    cancel: 'Отказ',
    closeDialog: 'Затвори диалога',
    historicalIndicatorUnknown: 'Не е посочено в историческия запис',
    entrySectionBasic: 'Основни данни',
    entrySectionQuantities: 'Количества и времена',
    entrySectionTechnical: 'Технологични параметри и настройка',
    entryPreviewTotal: 'Общо',
    entryPreviewItemsUnit: 'изд.',
    entryPreviewSpeedUnit: 'л/ч',
    clockHoursPlaceholder: 'ЧЧ',
    clockMinutesPlaceholder: 'ММ',
    clockHoursLabel: 'Часове',
    clockMinutesLabel: 'Минути',
    manualRunNewDie: 'Нова щанца',
    manualRunPertinax: 'Пертинакс',
    tableSearchPlaceholder: 'Търсене по поръчка №, тираж №, щанца №, материал, процес или машина…',
    tableSearchPlaceholderGuest: 'Търсене по тираж №, щанца №, материал, процес или машина…',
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
    footerNoticePrefix: 'DieCut Stats v2.7.2 — Разработено от ',
    footerNoticeSuffix: '.',
    columns: {
      runNumber: 'Тиражи №',
      process: 'Процес',
      isNewDie: 'Нова щанца',
      hasPertinax: 'Пертинакс',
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
      MISSING_MACHINE: 'Липсва машина; редът е пропуснат при импорта',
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
      API_LOAD_ERROR: 'Данните не можаха да бъдат заредени от сървъра. Опитайте отново.',
    },
  },
  en: {
    appSubtitleData: 'Loaded die-cutting records',
    appSubtitleEntry: 'Scan, enter runs or import CSV',
    navData: 'Data',
    navEntry: 'Entry',
    appTitle: 'DieCut Stats',
    appSubtitle: 'Visualization and analysis of die-cutting data',
    appSubtitlePlanning: 'Die-cutting estimation and schedule',
    localBadge: '100% local in browser',
    pinDialogTitle: 'Access DieCut Stats',
    pinDialogSubtitle: 'Enter a password to view the statistics.',
    pinInputLabel: 'Password',
    pinInputPlaceholder: 'Enter password…',
    pinSubmitButton: 'Unlock',
    pinCheckingButton: 'Verifying…',
    pinErrorInvalid: 'Invalid password. Please try again.',
    pinErrorUnavailable: 'The server is unavailable. Check the connection and try again.',
    logoutButton: 'Log out',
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
    filterDateRangeTooltip: 'Only dates within the loaded dataset range are active for selection.',
    filterStartDate: 'From date',
    filterEndDate: 'To date',
    openCalendarButtonLabel: 'Choose date from calendar',
    calendarPrevMonthLabel: 'Previous month',
    calendarNextMonthLabel: 'Next month',
    filterMachine: 'Machine',
    filterMaterial: 'Material',
    filterProcess: 'Process',
    filterOperator: 'Operator',
    filterShift: 'Shift',
    filterNewDie: 'New die',
    filterPertinax: 'Pertinax',
    allMachines: 'All machines',
    allMaterials: 'All materials',
    allProcesses: 'All processes',
    allOperators: 'All operators',
    allShifts: 'All shifts',
    shift1: 'Shift 1',
    shift2: 'Shift 2',
    allNewDieStates: 'All die states',
    allPertinaxStates: 'All values',
    indicatorTrue: 'Yes',
    indicatorFalse: 'No',
    resetFilters: 'Reset filters',
    filteredRowsIndicator: 'Matching records',
    mainNavigationLabel: 'Main navigation',
    analyticsTab: 'Analytics',
    planningTab: 'Planning',
    planningJobName: 'Order / description',
    dieNumberLabel: 'Die #',
    dieNumberPlaceholder: 'e.g. K4128',
    dieComplexityLabel: 'Complexity',
    dieComplexityLabels: { standard: 'Standard', complex: 'Complex' },
    planningMachine: 'Machine',
    planningMaterial: 'Material',
    planningSheets: 'Production sheets',
    planningItemsPerSheet: 'Items per sheet',
    planningNewDie: 'New die',
    planningNewDieHelp: 'A die previously run only on a cylinder die-cutter, and not on the flat die-cutter (SH-1060SE), is entered as a “New die.”',
    planningPertinax: 'Pertinax',
    planningLaminate: 'Laminate',
    planningPalletLoading: 'Pallet loading',
    planningWaste: 'Waste',
    planningFlagsLabel: 'Production flags',
    planningSetupTime: 'Setup time',
    planningRunTime: 'Run time',
    planningExpectedTotalTime: 'Expected total time',
    planningEstimateTitle: 'Run Estimate',
    planningExactMatchInfo:
      'The database contains historical runs matching all selected parameters.',
    planningSetupBucketInfo:
      'Setup time is estimated from historical counter-bill and nest-preparation records. With at least 3 records, the matching items-per-sheet group (1–2, 3–8, 9+) is tried first for the selected material, then for the machine; if the sample is too small, material-level or machine-wide setup records are used.',
    planningSetupBucketUsed: 'Items-per-sheet group used for setup',
    planningOptimisticTime: 'Optimistic time',
    planningConservativeTime: 'Conservative time',
    planningForecastSpeed: 'Forecast speed',
    planningTotalPieces: 'Total pieces',
    planningConfidenceLevel: 'Data confidence level',
    planningConfidenceExact: 'Exact match',
    planningConfidenceCore: 'Core match',
    planningConfidenceMaterial: 'Material match',
    planningConfidenceMachine: 'Machine match',
    planningConfidenceNone: 'No historical data',
    planningMachineComparison: 'Machine comparison',
    planningReferenceRuns: 'Historical reference runs',
    planningAddToPlan: 'Add to plan',
    planningQueueTitle: 'Order queue',
    planningShiftLengthHours: 'Shift duration',
    planningTotalHours: 'Total hours',
    planningShiftsNeeded: 'Shifts needed',
    planningClearPlan: 'Clear plan',
    planningAddToShiftPlan: 'Die-cutting schedule plan',
    planningShiftPlanTitle: 'Die-cutting schedule plan',
    planningTotalSheets: 'Total sheets',
    planningTotalSetupHours: 'Total setup time',
    planningTotalRunHours: 'Total run time',
    planningPlannedTotalHours: 'Total planned time',
    planningMatchedRunCount: 'Historical runs used',
    planningMatchedSetupCount: 'Historical setups used',
    planningCurrentMachine: 'Selected machine',
    planningFastestMachine: 'Fastest',
    planningRemoveItem: 'Remove order',
    planningMoveUp: 'Move up',
    planningMoveDown: 'Move down',
    planningEmptyQueue: 'There are no orders in the plan yet.',
    planningEmptyComparison: 'No valid production records are available for comparison.',
    planningNoReferenceRuns: 'There are no reference runs for this estimate.',
    planningLoading: 'Loading planning…',
    analyticsChartsLoading: 'Loading charts…',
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
    kpiNewDieTitle: 'New dies',
    kpiNewDieSub: 'Yes: {true} · No: {false} · Unknown: {unknown}',
    kpiPertinaxTitle: 'Runs with pertinax',
    kpiPertinaxSub: 'Yes: {true} · No: {false} · Unknown: {unknown}',
    kpiMachineProcessTitle: 'Machines and processes',
    kpiMachineProcessSub: '{machines} machines · {processes} processes',
    kpiSetupsTitle: 'My setups',
    kpiSetupsSub: 'Only cells equal to ☑',
    kpiSetupRatioTitle: 'Setup / Run',
    kpiSetupAverageLabel: 'Avg setup',
    kpiSetupCountLabel: '',
    kpiHoursUnit: 'hrs',
    kpiTotalSetupTimeLabel: 'Setups',
    kpiTotalRunTimeLabel: 'Run',
    chartsSectionTitle: 'Visual Analytics',
    chartMonthlySheetsTitle: 'Monthly Die-Cut Sheets',
    chartMonthlySheetsSubtitle: 'Total production sheets by month',
    chartMonthlyItemsTitle: 'Monthly Total Items',
    chartMonthlyItemsSubtitle: 'Calculated items (sheets × items per sheet) by month',
    chartMonthlySpeedTitle: 'Weighted Speed by Month',
    chartRunsByMachineTitle: 'Reported Runs by Machine',
    chartSheetsByMaterialTitle: 'Die-Cut Sheets by Material',
    chartSetupsTitle: 'Setups by me',
    chartSetupsByMonth: 'By month',
    chartSetupsByMachine: 'By machine',
    chartSetupAnalysisTitle: 'Setup Analysis',
    chartSetupAnalysisByMonth: 'By month',
    chartSetupAnalysisByMachine: 'By machine',
    chartFactorImpactTitle: 'Factor Impact on Speed',
    chartItemsPerSheetSpeedTitle: 'Speed by Items per Sheet',
    chartDieComplexityImpactTitle: 'Die Complexity Impact (SH-1060SE)',
    chartItemsPerSheetBucketOneTwo: '1–2 items',
    chartItemsPerSheetBucketThreeEight: '3–8 items',
    chartItemsPerSheetBucketNinePlus: '9+ items',
    factorImpactPalletLoading: 'Pallet loading',
    factorImpactLaminate: 'Laminate',
    factorImpactWaste: 'Waste',
    factorWithoutPalletLoading: 'Without pallet loading',
    factorWithPalletLoading: 'With pallet loading',
    factorWithoutLaminate: 'Without laminate',
    factorWithLaminate: 'With laminate',
    factorWithoutWaste: 'Without waste',
    factorWithWaste: 'With waste',
    factorImpactWithoutFactor: 'Without',
    factorImpactWithFactor: 'With',
    tooltipWeightedSpeed: 'Weighted speed',
    tooltipProductionRuns: 'Production runs',
    tooltipTotalSheets: 'Total sheets',
    tooltipSpeedChange: 'Change',
    noRecords: 'No runs',
    chartCurrentMonthNote: '(current month)',
    axisSheets: 'Die-cut sheets',
    axisItems: 'Total items',
    axisSpeed: 'Weighted speed (sheets/h)',
    axisRuns: 'Reported runs',
    axisSetups: 'My setups (count)',
    axisSetupToRunRatio: 'Setup-to-Run %',
    axisAverageSetupMinutes: 'Average setup time (minutes)',
    tooltipSetupToRunRatio: 'Setup-to-Run %',
    tooltipAverageSetup: 'Average setup duration',
    tooltipTotalSetupTime: 'Total setup time',
    tooltipMeasuredSetups: 'Measured setups',
    axisMonth: 'Month',
    axisMachine: 'Machine',
    axisMaterial: 'Material',
    unitSheets: 'sheets',
    unitItems: 'items',
    unitSheetsPerHour: 'sheets/h',
    unitSheetsPerHourShort: 'sh/h',
    unitHours: 'h',
    unitRuns: 'runs',
    unitCount: 'pcs',
    noChartData: 'No data available to chart for the active filters.',
    tableTitle: 'Die-cutting run log',
    tableActions: 'Actions',
    editRecord: 'Edit',
    deleteRecord: 'Delete',
    exportCsvButton: 'Export CSV',
    exportCsvTooltip: 'Export {count} records to CSV (Excel-compatible)',
    uploadCsvButton: 'Import CSV',
    uploadingCsv: 'Importing CSV…',
    importSummaryTitle: 'Import result',
    importParsedRows: 'Parsed rows',
    importInsertedRows: 'Inserted rows',
    importSkippedRows: 'Skipped rows',
    importWarningCount: 'Warnings',
    importDateRange: 'Date range',
    importTotalSheets: 'Total sheets',
    importRunHours: 'Production hours',
    importWeightedSpeed: 'Weighted speed',
    importDuplicate: 'This file was already imported.',
    importUploadError: 'The CSV file could not be imported. Check the file format and try again.',
    manualRunTitle: 'Enter a production run',
    manualRunDate: 'Date',
    manualRunSubmit: 'Save run',
    manualRunSaving: 'Saving…',
    productionRunSaved: 'Production run saved successfully.',
    productionRunsSaved: '{count} production runs saved successfully.',
    closeNotification: 'Close notification',
    manualRunError: 'The run could not be saved. Check the entered data.',
    manualRunOperator: 'Operator',
    manualRunShift: 'Shift',
    manualRunNotes: 'Notes',
    manualRunSelect: '— Select —',
    manualRunNotSpecified: '— Not specified —',
    manualRunReset: 'Clear form',
    manualRunNotesPlaceholder: 'Optional: run specifics or delay reasons',
    editRunHeading: 'Edit production run',
    editDialogTitle: 'Edit Run # {runNumber}',
    deleteDialogTitle: 'Delete production run',
    deleteWarning: 'This action cannot be undone. The record will be permanently deleted.',
    deleteConfirm: 'Delete record',
    duplicateRunDialogTitle: 'Possible duplicate run',
    duplicateRunWarning: 'A record with the same Date, Order #, and Operator already exists. Do you want to save a new run anyway?',
    duplicateRunConfirm: 'Save anyway',
    deleteError: 'The record could not be deleted. Try again.',
    deletingRecordLabel: 'Deleting…',
    updateError: 'The changes could not be saved. Check the entered data.',
    recordsRefreshError: 'The record was changed, but the list could not be refreshed.',
    saveChanges: 'Save changes',
    savingChanges: 'Saving…',
    cancel: 'Cancel',
    closeDialog: 'Close dialog',
    historicalIndicatorUnknown: 'Not specified in the historical record',
    entrySectionBasic: 'Basic Details',
    entrySectionQuantities: 'Quantities & Times',
    entrySectionTechnical: 'Technical Parameters & Setup',
    entryPreviewTotal: 'Total',
    entryPreviewItemsUnit: 'pcs',
    entryPreviewSpeedUnit: 'sheets/h',
    clockHoursPlaceholder: 'HH',
    clockMinutesPlaceholder: 'MM',
    clockHoursLabel: 'Hours',
    clockMinutesLabel: 'Minutes',
    manualRunNewDie: 'New die',
    manualRunPertinax: 'Pertinax',
    tableSearchPlaceholder: 'Search by order #, run #, die #, material, process, or machine…',
    tableSearchPlaceholderGuest: 'Search by run #, die #, material, process, or machine…',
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
    footerNoticePrefix: 'DieCut Stats v2.7.2 — Built by ',
    footerNoticeSuffix: '.',
    columns: {
      runNumber: 'Run # (Тиражи №)',
      process: 'Process',
      isNewDie: 'New die',
      hasPertinax: 'Pertinax',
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
      MISSING_MACHINE: 'Machine is missing; the row was skipped during import',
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
      API_LOAD_ERROR: 'The server data could not be loaded. Please try again.',
    },
  },
};
