import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AppDependencies } from '../app.ts';
import { requireSession, type SessionRouteOptions } from '../auth/routes.ts';
import { DIE_COMPLEXITY_OPTIONS, type CreateManualProductionRunInput, type DieComplexity, type ProductionRunFilters, type UpdateProductionRunInput } from '../types/api.ts';

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isDieComplexity(value: unknown): value is DieComplexity {
  return DIE_COMPLEXITY_OPTIONS.some((option) => option === value);
}

function hasWholeMinutePrecision(value: unknown): boolean {
  if (value === null) return true;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return false;
  const totalMinutes = value * 60;
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(totalMinutes)) * 4;
  return Math.abs(totalMinutes - Math.round(totalMinutes)) <= tolerance;
}

function isPositiveIntegerOrNull(value: unknown): boolean {
  return value === null || (
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 1
  );
}

function parseFilters(query: Record<string, unknown>): ProductionRunFilters | null {
  const filters: {
    startDate?: string;
    endDate?: string;
    machineId?: string;
    materialId?: string;
    processId?: string;
    isNewDie?: boolean;
    hasPertinax?: boolean;
    search?: string;
  } = {};

  for (const key of ['startDate', 'endDate'] as const) {
    const value = query[key];
    if (value !== undefined) {
      if (typeof value !== 'string' || !datePattern.test(value)) return null;
      filters[key] = value;
    }
  }
  for (const key of ['machineId', 'materialId', 'processId'] as const) {
    const value = query[key];
    if (value !== undefined) {
      if (typeof value !== 'string' || !uuidPattern.test(value)) return null;
      filters[key] = value;
    }
  }
  for (const key of ['isNewDie', 'hasPertinax'] as const) {
    const value = query[key];
    if (value !== undefined) {
      if (value !== 'true' && value !== 'false') return null;
      filters[key] = value === 'true';
    }
  }
  if (query.search !== undefined) {
    if (typeof query.search !== 'string' || query.search.length > 200) return null;
    filters.search = query.search.trim();
  }
  if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) return null;
  return filters;
}

const manualRunRequiredKeys = [
  'processId', 'machineId', 'materialId', 'operatorId', 'productionDate', 'orderNumber',
  'sheets', 'runDurationHours', 'reportedDurationHours', 'itemsPerSheet', 'reportedRunCount',
  'isSetupOnly', 'isNewDie', 'hasPertinax', 'isMySetup', 'isWaste', 'isLaminate', 'isPalletLoading',
  'shiftNumber', 'notes',
] as const;
const manualRunOptionalKeys = ['dieNumber', 'dieComplexity'] as const;
const manualRunKeys = [...manualRunRequiredKeys, ...manualRunOptionalKeys];

function parseManualRun(value: unknown): CreateManualProductionRunInput | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some((key) => !manualRunKeys.includes(key as typeof manualRunKeys[number]))) return null;
  if (manualRunRequiredKeys.some((key) => !(key in body))) return null;

  const isNullableId = (candidate: unknown) => candidate === null ||
    (typeof candidate === 'string' && uuidPattern.test(candidate));
  const isNullableText = (candidate: unknown, limit: number) => candidate === null ||
    (typeof candidate === 'string' && candidate.length <= limit);
  const isNullableNumber = (candidate: unknown) => candidate === null ||
    (typeof candidate === 'number' && Number.isFinite(candidate) && candidate >= 0);
  const parsedDate = typeof body.productionDate === 'string' && datePattern.test(body.productionDate)
    ? new Date(`${body.productionDate}T00:00:00.000Z`)
    : null;
  const isDate = parsedDate !== null && Number.isFinite(parsedDate.getTime()) &&
    parsedDate.toISOString().slice(0, 10) === body.productionDate;
  const isFlag = (candidate: unknown) => typeof candidate === 'boolean';
  const isTriState = (candidate: unknown) => candidate === null || typeof candidate === 'boolean';
  const dieNumber = body.dieNumber;
  const dieComplexity = body.dieComplexity;

  if (
    typeof body.processId !== 'string' || !uuidPattern.test(body.processId) ||
    typeof body.machineId !== 'string' || !uuidPattern.test(body.machineId) ||
    typeof body.materialId !== 'string' || !uuidPattern.test(body.materialId) ||
    !isNullableId(body.operatorId) || !isDate || !isNullableText(body.orderNumber, 200) ||
    !['sheets', 'runDurationHours', 'reportedDurationHours', 'itemsPerSheet', 'reportedRunCount']
      .every((key) => isNullableNumber(body[key])) ||
    !hasWholeMinutePrecision(body.runDurationHours) ||
    !hasWholeMinutePrecision(body.reportedDurationHours) ||
    !isPositiveIntegerOrNull(body.itemsPerSheet) ||
    (body.reportedRunCount !== 0 && body.reportedRunCount !== 1) ||
    !isFlag(body.isSetupOnly) || !isTriState(body.isNewDie) || !isTriState(body.hasPertinax) ||
    !isFlag(body.isMySetup) || !isFlag(body.isWaste) || !isFlag(body.isLaminate) || !isFlag(body.isPalletLoading) ||
    !(dieNumber === undefined || dieNumber === null || typeof dieNumber === 'string') ||
    !(dieComplexity === undefined || dieComplexity === null || isDieComplexity(dieComplexity)) ||
    !(body.shiftNumber === null || body.shiftNumber === 1 || body.shiftNumber === 2) ||
    !isNullableText(body.notes, 2000) ||
    (body.isSetupOnly === true && body.sheets !== null)
  ) return null;

  const parsedInput = body as unknown as CreateManualProductionRunInput;
  return {
    ...parsedInput,
    dieNumber: typeof dieNumber === 'string' ? dieNumber.trim() || null : null,
    dieComplexity: isDieComplexity(dieComplexity) ? dieComplexity : null,
    reportedRunCount: !parsedInput.isSetupOnly && parsedInput.sheets !== null && parsedInput.sheets > 0 ? 1 : 0,
  };
}

const updateRunRequiredKeys = [
  'machineId', 'materialId', 'operatorId', 'productionDate', 'orderNumber', 'sheets',
  'runDurationHours', 'reportedDurationHours', 'itemsPerSheet', 'isSetupOnly', 'isNewDie',
  'hasPertinax', 'isMySetup', 'isWaste', 'isLaminate', 'isPalletLoading', 'shiftNumber', 'notes',
] as const;
const updateRunOptionalKeys = ['dieNumber', 'dieComplexity'] as const;
const updateRunKeys = [...updateRunRequiredKeys, ...updateRunOptionalKeys];

function parseProductionRunUpdate(value: unknown): UpdateProductionRunInput | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some((key) => !updateRunKeys.includes(key as typeof updateRunKeys[number]))) return null;
  if (updateRunRequiredKeys.some((key) => !(key in body))) return null;

  const isNullableId = (candidate: unknown) => candidate === null ||
    (typeof candidate === 'string' && uuidPattern.test(candidate));
  const isNullableText = (candidate: unknown, limit: number) => candidate === null ||
    (typeof candidate === 'string' && candidate.length <= limit);
  const isNullableNumber = (candidate: unknown) => candidate === null ||
    (typeof candidate === 'number' && Number.isFinite(candidate) && candidate >= 0);
  const parsedDate = typeof body.productionDate === 'string' && datePattern.test(body.productionDate)
    ? new Date(`${body.productionDate}T00:00:00.000Z`)
    : null;
  const isDate = parsedDate !== null && Number.isFinite(parsedDate.getTime()) &&
    parsedDate.toISOString().slice(0, 10) === body.productionDate;
  const isFlag = (candidate: unknown) => typeof candidate === 'boolean';
  const isTriState = (candidate: unknown) => candidate === null || typeof candidate === 'boolean';
  const dieNumber = body.dieNumber;
  const dieComplexity = body.dieComplexity;

  if (
    typeof body.machineId !== 'string' || !uuidPattern.test(body.machineId) ||
    typeof body.materialId !== 'string' || !uuidPattern.test(body.materialId) ||
    !isNullableId(body.operatorId) || !isDate || !isNullableText(body.orderNumber, 200) ||
    !isPositiveIntegerOrNull(body.sheets) ||
    !isNullableNumber(body.runDurationHours) || !hasWholeMinutePrecision(body.runDurationHours) ||
    !isNullableNumber(body.reportedDurationHours) || !hasWholeMinutePrecision(body.reportedDurationHours) ||
    !isPositiveIntegerOrNull(body.itemsPerSheet) ||
    !isFlag(body.isSetupOnly) || !isTriState(body.isNewDie) || !isTriState(body.hasPertinax) ||
    !isFlag(body.isMySetup) || !isFlag(body.isWaste) || !isFlag(body.isLaminate) || !isFlag(body.isPalletLoading) ||
    !(dieNumber === undefined || dieNumber === null || typeof dieNumber === 'string') ||
    !(dieComplexity === undefined || dieComplexity === null || isDieComplexity(dieComplexity)) ||
    !(body.shiftNumber === null || body.shiftNumber === 1 || body.shiftNumber === 2) ||
    !isNullableText(body.notes, 2000) ||
    (body.isSetupOnly === true && body.sheets !== null)
  ) return null;

  const parsedInput = body as unknown as UpdateProductionRunInput;
  return {
    ...parsedInput,
    dieNumber: typeof dieNumber === 'string' ? dieNumber.trim() || null : null,
    dieComplexity: isDieComplexity(dieComplexity) ? dieComplexity : null,
  };
}

export function registerProductionRunRoutes(
  app: FastifyInstance,
  options: SessionRouteOptions,
  dependencies: Pick<AppDependencies, 'listProductionRuns' | 'createProductionRun' | 'updateProductionRun' | 'deleteProductionRun'>
): void {
  const listRuns = async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await requireSession(request, reply, options);
    if (!session) return;

    const filters = parseFilters(request.query as Record<string, unknown>);
    if (!filters) {
      return reply.code(400).send({ error: 'Invalid query parameters' });
    }

    const result = await dependencies.listProductionRuns(filters, session.role);
    const records = result.records.map((record) => session.role === 'guest'
      ? { ...record, orderNumber: null }
      : record);
    return reply.send({ ...result, records });
  };

  app.get('/api/runs', listRuns);
  app.get('/api/production-runs', listRuns);

  app.post('/api/runs', async (request, reply) => {
    const session = await requireSession(request, reply, options, 'admin');
    if (!session) return;
    const input = parseManualRun(request.body);
    if (!input) return reply.code(400).send({ error: 'Invalid production run.' });
    if (!dependencies.createProductionRun) {
      return reply.code(503).send({ error: 'Manual production entry is unavailable.' });
    }
    const result = await dependencies.createProductionRun(input);
    return reply.code(201).send(result);
  });

  app.post('/api/production-runs', async (request, reply) => {
    const session = await requireSession(request, reply, options, 'admin');
    if (!session) return;
    const input = parseManualRun(request.body);
    if (!input) return reply.code(400).send({ error: 'Invalid production run.' });
    if (!dependencies.createProductionRun) {
      return reply.code(503).send({ error: 'Manual production entry is unavailable.' });
    }
    const result = await dependencies.createProductionRun(input);
    return reply.code(201).send(result);
  });

  app.patch('/api/production-runs/:id', async (request, reply) => {
    const session = await requireSession(request, reply, options, 'admin');
    if (!session) return;
    const { id } = request.params as { id: string };
    if (!uuidPattern.test(id)) return reply.code(400).send({ error: 'Invalid production run ID.' });
    const input = parseProductionRunUpdate(request.body);
    if (!input) return reply.code(400).send({ error: 'Invalid production run.' });
    if (!dependencies.updateProductionRun) {
      return reply.code(503).send({ error: 'Production run editing is unavailable.' });
    }
    const result = await dependencies.updateProductionRun(id, input);
    if (!result) return reply.code(404).send({ error: 'Production run not found.' });
    return reply.send(result);
  });

  app.delete('/api/production-runs/:id', async (request, reply) => {
    const session = await requireSession(request, reply, options, 'admin');
    if (!session) return;
    const { id } = request.params as { id: string };
    if (!uuidPattern.test(id)) return reply.code(400).send({ error: 'Invalid production run ID.' });
    if (!dependencies.deleteProductionRun) {
      return reply.code(503).send({ error: 'Production run deletion is unavailable.' });
    }
    const deleted = await dependencies.deleteProductionRun(id);
    if (!deleted) return reply.code(404).send({ error: 'Production run not found.' });
    return reply.code(200).send({ deleted: true });
  });
}
